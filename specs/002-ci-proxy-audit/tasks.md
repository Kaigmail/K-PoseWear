# 任务：持续集成、预览回归、中转拦截与仓库扫描

**Input**: `specs/002-ci-proxy-audit/`

**Prerequisites**: plan.md、spec.md、research.md、data-model.md、contracts/、quickstart.md

**Tests**: 规格要求可自动验收，下列任务包含先写失败用例再改实现。

**Organization**: 按用户故事拆开。故事 1 可单独做完并本地验证。故事 2 让托管方真正跑起来。故事 3 把扫描挂进离线作业。故事 4 再启动预览。

## Format: `[ID] [P?] [Story] Description`

- **[P]**：可与同阶段其他标记了 [P] 的任务并行（不同文件、不依赖未完成任务）
- **[Story]**：`[US1]`、`[US2]`、`[US3]`、`[US4]`
- 描述里写清文件路径

## 阶段 1：准备

**目的**：确认实施范围仍是本专项，不把线上探测写进任务

- [x] T001 通读 `specs/002-ci-proxy-audit/spec.md`、`plan.md`、`research.md`、`data-model.md`、`contracts/` 与 `quickstart.md`，实施时不增加对线上内网或元数据的请求
- [x] T002 [P] 确认 `app/package-lock.json` 存在，且与 `data-model.md` 的 `CiJob.lockfile` 一致；若锁文件缺失则停止，不要改用仓库根的安装命令

---

## 阶段 2：基础

**目的**：测试能断言「没有出站」，套件划分能被预览入口复用。完成前不要改拒绝表。

- [x] T003 在 `app/tests/v16-proxy.mjs` 把模拟出站收成辅助函数，记录调用次数，且不打印请求头或正文
- [x] T004 在 `app/tests/run.mjs` 抽出全量文件名规则与离线名单的差集，供后续 `--preview` 使用，先不改变 `--offline` 的 18 个套件

**检查点**：现有 `node tests/v16-proxy.mjs` 与 `npm run test:offline` 的通过集合不变。

---

## 阶段 3：用户故事 1 - 自定义中转拒绝遗漏目标（优先级：P1）

**目标**：出站之前拒绝规格里的地址，公网 `http` 仍可用。

**独立验收**：`node tests/v16-proxy.mjs` 退出码为 0。拒绝类用例的出站次数为 0。

### 用户故事 1 的测试

- [x] T005 [P] [US1] 在 `app/tests/v16-proxy.mjs` 先增加会失败的用例：`172.16.0.1`、`172.31.255.255`、`0.0.0.0`、`100.64.0.1`、`metadata.google.internal`、带方括号与去掉方括号的 `::1` 和 `fc00::1`。同时锁定仍放行的公网 `http`、`172.15.1.1`。用例引用 `data-model.md` 的 `ProxyTarget.scheme`、`ProxyTarget.hostname`、`ProxyTarget.addressClass` 与 `ProxyTarget.custom`

### 用户故事 1 的实现

- [x] T006 [US1] 在 `app/functions/api/proxy.js` 于 `fetch` 之前按 `contracts/proxy-target.md` 拒绝。实现 `data-model.md` 的 `ProxyTarget.scheme`（官方仅标准 https，自定义公网仍许 http）、`ProxyTarget.hostname`（去末尾点与方括号）、`ProxyTarget.addressClass`（IPv6 字面量为 blocked）和 `ProxyTarget.custom`。不得放宽现有的 `10/8`、`127/8`、`192.168/16`、`169.254/16` 和 `localhost`
- [x] T007 [US1] 在 `app/functions/api/proxy.js` 增加可注入的解析结果。按 `data-model.md` 的 `ProxyTarget.resolvedAddresses`：任一地址会得到 `blocked` 则返回拒绝且不调用 `fetch`。解析器加载失败时保持现有出站，注释指向 `research.md` 的残留风险，不得把空结果写成已确认公网
- [x] T008 [US1] 在 `app/tests/v16-proxy.mjs` 增加重定向只出站一次，以及同一实例第 21 次接口调用被拒绝。引用 `data-model.md` 的 `RateLimit.windowMs`、`RateLimit.maxApi`、`RateLimit.maxImage`（不修改 40）和 `RateLimit.scope`（缓存失败仍按 0，不改为全拒绝）
- [x] T009 [US1] 在 `app/` 运行 `node tests/v16-proxy.mjs`，确认新用例与原有公网 `http`、官方端口、无来源用例一起通过

