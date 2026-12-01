# K-PoseWear · Agent 指引

本文件是本项目唯一的 Agent 上下文入口。不要创建或维护 `CLAUDE.md`、`HERMES.md`、`GEMINI.md`、`.github/copilot-instructions.md` 等专属副本；若工具默认生成这类文件，改为指向本文件，或删除后仅保留本文件。

上级盘区规则见 `P:\AGENTS.md` 与 `P:\projects\AGENTS.md`。项目目标、状态与验收记录见 [PROJECT.md](PROJECT.md)。治理原则见 [.specify/memory/constitution.md](.specify/memory/constitution.md)。

## 仓库结构

| 位置 | 用途 |
|---|---|
| 外层 `P:\projects\K-PoseWear` | Spec Kit 文档、计划、任务与 Agent 集成；用外层 Git 记录文档状态 |
| `upstream/posewear/` | 可运行源码的独立 Git 工作副本（外层 `.gitignore` 排除）；应用改动在此核对 |
| `specs/` | 功能规格与实施产物 |
| `.specify/` | Spec Kit 脚本、模板与 constitution |
| `.agents/skills/` | Codex（及兼容 Skills 布局的 Agent）用的 Spec Kit 技能 |
| `.claude/skills/` | Claude Code 用的 Spec Kit 技能 |

上游交接手册在 `upstream/posewear/AGENTS.md`。改业务代码前先读它，并对照当前专项的 `spec.md` / `plan.md` / `tasks.md`。

源码基线固定为 `b318745fd8f213dd4afeaa6f36f6caf12cef7ef0`。本地开发分支在上游工作副本内管理；不要把 `upstream/posewear/` 纳入外层仓库跟踪。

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
5. 在上游工作副本验证源码状态：`git -C upstream/posewear status`。外层 `git status` 只反映文档与 Spec Kit 资产。

## 常用命令（上游工作副本）

```powershell
cd upstream\posewear
npm.cmd ci --registry=https://registry.npmjs.org --fetch-retries=1 --fetch-timeout=60000
npm.cmd start
npm.cmd run test:offline
```

本地素材目录用 `POSEWEAR_ASSETS_DIR`；方舟 Agent Plan 可用环境变量 `POSEWEAR_AGENT_PLAN_API_KEY`，或在工作台 API 设置中填写进程内密钥。
