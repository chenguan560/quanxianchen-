const fs = require('fs');
const puppeteer = require('puppeteer-core');

const URL = process.env.URL || 'http://localhost:3001/industrial/975dc098-9e3c-4e19-a870-72e4a4082097';
const SHOTS = 'e2e/shots';

let failures = 0;
function assert(cond, msg) {
  if (!cond) { failures++; console.error(`ASSERT FAIL: ${msg}`); }
}

// 等待 stage 内 SVG 的 View: 文本变为指定值（React 重渲染完成后才返回）
async function waitViewText(page, text, timeout = 5000) {
  await page.waitForFunction(
    (t) => {
      const svg = document.querySelector('.ind-preview-stage svg');
      if (!svg) return false;
      const view = [...svg.querySelectorAll('text')]
        .map(n => n.textContent)
        .find(x => x && x.includes('View:'));
      return !!view && view === t;
    },
    { timeout },
    text
  );
}

// 等待 View: 文本与当前值不同（视图循环切换）
async function waitViewChanged(page, prev, timeout = 5000) {
  await page.waitForFunction(
    (p) => {
      const svg = document.querySelector('.ind-preview-stage svg');
      if (!svg) return false;
      const view = [...svg.querySelectorAll('text')]
        .map(n => n.textContent)
        .find(x => x && x.includes('View:'));
      return !!view && view !== p;
    },
    { timeout },
    prev
  );
}

async function snapshot(page) {
  return page.evaluate(() => {
    const svg = document.querySelector('.ind-preview-stage svg');
    const cycleBtn = document.querySelector('.ind-preview-toolbar .btn-ind');
    const overlayBtns = [...document.querySelectorAll('.ind-preview-stage button')]
      .map(b => b.textContent.trim()).filter(t => t.length);
    const viewText = svg ? [...svg.querySelectorAll('text')].map(t => t.textContent).find(t => t && t.includes('View:')) : '(no svg)';
    return {
      cycleBtn: cycleBtn ? cycleBtn.textContent.trim() : '(no cycle btn)',
      overlayBtns,
      viewText,
      svgSize: svg ? `${svg.children.length} children` : 'none',
    };
  });
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });

  const browser = await puppeteer.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--no-sandbox', '--window-size=1440,900'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL, { waitUntil: 'networkidle2', timeout: 30000 });
    await page.waitForSelector('.ind-preview-stage svg', { timeout: 15000 });

    const results = [];

    // ===== 场景 A：纯循环 4 次（应回到初始视图） =====
    const cycleBtn = await page.$('.ind-preview-toolbar .btn-ind');
    if (!cycleBtn) { throw new Error('cycle button not found'); }

    let snap = await snapshot(page);
    results.push(['A0 init', snap]);
    assert(snap.cycleBtn !== '(no cycle btn)', `cycle button missing: ${snap.cycleBtn}`);
    assert(snap.viewText !== '(no svg)' && snap.viewText, `no View: text in SVG: ${snap.viewText}`);

    const viewsA = [snap.viewText];
    for (let i = 1; i <= 4; i++) {
      await page.click('.ind-preview-toolbar .btn-ind');
      await waitViewChanged(page, viewsA[viewsA.length - 1]);
      snap = await snapshot(page);
      results.push([`A${i} after cycle click`, snap]);
      viewsA.push(snap.viewText);
    }
    // 4 次循环应闭环回到初始视图
    assert(snap.viewText === viewsA[0], `4-cycle should return to '${viewsA[0]}', got '${snap.viewText}'`);

    // ===== 场景 B：内部菜单选 top → 点循环按钮 =====
    // 打开内部视图菜单（稳定 testid），选不到直接失败而不是静默跳过
    await page.click('[data-testid="view-menu-toggle"]');
    await page.waitForSelector('[data-view-mode="top"]', { timeout: 5000 });
    await page.click('[data-view-mode="top"]');
    await waitViewText(page, 'View: TOP');

    snap = await snapshot(page);
    results.push(['B1 after menu select TOP', snap]);
    assert(snap.viewText === 'View: TOP', `menu select TOP failed: '${snap.viewText}'`);

    await page.click('.ind-preview-toolbar .btn-ind');
    await waitViewText(page, 'View: FRONT');
    results.push(['B2 after cycle click (menu-top active)', await snapshot(page)]);

    await page.click('.ind-preview-toolbar .btn-ind');
    await waitViewText(page, 'View: SIDE');
    results.push(['B3 after 2nd cycle click', await snapshot(page)]);

    await page.screenshot({ path: `${SHOTS}/b3-final.png`, fullPage: false });

    console.log('\n===== RESULTS =====');
    for (const [tag, s] of results) {
      console.log(`[${tag}]`);
      console.log(`  cycleBtn : ${s.cycleBtn}`);
      console.log(`  overlay  : ${JSON.stringify(s.overlayBtns)}`);
      console.log(`  viewText : ${s.viewText}`);
      console.log(`  svg      : ${s.svgSize}`);
    }

    if (failures > 0) {
      console.error(`\n${failures} assertion(s) failed`);
      process.exitCode = 1;
    } else {
      console.log('\nALL ASSERTIONS PASSED');
    }
  } catch (err) {
    console.error('FATAL:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
