const puppeteer = require('puppeteer-core');

const URL = process.env.URL || 'http://localhost:3001/industrial/975dc098-9e3c-4e19-a870-72e4a4082097';
const SHOTS = 'e2e/shots';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function snapshot(page, tag) {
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
  const browser = await puppeteer.launch({
    headless: 'new', executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--no-sandbox', '--window-size=1440,900'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 30000 });
  await page.waitForSelector('.ind-preview-stage svg', { timeout: 15000 });
  await sleep(800);

  const results = [];

  // ===== 场景 A：纯循环 4 次 =====
  const cycleBtn = await page.$('.ind-preview-toolbar .btn-ind');
  if (!cycleBtn) { console.log('FATAL: cycle button not found'); await browser.close(); process.exit(1); }

  results.push(['A0 init', await snapshot(page, 'a0')]);
  for (let i = 1; i <= 4; i++) {
    await page.click('.ind-preview-toolbar .btn-ind');
    await sleep(600);
    results.push([`A${i} after cycle click`, await snapshot(page, `a${i}`)]);
  }

  // ===== 场景 B：内部菜单选 top → 点循环按钮 =====
  // 打开内部视图菜单（overlay 中带 ▾ 的按钮）
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.ind-preview-stage button')]
      .find(b => b.textContent.includes('▾'));
    if (btn) btn.click();
  });
  await sleep(400);
  await page.evaluate(() => {
    const item = [...document.querySelectorAll('.ind-preview-stage div')]
      .find(d => d.textContent.trim() === '俯视图' && d.style.cursor === 'pointer');
    if (item) item.click();
  });
  await sleep(600);
  results.push(['B1 after menu select TOP', await snapshot(page, 'b1')]);

  await page.click('.ind-preview-toolbar .btn-ind');
  await sleep(600);
  results.push(['B2 after cycle click (menu-top active)', await snapshot(page, 'b2')]);

  await page.click('.ind-preview-toolbar .btn-ind');
  await sleep(600);
  results.push(['B3 after 2nd cycle click', await snapshot(page, 'b3')]);

  await page.screenshot({ path: `${SHOTS}/b3-final.png`, fullPage: false });

  console.log('\n===== RESULTS =====');
  for (const [tag, snap] of results) {
    console.log(`[${tag}]`);
    console.log(`  cycleBtn : ${snap.cycleBtn}`);
    console.log(`  overlay  : ${JSON.stringify(snap.overlayBtns)}`);
    console.log(`  viewText : ${snap.viewText}`);
    console.log(`  svg      : ${snap.svgSize}`);
  }

  await browser.close();
})();