**检查点**：故事 1 可单独演示，无需托管方检查。

---

## 阶段 4：用户故事 2 - 自动检查真正运行（优先级：P2）

**目标**：推送或评审会在 `app/` 里跑离线回归。

**独立验收**：实施分支出现至少一条测试运行。此阶段可以还没有预览作业。

### 用户故事 2 的实现

- [x] T010 [US2] 新增 `.github/workflows/test.yml`。触发覆盖 `data-model.md` 的 `CiJob.trigger`（推送与评审）。步骤工作目录为 `CiJob.workingDirectory`（`app`）。`setup-node` 缓存路径为 `CiJob.lockfile`（`app/package-lock.json`）。本任务只跑 `npm run test:offline`
- [x] T011 [P] [US2] 新增 `.github/workflows/patrol.yml`，工作目录为 `app`，命令与 `app/.github/workflows/patrol.yml` 的公开首页、预检、目录和样图检查一致，不新增目标
- [x] T012 [US2] 在 `.github/workflows/test.yml` 与 `.github/workflows/patrol.yml` 顶部注明 `app/.github/workflows/` 是上游快照、本仓库不会执行。不要删除 `app/.github/workflows/test.yml` 或 `app/.github/workflows/patrol.yml`
- [x] T013 [US2] 推送实施分支后查看该分支的运行列表，记录测试作业是否出现。日程巡逻未触发时只记「尚未进入默认分支」，不算 T010 失败。2026-12-14 在 `2b802fea50c5847872ab696c98578ecfc11e2e3d` 上，推送与评审请求的 Tests 均成功：`offline` 与 `preview` 都是 success。Daily Patrol 尚未进入默认分支，没有日程运行

**检查点**：离线回归由托管方执行。中转用例因此会在评审时跑到。

---

## 阶段 5：用户故事 3 - 扫描可再跑（优先级：P2）

**目标**：当前树用脚本复检，输出不含密钥原文。

**独立验收**：在 `app/` 运行扫描，当前树退出码为 0。夹具样本使它失败，且输出没有样本原文。

### 用户故事 3 的实现

- [x] T014 [P] [US3] 新增扫描脚本（`app/tests/scan-secrets.mjs` 或仓库根 `scripts/scan-secrets.mjs`）。输出只含 `data-model.md` 的 `ScanFinding.location`、`ScanFinding.kind` 和 `ScanFinding.type`。`ScanFinding.material` 保持为空，脚本不得打印命中的原文
- [x] T015 [US3] 按 `contracts/secret-scan.md` 与 `research.md` 写允许名单，只登记已核对的文档路径和类型，不写入任何密钥字符
- [x] T016 [US3] 在 `.github/workflows/test.yml` 的离线作业中调用该脚本，使故事 2 的运行同时覆盖扫描
- [x] T017 [US3] 为扫描增加夹具测试：临时样本含令牌形状时进程失败，断言输出不含该样本。夹具不得提交进仓库

**检查点**：故事 3 在本地可跑；挂进离线作业后随故事 2 的下一次推送执行。

---

## 阶段 6：用户故事 4 - 预览套件进入自动检查（优先级：P3）

**目标**：本机预览就绪后跑差集套件。

**独立验收**：预览监听 `127.0.0.1:8787` 时，差集套件全部执行。预览未就绪则失败，基地址仍是回环。

### 用户故事 4 的实现

