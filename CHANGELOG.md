# CHANGELOG

> 项目：ClassFlow 系统优化与完善（A1 名单健壮性 + A4 答题统计增强）
> 记录范围：Week 14–15。按阶段五任务 C 的要求写清楚改动文件、原因、验证命令与结果。

---

## [Week 15] — 2026-12-13

### 改动文件

| 文件 | 改动 |
| --- | --- |
| `docs/04-详细设计.md` | 新增。ER 图、两张 DDL、入仓规范、列级权限、校验流程、线框 + 状态图、两张时序图、威胁模型与公平机制 |
| `05-实施成果/classflow.js` | 修改版原件。接入 A1 校验链与 A4 统计增强，1143 → 1321 行 |
| `05-实施成果/classflow-cloud.js` | 修改版原件。`fetchQuestions()` 补查 `answer_index`，208 → 209 行 |
| `05-实施成果/mock-cloud.js` | 新增。本地内存版云端接口，只用于离线演示 |
| `05-实施成果/demo.html` | 新增。加载修改版源码的现场演示页，带 5 个自动演示入口 |
| `05-实施成果/IMPLEMENTATION-NOTES.md` | 新增。逐处改动位置、跑法、证据、边界 |
| `05-实施成果/evidence/*.png` | 新增。4 张实测截图 |
| `verify/make-implementation.js` | 新增。从原件生成修改版，替换点命中次数必须等于 1 |
| `verify/verify-w15.js` | 新增。17 项 Node 实测 |
| `preview/index.html` / `app.js` | 增加 D4、W15 验证、实施演示三个标签页 |
| `CHANGELOG.md` | 本文件 |

### 改动原因

- A1：原件 `confirmImport()` 对重复学号只是 `if(sid && seen[sid]) return;` 静默跳过，格式和空专业完全不查。老师没法在导入前发现问题，考勤和统计的分母就不可信。对应痛点 P1 / FR-01~06。
- A4：原件 `showStats()` 只按 `choice` 累加人数和百分比，不算正确率、不导出、没作答时也没有空状态。对应痛点 P4 / FR-08~11。
- 补查 `answer_index`：原件 `fetchQuestions()` 的 `.select()` 不含这一列，教师端即使想算正确率也拿不到正确答案。这是实现时发现的真实缺口，不是需求里另加的功能。
- 做成本地 mock 演示：考试期间禁止对线上云端生产数据写删，必须有能当堂跑又不碰生产环境的验证方式。

### 验证命令与结果

本机 Windows / Git Bash，Node v22.23.4，Edge headless。

```bash
$ cd isad-classflow
$ node verify/make-implementation.js
wrote 05-实施成果/classflow.js (1322 lines)
wrote 05-实施成果/classflow-cloud.js (210 lines)

> 上表行数按编辑器统计（1321 / 209）；脚本输出按 `split("\n")` 计，末尾空行多算 1（1322 / 210），两者指同一文件。

$ node --check 05-实施成果/classflow.js          # 退出码 0
$ node --check 05-实施成果/classflow-cloud.js    # 退出码 0

$ node verify/verify-w15.js
PASS  node --check 05-实施成果/classflow.js
PASS  node --check 05-实施成果/classflow-cloud.js
PASS  A1 汇总 成功3/跳过2（重复1、格式非法1）  {"total":5,"success":3,"skipped":2,"duplicate":1,"formatBad":1,"majorFilled":1}
PASS  A1 行号提示：重复在第2行、非法在第3行     2:学号重复 | 3:学号格式非法（需 8–12 位数字）
PASS  A1 专业缺省填「未填写」                  majorFilled=1
PASS  A1 手动放行后 成功4/跳过1                {"success":4,"skipped":1,"override":1}
PASS  A1 正常数据不误判                        {"total":2,"success":2,"skipped":0}
PASS  A4 数字 choice 聚合 A1/B2/C1 + 无效1      {"counts":[1,2,1,0],"total":5,"other":1}
PASS  A4 正确率 = 2/5 = 40.0%                  0.4
PASS  A4 CSV 含 BOM + 五列 + 正确率             "Q7,B,2,40.0%,40.0%"
PASS  A4 空状态不报错、CSV 只有表头
PASS  A4 兼容字母选项                           [1,0,1,0]
PASS  回归：四种导入格式仍可解析                 粘贴CSV/制表符/中文逗号/JSON
PASS  回归：选课名单.json 结构不变               课程/更新时间/学生
PASS  云端 8 方法仍全部导出                      8/8
PASS  fetchQuestions 补选 answer_index
PASS  云端其余查询条件未改动
17/17 checks passed

$ msedge --headless --screenshot ... demo.html?auto=a1|override|a4|empty
4 个状态均渲染正常，截图见 05-实施成果/evidence/
```

浏览器实测时发现并修掉两个问题：

1. 演示样例把「序号」列当成「学号」，导致整表被判格式非法——改为按表头名映射列。
2. `showStats()` 在教师端没打开过题目列表时拿不到 `answer_index`，正确率显示"未记录"——改为 `fetchAnswers` 和 `fetchQuestions` 并行取数，缺缓存时从云端题目回填。

### 过程化课堂数据入仓

 Week 15 落地的是规范和脱敏函数，归档脚本留到后续。写清楚五要素，方便 Week 16 接着做：

- **路径**：`data/classes/<room>/`，课堂号用真字段 `room`（默认 `ISAD`），不是 classId。
- **格式**：`manifest.json` / `roster.json` / `danmaku.json` / `questions.json` 用 JSON；`attendance.csv` / `answers.csv` / `stats.csv` 用 UTF-8 CSV。
- **字段口径**：答卷 `choice` 数字转 ABCD 再导出；`display_name` 归档脱敏；学号只留后 4 位（`maskId()` 已实现）；完整学号不进仓库。
- **提交频率**：每节课结束归档一次，一次 commit 对应一节课，格式 `data(classflow): 归档课堂 <room> 的过程数据`。
- **冲突处理**：先取现有 sha 再更新；`manifest.json` 的 `revision` 自增；冲突时以较新 `ts` 为准。

### 版本管理

按用户要求保持工作稿，未推 GitHub、未提交课程仓库 Issue。本地 git 已初始化并完成语义化 commit，记录可用 `git log --oneline` 查看。正式提交时的 Issue 标题格式 `[期末上机] <学号>-<姓名>`，正文须含完整仓库 https 链接、D8 路径、现场演示情况；**现场演示验证通过后再提交**。

---

## [Week 14] — 2026-12-11

### 改动文件

`docs/01-规划与可行性.md`、`docs/02-需求分析.md`、`docs/03-总体设计.md`、`preview/*`、`verify/build.js`、`verify/verify.js`。

### 改动原因

按考试第一部分要求完成阶段一至三：现状评估与可行性、需求分析、总体设计。选题 A1 + A4，覆盖方向 1 与方向 2；三份文档的证据都对照教师发放的真源码行号核对过。

### 验证命令与结果

```bash
$ node verify/build.js
01-规划与可行性.md: 94 lines, 0 mermaid diagram(s)
02-需求分析.md: 155 lines, 1 mermaid diagram(s)
03-总体设计.md: 182 lines, 2 mermaid diagram(s)

$ node verify/verify.js
6/6 checks passed
```

无头浏览器逐页截图确认 D1/D2/D3/验证记录/演示五个标签页正常，Mermaid 图真实渲染。
