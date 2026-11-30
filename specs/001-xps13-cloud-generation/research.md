# 001 技术调研

## 本地首页和在线图库

**决定** 沿用 Node 预览服务，在浏览器和服务端共同控制在线加载。

**依据** 原版预览首页会等待线上目录，目录请求及部分资源还有外部回退。仅增加页面开关无法保证启动离线。将本地 UI 与远程统计拆开，在线加载由用户动作触发。[上游预览服务](https://github.com/atuizz/posewear/blob/main/scripts/preview.mjs)

**考虑过的方案** 启动时预取并缓存上游图库，首次离线打开仍会依赖远端。全量本地镜像需要引入大批素材，早期开发收益低。

## 统一生图任务

**决定** 在本机统一受理生图任务，方舟和本地引擎分别负责协议转换。两者都产出工作台可读取的本地结果。

**依据** 方舟 Agent Plan 有专属生图端点。原版 ComfyUI 实现已具备工作流提交、等候结果和读取图片，可作为后续本地适配器的基础。[方舟接入视觉模型](https://docs.volcengine.com/docs/ark/agent-plan-personal-visual-models?lang=zh) · [PoseWear 本地引擎实现](https://github.com/atuizz/posewear/blob/main/scripts/local-engine.mjs)

**考虑过的方案** 浏览器直连各厂商会让密钥与协议差异进入浏览器。引入持久化队列会增加存储和恢复成本，001 的单用户验证用进程内状态即可。

## 两类本地图库

**决定** 普通图片按文件夹归类。RuiC-PoseAtlas 按三个 JSON 数据集读取，首期用小型模拟数据覆盖。新 PC 优先原位只读接入实际目录。

**依据** RuiC 的姿势视角、服装标签和人像分类存在索引中。人像的缩略图、本地原图和远程原图是不同字段，缺图需要显式标记。[RuiC-PoseAtlas 目录与结构](https://github.com/HRuiCcc/RuiC-PoseAtlas/blob/main/README.md#数据构建)

**考虑过的方案** 递归扫图足够支持自有素材，但会把图鉴里的多视角与缩略图拆散。全量复制会占用额外磁盘。

## 自动化验证

**决定** 复用原版离线回归和 Playwright 本地模拟服务。验收集中在素材入画布及生图落盘两条链路。

**依据** 上游已有本机临时端口、无头 Chromium 和模拟图库、引擎服务的回归框架。浏览器请求拦截只能观察浏览器侧，需增加服务端出站观察。[上游回归入口](https://github.com/atuizz/posewear/blob/main/tests/run.mjs) · [本地工作台回归](https://github.com/atuizz/posewear/blob/main/tests/local-workspace-regressions.mjs)

**考虑过的方案** 桌面点击可以补查自动化无法复现的问题。常规验收交给 Agent，真实方舟调用仅用于验证实际账户与接口。
