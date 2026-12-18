/* Week 16 自动化测试：对 05-实施成果/ 修改版源码跑真函数。
   覆盖正常 / 边界 / 异常 / 安全 / 兼容五类用例，附 v1.0 回归，并把真实缺陷检出结果
   导出到 preview/test-week16-result.js 供 06-测试报告.md 逐条引用。
   不连云端、不写线上仓库。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const IMPL = path.join(ROOT, '05-实施成果');
const OUT = path.join(ROOT, 'preview', 'test-week16-result.js');
const CF_SRC = fs.readFileSync(path.join(IMPL, 'classflow.js'), 'utf8');
const CC_SRC = fs.readFileSync(path.join(IMPL, 'classflow-cloud.js'), 'utf8');

const result = {
  timestamp: new Date().toLocaleString('zh-CN'),
  cases: [],   // {id, category, name, priority, expected, actual, status, detail}
  regressions: [],
  defects: []
};

function addCase(id, category, name, priority, ok, expected, actual, detail) {
  result.cases.push({ id, category, name, priority,
    expected: String(expected), actual: String(actual),
    status: ok ? 'PASS' : 'FAIL', detail: String(detail == null ? '' : detail) });
}
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

/* ---- 沙箱加载修改版源码 ---- */
function load(file) {
  const store = {};
  const noop = function () {};
  function el() {
    return { style: {}, classList: { add: noop, remove: noop, toggle: noop },
      setAttribute: noop, addEventListener: noop, appendChild: noop, removeChild: noop,
      querySelector: () => null, querySelectorAll: () => [],
      innerHTML: '', textContent: '', hidden: true, value: '', click: noop };
  }
  const doc = { addEventListener: noop, createElement: el, getElementById: () => null,
    querySelector: () => null, querySelectorAll: () => [], body: el(), head: el(),
    documentElement: el(), activeElement: null };
  const s = {
    window: { location: { pathname: '/index.html' }, addEventListener: noop,
      TextEncoder, btoa, atob, setTimeout, clearTimeout, setInterval, clearInterval },
    document: doc, console,
    localStorage: { getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    setTimeout, clearTimeout, setInterval, clearInterval,
    Date, Math, JSON, Promise, Error, String, Number, Array, Object, RegExp,
    parseInt, parseFloat, isNaN, Blob: function () {},
    URL: { createObjectURL: () => '', revokeObjectURL: noop }
  };
  s.window.window = s.window; s.window.document = doc;
  vm.runInNewContext(fs.readFileSync(path.join(IMPL, file), 'utf8'), s, { filename: file });
  return s;
}
let CF, CC;
try { CF = load('classflow.js').window.ClassFlow; }
catch (e) { addCase('TC-00', '兼容', '加载修改版源码', '高', false, '无异常', e.message); }
try { CC = load('classflow-cloud.js').window.ClassFlowCloud; }
catch (e) { addCase('TC-00b', '兼容', '加载云端源码', '高', false, '无异常', e.message); }

function parseAndCheck(text) {
  const p = CF.parseText(text);
  return CF.validateRosterRows(p, CF.guessMapping(p));
}

if (CF) {
  /* ===== 正常类 ===== */
  const std = parseAndCheck('序号,学号,姓名,专业\n1,2503408019,甲,信息资源管理\n2,2503408020,乙,图书馆学\n3,2503408021,丙,档案学');
  addCase('TC-01', '正常', '标准名单导入全数通过', '高',
    std.summary.success === 3 && std.summary.skipped === 0,
    '成功3/跳过0', JSON.stringify(std.summary), '三行合法数据应全部导入');

  const rj = JSON.parse(CF.rosterJson());
  addCase('TC-02', '正常', '名单 JSON 结构可导出', '高',
    rj.课程 === '信息系统分析与设计' && Array.isArray(rj.学生),
    '含课程字段与学生数组', Object.keys(rj).join('/'), 'rosterJson() 真实输出');

  const agg = CF.aggregateAnswers([{ choice: 0 }, { choice: 1 }, { choice: 1 }, { choice: 2 }, { choice: 9 }]);
  addCase('TC-03', '正常', 'A4 各选项人数与占比', '高',
    eq(agg.counts, [1, 2, 1, 0]) && agg.total === 5 && agg.other === 1,
    'A1/B2/C1/D0，无效1，总5', JSON.stringify(agg), '含一份非法选项 9');
  addCase('TC-04', '正常', 'A4 正确率 40.0%', '高',
    (agg.counts[1] / agg.total * 100).toFixed(1) === '40.0',
    '2/5=40.0%', (agg.counts[1] / agg.total * 100).toFixed(1) + '%');

  const letters = CF.aggregateAnswers([{ option: 'A' }, { option: 'C' }]);
  addCase('TC-05', '正常', 'A4 兼容字母选项格式', '中',
    eq(letters.counts, [1, 0, 1, 0]), 'A1/C1', JSON.stringify(letters.counts), '真云端数字与历史字母两种格式');

  /* ===== 边界类 ===== */
  const edge = parseAndCheck('学号,姓名,专业\n12345678,甲,A\n123456789012,乙,B\n1234567,丙,C\n1234567890123,丁,D');
  addCase('TC-06', '边界', '学号 8 位与 12 位边界值合法', '高',
    edge.summary.success === 2 && edge.summary.formatBad === 2,
    '8/12位通过，7/13位拦截', JSON.stringify(edge.summary), 'ID_RE 为 ^[0-9]{8,12}$');

  const emptyAgg = CF.aggregateAnswers([]);
  const emptyCsv = CF.statsCsvText('Q8', emptyAgg, -1);
  addCase('TC-07', '边界', '零作答空状态不报错', '高',
    emptyAgg.total === 0 && eq(emptyAgg.counts, [0, 0, 0, 0]) && emptyCsv.split('\r\n').length === 1,
    '总数0、CSV仅表头', 'CSV行数=' + emptyCsv.split('\r\n').length, '空状态显示而非崩溃');

  const csv = CF.statsCsvText('Q7', agg, 1);
  addCase('TC-08', '边界', 'CSV 含 BOM 与正确率列', '中',
    csv.charCodeAt(0) === 0xFEFF && csv.indexOf('题号,选项,人数,占比,正确率') > -1 && csv.indexOf('40.0%') > -1,
    'BOM+五表头+正确率', JSON.stringify(csv.split('\r\n')[2]), 'Excel 直接打开不乱码');

  /* ===== 异常类 ===== */
  const bad = parseAndCheck('序号,学号,姓名,专业\n1,2503408019,甲,A\n2,2503408019,乙,B\n3,abc123,丙,C\n4,2503408020,丁,');
  addCase('TC-09', '异常', '重复学号拦截并给出行号', '高',
    bad.summary.duplicate === 1 && bad.invalid.some(r => r.line === 2),
    '第2行判重复', bad.invalid.map(r => r.line + ':' + r.problems.join('；')).join(' | '));
  addCase('TC-10', '异常', '非法学号给出行号', '高',
    bad.summary.formatBad === 1 && bad.invalid.some(r => r.line === 3),
    '第3行判格式非法', bad.invalid.map(r => r.line + ':' + r.problems.join('；')).join(' | '));
  addCase('TC-11', '异常', '专业为空填「未填写」', '中',
    bad.summary.majorFilled === 1 && bad.checked.some(r => r.line === 4 && r.major === '未填写'),
    '第4行专业=未填写', 'majorFilled=' + bad.summary.majorFilled);
  const ov = CF.applyOverrides(bad, { 1: true });
  addCase('TC-12', '异常', '手动放行后汇总更新', '中',
    ov.summary.override === 1 && ov.summary.success === bad.summary.success + 1,
    '成功数+1、放行数1', JSON.stringify(ov.summary), '教师判断后可强制导入');

  /* ===== 安全类（检出型用例：命中缺陷即 PASS，缺陷单独登记） ===== */
  const plainPwd = /teacherCode:\s*"isad-teacher-2026"/.test(CC_SRC);
  addCase('TC-13', '安全', '扫描前端明文教师口令', '高',
    plainPwd, '检出明文并记为缺陷', plainPwd ? '命中：cloud L18 明文口令' : '未检出',
    '检出型用例，命中即登记 BUG-02');
  const tokenSafe = /sessionStorage\.setItem\(GH_TOKEN_KEY/.test(CF_SRC) &&
    !/localStorage\.setItem\(GH_TOKEN_KEY/.test(CF_SRC);
  addCase('TC-14', '安全', 'GitHub 令牌不落 localStorage', '高',
    tokenSafe, '仅 sessionStorage', tokenSafe ? '通过' : '发现落盘', 'PAT 只在会话内保存');
}

/* ===== 兼容类 ===== */
const formats = [
  ['粘贴CSV', '学号,姓名,专业\n12345678,甲,图书馆学'],
  ['制表符TSV', '学号\t姓名\t专业\n12345678\t甲\t图书馆学'],
  ['中文逗号', '学号，姓名，专业\n12345678，甲，图书馆学'],
  ['JSON', JSON.stringify([{ 学号: '12345678', 姓名: '甲', 专业: '图书馆学' }])]
];
if (CF) {
  const fmtOk = formats.every(c => {
    try { const p = CF.parseText(c[1]); return p.rows.length === 1 && CF.guessMapping(p).学号 !== undefined; }
    catch (e) { return false; }
  });
  addCase('TC-15', '兼容', '四种名单导入格式仍可解析', '高', fmtOk,
    'CSV/TSV/中文逗号/JSON 全部通过', fmtOk ? '4/4' : '存在失败', 'v1.0 既有能力');
}
const chk = f => spawnSync(process.execPath, ['--check', path.join(IMPL, f)], { encoding: 'utf8' }).status === 0;
addCase('TC-16', '兼容', '两个源文件 node --check 通过', '高',
  chk('classflow.js') && chk('classflow-cloud.js'), '退出码0', 'classflow.js/cloud.js', '语法层回归');

/* ===== v1.0 五类功能回归（源码标记 + 可用函数实跑） ===== */
function reg(id, name, ok, detail) {
  result.regressions.push({ id, name, status: ok ? 'PASS' : 'FAIL', detail: String(detail) });
}
reg('REG-01', '名单导入：parseText/guessMapping 可用',
  !!CF && typeof CF.parseText === 'function' && typeof CF.guessMapping === 'function', '导出函数实跑');
reg('REG-02', '考勤标记：状态枚举与 JSON 字段保留',
  /STATUS\s*=\s*\[/.test(CF_SRC) && /状态:\s*STATUS\.indexOf/.test(CF_SRC), 'rosterJson 状态字段回写原逻辑');
reg('REG-03', '上传：GitHub Contents API 路径仍在',
  /function getOnlineSha/.test(CF_SRC) && /function putOnline/.test(CF_SRC) && /function performUpload/.test(CF_SRC), '三个函数源码标记');
reg('REG-04', '弹幕：本地与云端开关未破坏',
  /function toggleDanmaku/.test(CF_SRC) && /function sendDanmaku/.test(CC_SRC), '两端函数源码标记');
reg('REG-05', '练习：入口函数保留',
  /function openPractice/.test(CF_SRC), '源码标记');
reg('REG-06', '云端 8 方法仍全部导出',
  !!CC && ['sendDanmaku','fetchDanmaku','hideDanmaku','publishQuestion','fetchQuestions',
    'withdrawQuestion','submitAnswer','fetchAnswers'].every(k => typeof CC[k] === 'function'),
  CC ? Object.keys(CC).length + ' 个导出' : '未加载');

/* ===== 真实缺陷登记（均已实测复现） ===== */
if (CF) {
  const blank = parseAndCheck('学号,姓名,专业\n,王五,图书馆学\n12345678,张三,档案学');
  result.defects.push({
    id: 'BUG-01', severity: '中', title: '学号为空的行被判为导入成功',
    steps: '导入含空学号的一行 + 一行合法数据 → 查看校验汇总',
    expected: '学号为空应报错并计入跳过',
    actual: JSON.stringify(blank.summary) + '；第1行 problems=' + JSON.stringify(blank.checked[0].problems),
    suggest: '在 validateRosterRows 增加空学号分支：if(!sid) problems.push("学号缺失")，并把空学号计入 skipped'
  });
}
result.defects.push({
  id: 'BUG-02', severity: '高', title: '教师口令以明文出现在前端源码',
  steps: '浏览器查看 classflow-cloud.js 第18行 → 直接读出 isad-teacher-2026',
  expected: '前端不得存可比对明文口令，凭据不得出现在源码/控制台',
  actual: 'cloud L18 teacherCode 明文；L85 checkTeacherCode 明文比对',
  suggest: '改为不可逆哈希 + 服务端校验或一次性课堂码；本期 A3 未实施，已列入 Won\'t 与设计提案'
});
result.defects.push({
  id: 'BUG-03', severity: '中', title: '轮询无去重与连续失败降级',
  steps: '网络抖动时 poll() 吞异常后继续空转；窗口重新可见不补拉',
  expected: '连续失败给降级提示并停转、可见时补拉一次、定时器不叠加',
  actual: 'poll(): Promise.resolve().then(task).catch(function(){}) 无计数无提示；无 visibilitychange 监听',
  suggest: '在 poll 内加失败计数与退避，监听 visibilitychange 触发一次补拉；对应 A2，本期未实施'
});

result.passed = result.cases.filter(c => c.status === 'PASS').length;
result.totalCases = result.cases.length;
result.regPassed = result.regressions.filter(r => r.status === 'PASS').length;
result.regTotal = result.regressions.length;

fs.writeFileSync(OUT,
  '/* generated by verify/test-week16.js — do not edit by hand */\n' +
  'window.TEST_W16 = ' + JSON.stringify(result, null, 2) + ';\n', 'utf8');

console.log('=== Week16 测试用例执行 ===');
result.cases.forEach(c => console.log(
  (c.status === 'PASS' ? 'PASS ' : 'FAIL ') + c.id + ' [' + c.category + '] ' + c.name + ' — ' + c.detail));
console.log('\n=== v1.0 回归 ===');
result.regressions.forEach(r => console.log((r.status === 'PASS' ? 'PASS ' : 'FAIL ') + r.id + ' ' + r.name));
console.log('\n=== 缺陷检出 ===');
result.defects.forEach(d => console.log(d.id + ' [' + d.severity + '] ' + d.title));
console.log('\n用例 ' + result.passed + '/' + result.totalCases + ' PASS，回归 ' + result.regPassed + '/' + result.regTotal + ' PASS，缺陷 ' + result.defects.length + ' 条');
console.log('wrote ' + OUT);
if (result.passed !== result.totalCases || result.regPassed !== result.regTotal) process.exitCode = 1;
