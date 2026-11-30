---
description: "001 本地工作台与生图基座的实施任务"
---

# 任务 001 · 本地工作台与生图基座

依据 [功能规格](spec.md)、[实施计划](plan.md)、[数据模型](data-model.md)、[接口约定](contracts/workbench.md) 和 [自动验收指南](quickstart.md)。源码路径以计划中的 `upstream/posewear/` 为根。新增模块的文件名在下文列出。`[P]` 表示满足前置任务后可并行。

## 阶段 1 · 准备上游基线

- [ ] T001 在 `upstream/posewear/` 获取并固定原版提交，核对 `upstream/posewear/AGENTS.md` 与许可，运行安装和本机启动基线。在 `PROJECT.md` 记录提交号、命令与原版联网观察结果。

## 阶段 2 · 共用运行与验收基础

- [ ] T002 在 `upstream/posewear/scripts/preview.mjs` 确认本机回环监听与同源服务入口，接入源码目录之外的素材和成品目录配置。在 `upstream/posewear/tests/local-workspace-regressions.mjs` 沿用临时端口、临时目录和无头浏览器，接入可观测的浏览器与 Node 出站记录。对应 [数据模型](data-model.md) 的 `图库来源.根目录`。

## 阶段 3 · US1 本地图库与在线开关

**独立验收**　干净会话阻断外网后可以启动、刷新并将本地图加入画布。开启在线图库后可以从模拟源选图，关闭后没有新的图库外部请求。RuiC 小样本可保留视角分组、标签和分类，原图缺失时有提示。

- [ ] T003 [US1] 在 `upstream/posewear/tests/local-workspace-regressions.mjs` 增加上述无头用例。用临时目录和小型 RuiC 索引测试普通素材、视角分组、标签、缺图及在线开关。
- [ ] T004 [P] [US1] 在 `upstream/posewear/scripts/local-catalog.mjs` 实现登记目录扫描、按一级目录分类和刷新。按 [数据模型](data-model.md) 的 `素材条目.来源内稳定标识`、`素材条目.分类` 和 `素材条目.可用状态` 返回条目。
- [ ] T005 [P] [US1] 在 `upstream/posewear/scripts/ruic-catalog.mjs` 从登记目录只读解析姿势、服装和人像索引。按 [数据模型](data-model.md) 的 `素材条目.视角`、`素材条目.标签`、`素材条目.缩略图引用`、`素材条目.原图引用` 和 `素材条目.可用状态` 映射条目及缺图，限制图片读取范围，忽略远程回退字段。
- [ ] T006 [US1] 在 `upstream/posewear/scripts/preview.mjs` 接入本地图库列表和按素材 ID 读图，移除首页启动时的在线目录依赖。按 [数据模型](data-model.md) 的 `图库来源.会话状态` 控制在线目录与资源请求。
- [ ] T007 [US1] 在 `upstream/posewear/src/index.html` 和 `upstream/posewear/src/app.js` 默认打开本地工作台，接入刷新、打开素材文件夹、选图入画布和在线开关。关闭后丢弃晚到的在线结果。

## 阶段 4 · US2 方舟生图与本地文件

**独立验收**　单独使用模拟方舟，从画布完成文生图、单张参考图、失败提示、结果回填和落盘。已保存图片由自动化独立解码，假密钥只出现在发往指定模拟方舟的服务端认证请求。

- [ ] T008 [US2] 在 `upstream/posewear/tests/local-workspace-regressions.mjs` 添加方舟模拟场景，覆盖文生图和单张参考图的请求、出错提示、回填与本地图片解码，并检查假密钥的可见范围。
- [ ] T009 [P] [US2] 在 `upstream/posewear/scripts/image-jobs.mjs` 实现适配器注册、能力校验、进程内任务状态及统一错误。遵循 [数据模型](data-model.md) 的 `生图目标.参考图数量`、`生图目标.画幅能力`、`生图任务.状态`、`生图任务.有序参考图` 和 `生图任务.错误`。
- [ ] T010 [P] [US2] 在 `upstream/posewear/scripts/ark-agent-plan.mjs` 接入 Agent Plan 专属生图端点，服务端读取密钥并映射纯提示词和参考图。将临时链接或图片数据转换为统一图片结果，遵循 [数据模型](data-model.md) 的 `图片结果.媒体类型` 和 `图片结果.本地文件或本机可读图片内容`。
- [ ] T011 [US2] 在 `upstream/posewear/scripts/preview.mjs` 装配生图服务、任务查询、读图和按已配置目录保存的入口。在 `upstream/posewear/src/studio.js` 和共用的 `upstream/posewear/src/image-providers.js` 中接入模型能力、进度、错误和回填流程。方舟配置使用服务端密钥，浏览器按图片结果 ID 读取或保存。

## 阶段 5 · US3 本地引擎接入口

**独立验收**　无需方舟账号或 GPU，用模拟引擎覆盖排队、完成和连接失败。成功图片沿用画布回填和保存入口，失败时观测到零云端调用，不支持的参考图或画幅在提交前报错。

- [ ] T012 [US3] 在 `upstream/posewear/tests/local-workspace-regressions.mjs` 添加本地异步引擎场景，覆盖排队到终态、能力拒绝、连接失败与零云端请求，以及按相同入口读取结果。
- [ ] T013 [US3] 在 `upstream/posewear/tests/fixtures/k-posewear-local-engine.mjs` 提供模拟本地适配器，按 `upstream/posewear/scripts/image-jobs.mjs` 的注册接口模拟异步状态、成功图片与连接失败。在 `upstream/posewear/scripts/preview.mjs` 的验收入口挂载模拟引擎，复用方舟共用的画布结果路径。真实 ComfyUI 和 GPU 验收留待新 PC。

## 阶段 6 · 回归与收尾

- [ ] T014 在 `upstream/posewear/` 运行 `npm run test:offline`，如本专项用例未进入离线清单，另跑 `node tests/local-workspace-regressions.mjs`。按 `specs/001-xps13-cloud-generation/quickstart.md` 记录三组用例的命令、结果和产物路径。
- [ ] T015 在账户条件具备时按 `specs/001-xps13-cloud-generation/quickstart.md` 从画布各执行一次真实方舟文生图及单张非敏感参考图生图，记录模型、请求状态和本地图片解码结果。若遇套餐、密钥或权限问题，记录阻塞及未验收项，保留自动化结果。
- [ ] T016 更新 `PROJECT.md` 和 `specs/001-xps13-cloud-generation/quickstart.md`，记录当前可用功能、自动化结果及真实方舟状态，注明新 PC 上待完成的实际图库和本地 GPU 验收。

## 依赖与并行机会

```text
T001 → T002 → T003 → (T004 ∥ T005) → T006 → T007
T007 → T008 → (T009 ∥ T010) → T011 → T012 → T013
T013 → T014 → T015 → T016
```

- **US1** 可将普通目录扫描和 RuiC 索引解析并行处理，分别修改 `local-catalog.mjs` 与 `ruic-catalog.mjs`。
- **US2** 在接口用例定下后，可并行实现任务服务和方舟协议转换，分别修改 `image-jobs.mjs` 与 `ark-agent-plan.mjs`。共用测试文件和预览服务的改动按顺序执行。
- **US3** 依赖共用任务服务。模拟可在无方舟凭据时独立运行。具备账户条件前可完成 T014，并为 T015 记录具体阻塞后完成收尾。

## 实施策略

先完成 T001–T007，得到可离线使用、可添加素材的最小工作台。再完成 US2 和 US3，验证生图接口能接两种执行方式。以无头回归、文件解码和两次方舟实测作为 001 交付证据。
