import os
from playwright.sync_api import sync_playwright

def run_verification(page):
    # Go to local app serving on python server
    page.goto("http://localhost:8000/index.html")
    page.wait_for_timeout(1000)

    # Walk through the quiz
    # The quiz has 30 questions. Let's select the first option for all of them.
    for i in range(30):
        # Find active question options and click the first button
        options = page.locator("#q-options button")
        if options.count() > 0:
            options.first.click()
            page.wait_for_timeout(150)
        else:
            break

    page.wait_for_timeout(1000)

    # Now we should be on phase-preview-1. Verify BACK TO SCAN is visible and work.
    back_btn = page.locator("button:has-text('BACK TO SCAN')")
    assert back_btn.is_visible()
    page.wait_for_timeout(500)

    # Take screenshot of phase-preview-1
    page.screenshot(path="/home/jules/verification/screenshots/preview_1.png")

    # Click BACK TO SCAN
    back_btn.click()
    page.wait_for_timeout(500)

    # We should be back on step 30
    page.screenshot(path="/home/jules/verification/screenshots/back_to_scan.png")

    # Click the option again to go forward
    page.locator("#q-options button").first.click()
    page.wait_for_timeout(500)

    # Proceed to Paywall
    proceed_btn = page.locator("button:has-text('PROCEED TO ENCRYPTION')")
    proceed_btn.click()
    page.wait_for_timeout(500)

    # We are on the paywall screen. Enter gumroad license key and verify.
    key_input = page.locator("#license-key-input")
    key_input.fill("SM-TEST-LICENSE-KEY")

def mock_and_verify():
    os.makedirs("/home/jules/verification/screenshots", exist_ok=True)
    os.makedirs("/home/jules/verification/videos", exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            record_video_dir="/home/jules/verification/videos"
        )
        page = context.new_page()

        # Mock gumroad API to return success
        page.route("https://api.gumroad.com/v2/licenses/verify", lambda route: route.fulfill(
            status=200,
            content_type="application/json",
            body='{"success": true, "uses_over_limit": false}'
        ))

        # We need to expose page errors or console logs
        page.on("console", lambda msg: print(f"BROWSER CONSOLE: {msg.text}"))

        try:
            run_verification(page)

            # Click verify button
            verify_btn = page.locator("#verify-btn")
            verify_btn.click()

            # Wait for CRT access granted screen to pass and show phase-preview-2
            anchor_btn = page.locator("button:has-text('INITIALIZE ANCHOR TIMES')")
            anchor_btn.wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(1000)

            # Now we should be on phase-preview-2
            # Let's take screenshot
            page.screenshot(path="/home/jules/verification/screenshots/preview_2.png")

            # Go to timesetup
            anchor_btn.click()
            page.wait_for_timeout(500)
            page.screenshot(path="/home/jules/verification/screenshots/timesetup.png")

            # Deploy to dashboard
            deploy_btn = page.locator("button:has-text('DEPLOY TO DASHBOARD')")
            deploy_btn.click()

            # Wait for dashboard to render (unlockDashboard has a 3000ms showCRT)
            dashboard_header = page.locator("h1:has-text('Your Dream Dashboard.')")
            dashboard_header.wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(1000)
            page.screenshot(path="/home/jules/verification/screenshots/dashboard.png")

            # Let's inspect the page inputs using evaluate to find the active note input
            # Since today is Day 1, let's see which inputs exist or if they are disabled.
            # Usually, the first step is locked because checkTimeLock locks it.
            # Let's mock checkTimeLock or bypass it so we can test input typing.
            # Alternatively, we can find ANY active note input or evaluate a JS snippet to test updateNoteCounter and updateMissionData.

            page.evaluate("""
                const input = document.querySelector("input[id^='mission-note-']");
                if (input) {
                    input.removeAttribute('disabled');
                    input.value = 'ABC';
                    input.dispatchEvent(new Event('input'));
                }
            """)
            page.wait_for_timeout(500)
            page.screenshot(path="/home/jules/verification/screenshots/character_counter_low.png")

            page.evaluate("""
                const input = document.querySelector("input[id^='mission-note-']");
                if (input) {
                    input.value = 'Abcdefghijk';
                    input.dispatchEvent(new Event('input'));
                }
            """)
            page.wait_for_timeout(500)
            page.screenshot(path="/home/jules/verification/screenshots/character_counter_valid.png")

            page.evaluate("""
                const chk = document.querySelector("input[type='checkbox']");
                if (chk) {
                    chk.removeAttribute('disabled');
                    chk.click();
                }
            """)
            page.wait_for_timeout(1000)
            page.screenshot(path="/home/jules/verification/screenshots/mission_checked.png")

            # Jump to today button test
            jump_btn = page.locator("button:has-text('JUMP TO TODAY')")
            jump_btn.click()
            page.wait_for_timeout(1000)
            page.screenshot(path="/home/jules/verification/screenshots/jump_to_today.png")

        finally:
            context.close()
            browser.close()

if __name__ == "__main__":
    mock_and_verify()
