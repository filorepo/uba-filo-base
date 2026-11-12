"""Read-only browser regression; run against an isolated viewer on port 8768."""
from playwright.sync_api import sync_playwright


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/api/**", lambda route: route.continue_() if route.request.method == "GET" else route.abort())
        page.goto("http://127.0.0.1:8768/#/base/__estado__")
        page.locator(".curriculum-card").first.wait_for()
        assert page.locator(".curriculum-group").count() == 7
        assert page.locator(".curriculum-card.is-approved").count() == 7
        assert page.locator(".curriculum-card.is-in_progress").count() == 3
        assert page.locator("a.curriculum-card").count() == 3
        assert "6.5/10" in page.locator('.curriculum-card[href*="12005"]').inner_text()
        assert "9/10" in page.locator('.curriculum-card[href*="12012"]').inner_text()
        assert page.locator(".curriculum-grid").first.evaluate("n => getComputedStyle(n).gridTemplateColumns.split(' ').length") >= 3
        page.screenshot(path="/tmp/career-status-desktop.png", full_page=True)
        page.locator('.curriculum-card[href*="12005"]').click()
        page.wait_for_function("location.hash === '#/12005'")
        page.goto("http://127.0.0.1:8768/#/base/__estado__")
        page.locator(".curriculum-card").first.wait_for()
        page.set_viewport_size({"width": 390, "height": 844})
        assert page.locator(".curriculum").evaluate("n => n.scrollWidth <= n.clientWidth + 1")
        assert page.locator(".curriculum-grid").first.evaluate("n => getComputedStyle(n).gridTemplateColumns.split(' ').length") == 2
        page.screenshot(path="/tmp/career-status-mobile.png", full_page=True)
        page.evaluate("document.body.dataset.theme = 'dark'")
        assert page.locator(".curriculum-card").first.is_visible()
        assert not errors, errors
        browser.close()
        print("PASS: structure, declarations, live grades, links, desktop grid, mobile overflow, theme, JS errors")


if __name__ == "__main__":
    main()
