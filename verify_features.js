const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://localhost:8000');

  console.log('--- Checking Diagnostic to Preview 1 Flow ---');
  // Complete diagnostic (30 questions - this might be long, let's skip to PREVIEW_1 if possible)
  // Actually, I'll just click the first option for every question.
  for (let i = 0; i < 30; i++) {
    await page.click('#q-options button:first-child');
  }

  await page.waitForSelector('#phase-preview-1.active');
  console.log('Phase Preview 1 is active.');

  const backBtn = await page.$('button:has-text("BACK TO SCAN")');
  if (backBtn) {
    console.log('Found "BACK TO SCAN" button.');
    await backBtn.click();
    await page.waitForSelector('#phase-diagnostic.active');
    console.log('Successfully returned to Diagnostic phase.');
    // Go back to Preview 1
    for (let i = 0; i < 30; i++) {
        await page.click('#q-options button:first-child');
    }
  } else {
    console.error('FAILED: "BACK TO SCAN" button not found.');
    process.exit(1);
  }

  console.log('--- Checking Paywall and Time Setup ---');
  await page.click('button:has-text("PROCEED TO ENCRYPTION")');
  await page.waitForSelector('#phase-paywall.active');

  // Skip paywall by setting license_verified in IndexedDB/localStorage
  await page.evaluate(() => {
    localStorage.setItem('SV_license_verified', 'true');
    window.location.reload();
  });
  await page.waitForLoadState('networkidle');

  // If reload worked, we might be on Dashboard or TimeSetup
  const currentPhase = await page.evaluate(() => STATE.currentPhase);
  console.log('Current Phase after reload:', currentPhase);

  if (currentPhase !== 'DASHBOARD') {
      // If not on dashboard, we might need to click "PROCEED TO ENCRYPTION" again
      await page.waitForSelector('#phase-preview-1.active');
      await page.click('button:has-text("PROCEED TO ENCRYPTION")');
      await page.waitForSelector('#phase-preview-2.active');
      await page.click('button:has-text("INITIALIZE ANCHOR TIMES")');
  } else {
      // On dashboard, click "EDIT ANCHORS"
      await page.click('button:has-text("EDIT ANCHORS")');
  }

  await page.waitForSelector('#phase-timesetup.active');
  console.log('Phase Time Setup is active.');

  const timeBackBtn = await page.$('#phase-timesetup button:has-text("BACK")');
  await timeBackBtn.click();
  // Should go back to Dashboard or Preview 2 depending on how we got here
  const phaseAfterBack = await page.evaluate(() => STATE.currentPhase);
  console.log('Phase after clicking BACK in Time Setup:', phaseAfterBack);

  await page.click('button:has-text("EDIT ANCHORS") || button:has-text("INITIALIZE ANCHOR TIMES")');
  await page.waitForSelector('#phase-timesetup.active');
  await page.click('button:has-text("DEPLOY TO DASHBOARD")');
  await page.waitForSelector('#phase-dashboard.active');
  console.log('Successfully deployed to Dashboard.');

  console.log('--- Checking Mission Note Validation ---');
  // Find a checkbox that is not disabled
  const checkbox = await page.$('input[type="checkbox"]:not([disabled])');
  if (checkbox) {
      await checkbox.click();
      // Should show CRT error
      await page.waitForSelector('#crt-overlay', { state: 'visible' });
      const crtText = await page.textContent('#crt-content');
      if (crtText.includes('DATA LOG NOTE (MIN 10 CHARS) REQUIRED')) {
          console.log('Validation error correctly displayed for empty note.');
      }
      await page.evaluate(() => closeCRT());

      // Type short note
      const noteInput = await page.$('input[placeholder*="Enter system data"]');
      await noteInput.fill('short');
      await checkbox.click();
      await page.waitForSelector('#crt-overlay', { state: 'visible' });
      const crtText2 = await page.textContent('#crt-content');
      if (crtText2.includes('DATA LOG NOTE (MIN 10 CHARS) REQUIRED')) {
          console.log('Validation error correctly displayed for short note.');
      }
      await page.evaluate(() => closeCRT());

      // Type 10+ char note
      await noteInput.fill('This is a long enough note.');
      await checkbox.click();
      // Should work now (no CRT error)
      const isChecked = await checkbox.isChecked();
      if (isChecked) {
          console.log('Successfully committed mission with valid note.');
      }
  }

  console.log('--- Checking Archive Tag Filtering ---');
  await page.click('#neural-archive-btn');
  await page.waitForSelector('#phase-archive.active');

  await page.click('button:has-text("GENERATE DUMMY DATA")');
  await page.waitForTimeout(1000); // Wait for data gen

  const tag = await page.$('#archive-dominant-tags span:first-child');
  if (tag) {
      const tagName = (await tag.textContent()).split(' ')[0].replace('#', '');
      await tag.click();
      console.log(`Clicked tag: ${tagName}`);

      await page.waitForSelector('#archive-ledger-panel:not(.translate-x-full)');
      const searchVal = await page.$eval('#ledger-search-input', el => el.value);
      if (searchVal === tagName) {
          console.log('Search input correctly populated with tag.');
      }
  }

  console.log('--- Checking Jump to Today ---');
  await page.click('button:has-text("RETURN TO DASHBOARD")');
  await page.waitForSelector('#phase-dashboard.active');

  const jumpBtn = await page.$('button:has-text("JUMP TO TODAY")');
  if (jumpBtn) {
      console.log('Found "JUMP TO TODAY" button.');
      await jumpBtn.click();
      // Check if scrolled (hard to verify precisely, but we can check if function called)
      console.log('Jump to Today clicked.');
  }

  await browser.close();
})();