- [x] T018 [US4] 在 `app/tests/run.mjs` 实现 `--preview`（或同等入口），集合为 `data-model.md` 的 `Suite.kind=preview`：`Suite.name` 符合全量规则且不在离线名单。`Suite.failsProcess` 为假的 `sweep.js` 不进入该集合，并在文件顶部注释原因
- [x] T019 [US4] 在 `.github/workflows/test.yml` 增加预览作业：启动 `npm start`，`PORT` 为 8787，60 秒内等待 `data-model.md` 的 `CiJob.previewOrigin`，然后以该基地址运行 `--preview`。超时或未就绪则失败，不要改连线上站点
- [x] T020 [US4] 在 `app/` 本地做一次 `quickstart.md` 第 3 节，确认差集包含 `paired-pose-generation-regressions.js`，且 `sweep.js` 未被该入口执行
- [x] T021 [US4] 若预览作业因空的浏览器路径失败，再改套件的启动参数：仅当 `CHROME_PATH` 非空时传入。先看第一次运行结果，不要预先改写所有套件。推送与评审请求的 `preview` 作业都成功，因此没有改启动参数

**检查点**：故事 2 的离线作业仍独立通过。预览作业单独失败时不影响对离线结果的判断。

---

## 阶段 7：收尾

**目的**：记录实测，不扩大范围

- [x] T022 [P] 按 `specs/002-ci-proxy-audit/quickstart.md` 把命令和退出码写入 `PROJECT.md` 的 002 状态，不粘贴密钥
- [x] T023 对照 `contracts/proxy-target.md` 再读一遍 `app/functions/api/proxy.js`，确认公网自定义 `http` 仍被允许
- [x] T024 撰写实施评审说明时，按 `specs/002-ci-proxy-audit/research.md` 只写扫描位置和类型，并写明没有探测线上

---

## 依赖与顺序

### 阶段

- 阶段 1 无前置。
- 阶段 2 依赖阶段 1，并挡住所有故事的实现。
- 故事 1 依赖阶段 2，不依赖故事 2。
- 故事 2 依赖阶段 2。它不依赖故事 1 的拒绝表，但离线作业要等故事 1 合并进同一分支后才会在托管方跑到新用例。
- 故事 3 的脚本可在故事 2 的文件之前写好；挂进作业依赖 T010。
- 故事 4 依赖 T004 的差集，以及 T010 的检查文件。
- 收尾依赖要交付的故事都做完。

### 故事之间

- **US1**：阶段 2 之后即可开始，是最小可验收增量。
- **US2**：阶段 2 之后即可开始，与 US1 改不同文件，可并行。
- **US3**：脚本与 US1、US2 并行；接入检查文件要排在 T010 之后。
- **US4**：排在 T010 与 T004 之后。

### 故事内部

- US1 先写失败用例 T005，再改 `proxy.js`。
- 套件划分 T004 先于 `--preview`。
- 根目录检查先只跑离线，预览作业后加，避免第一次运行就把公开目录故障和规则路径故障混在一起。

## 并行示例

### 用户故事 1

```bash
# T005 写完并确认失败后，T006 与 T008 的用例草稿可先后落在不同编辑里，
# 但 T006/T007 都改 proxy.js，不要两个人同时改该文件。
# T008 只改 v16-proxy.mjs，可在 T006 之后立刻补上。
```

### 用户故事 2 与用户故事 3

```bash
# 不同文件，可同时进行：
# T010  .github/workflows/test.yml
# T011  .github/workflows/patrol.yml
# T014  扫描脚本
# T015  允许名单
```

## 实施策略

### 先做故事 1

1. 完成阶段 1 和阶段 2。
2. 完成故事 1，本地跑通 `v16-proxy.mjs`。
3. 停下来核对拒绝与放行，再继续。

### 增量

1. 故事 2 让离线回归出现在运行列表里。
2. 故事 3 把扫描挂进同一离线作业。
3. 故事 4 加上预览作业。预览或公开目录失败时，离线作业的结论仍然有效。

### 并行

故事 1 改 `app/functions/api/proxy.js` 与 `app/tests/v16-proxy.mjs`。故事 2 新建根目录规则。两边文件不重叠，阶段 2 完成后可以同时做。故事 4 要等根目录的测试规则文件存在。

## 注记

- 本清单在 `cursor/ci-proxy-audit-09a0` 上实施。T013 与 T021 已按 `2b802fea50c5847872ab696c98578ecfc11e2e3d` 的作业结果勾选。
- 每个任务完成后用该故事的独立验收命令检查。
- `sweep.js` 不进入阻断。
- 公网自定义 `http` 不在本清单里改成拒绝。
