# K-PoseWear

## 项目目标

基于原版 PoseWear 建立 Kai 自用的 AI 生图工作台。打开时进入本地工作台，个人素材可持续添加，原版在线图库按需开启。本机服务统一接入云端生图厂商和本地生图引擎。首个专项在 XPS 13 上用火山方舟 Agent Plan 验证完整流程，并用模拟任务验证本地引擎接口。新 PC 到位后再接实际本地引擎和完整 RuiC-PoseAtlas 图库。

## 正式来源与位置

- 上游源码：<https://github.com/atuizz/posewear>
- 本地项目根目录：`P:\projects\K-PoseWear`
- 源码基线：待 001 获批后获取并记录提交号。项目文档暂独立于上游源码，源码工作目录在 001 启动时确定。
- 许可证与素材：获取源码时核对上游许可并保留要求的版权声明。素材按各自授权使用。

## 管理方式

Kai 确认范围与关键取舍。Mia 负责源码审查、实现、验证和进度记录。采用 Spec Kit 管理规格与计划。验收优先由 Agent 自动执行，账户或设备确实需要人工参与时再请 Kai 介入。

## 当前状态与下一步

| 专项 | 目标 | 状态 |
|---|---|---|
| [001 功能规格](specs/001-xps13-cloud-generation/spec.md) · [实施计划](specs/001-xps13-cloud-generation/plan.md) · [实施任务](specs/001-xps13-cloud-generation/tasks.md) | 我的素材、方舟 Agent Plan | Phase 2「我的素材」已实现，下一阶段为 Phase 3「方舟 Agent Plan」 |

### 001 Phase 2 我的素材 · 2026-11-30

- 源码提交为 `f5aaa0535debfdaa0f3795017f697a879ac94774`，位于上游工作副本的 `codex/001-phase-2-my-assets` 分支。在 `upstream/posewear/` 中将 `POSEWEAR_ASSETS_DIR` 设为源码外的本机素材目录，运行 `npm.cmd start`，打开 `http://127.0.0.1:8787/my-assets`（默认端口）。
- `node tests/my-assets-regressions.mjs` 通过。原版首页用模拟图库完成选图。拦截外部网络后，全新会话和已有在线引用及已激活 Service Worker 的会话均可直达本地入口并加图。两个场景的浏览器外部请求尝试和 Node 上游请求尝试均为 0。旧在线引用显示占位，恢复在线后可用。收藏和生成记录保留。
- 专项同时覆盖 PNG、JPEG 和 WebP 解码、分类刷新、缺失文件、目录状态和 Windows 目录联接。通过测试记录确认「打开素材文件夹」交给系统的是配置目录，系统资源管理器窗口待实际使用时验证。
- 首次运行 `npm.cmd run test:offline` 在系统 Edge 上 14/15 套通过。唯一失败是 Phase 1 已记录的 `pose-pair-regressions.js` 剪贴板替身重复定义。日志为 `upstream/posewear/.git/phase2-my-assets/offline-final.log`。
- 收尾复查补上带末尾斜杠的离线入口，阻止跨来源网页嵌入本地图片并拒绝 Windows UNC 网络共享路径。剪贴板替身允许重复初始化，姿势配对专项复测通过。
- 收尾复查的 `npm.cmd run test:offline` 在系统 Edge 上 **15/15 套通过**，日志为 `upstream/posewear/.git/phase2-my-assets/offline-audit.log`。
