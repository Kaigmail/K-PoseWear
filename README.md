# K-PoseWear

基于 [PoseWear](https://github.com/atuizz/posewear) 的个人二次开发：在本机保留原版首页、在线图库、画布与生成记录，并增加可离线使用的「我的素材」与火山方舟 Agent Plan 生图。

> 本仓库**不是** PoseWear 官方项目。官方体验站为 [posewear.pages.dev](https://posewear.pages.dev/)。名称使用 `K-PoseWear`，请勿与官方混淆。

## 当前能力

- **原版工作台**：沿用 PoseWear 图库浏览、参考画布、收藏与生成历史
- **我的素材**：配置本机素材根目录，支持递归浏览；可独立离线打开并选图加入画布
- **方舟 Agent Plan**：本机预览服务读取专属密钥，支持纯提示词 / 单参考图 / 多参考图，结果回填画布并写入历史
- **规格驱动**：用 [Spec Kit](https://github.com/github/spec-kit) 管理功能规格、计划与任务

首个专项进度见 [PROJECT.md](PROJECT.md) 与 [specs/001-xps13-cloud-generation/](specs/001-xps13-cloud-generation/)。

## 仓库里有什么

| 路径 | 说明 |
|---|---|
| `PROJECT.md` | 项目目标、来源、验收记录与下一步 |
| `AGENTS.md` | Agent 唯一上下文入口（不另建 `CLAUDE.md` 等专属文件） |
| `specs/` | 功能规格、计划、任务与验收说明 |
| `.specify/` | Spec Kit 脚本、模板与 constitution |
| `.agents/skills/` · `.claude/skills/` | Codex / Claude Code 的 Spec Kit 技能 |
| `upstream/posewear/` | **本地**可运行源码工作副本（已由 `.gitignore` 排除，不入库） |

应用源码在上游工作副本中开发和核对；此外层仓库主要保存文档、规格与 Agent 集成。

## 本地准备源码工作副本

```powershell
git clone --no-checkout https://github.com/atuizz/posewear.git upstream/posewear
git -C upstream/posewear switch --detach b318745fd8f213dd4afeaa6f36f6caf12cef7ef0
```

基线提交：`b318745fd8f213dd4afeaa6f36f6caf12cef7ef0`。之后在该副本内创建本地开发分支，再安装依赖与启动：

```powershell
cd upstream\posewear
npm.cmd ci --registry=https://registry.npmjs.org --fetch-retries=1 --fetch-timeout=60000
npm.cmd start
npm.cmd run test:offline
```

- 本地素材目录：环境变量 `POSEWEAR_ASSETS_DIR`
- 方舟 Agent Plan：环境变量 `POSEWEAR_AGENT_PLAN_API_KEY`，或在工作台 API 设置中填写（仅保存在当前本机预览进程）

需要 Node.js `>= 22.12`（验收环境曾用 `v24.21.0`）。

## 上游与许可

- 上游仓库：<https://github.com/atuizz/posewear>
- 上游代码许可：[MIT](https://github.com/atuizz/posewear/blob/main/LICENSE)；二次开发须**注明来源**、**不使用 PoseWear 名称冒充官方**
- 图片与热链素材遵循各自授权；详见上游 README

## 文档入口

- 进度与验收：[PROJECT.md](PROJECT.md)
- Agent 约定：[AGENTS.md](AGENTS.md)
- 治理原则：[.specify/memory/constitution.md](.specify/memory/constitution.md)
- 001 规格 / 计划 / 任务：[spec.md](specs/001-xps13-cloud-generation/spec.md) · [plan.md](specs/001-xps13-cloud-generation/plan.md) · [tasks.md](specs/001-xps13-cloud-generation/tasks.md)
