# K-PoseWear

对外产品说明见 [PRODUCT.md](PRODUCT.md)，公开入口见 [README.md](README.md)。本文件保留开发目标与验收记录。

## 项目目标

基于原版 PoseWear 建立 Kai 自用的 AI 生图工作台，沿用原版首页、在线图库、画布和生成记录。首个专项在 XPS 13 上增加可独立离线打开的「我的素材」入口，以及使用专属套餐的火山方舟 Agent Plan。新 PC 到位后，先体验原版 ComfyUI 并核对实际 RuiC-PoseAtlas 素材目录，再评估扩展。

## 正式来源与位置

- 上游源码：<https://github.com/atuizz/posewear>
- 本地项目根目录：`P:\projects\K-PoseWear`
- 源码基线：PoseWear v1.6.0 `8dbc8815d059f3b42ce196fd757657b23f2cc8a9`。`app/` 在该版本上保留本仓库的「我的素材」与方舟 Agent Plan。最初快照是 `b318745fd8f213dd4afeaa6f36f6caf12cef7ef0`，已作为上游历史的合并基线留在本仓库。对外发布的应用源码在 `app/`。本机开发可用 `upstream/posewear/` 独立 Git 工作副本（外层仓库忽略该目录）。
- 应用改动可先在 `upstream/posewear/` 核对，再同步快照到 `app/` 后对外发布。
- 许可证与素材：已核对基线的 `AGENTS.md`、`LICENSE` 和 `README.md`。原版代码采用 MIT，保留版权和许可声明。图片遵循各自的授权，CharaDB 图片按上游说明只允许热链。上游 README 对二次开发另有注明来源、名称使用及避免冒充官方的说明。

## 管理方式

Kai 确认范围与关键取舍。Mia 负责源码审查、实现、验证和进度记录。采用 Spec Kit 管理规格与计划。验收优先由 Agent 自动执行，账户或设备确实需要人工参与时再请 Kai 介入。

## 当前状态与下一步

| 专项 | 目标 | 状态 |
|---|---|---|
| [001 功能规格](specs/001-xps13-cloud-generation/spec.md) · [实施计划](specs/001-xps13-cloud-generation/plan.md) · [实施任务](specs/001-xps13-cloud-generation/tasks.md) | 我的素材、方舟 Agent Plan | 已验证真实账户通过工作台使用 Flash 四参考图出图、显示和保存历史。2026-12-01 审计在 `cursor/audit-001-spec-bugs-d4bc`（PR #1）修正六项已确认缺陷。PR #1 与 PR #2 均已于 2026-12-01 合并进 main（`a6e260d`）。 |
| [002 功能规格](specs/002-ci-proxy-audit/spec.md) · [实施计划](specs/002-ci-proxy-audit/plan.md) · [实施任务](specs/002-ci-proxy-audit/tasks.md) | 持续集成、预览回归、中转拦截与仓库扫描 | 2026-12-14 已按任务实施，尚未合并。本地验收：`node tests/v16-proxy.mjs` 退出码 0（33 通过）；`npm run test:offline` 退出码 0（19/19）；`node tests/scan-secrets.mjs` 退出码 0（发现 0）；`node tests/scan-secrets.mjs --self-test` 退出码 0（夹具被拒绝且输出不含原文）；`U=http://127.0.0.1:8787 node tests/run.mjs --preview` 退出码 0（10/10，含姿势配对，不含 sweep.js）。空的 `CHROME_PATH` 在本机能启动 Playwright 自带浏览器，因此没有改各套件的启动参数。托管方作业结果见该行下方的记录。扫描没有真实密钥，细节见 [研究记录](specs/002-ci-proxy-audit/research.md)。 |

### 002 本地验收 · 2026-12-14

命令都在 `app/` 下执行，中转测试使用模拟出站，没有请求线上内网或元数据地址。预览套件的基地址是 `http://127.0.0.1:8787`。

| 命令 | 退出码 | 结果 |
| --- | --- | --- |
| `node tests/v16-proxy.mjs` | 0 | 33 通过。公网自定义 `http` 仍放行 |
| `npm run test:offline` | 0 | 19/19，含中转用例和扫描 |
| `node tests/scan-secrets.mjs` | 0 | 发现 0 |
| `node tests/scan-secrets.mjs --self-test` | 0 | 夹具失败且输出不含原文 |
| `U=http://127.0.0.1:8787 node tests/run.mjs --preview` | 0 | 10/10。包含 `paired-pose-generation-regressions.js`，不包含 `sweep.js` |

