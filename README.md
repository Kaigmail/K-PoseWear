# K-PoseWear

**A local AI image studio for virtual try-on** — put character, outfit and pose references on one canvas, mix in your own offline image library, and generate with Volcano Ark. Runs on your own machine at `127.0.0.1`; no public site, no accounts, no hosted generation.

- **Reference canvas** — character / outfit / pose / hairstyle / scene slots, collections and generation history, inherited from upstream PoseWear
- **My Assets** — point it at a local folder and browse your own images offline, then drop them onto the canvas
- **Volcano Ark Agent Plan** — text-to-image or multi-reference generation right inside the canvas; your API key never leaves the local preview process

> This is **not** the official PoseWear project. Built on [PoseWear](https://github.com/atuizz/posewear) (MIT) by atuizz; official site: [posewear.pages.dev](https://posewear.pages.dev/). English quick start: Node.js >= 22.12, then `cd app && npm ci && npm start`, open the printed `127.0.0.1` address. Full docs below are in Chinese.

---

基于 [PoseWear](https://github.com/atuizz/posewear) 的个人本机 AI 生图工作台。它保留原版首页、在线图库、参考画布、收藏和生成记录，并在本机预览里增加可离线打开的「我的素材」，以及火山方舟 Agent Plan 生图。

在自己的电脑上运行预览，用浏览器打开 `127.0.0.1`。这个仓库不提供公开网站、注册账号或托管出图。产品说明见 [PRODUCT.md](PRODUCT.md)。

> 本仓库**不是** PoseWear 官方项目。官方体验站为 [posewear.pages.dev](https://posewear.pages.dev/)。名称使用 `K-PoseWear`，请勿与官方混淆，也不要把它当作官方客户端。

## 适合谁

- 想继续使用 PoseWear 的图库和画布，并把自己的图片文件夹放进同一工作台的人
- 已有火山方舟 Agent Plan 套餐，希望在这套画布里做纯提示词或参考图生图的人

当前是 Kai 自用的本机工作台，仓库公开，便于查看和在本机运行。

## 当前能力

- **原版工作台**：首页、在线图库、参考画布、收藏和生成记录都还在。其他云端服务商和本机引擎的入口也保留
- **我的素材**：指定一个本机素材根目录，递归浏览其中的图片；可以断网打开，并把图片放到画布上
- **方舟 Agent Plan**：纯提示词、一张或多张参考图都可以提交。结果回到画布并写入生成记录。专属密钥只留在本机预览进程里

下图来自上游文档，展示的是本仓库沿用的参考画布。仓库里没有「我的素材」或方舟 Agent Plan 的单独截图。

![上游 PoseWear 的参考画布：人物、服装、姿势参考卡和输出预览](app/docs/studio.jpg)

## 本地运行

需要 Node.js `>= 22.12`。验收环境使用的是 Node.js `v24.21.0`。下列命令按已验收的 Windows PowerShell 书写。预览只监听 `127.0.0.1`，默认端口 `8787`。

```powershell
cd app
npm.cmd ci --registry=https://registry.npmjs.org --fetch-retries=1 --fetch-timeout=60000
$env:POSEWEAR_ASSETS_DIR = 'D:\你的素材目录'
npm.cmd start
```

启动日志会打印实际地址，例如 `PoseWear: http://127.0.0.1:8787/`。端口被占用时，先关闭原来的预览，或设置 `$env:PORT` 后重新运行 `npm.cmd start`。

方舟密钥可以在启动前交给这个进程，也可以稍后在工作台里填写。不要把真实密钥写入仓库：

```powershell
$env:POSEWEAR_AGENT_PLAN_API_KEY = Read-Host '输入方舟 Agent Plan 专属 API Key' -MaskInput
npm.cmd start
```

第一次打开原版首页时，预览会向 [posewear.pages.dev](https://posewear.pages.dev/) 读取已发布的图库目录。只打开「我的素材」时，可以在阻断外网的情况下浏览本地图片。

离线回归命令是 `npm.cmd run test:offline`。验收过程见 [PROJECT.md](PROJECT.md)。

## 使用「我的素材」

1. 准备一个本机文件夹，把图片放在根目录或任意子目录里。预览识别 PNG、JPEG、WebP、GIF、AVIF、BMP、ICO 和 SVG。子目录按相对路径显示为分类，根目录中的图片归入「未分类」。
2. 启动前设置 `POSEWEAR_ASSETS_DIR`。改目录后重新启动预览。
3. 打开 `http://127.0.0.1:8787/my-assets`，或从本机预览首页的导航进入「我的素材」。新增文件后点「刷新」。
4. 点一张图，它会作为当次会话的参考图放到画布上。打开原版工作台后，侧栏也会列出这些本地图，可以和在线图库混用。
5. 阻断外网后，这个地址仍可浏览本地图并加入画布。已经选过的在线素材显示占位；收藏和生成记录保留。需要在线素材时，再从页面里打开在线选择器。

未配置、目录不可读、文件夹为空，或图片已被移走时，页面会提示原因。列表只包含配置根目录之内的图片。在 Windows 上，「打开素材文件夹」用资源管理器打开这个根目录。

## 使用方舟 Agent Plan

1. 用上面的命令启动本机预览，打开日志里的地址，进入画布的「API 设置」。
2. 选择「方舟 Agent Plan」。若看不到这一项，确认打开的是 `npm.cmd start` 打印的本机地址，而不是官方网站。
3. 填入套餐专属 API Key 并保存，或在启动前设置 `POSEWEAR_AGENT_PLAN_API_KEY`。这把密钥留在当前预览进程中。面板里保存过密钥时，生图使用面板中的密钥；刷新页面后仍有效。重启预览后，面板密钥需要重新填写。清除面板密钥后，如果启动时设置过环境变量，会继续使用那把密钥。
4. 默认模型是 `doubao-seedream-5.0-pro`，也可以改成 `doubao-seedream-5.5` 或 `doubao-seedream-5.0-flash`。画幅选「自动」且未填自定义尺寸时，请求使用 `2K`。
5. 输入提示词。可以不放参考图，也可以放一张或多张，包括「我的素材」和在线图库中的图。提交后，预览把提示词和参考图发到火山方舟，并把结果放回画布、写入生成记录。图片可以手动下载。

没有密钥时，本机直接提示，不会发出生图请求。参考图被拒绝时，画布上的输入还在，并显示上游错误。「测试连接」不发送密钥和素材；方舟返回 HTTP 401 表示端点有响应，账户能否出图以实际生成结果为准。

SVG、AVIF 和 ICO 发给方舟时会转成 PNG，画布上仍保留原文件。等待超过七分钟时，界面会提示仍在等待，并保留手动停止；更晚到达的图片仍可显示并保存。

原版的普通 Seedream、其他服务商和本机引擎入口都还在。那些服务商的密钥仍按上游方式记在浏览器本地。

## 与上游 PoseWear 的关系

应用源码基于 PoseWear v1.6.0（`8dbc8815d059f3b42ce196fd757657b23f2cc8a9`），并保留本仓库的「我的素材」与方舟 Agent Plan。快照在 `app/`。最初导入的上游提交是 `b318745fd8f213dd4afeaa6f36f6caf12cef7ef0`。

- 上游仓库：<https://github.com/atuizz/posewear>
- 官方体验站：<https://posewear.pages.dev/>
- `app/README.md` 是上游自己的产品说明，描述的是原版衣姿 PoseWear
- 代码采用上游的 [MIT](LICENSE) 许可。二次开发须**注明来源**，保留版权和许可声明，并且**不要使用 PoseWear 名称冒充官方**
- 图片与热链素材遵循各自授权。发型与部分动画服装按上游说明只允许热链。详见 [素材来源与许可](app/README.md#素材来源与许可)

`app/LICENSE` 保持原位。仓库根目录的 `LICENSE` 与它是同一份 MIT 文本，便于 GitHub 识别许可证，不改变许可条款。

## 仓库与文档

| 路径 | 说明 |
|---|---|
| [PRODUCT.md](PRODUCT.md) | 产品说明：是什么、给谁用、两项新增能力、数据去向 |
| [PROJECT.md](PROJECT.md) | 开发目标与验收记录 |
| [AGENTS.md](AGENTS.md) | Agent 上下文入口 |
| `app/` | 可运行的应用源码快照 |
| `specs/001-xps13-cloud-generation/` | 首个专项的规格、计划、任务与验收步骤 |
| `.specify/` | Spec Kit 脚本、模板与 constitution |

规格、计划与任务：[spec.md](specs/001-xps13-cloud-generation/spec.md) · [plan.md](specs/001-xps13-cloud-generation/plan.md) · [tasks.md](specs/001-xps13-cloud-generation/tasks.md) · [quickstart.md](specs/001-xps13-cloud-generation/quickstart.md)
