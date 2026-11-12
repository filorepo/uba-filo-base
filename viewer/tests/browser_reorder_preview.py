"""Synthetic controller preview regression; native drag covered by existing suites.
All mutation requests are intercepted in memory; no academic data is written.
"""
import asyncio
from urllib.parse import urlsplit
from playwright.async_api import async_playwright

BASE = 'http://127.0.0.1:8765'

async def exercise(browser, kind, mobile=False, reduced=False, count=3):
    page = await browser.new_page(viewport={'width':390 if mobile else 1440,'height':1200}, reduced_motion='reduce' if reduced else 'no-preference')
    errors, posts = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    ids = list('abcdef'[:count])
    last_id = ids[-1]
    revision = 0
    resource = kind == 'resources'
    selector = '.resource-card' if resource else '.assignment-card'
    attr = 'data-resource-id' if resource else 'data-tp-id'
    grid = '.resource-grid' if resource else '.assignment-grid'
    rows = [dict(id=i,title='Recurso '+i,path='resumenes/'+i+'.md',type='synthesis',topics=[],exam_ids=[],deletion_files=[]) if resource else dict(id=i,stable_id=i,instance='Trabajo '+i,status='Pendiente',requirement='unknown',development=[],statement=[],target={'path':'tps/qa.md','missing':False}) for i in ids]
    async def api(route):
        nonlocal ids, revision
        req = route.request
        if urlsplit(req.url).path == '/api/'+kind:
            if req.method == 'POST':
                body = req.post_data_json
                posts.append(body)
                assert body['action'] == 'reorder', body
                ids = body['ids']; revision += 1
            data = {'revision':str(revision),'items':rows,'order':ids,'types':{'synthesis':'Síntesis'}} if resource else {'revision':str(revision),'items':[next(r for r in rows if r['id']==i) for i in ids],'hidden_items':[]}
            return await route.fulfill(json=data)
        if req.method != 'GET':
            return await route.abort()
        await route.continue_()
    await page.route('**/api/**', api)
    async def order():
        return await page.locator(selector).evaluate_all('(ns,a)=>ns.map(n=>n.getAttribute(a))',attr)
    def card(i):return page.locator(f'{selector}[{attr}="{i}"]')
    async def settled():
        await page.wait_for_function("!document.querySelector('.is-sorting') && !document.querySelector('.reorder-placeholder')")
        await page.wait_for_timeout(300)
    async def start():
        source = card((await order())[0])
        await source.evaluate("""n=>{window.qaSource=n;window.qaTransfer=new DataTransfer();n.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));n.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:window.qaTransfer}));}""")
        await page.locator('.reorder-placeholder').wait_for(state='visible')
    async def over(target, x, y):
        await target.evaluate("""(n,p)=>n.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:window.qaTransfer,clientX:p.x,clientY:p.y}))""",{'x':x,'y':y})
    async def end(drop=False):
        if drop:
            await page.locator('.reorder-placeholder').evaluate("n=>n.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:window.qaTransfer}))")
        await page.evaluate("window.qaSource.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:window.qaTransfer}))")
    async def move_end():
        target = await card(last_id).bounding_box()
        await page.evaluate('(p)=>window.qaLastPoint=p',{'x':target['x']+target['width']*.8,'y':target['y']+target['height']*.8})
        await over(card(last_id),target['x']+target['width']*.8,target['y']+target['height']*.8)
        await page.wait_for_timeout(350)
    print('START',kind,mobile,reduced,flush=True)
    await page.goto(BASE+'/#/12001/'+('__recursos__' if resource else '__tps__'))
    await card('a').wait_for()
    print('LOADED',flush=True)
    await page.wait_for_timeout(700)
    if count==6:
        await card('b').evaluate("n=>{const p=document.createElement('p');p.textContent='Descripción desigual '.repeat(30);n.append(p)}")
    original = await order()
    neighbor = await card('b').bounding_box()
    await start()
    print('DRAG STARTED',flush=True)
    placeholder = page.locator('.reorder-placeholder')
    initial = await placeholder.bounding_box()
    assert await placeholder.evaluate("n=>getComputedStyle(n).borderTopWidth==='3px' && getComputedStyle(n).borderTopStyle==='dotted'")
    assert 'Soltar aquí' in await placeholder.inner_text()
    await move_end()
    print('MOVED END',flush=True)
    moved = await placeholder.bounding_box()
    changed = await card('b').bounding_box()
    assert abs(initial['x']-moved['x'])+abs(initial['y']-moved['y'])>20, (initial,moved)
    assert abs(neighbor['x']-changed['x'])+abs(neighbor['y']-changed['y'])>20, (neighbor,changed)
    assert not posts, 'Preview must not persist'
    if reduced:
        assert await placeholder.evaluate("n=>n.getAnimations().length===0")
    # Native repeated dragover events at an unmoving pointer must not bounce.
    slot = await placeholder.evaluate('n=>[...n.parentNode.children].indexOf(n)')
    for _ in range(4):
        point=await page.evaluate('window.qaLastPoint')
        await over(card('b'),point['x'],point['y'])
        await page.wait_for_timeout(150)
        assert await placeholder.evaluate('n=>[...n.parentNode.children].indexOf(n)') == slot, 'Stationary pointer bounced'
    # Visit another destination, then return to the final destination.
    target = await card('b').bounding_box()
    await over(card('b'),target['x']+12,target['y']+12)
    await page.wait_for_timeout(300)
    alternate = await placeholder.bounding_box()
    assert abs(alternate['x']-moved['x'])+abs(alternate['y']-moved['y'])>20
    await move_end()
    await page.screenshot(path=f'/tmp/{kind}-preview-{mobile}-{reduced}-{count}.png')
    expected=await page.locator(grid).evaluate("(n,a)=>[...n.children].filter(x=>x.classList.contains('reorder-placeholder')||x.matches('.reorder-card:not(.is-lifted)')).map(x=>x.classList.contains('reorder-placeholder')?window.qaSource.getAttribute(a):x.getAttribute(a))",attr)
    await end(drop=True); await settled()
    assert await order()==expected, (await order(),expected)
    assert len(posts)==1 and ids != original, posts
    saved=await order()
    await page.reload(); await card('a').wait_for()
    assert await order()==saved
    # Escape and dropping outside restore the exact pre-gesture order without POST.
    for cancel in ('escape','outside'):
        before=await order(); baseline_posts=len(posts)
        await start()
        target=await card(before[-1]).bounding_box()
        await over(card(before[-1]),target['x']+target['width']*.8,target['y']+target['height']*.8)
        if cancel=='escape':await page.keyboard.press('Escape')
        else:await over(page.locator('body'),2,2)
        await end(); await settled()
        assert len(posts)==baseline_posts and await order()==before, cancel
    # Leaving then returning to the original slot is a no-op, including POSTs.
    before=await order(); post_count=len(posts)
    await start()
    target=await card(before[-1]).bounding_box()
    await over(card(before[-1]),target['x']+target['width']*.8,target['y']+target['height']*.8)
    await page.wait_for_timeout(300)
    target=await card(before[1]).bounding_box()
    await over(card(before[1]),target['x']+12,target['y']+12)
    await page.wait_for_timeout(300)
    await end(drop=True); await settled()
    assert await order()==before and len(posts)==post_count, 'Return to original slot must not save'
    # Nested links must not start card sorting or issue a reorder.
    anchor=page.locator(selector+' a').first
    baseline_posts=len(posts)
    assert await anchor.get_attribute('draggable')=='false'
    await anchor.evaluate("n=>{n.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));n.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:new DataTransfer()}));}")
    await settled()
    assert len(posts)==baseline_posts
    # Same accessible keyboard alternative remains available.
    first=(await order())[0]
    await card(first).evaluate("n=>n.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
    await card(first).press('Alt+ArrowDown')
    for _ in range(30):
        if len(posts)>baseline_posts:break
        await page.wait_for_timeout(50)
    assert len(posts)==baseline_posts+1
    assert (await order()).index(first)==1
    assert await page.locator(grid).evaluate('n=>n.getBoundingClientRect().right<=innerWidth+1')
    assert not errors,errors
    await page.close()
    print(f'PASS {kind} cards={count} mobile={mobile} reduced={reduced}: synthetic preview geometry, stationary/multiple targets, 3px dotted, exact drop/reload, cancellation/no-op, links, keyboard, JS errors')

async def main():
    async with async_playwright() as p:
        browser=await p.chromium.launch()
        for kind in ('resources','tps'):
            for mobile,reduced in ((False,False),(True,True)):
                await asyncio.wait_for(exercise(browser,kind,mobile,reduced),timeout=60)
            await asyncio.wait_for(exercise(browser,kind,count=6),timeout=60)
        await browser.close()

if __name__=='__main__':asyncio.run(main())
