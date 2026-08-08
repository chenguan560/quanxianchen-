// 详细 API 功能测试：认证/项目/版本/导出/仿真/设置/零件
const BASE = 'http://localhost:3101';
let TOKEN = process.argv[2] || '';
const EXPECT_USER = process.argv[3] || 'qa-detail';

const results = [];
function t(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ' | ' + detail : ''}`);
}
const api = async (method, path, body, token) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 200) }; }
  return { status: res.status, json };
};

(async () => {
  // 0. 未登录防护
  const noAuth = await api('GET', '/api/projects/975dc098-9e3c-4e19-a870-72e4a4082097');
  t('公开项目详情无需登录', noAuth.status === 200 && noAuth.json.success === true, `status=${noAuth.status}`);
  const noAuthCs = await api('GET', '/api/circuitsim/');
  t('仿真API未登录被拒', noAuthCs.json.success === false, noAuthCs.json.error || '');

  // 1. 认证
  const me = await api('GET', '/api/auth/me', null, TOKEN);
  t('GET /auth/me 有效token', me.json.success === true && me.json.user?.username === EXPECT_USER, me.json.user?.username || '');
  const bad = await api('GET', '/api/auth/me', null, 'invalid-token-xyz');
  t('GET /auth/me 无效token被拒', bad.status === 401 || bad.json.success === false, `status=${bad.status}`);

  // 2. 项目列表
  const list = await api('GET', '/api/projects');
  t('GET /api/projects 列表', list.json.success === true && Array.isArray(list.json.projects), `count=${list.json.projects?.length}`);
  const listItem = list.json.projects?.[0];
  if (listItem) {
    const need = ['id', 'title', 'prompt', 'createdAt', 'versionCount', 'currentVersionLabel'];
    const missing = need.filter(k => !(k in listItem));
    t('列表项字段完整性', missing.length === 0, missing.length ? '缺:' + missing.join(',') : '完整');
    t('列表项mechPreview存在', !!listItem.mechPreview);
    const mcp = listItem.mechPreview;
    if (mcp) t('mechPreview组件含位置', Array.isArray(mcp.components) && mcp.components.every(c => c.position && typeof c.position.x === 'number'), `组件数=${mcp.components.length}`);
  }

  // 3. 项目详情（每个项目遍历）
  for (const p of list.json.projects) {
    const d = await api('GET', '/api/projects/' + p.id);
    const proj = d.json.project;
    if (!proj) { t(`详情 ${p.id.slice(0,8)}`, false, d.json.error || '无project'); continue; }
    const checks = [
      ['info.summary', typeof proj.info?.summary === 'string' && proj.info.summary.length > 0],
      ['bom.items', Array.isArray(proj.bom?.items)],
      ['wiring.components', Array.isArray(proj.wiring?.components)],
      ['mech.components', Array.isArray(proj.mech?.components)],
      ['instructions.steps', Array.isArray(proj.instructions?.steps)],
      ['versions', Array.isArray(proj.versions) && proj.versions.length > 0],
      ['currentVersionIndex', typeof proj.currentVersionIndex === 'number'],
    ];
    const bad2 = checks.filter(([, ok]) => !ok).map(([k]) => k);
    const bomItems = proj.bom?.items || [];
    const bomBad = bomItems.filter(i => !i.id || !i.name || typeof i.quantity !== 'number' || !i.category);
    const wiringBad = (proj.wiring?.components || []).filter(c => !c.id || !c.name || !Array.isArray(c.pins));
    const versionLabels = (proj.versions || []).map(v => v.versionLabel);
    const cur = proj.versions?.[proj.currentVersionIndex];
    t(`详情 ${p.title.slice(0,20)}`, bad2.length === 0 && bomBad.length === 0 && wiringBad.length === 0, bad2.length ? '缺:' + bad2.join(',') : `bom=${bomItems.length} 版本=${versionLabels.join('/')} cur=${cur?.versionLabel}`);
  }

  // 4. 版本接口
  const pid = list.json.projects[0].id;
  const verList = await api('GET', `/api/projects/${pid}/versions`);
  t('GET /versions', verList.json.success === true, `count=${verList.json.versions?.length}`);
  const versions = verList.json.versions || [];
  if (versions.length > 1) {
    const [a, b] = versions;
    const diff = await api('GET', `/api/projects/${pid}/versions/diff?from=${a.versionId}&to=${b.versionId}`);
    t('GET /versions/diff', diff.json.success === true && diff.json.diff, Object.keys(diff.json.diff || {}).join(','));
  } else {
    t('GET /versions/diff (跳过,仅1版本)', true, '');
  }

  // 5. 导出
  for (const fmt of ['json', 'markdown', 'html']) {
    const ex = await api('GET', `/api/projects/${pid}/export?format=${fmt}`, null, TOKEN);
    const ok = ex.status === 200;
    t(`导出 ${fmt}`, ok, `status=${ex.status} bytes=${(ex.json.raw || ex.json).length || '?'}`);
  }

  // 6. 仿真
  const cs = await api('GET', '/api/circuitsim/', null, TOKEN);
  t('GET /circuitsim/ 列表', cs.json.success === true && Array.isArray(cs.json.projects), `count=${cs.json.projects?.length}`);
  if (cs.json.projects?.length) {
    const cid = cs.json.projects[0].id;
    const cd = await api('GET', `/api/circuitsim/${cid}`, null, TOKEN);
    t('GET /circuitsim/projects/:id', cd.json.success === true, cd.json.error || '');
  }

  // 7. 设置
  const st = await api('GET', '/api/settings', null, TOKEN);
  t('GET /settings', st.json.success === true, st.json.error || '');
  const put = await api('PUT', '/api/settings', { theme: 'dark', showPanelBorders: false }, TOKEN);
  t('PUT /settings', put.json.success === true, put.json.error || '');

  // 8. 零件
  const parts = await api('GET', '/api/parts/search?q=ESP32', null, TOKEN);
  t('GET /api/parts/search 搜索', parts.json.success === true, parts.json.error || '');

  const fails = results.filter(r => !r.ok);
  console.log(`\n==== 汇总: ${results.length - fails.length}/${results.length} 通过, ${fails.length} 失败 ====`);
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('脚本异常:', e); process.exit(2); });
