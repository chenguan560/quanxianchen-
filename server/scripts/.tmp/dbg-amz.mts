import * as cheerio from 'cheerio';
const res = await fetch('https://www.amazon.com/s?k=dupont+wire&ref=nb_sb_noss', {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
    'Accept-Encoding': 'gzip, deflate, br',
    'DNT': '1',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
  },
});
const html = await res.text();
const $ = cheerio.load(html);
const el = $('[data-component-type="s-search-result"]').first();
// 所有包含 stars 的元素
el.find('[aria-label*="stars"]').each((_, e) => {
  const t = $(e).prop('tagName');
  console.log('stars el:', t, '|', $(e).attr('aria-label'), '| parent:', $(e).parent().prop('tagName'), $(e).parent().attr('class')?.slice(0,60));
});
// 找评价数: aria-label 含 ratings 或数字+"," 的文本
el.find('[aria-label*="rating"]').each((_, e) => {
  console.log('rating el:', $(e).prop('tagName'), '|', $(e).attr('aria-label'));
});
// 标题外层包裹
const h2 = el.find('h2').first();
console.log('h2 parent:', h2.parent().prop('tagName'), h2.parent().attr('class')?.slice(0,80));
console.log('h2 parent html head:', h2.parent().html()?.slice(0, 300));
// 找第一个 dp 链接
const dpLink = el.find('a[href*="/dp/"]').first();
console.log('first dp href:', dpLink.attr('href'));
console.log('dpLink class:', dpLink.attr('class')?.slice(0,80));