根目录 Tests 在 `2b802fea50c5847872ab696c98578ecfc11e2e3d` 上已跑完。推送运行 [49269230006](https://github.com/Kaigmail/K-PoseWear/actions/runs/49269230006)：`offline` 成功，`preview` 成功。评审请求运行 [49269233466](https://github.com/Kaigmail/K-PoseWear/actions/runs/49269233466)：`offline` 成功，`preview` 成功。预览作业没有因空的浏览器路径失败，套件启动参数未改。Daily Patrol 尚未进入默认分支，没有日程运行。

### 上游 v1.6.0 同步 · 2026-12-06

`app/` 已用 subtree 合并接入上游 `v1.6.0`（`8dbc8815d059f3b42ce196fd757657b23f2cc8a9`）。两边都改过的 `src/canvas.js`、`src/i18n.js`、`src/index.html`、`src/studio.js` 自动三路合并：上游的专注模式快捷键保护、发型/场景 2 张上限、v1.6.0 文案与快捷键帮助保留，本仓库的离线占位、我的素材和方舟 Agent Plan 也保留。001 规格仍以当初的 `b318745` 为对照基线，历史记录不改写。

### 001 Phase 1 原版基线 · 2026-11-30

在 XPS 13 使用 Node `v24.21.0`、npm `11.19.0` 和系统 Edge `158.0.4370.45` 的无头模式。以下命令在上游工作副本执行。

- 默认 npm 镜像下载长时间未返回，改用 `npm.cmd ci --registry=https://registry.npmjs.org --fetch-retries=1 --fetch-timeout=60000` 后退出码为 0，安装 92 个包。npm 提示 `esbuild` 和 `workerd` 的安装脚本未列入允许列表。后续的原版启动与选图复测通过。
- 运行 `npm.cmd start`，复测端口 `54752` 实际只监听 `127.0.0.1`。从全新浏览器会话打开首页返回 HTTP 200，图库可浏览。通过服装灯箱将 `c:SPR-0001` 加入原版画布，参考卡可见，图片解码尺寸为 `360 × 540`。验收后已关闭临时服务。
- 首次打开首页时，Node 在响应本机首页前向 `posewear.pages.dev` 获取发布站首页、应用脚本和 12 份目录，均返回 HTTP 200。浏览器从本机读取图库 JSON，并直接向 `pwimg.0vo.pro` 请求缩略图。选择该服装时，Node 还代理了 `posewear.pages.dev` 的服装中图请求，观察到 HTTP 200。
- 设置 `CHROME_PATH` 指向系统 Edge 后运行 `npm.cmd run test:offline`，13/14 套通过。`pose-pair-regressions.js` 在当前 Edge 上报 `Cannot redefine property: clipboard`，单独运行 `node tests/pose-pair-regressions.js` 也复现。保留这项原版失败供后续回归对照。
- 本机日志位于 `upstream/posewear/.git/phase1-baseline/`。`install.log` 记录安装，`online-final.log` 记录安装后的在线启动、首页和选图流程，`offline-final.log` 记录离线回归。联网记录由 Node `fetch` 日志与 Playwright 请求事件采集。

### 001 Phase 2 我的素材 · 2026-11-30

- 源码提交为 `f5aaa0535debfdaa0f3795017f697a879ac94774`，位于上游工作副本的 `codex/001-phase-2-my-assets` 分支。在 `upstream/posewear/` 中将 `POSEWEAR_ASSETS_DIR` 设为源码外的本机素材目录，运行 `npm.cmd start`，打开 `http://127.0.0.1:8787/my-assets`（默认端口）。
- `node tests/my-assets-regressions.mjs` 通过。原版首页用模拟图库完成选图。拦截外部网络后，全新会话和已有在线引用及已激活 Service Worker 的会话均可直达本地入口并加图。两个场景的浏览器外部请求尝试和 Node 上游请求尝试均为 0。旧在线引用显示占位，恢复在线后可用。收藏和生成记录保留。
- 专项同时覆盖 PNG、JPEG 和 WebP 解码、分类刷新、缺失文件、目录状态和 Windows 目录联接。通过测试记录确认「打开素材文件夹」交给系统的是配置目录，系统资源管理器窗口待实际使用时验证。
- 首次运行 `npm.cmd run test:offline` 在系统 Edge 上 14/15 套通过。唯一失败是 Phase 1 已记录的 `pose-pair-regressions.js` 剪贴板替身重复定义。日志为 `upstream/posewear/.git/phase2-my-assets/offline-final.log`。
- 收尾复查补上带末尾斜杠的离线入口，阻止跨来源网页嵌入本地图片并拒绝 Windows UNC 网络共享路径。剪贴板替身允许重复初始化，姿势配对专项复测通过。
- 收尾复查的 `npm.cmd run test:offline` 在系统 Edge 上 **15/15 套通过**，日志为 `upstream/posewear/.git/phase2-my-assets/offline-audit.log`。

### 001 Phase 3 方舟 Agent Plan · 2026-11-30

- 源码位于上游工作副本的 `codex/001-phase-3-agent-plan` 分支，接续 Phase 2 的 `f5aaa05`。从源码目录启动 `npm.cmd start` 前，在同一终端设置进程环境变量 `POSEWEAR_AGENT_PLAN_API_KEY`。启动后在原版 API 设置选择「方舟 Agent Plan」。本机服务使用专属端点及 `doubao-seedream-5.0-pro`，每次生成一张图，可附一张参考图。
- 系统 Edge 运行 `node tests/local-workspace-regressions.mjs` 通过。使用假密钥和模拟方舟验证了纯提示词、单参考图、原版结果回填、持久化历史、PNG 手动下载与独立解码。缺密钥及无效输入时为零上游请求，参考图被拒后只有一次请求，原输入仍在画布。普通 Seedream 和本机引擎路径通过模拟验证。
- `node tests/my-assets-regressions.mjs`、`node tests/provider-connection-regressions.js` 和 `node tests/locale-regressions.js` 通过。原版 `v13.js`、`v18-quick.js` 使用临时本机图库与模拟服务商通过。
- Phase 3 复查补上参考图尺寸和文件头校验、切换服务商时清理旧重试状态，以及本机断连和方舟超时提示。补测方舟限流和损坏 PNG，两种失败都未写入历史。系统 Edge 执行 `npm.cmd run test:offline`，**15/15 套通过**。
- 真实方舟套餐、模型权限和两类真实生图留待 Phase 4 验收。

### 001 Phase 4 回归与交付 · 2026-11-30

- 验收源码为 `codex/001-phase-3-agent-plan` 工作树，HEAD 为 `f5aaa0535debfdaa0f3795017f697a879ac94774`，含 Phase 3 的 8 个未提交源码和测试文件。其中新增的 `scripts/agent-plan.mjs` 尚未跟踪。Phase 4 只更新外层项目文档。
- 在 Node `v24.21.0`、npm `11.19.0`、系统 Edge `158.0.4370.45` 下执行 `npm.cmd run test:offline`，退出码为 0，**15/15 套通过**。「我的素材」冷启动和已有在线历史的两种离线场景，浏览器与 Node 均无外部请求尝试。方舟模拟覆盖两类生图、历史保存和 PNG 独立解码。普通 Seedream、本机引擎、画布和历史通过相关回归。
- 检查当前进程、Windows 用户及系统环境，均未配置 `POSEWEAR_AGENT_PLAN_API_KEY`。真实文生图与单参考图生图均待验收，本轮真实提交为 0 次，账户权限、额度及真实成品解码尚待核对。
- T008 的启动、密钥配置和复验步骤已更新至 [验收指南](specs/001-xps13-cloud-generation/quickstart.md)。T007 的离线部分已通过，剩余两条真实生图链路待账户条件具备后验证。

### 001 使用限制清理 · 2026-11-30

- 当前工作树支持方舟纯提示词、单参考图和多参考图请求。恢复画布的生成数量、姿势分组、失败后手动重试和换服务商重试。移除本地新增的参考图张数、尺寸、文件头和请求体大小限制，以及重复的服务端超时。保留方舟返回的错误详情，模型和尺寸可在 API 设置中配置。
- 本地素材可从配置的根目录递归读取。在原工作台可混用本地和在线素材。「我的素材」仍离线启动，需要时可加载在线素材、选图或查看完整历史。
- 系统 Edge 执行 `npm.cmd run test:offline`，**15/15 套通过**。模拟方舟覆盖参考图顺序、批量、换服务商重试和结果下载。「我的素材」验证了多级目录、混用在线素材和完整历史，离线启动没有外部请求尝试。
- Kai 已在自己启动的预览实例中配置密钥。本轮使用模拟账户验收，真实账户的双参考图生成仍待验证。早期阶段记录中的单参考图限制已由本节变更取代。[方舟模型能力](https://docs.volcengine.com/docs/ark/agent-plan-personal-visual-models?lang=zh)

### 001 收尾复核 · 2026-11-30

- 覆盖离线入口与线上图库、目录和画布、方舟提交及结果记录。方舟发送 SVG、AVIF 和 ICO 素材时转换为 PNG，画布保留原始素材。画布只给实际参考图编号，离线占位加载后才计入输入。预览端口占用时提示关闭旧服务或换端口。
- 系统 Edge 执行 `npm.cmd run test:offline`，退出码 0，**15/15 套通过**。对实际发布站另起回环实例验证服装素材从图库加入画布，并解码为 360 × 540。离线入口复测的浏览器与 Node 外部请求尝试均为 0。
- 已确认 Kai 的 8788 预览服务返回 HTTP 200 并报告已读取密钥。该进程启动早于代码更新，需在原终端重启后验证。自动化使用隔离实例和假密钥，真实账户验收继续记录在 T007。

### 001 Agent Plan 前端密钥输入 · 2026-11-30

- 当时的 8787 页面运行的是未启用 Agent Plan 入口的服务。普通 Seedream 设置使用独立接口。
- 本机预览现在支持在「方舟 Agent Plan」面板输入、保存和清除专属 API Key。手工输入保留在当前本机进程中，PowerShell 启动密钥仍可用。模拟验收覆盖无启动密钥时的前端保存、刷新、生图和清除。
- 已在 8789 启动新版预览，用 Edge 打开工作台并确认 Agent Plan 选项和密码输入框可见。运行 `npm.cmd run test:offline`，15/15 套通过。真实账户尚待提交验证。

### 001 方舟连接排查 · 2026-11-30

- 本机 8789 报告面板密钥已保存。无密钥直连探测曾收到方舟 HTTP 401，复测直连及两个临时预览均超时。尚未确认超时发生在本机出站、网络链路还是服务侧。
- Agent Plan 的「测试连接」现在从预览发起无密钥、无素材探测。生成入口会区分连接失败和响应中断，并显示可用的错误码。系统 Edge 执行 `node tests/local-workspace-regressions.mjs` 通过。仍需从用户自己的终端确认稳定的实际连接。

### 001 方舟工作台真实出图 · 2026-12-01

- `8788` 工作台使用 `doubao-seedream-5.0-flash` 和四张测试参考图，约 140 秒收到 1776 × 2368 的结果，浏览器解码成功，生成历史已保存。
- 同期手动请求约 215 秒收到方舟成功响应，结果下载约 205 秒时被旧的七分钟计时器取消。Kai 关闭首尔出口、切回北京家宽后，手动测试在四分钟内出图。
- Agent Plan 满七分钟提示仍在等待，并保留手动停止。浏览器回归已验证超过七分钟后到达的图片可以显示并保存。

### 001 代码审查与清理 · 2026-12-01

- 修正离线占位恢复时按素材 ID 合并视角的问题。画板显示与恢复动作均区分素材所在槽位和角度。回归覆盖同一姿势的正面、侧面依次恢复并同时保留。
- 对照上游 `b318745` 核实人物、服装、姿势和发型等槽位数量沿用原版。Agent Plan 适配器按序提交工作台选定的参考图，没有额外的单图上限。下载器的 HTTPS 和结果域名校验、素材根目录边界、面板密钥的进程内保存仍然有效。
- 清理未跟踪的 13 张 `tests/screenshots` 测试输出和 4 个 Python 编译缓存。保留 README 图片、应用图标和测试输入。`tests/sweep.js` 可独立巡检，`scripts/make-icons.js` 可重建图标，`scripts/indexnow.py` 供部署后手动使用。上述脚本均保留。

### 001 审计与缺陷修正 · 2026-12-01

基线为 main 的 `ededbe7075f6da40fe7390ea8774b5078374782a`。记录位于分支 `cursor/audit-001-spec-bugs-d4bc`，对应 PR #1。既有「我的素材」与方舟 Agent Plan 回归在该基线上已通过；下列六项由对照规格的补充检查确认，并已补上回归。

- 姿势选择器点击同一姿势时会清掉该姿势已保存的全部角度。现在只加入或移除卡片上显示的那一个角度。
- API 设置仍写着 Agent Plan 密钥保存在浏览器。说明改为密钥只留在当前本机预览进程。
- 悬浮工作台只保留方舟错误的第一行，错误码和请求 ID 被丢掉。现在显示完整消息。
- 满七分钟仍在等待的提示没有出现在悬浮工作台。停止按钮可见时，托盘状态会显示这条提示。
- 带参数的 SVG、AVIF、ICO 类型（例如 `image/svg+xml;charset=utf-8`）没有转成 PNG。转换现在使用分号前的媒体类型。
- 新增的 001 界面文案缺少英文、日文、越南文和土耳其文。

云端代理执行 `node tests/my-assets-regressions.mjs`、`node tests/local-workspace-regressions.mjs`、`node tests/pose-picker-regressions.js` 和 `node tests/locale-regressions.js`，均通过。本仓库没有 GitHub Actions 检查。本轮审计没有留下已确认但未修的 001 缺陷。
