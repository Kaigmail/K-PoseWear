# K-PoseWear · Agent 指引

本文件是本项目唯一的 Agent 上下文入口。不要创建或维护 `CLAUDE.md`、`HERMES.md`、`GEMINI.md`、`.github/copilot-instructions.md` 等专属副本；若工具默认生成这类文件，改为指向本文件，或删除后仅保留本文件。

上级盘区规则见 `P:\AGENTS.md` 与 `P:\projects\AGENTS.md`。项目目标、状态与验收记录见 [PROJECT.md](PROJECT.md)。对外产品说明见 [PRODUCT.md](PRODUCT.md)。治理原则见 [.specify/memory/constitution.md](.specify/memory/constitution.md)。

## 仓库结构

| 位置 | 用途 |
|---|---|
| 外层 `P:\projects\K-PoseWear` | Spec Kit 文档、计划、任务与 Agent 集成；用外层 Git 记录文档状态 |
| `app/` | 对外发布的可运行应用源码快照 |
| `upstream/posewear/` | 本机可选的独立 Git 工作副本（外层忽略，不入库） |
| `specs/` | 功能规格与实施产物 |
| `.specify/` | Spec Kit 脚本、模板与 constitution |
| `.agents/skills/` | Codex（及兼容 Skills 布局的 Agent）用的 Spec Kit 技能 |
| `.claude/skills/` | Claude Code 用的 Spec Kit 技能 |

上游交接手册在 `app/AGENTS.md`（本机工作副本则为 `upstream/posewear/AGENTS.md`）。改业务代码前先读它，并对照当前专项的 `spec.md` / `plan.md` / `tasks.md`。

源码基线为上游 v1.6.0 `8dbc8815d059f3b42ce196fd757657b23f2cc8a9`（最初快照 `b318745fd8f213dd4afeaa6f36f6caf12cef7ef0` 仍是合并基线）。本机可在 `upstream/posewear/` 开发；对外发布前把快照同步到 `app/`（勿提交 `node_modules/` 或嵌套 `.git/`）。

## Spec Kit

- CLI：`specify`（当前项目集成版本见 `.specify/init-options.json`）
- 已安装集成：`codex`（默认）、`claude`
- 常用技能：`speckit-constitution`、`speckit-specify`、`speckit-plan`、`speckit-tasks`、`speckit-implement`、`speckit-analyze`、`speckit-clarify`、`speckit-checklist`、`speckit-converge`
- Codex 侧以 `$speckit-*` 调用；Claude Code 侧以 `/speckit-*` 调用；Cursor 可直接读取本仓库 Skills

新功能优先走 Spec Kit 流程：specify → plan → tasks → implement。不要绕过规格直接扩范围。

## 工作约定

1. 范围以 `PROJECT.md` 与当前专项规格为准；用户可见行为或外部数据传输的变更先经 Kai 确认。
2. 优先复用上游预览服务、画布、历史、下载与既有测试；本地素材与方舟 Agent Plan 按专项规格演进。
3. 验收优先自动化（Node、无头浏览器、产物解码）。仅在账户权限或物理设备确实需要时请 Kai 介入。
4. 密钥只在本机服务侧处理；不要把真实密钥写入仓库、文档或提交说明。
5. 外层 `git status` 反映文档、`app/` 快照与 Spec Kit 资产；若使用本机工作副本，再用 `git -C upstream/posewear status` 核对。

## 常用命令

```powershell
cd app
npm.cmd ci --registry=https://registry.npmjs.org --fetch-retries=1 --fetch-timeout=60000
npm.cmd start
npm.cmd run test:offline
```

本机若使用 `upstream/posewear/` 工作副本，把上面的 `app` 换成该目录即可。

本地素材目录用 `POSEWEAR_ASSETS_DIR`；方舟 Agent Plan 可用环境变量 `POSEWEAR_AGENT_PLAN_API_KEY`，或在工作台 API 设置中填写进程内密钥。

## 项目看板与认领规矩

- 看板：https://github.com/users/Kaigmail/projects/1 （VibeCoding 项目看板）。一个 spec 一张卡，标题格式 `项目 · 事项`。
- 开工前：在看板上找到对应 Issue；没有就先请 Kai 建卡。把「执行者」字段填成自己（Grok-Bot / Dot / Codex / Hermes / Kai / Muse；Grok-Bot 拉起的 cloud agent 填 Grok-Bot），Status 改为「进行中」，并在 Issue 下评论：分支名 + Agent 链接。
- 交付：PR 描述写 `Closes #<Issue 编号>`，附验证方式与测试结果；PR 开出后 Status 改为「待验收」。
- 合并：只有 Kai 确认后才合并进 main，禁止强推和跳过 hook；合并后卡片进入「已完成」。
- 「进行中」同时不超过 3 张。

## 看板操作速查（gh CLI）

前提：`gh` 已登录 Kaigmail，且有 `project` 权限（没有就先跑 `gh auth refresh -s project`）。

**自动化已经处理的**：新卡片加入看板会自动进「待做」；issue 关闭或 PR 合并会自动进「已完成」。
**Agent 只需要手动改两次**：开工时把「执行者」设成自己（Grok-Bot 拉起的 cloud agent 设为 Grok-Bot）、Status 设为「进行中」；交付时把 Status 设为「待验收」。

| 项 | ID |
|---|---|
| Project（owner `Kaigmail`，number `1`） | `PVT_kwHODIaYQ84Bus_6` |
| Status 字段 | `PVTSSF_lAHODIaYQ84Bus_6zhswMms` |
| ↳ 待做 / 进行中 / 待验收 / 已完成 | `741e8d38` / `4bda8a22` / `c2032fbf` / `d57f9046` |
| 执行者 字段 | `PVTSSF_lAHODIaYQ84Bus_6zhswYVA` |
| ↳ Grok-Bot / Dot / Codex / Hermes / Kai / Muse | `9c3500e8` / `8f1f2b03` / `57a2f61f` / `fb8b7526` / `74ccf4a4` / `d1aa3ad3` |
| 优先级 字段 | `PVTSSF_lAHODIaYQ84Bus_6zhswYVI` |
| ↳ P0 / P1 / P2 | `e69eade3` / `4db3f431` / `494efaaf` |
| Spec 字段（文本） | `PVTF_lAHODIaYQ84Bus_6zhswYVE` |

常用命令：

```bash
# 1. 找卡片的 item ID（PVTI_…）：在输出里找 content.url 等于 issue 链接的那一项，取它的 id
gh project item-list 1 --owner Kaigmail --format json --limit 100

# 2. 把 issue 加到看板（输出里的 id 就是 item ID）
gh project item-add 1 --owner Kaigmail --url https://github.com/Kaigmail/<repo>/issues/<N> --format json

# 3. 改单选字段（Status / 执行者 / 优先级）
gh project item-edit --project-id PVT_kwHODIaYQ84Bus_6 --id <PVTI_…> \
  --field-id <字段 ID> --single-select-option-id <选项 ID>

# 4. 改 Spec 文本字段
gh project item-edit --project-id PVT_kwHODIaYQ84Bus_6 --id <PVTI_…> \
  --field-id PVTF_lAHODIaYQ84Bus_6zhswYVE --text 001
```

Windows PowerShell 5.1 会弄乱带中文、空格或引号的参数：上面命令只用 ID，可以直接跑；要传中文时先放进变量或文件，或改用 Git Bash。字段或选项改名后 ID 不变，但新增选项会有新 ID，以 `gh project field-list 1 --owner Kaigmail --format json` 为准。
