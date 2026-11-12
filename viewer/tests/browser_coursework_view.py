"""TP controls with in-memory API only; no academic files or paid API writes."""
import asyncio
from urllib.parse import urlsplit
from playwright.async_api import async_playwright

async def main():
 rows=[dict(stable_id=i,id=i,instance='Trabajo '+i,status='Pendiente',requirement='unknown',development=[],statement=[],target={'path':'tps/qa.md','missing':False}) for i in ('a','b','c')]
 items=rows[:];hidden=[];revision=0;conflict=False
 async with async_playwright() as p:
  browser=await p.chromium.launch();page=await browser.new_page(viewport={'width':1440,'height':1000});errors=[]
  page.on('pageerror',lambda error:errors.append(str(error)))
  async def api(route):
   nonlocal items,hidden,revision
   request=route.request
   if urlsplit(request.url).path=='/api/tps':
    if request.method=='POST':
     if conflict:return await route.fulfill(status=409,json={'error':'La lista cambió'})
     body=request.post_data_json
     if body['action']=='reorder':items=[next(i for i in rows if i['stable_id']==identity) for identity in body['ids']]
     elif body['action']=='hide':hidden += [i for i in items if i['stable_id']==body['id']];items=[i for i in items if i['stable_id']!=body['id']]
     elif body['action']=='restore':items += [i for i in hidden if i['stable_id']==body['id']];hidden=[i for i in hidden if i['stable_id']!=body['id']]
     revision+=1
    return await route.fulfill(json={'items':items,'hidden_items':hidden,'revision':str(revision)})
   if request.method!='GET':return await route.abort()
   await route.continue_()
  await page.route('**/api/**',api)
  await page.goto('http://127.0.0.1:8765/#/12001/__tps__')
  await page.locator('.assignment-card[data-tp-id="a"]').press('Alt+ArrowDown')
  await page.wait_for_function("document.querySelector('#tp-status').textContent==='Orden guardado.'")
  assert [i['id'] for i in items]==['b','a','c']
  await page.reload();await page.locator('.assignment-card').first.wait_for()
  assert await page.locator('.assignment-card').first.get_attribute('data-tp-id')=='b'
  page.once('dialog',lambda d:d.accept())
  await page.get_by_role('button',name='Quitar TP de la lista: a',exact=True).click()
  await page.wait_for_function("document.querySelectorAll('.assignment-card').length===2")
  await page.locator('.tp-hidden summary').click();await page.get_by_role('button',name='Restaurar',exact=True).click()
  await page.wait_for_function("document.querySelectorAll('.assignment-card').length===3")
  # Drag from the card body to the beginning of the first card.
  await page.locator('.assignment-card[data-tp-id="a"]').drag_to(page.locator('.assignment-card').first,source_position={'x':40,'y':80},target_position={'x':20,'y':20})
  await page.wait_for_function("document.querySelector('.assignment-card').dataset.tpId==='a'",timeout=5000)
  # Starting a drag then Escape never persists a change.
  previous=revision
  source=await page.locator('.assignment-card').first.bounding_box()
  await page.mouse.move(source['x']+40,source['y']+80)
  await page.mouse.down();await page.mouse.move(source['x']+80,source['y']+100,steps=10)
  assert await page.locator('.assignment-grid.is-sorting').count()==1
  assert await page.locator('.assignment-card').first.evaluate('(n)=>getComputedStyle(n).borderTopStyle')=='dotted'
  await page.screenshot(path='/tmp/tps-qa-dragging.png')
  await page.keyboard.press('Escape');await page.mouse.up()
  await page.wait_for_timeout(100)
  assert revision==previous
  assert await page.locator('.assignment-grid.is-sorting').count()==0
  assert await page.locator('.resource-drag').count()==0
  conflict=True
  await page.locator('.assignment-card[data-tp-id="a"]').press('Alt+ArrowDown')
  await page.get_by_role('button',name='Actualizar lista',exact=True).wait_for()
  assert await page.locator('.assignment-card').first.get_attribute('data-tp-id')=='a'
  # Links keep navigation semantics and cannot initiate card ordering.
  previous=revision
  anchor=page.locator('.assignment-card a').first
  assert await anchor.get_attribute('draggable')=='false'
  await anchor.drag_to(page.locator('.assignment-card').last,target_position={'x':20,'y':20})
  assert revision==previous
  assert await anchor.get_attribute('href')=='#/12001/tps/qa.md'
  await page.screenshot(path='/tmp/tps-qa-desktop.png')
  await page.set_viewport_size({'width':390,'height':844})
  await page.evaluate("document.body.dataset.theme='dark'")
  assert await page.locator('.assignment-grid').evaluate('(n)=>n.getBoundingClientRect().right<=innerWidth')
  await page.screenshot(path='/tmp/tps-qa-mobile.png')
  assert not errors,errors
  await browser.close()
  print('PASS: keyboard, reload, hide/restore, native drag, conflict, mobile/dark, no JS errors')
if __name__=='__main__':asyncio.run(main())
