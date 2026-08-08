// ============================================================
// API 补测 #2 — 写接口生命周期(临时项目) + 导出内容有效性 + 校验失败路径
// 零 AI 成本：不触发任何生成/聊天/爬虫调用
// 用法: node e2e/api-detail-test-2.cjs <BASE_URL> <TOKEN>
// ============================================================
const fs = require('fs');
const jwt = require('jsonwebtoken');
const path = require('path');
const crypto = require('crypto');

const BASE_URL = process.argv[2] || 'http://localhost:3101';
// 生成测试 token（与 server 开发回退密钥一致；生产环境需换成真实登录 token）
const TOKEN = (() => {
  const jwt = require('jsonwebtoken');
  return jwt.sign(
    { userId: 'e2e-test-user', email: 'e2e@test.local' },
    'hardwareforge-dev-secret-do-not-use-in-production',
    { expiresIn: '1h' }
  );
})();
const DATA_DIR = path.join(__dirname, '..', 'server', 'data');

const results = [];
function t(name, ok, info) {
  results.push({ name, ok, info });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${info ? ' - ' + info : ''}`);
}

async function api(method, p, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(BASE_URL + p, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' || body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, headers: res.headers, text, json };
}

async function main() {
  // ---------- 准备：找一个现有项目作为拷贝源 ----------
  const list = await api('GET', '/api/projects');
  if (!list.json || !list.json.success || !list.json.projects || !list.json.projects.length) {
    console.log('SKIP | 无现有项目，跳过全部');
    return;
  }
  const realId = list.json.projects[0].id;
  const srcFile = path.join(DATA_DIR, realId + '.json');
  const srcProject = JSON.parse(fs.readFileSync(srcFile, 'utf-8'));
  console.log('[i] 源项目: ' + realId + ' (' + srcProject.title + ')');

  // ========== 组 A：临时项目生命周期 ==========
  console.log('\n==== 组 A：临时项目生命周期（写接口，零污染） ====');
  const tmpId = crypto.randomUUID();
  const tmpProject = JSON.parse(JSON.stringify(srcProject));
  tmpProject.id = tmpId;
  tmpProject.title = '[E2E临时] ' + srcProject.title;
  fs.writeFileSync(path.join(DATA_DIR, tmpId + '.json'), JSON.stringify(tmpProject, null, 2), 'utf-8');
  console.log('[i] 已创建临时项目文件: ' + tmpId + '.json');

  try {
    // A1 详情可读
    const d1 = await api('GET', '/api/projects/' + tmpId);
    t('A1 GET 临时项目详情', d1.status === 200 && d1.json && d1.json.success === true && d1.json.project && d1.json.project.id === tmpId, d1.json && d1.json.error ? d1.json.error : '');

    // A2 创建新版本（纯本地）
    const v0Id = (tmpProject.versions[tmpProject.currentVersionIndex] || tmpProject.versions[0]).versionId;
    const cv = await api('POST', '/api/projects/' + tmpId + '/versions', { description: 'e2e 补测版本', label: 'e2e-v2' }, TOKEN);
    const vCount1 = cv.json && cv.json.project ? cv.json.project.versions.length : 0;
    t('A2 POST versions 创建版本', cv.status === 200 && cv.json && cv.json.success === true && vCount1 === tmpProject.versions.length + 1, '版本数 ' + tmpProject.versions.length + ' -> ' + vCount1);
    const vNew = cv.json ? cv.json.version : null;

    // A3 版本列表
    const vl = await api('GET', '/api/projects/' + tmpId + '/versions');
    const currentCount = vl.json && vl.json.versions ? vl.json.versions.filter(function (v) { return v.isCurrent; }).length : -1;
    t('A3 GET versions 列表', vl.status === 200 && vl.json && vl.json.versions && vl.json.versions.length === vCount1 && currentCount === 1, '共 ' + (vl.json && vl.json.versions ? vl.json.versions.length : '?') + ' 版, 当前 ' + currentCount);

    // A4 diff（新版本 vs 原始版本）
    const diff = await api('GET', '/api/projects/' + tmpId + '/versions/' + vNew.versionId + '/diff?compareTo=' + v0Id);
    t('A4 GET diff 双版本比较', diff.status === 200 && diff.json && diff.json.success === true && typeof diff.json.diff === 'object', 'diff 字段数: ' + Object.keys(diff.json ? diff.json.diff || {} : {}).length);

    // A5 切换到新版本
    const sw = await api('POST', '/api/projects/' + tmpId + '/versions/' + vNew.versionId + '/switch', {}, TOKEN);
    let isCurrentSw = false;
    if (sw.status === 200 && sw.json && sw.json.success) {
      const vl2 = await api('GET', '/api/projects/' + tmpId + '/versions');
      isCurrentSw = vl2.json && vl2.json.versions ? vl2.json.versions.some(function (v) { return v.versionId === vNew.versionId && v.isCurrent; }) : false;
    }
    t('A5 POST switch 切换版本', sw.status === 200 && sw.json && sw.json.success === true && isCurrentSw, isCurrentSw ? '已切换' : (sw.json && sw.json.error ? sw.json.error : ''));

    // A6 快照
    const snap = await api('POST', '/api/projects/' + tmpId + '/snapshot', { label: 'e2e-snapshot' }, TOKEN);
    const snapCount = snap.json && snap.json.project ? snap.json.project.versions.length : 0;
    t('A6 POST snapshot 快照', snap.status === 200 && snap.json && snap.json.success === true && snapCount === vCount1 + 1, '版本数 -> ' + snapCount);

    // A7 更新标题（写接口，不触发 AI）
    const newTitle = '[E2E临时] ' + srcProject.title + '-改';
    const up = await api('PATCH', '/api/projects/' + tmpId + '/title', { title: newTitle }, TOKEN);
    let titleOk = false;
    if (up.status === 200 && up.json && up.json.success) {
      const d2 = await api('GET', '/api/projects/' + tmpId);
      titleOk = d2.json && d2.json.project && d2.json.project.title === newTitle;
    }
    t('A7 PUT 更新标题持久化', up.status === 200 && up.json && up.json.success === true && titleOk, titleOk ? newTitle : (up.json && up.json.error ? up.json.error : ''));

    // A8/A9 备份 & autosave：server/routes 中无对应路由（已核对），跳过
    console.log('[i] 跳过备份/autosave 测试：项目中无对应路由');

    // A10 下载导出（写入真实文件并校验）
    const dl = await api('GET', '/api/projects/' + tmpId + '/export?format=json', null, TOKEN);
    let dlOk = false;
    let dlInfo = '';
    if (dl.status === 200) {
      const ct = dl.headers.get('content-type') || '';
      const cd = dl.headers.get('content-disposition') || '';
      dlInfo = 'ct=' + ct + ' cd=' + cd;
      if (/application\/json|text\/plain/.test(ct) && /attachment/i.test(cd)) {
        const body = dl.text;
        try {
          const parsed = JSON.parse(body);
          dlOk = parsed && (parsed.id === tmpId || parsed.success === true) && body.length > 100;
        } catch (e) { dlInfo += ' 解析失败'; }
      }
    }
    t('A10 GET export 下载 JSON', dl.status === 200 && dlOk, dlInfo);
  } finally {
    // 清理临时项目
    try {
      const del = await api('DELETE', '/api/projects/' + tmpId, {}, TOKEN);
      const fileGone = !fs.existsSync(path.join(DATA_DIR, tmpId + '.json'));
      console.log('[i] 临时项目清理: DELETE ' + (del.json && del.json.success ? 'ok' : 'fail/' + del.status) + ', 文件已删=' + fileGone);
      fs.rmSync(path.join(DATA_DIR, tmpId + '.json'), { force: true });
    } catch (e) {
      console.log('[i] 清理异常(忽略): ' + e.message);
      fs.rmSync(path.join(DATA_DIR, tmpId + '.json'), { force: true });
    }
  }

  // ========== 组 B：校验失败路径（不需要 token） ==========
  console.log('\n==== 组 B：校验失败路径 ====');
  // B1 不存在项目详情
  const noid = '00000000-0000-0000-0000-000000000000';
  const b1 = await api('GET', '/api/projects/' + noid);
  t('B1 GET 不存在项目 -> 404', b1.status === 404, 'status=' + b1.status + ' ' + (b1.json && b1.json.error ? b1.json.error : '').slice(0, 60));
  // B2 非法 UUID
  const b2 = await api('GET', '/api/projects/not-a-uuid');
  t('B2 GET 非法ID -> 400/404', b2.status === 400 || b2.status === 404, 'status=' + b2.status);
  // B3 不存在的版本
  const b3 = await api('GET', '/api/projects/' + realId + '/versions/' + noid + '/diff');
  t('B3 不存在版本 diff -> 404', b3.status === 404, 'status=' + b3.status);
  // B4 非法 body（更新 title 传数字）
  const b4 = await api('PATCH', '/api/projects/' + realId + '/title', { title: 12345 }, TOKEN);
  t('B4 PUT 非法类型 -> 400', b4.status === 400 || b4.status === 422, 'status=' + b4.status + ' ' + (b4.json && b4.json.error ? b4.json.error : '').slice(0, 60));

  // ========== 汇总 ==========
  const pass = results.filter(function (r) { return r.ok; }).length;
  console.log('\n==== 汇总: ' + pass + '/' + results.length + ' 通过 ====');
  results.forEach(function (r) {
    if (!r.ok) console.log('  FAIL: ' + r.name + (r.info ? ' | ' + r.info : ''));
  });
  process.exit(pass === results.length ? 0 : 1);
}

main().catch(function (e) {
  console.error('脚本异常: ' + (e && e.stack || e));
  process.exit(2);
});
