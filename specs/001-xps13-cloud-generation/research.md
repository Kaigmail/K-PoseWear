# 001 技术调研

## 原版能直接复用的能力

已固定的 PoseWear 原版自带在线图库、无限画布、本地图片上传、生成历史与下载，也已接入普通 Seedream、ComfyUI 和 stable-diffusion.cpp。[上游 README](https://github.com/atuizz/posewear/blob/b318745fd8f213dd4afeaa6f36f6caf12cef7ef0/README.md)

## 我的素材

在原版会话中上传适合临时选图。可持续积累的自有素材用源码外的普通目录集中管理。Phase 1 实测原版首页在返回前会由 Node 读取在线目录，浏览器也会加载公网图片。因此使用独立的本地入口来满足离线启动，并沿用原版首页访问在线图库。[基线记录](../../PROJECT.md)

原版提供部分单图下载。图库各有素材授权，CharaDB 图片只允许热链。优先使用自有图片与允许保存的少量公开素材。RuiC 专用索引留待新 PC 上用实际解包目录评估。[上游素材说明](https://github.com/atuizz/posewear/blob/b318745fd8f213dd4afeaa6f36f6caf12cef7ef0/README.md#素材来源与许可)

## 方舟 Agent Plan

Agent Plan 使用专属 Base URL 和密钥，原版普通 Seedream 已具备图片请求及响应处理，可作为复用起点。保留原版下载流程。新 PC 到位后优先验证原版 ComfyUI，再根据实际缺口决定是否扩展。[方舟接入视觉模型](https://docs.volcengine.com/docs/ark/agent-plan-personal-visual-models?lang=zh)

方舟个人版目前列出的 Seedream 5.0 Pro 普通多参考图生图最多可输入 10 张。API 的 `image` 支持字符串和数组。画布的批量数量沿用独立生成任务，5.0 Pro 普通生图省略 `sequential_image_generation`。[Agent Plan 视觉模型](https://docs.volcengine.com/docs/ark/agent-plan-personal-visual-models?lang=zh) [图片生成 API](https://docs.volcengine.com/docs/ark/image-generation-api?lang=zh)
