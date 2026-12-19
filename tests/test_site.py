import asyncio, json, datetime
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2)
        page = await ctx.new_page()
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append('console:'+m.text) if m.type=='error' and 'fonts.g' not in m.text and 'ERR_' not in m.text else None)
        await page.goto('http://localhost:8765/index.html')
        await page.wait_for_selector('.card')
        n = await page.locator('.card').count()
        print('cards', n)
        print('chips', await page.locator('.chip').count())
        await page.screenshot(path='/tmp/shot_home.png')
        # add first item twice and third item
        cards = page.locator('.card')
        await cards.nth(0).locator('button.btn').click()
        await cards.nth(0).locator('button.btn').click()
        await cards.nth(2).locator('button.btn').click()
        print('cart lines', await page.locator('#cartList li').count())
        print('total text', await page.locator('#cartTotalValue').inner_text())
        print('quote note visible', await page.locator('#quoteNote').is_visible())
        print('form visible', await page.locator('#orderForm').is_visible())
        print('date min', await page.locator('[name=date]').get_attribute('min'))
        print('date note', await page.locator('#dateNote').inner_text())
        # submit empty -> error
        await page.locator('#submitBtn').click()
        print('err1', await page.locator('#formError').inner_text())
        await page.fill('[name=name]','Asha Rao')
        await page.fill('[name=phone]','98765 43210')
        await page.locator('#orderForm').scroll_into_view_if_needed()
        # choose a blocked date
        demo = await page.evaluate('window.BAKERY_DEMO')
        blocked = demo['blockedDates'][0]
        await page.fill('[name=date]', blocked)
        await page.dispatch_event('[name=date]','change')
        print('after blocked date value=', repr(await page.input_value('[name=date]')), '| note:', await page.locator('#dateNote').inner_text())
        # choose valid date: earliest
        earliest = await page.locator('[name=date]').get_attribute('min')
        await page.fill('[name=date]', earliest)
        await page.dispatch_event('[name=date]','change')
        # delivery needs address
        await page.check('input[value=Delivery]')
        await page.select_option('#slotSelect', index=1)
        await page.locator('#submitBtn').click()
        print('err2', await page.locator('#formError').inner_text())
        await page.fill('[name=address]','12 Rose Lane, Indiranagar, Bengaluru')
        await page.select_option('#occasionSelect','Birthday')
        print('occasion date visible', await page.locator('#occasionDateWrap').is_visible())
        await page.screenshot(path='/tmp/shot_form.png', full_page=True)
        await page.locator('#submitBtn').click()
        await page.wait_for_selector('#confirmPanel:not([hidden])')
        print('confirm id', await page.locator('#confirmId').inner_text())
        print('confirm summary', (await page.locator('#confirmSummary').inner_text()).replace('\n',' | '))
        print('confirm wa href', (await page.locator('#confirmWa').get_attribute('href'))[:80])
        print('cart after', await page.locator('#cartList li').count(), 'order form hidden', await page.locator('#orderForm').is_hidden())
        await page.screenshot(path='/tmp/shot_confirm.png')
        # XSS check: inject menu with markup
        await page.goto('http://localhost:8765/admin.html')
        print('admin title', await page.title())
        print('ERRORS', errors)
        await b.close()
asyncio.run(main())
