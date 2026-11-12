"""Read-only app integration: API writes and provider replies are simulated in memory."""
import asyncio
import json
import os
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from playwright.async_api import async_playwright


async def main():
    origin = os.environ.get('UBA_TEST_ORIGIN', 'http://127.0.0.1:8765')
    stores, posts = {}, []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={'width': 1440, 'height': 1000})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))

        async def route_api(route):
            req = route.request
            url = urlsplit(req.url)
            if url.path.startswith('/api/conversations'):
                body = req.post_data_json if req.method == 'POST' else {}
                query = parse_qs(url.query)
                key = (body.get('repo') or query.get('repo', [''])[0], body.get('path') or query.get('path', [''])[0])
                history = stores.setdefault(key, {'version': 1, 'chats': [], 'recordings': []})
                if req.method == 'GET':
                    return await route.fulfill(json=history)
                posts.append(body)
                if url.path.endswith('/new'):
                    chat = {'id': 'chat-' + str(len(posts)), 'title': 'Nuevo chat', 'messages': []}
                    if body.get('selection'):
                        chat['selection'] = body['selection']
                    history['chats'].insert(0, chat)
                elif url.path.endswith('/message'):
                    chat = next(c for c in history['chats'] if c['id'] == body['chat_id'])
                    if body['message'] == 'Fallo simulado':
                        return await route.fulfill(status=502, json={'error': 'Fallo simulado del proveedor'})
                    if body['message'] == 'Respuesta tardía':
                        await asyncio.sleep(.5)
                    chat['messages'] += [{'role': 'user', 'text': body['message']}, {'role': 'assistant', 'text': 'Respuesta simulada: ' + body['message']}]
                    chat['title'] = body['message']
                else:
                    return await route.abort()
                return await route.fulfill(json=chat)
            if url.path == '/api/resources':
                return await route.fulfill(json={'revision': 'fixture', 'types': {'synthesis': 'Síntesis'}, 'items': [{'id': 'fixture-resource', 'path': 'resumenes/fixture.md', 'title': 'Recurso de prueba', 'type': 'synthesis', 'deletion_files': [{'path': 'resumenes/fixture.md', 'sha256': 'fixture'}], 'exam_ids': [], 'topics': []}]})
            if url.path == '/api/file' and parse_qs(url.query).get('path') == ['chat-fixture.md']:
                return await route.fulfill(json={'content': '# Documento de prueba\n\nUn pasaje de prueba para conversar.'})
            if req.method != 'GET':
                return await route.abort()
            await route.continue_()

        await page.route('**/api/**', route_api)
        await page.goto(origin + '/#/12001/__home__')
        await page.wait_for_function("!document.getElementById('text-chat-tab').disabled")
        tab = page.locator('#text-chat-tab')
        assert await tab.is_visible()
        assert await tab.evaluate('(n)=>{const b=n.getBoundingClientRect();return b.left>10&&Math.abs(innerHeight-b.bottom-b.left)<1}')
        assert await tab.locator('.text-chat-tab-chevron').count() == 0
        assert await tab.evaluate('(n)=>{const b=n.getBoundingClientRect(),s=document.querySelector(".sidebar").getBoundingClientRect();return Math.abs(s.right-b.right-b.left)<1}')
        await page.evaluate("document.body.classList.add('sidebar-collapsed')")
        assert await tab.evaluate('(n)=>{const b=n.getBoundingClientRect(),s=document.querySelector(".sidebar").getBoundingClientRect();return Math.abs(s.right-b.right-b.left)<1}')
        await page.evaluate("document.body.classList.remove('sidebar-collapsed')")
        await page.screenshot(path='/tmp/chat-tab-floating.png')

        assert await page.locator('#text-chat-toggle').is_enabled()
        await tab.click()
        await page.wait_for_timeout(60)
        top = await page.locator('#text-chat').evaluate('(n)=>n.getBoundingClientRect().top')
        assert 0 < top < 1000, top
        await page.wait_for_timeout(400)
        assert await page.locator('#text-chat').evaluate('(n)=>Math.abs(n.getBoundingClientRect().top)<1')
        assert await tab.get_attribute('aria-expanded') == 'true'
        await page.locator('#text-chat-input').fill('Consulta general')
        await page.locator('#text-chat-form').evaluate('(n)=>n.requestSubmit()')
        await page.get_by_text('Respuesta simulada: Consulta general', exact=True).wait_for()
        assert posts[-1]['path'] == '__app__' and posts[-1]['section'] == '__home__'
        assert 'position' not in posts[-1]
        await page.screenshot(path='/tmp/application-chat-home.png')
        await page.locator('#text-chat-close').click()
        assert await tab.get_attribute('aria-expanded') == 'false'
        await page.reload()
        await page.wait_for_function("!document.getElementById('text-chat-tab').disabled")
        await tab.click()
        await page.get_by_text('Respuesta simulada: Consulta general', exact=True).wait_for()
        # A failed provider response must preserve the question for retry.
        await page.locator('#text-chat-input').fill('Fallo simulado')
        await page.locator('#text-chat-form').evaluate('(n)=>n.requestSubmit()')
        await page.locator('#text-chat-error').wait_for(state='visible')
        assert await page.locator('#text-chat-input').input_value() == 'Fallo simulado'
        await page.locator('#text-chat-input').fill('Respuesta tardía')
        await page.locator('#text-chat-form').evaluate('(n)=>n.requestSubmit()')
        await page.locator('.text-chat-pending').wait_for()
        await page.evaluate("location.hash='#/base/__estado__'")
        await page.locator('.curriculum-card').first.wait_for()
        await page.wait_for_function("!document.getElementById('text-chat-tab').disabled")
        await tab.click()
        await page.wait_for_timeout(650)
        assert await page.locator('.text-chat-answer').count() == 0
        assert not await page.locator('#text-chat-input').is_disabled()
        # A document has its original, separate chat and a real reading position.
        await page.evaluate("location.hash='#/12001/chat-fixture.md'")
        await page.locator('.reader h1').wait_for()
        await page.wait_for_function("!document.getElementById('text-chat-input').disabled")
        await tab.click()
        assert await page.locator('.text-chat-answer').count() == 0
        await page.locator('#text-chat-input').fill('Consulta del documento')
        await page.locator('#text-chat-form').evaluate('(n)=>n.requestSubmit()')
        await page.get_by_text('Respuesta simulada: Consulta del documento', exact=True).wait_for()
        assert posts[-1]['path'] == 'chat-fixture.md' and isinstance(posts[-1]['position'], dict)
        assert 'section' not in posts[-1]
        # Resource deletion is icon-only, red, accessible, and still asks for confirmation.
        await page.evaluate("location.hash='#/12001/__recursos__'")
        trash = page.locator('.resource-delete')
        await trash.wait_for()
        assert await trash.inner_text() == ''
        assert await trash.locator('.iconoir-trash').count() == 1
        assert await trash.get_attribute('aria-label') == 'Borrar recurso: Recurso de prueba'
        trash_color = await trash.evaluate('(n)=>getComputedStyle(n).color')
        assert trash_color in ['rgb(180, 35, 24)', 'rgb(161, 27, 18)'], trash_color
        async def dismiss_dialog(dialog):
            await dialog.dismiss()
        page.once('dialog', dismiss_dialog)
        await trash.click()
        assert await page.locator('.resource-card').count() == 1
        await page.screenshot(path='/tmp/resource-delete-red-icon.png')
        # Evaluation search uses the themed shared field and remains usable.
        await page.evaluate("location.hash='#/12001/__evaluar__'")
        search = page.locator('#evaluate-search')
        await search.wait_for()
        assert await search.get_attribute('class') == 'search-input'
        assert await search.evaluate('(n)=>getComputedStyle(n).borderRadius') == '10px'
        assert await page.locator('.evaluate-search-field .iconoir-search').count() == 1
        await search.fill('tema')
        await page.wait_for_timeout(400)
        await page.screenshot(path='/tmp/evaluate-search-themed.png')
        await page.set_viewport_size({'width': 390, 'height': 844})
        assert await search.evaluate('(n)=>n.getBoundingClientRect().right<=innerWidth')
        assert await tab.evaluate('(n)=>{const b=n.getBoundingClientRect();return b.left===12&&Math.abs(innerHeight-b.bottom-12)<1&&Math.abs(innerWidth-b.right-12)<1}')
        await page.wait_for_function("!document.getElementById('text-chat-tab').disabled")
        await tab.click()
        await page.wait_for_timeout(400)
        assert await page.locator('#text-chat').evaluate('(n)=>n.getBoundingClientRect().width<=innerWidth')
        await page.screenshot(path='/tmp/application-chat-mobile.png')
        await page.keyboard.press('Escape')
        assert await tab.get_attribute('aria-expanded') == 'false'
        await page.emulate_media(reduced_motion='reduce')
        await page.evaluate("document.body.dataset.theme='dark'")
        await tab.click()
        assert await page.locator('#text-chat').evaluate('(n)=>parseFloat(getComputedStyle(n).transitionDuration)<.01')
        assert not errors, errors
        await browser.close()
        print('PASS: tab, upward animation, general chat, persistence, errors, navigation races, document scope, evaluation search, red resource icon/confirmation, tab geometry, mobile, dark/reduced motion')


if __name__ == '__main__':
    asyncio.run(main())
