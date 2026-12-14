# 研究记录：002 持续集成、中转拦截与扫描

日期：2026-12-14。本轮没有修改产品代码，没有请求线上中转，没有连接内网或元数据地址。

## 决策：检查规则放在仓库根，工作目录用 `app/`

- **决定**：新增 `.github/workflows/test.yml` 和 `.github/workflows/patrol.yml`。步骤在 `app/` 执行。`setup-node` 的锁文件路径写 `app/package-lock.json`。保留 `app/.github/workflows/` 作为上游快照。
- **理由**：GitHub 只执行仓库根的 `.github/workflows/`。2026-12-14 用仓库 API 查询，工作流数量为 0，运行数量为 0。根目录不存在 `.github/`。现有规则在 `app/.github/workflows/test.yml` 与 `app/.github/workflows/patrol.yml`，其中的 `npm ci`、`npm run test:offline` 和 `node scripts/patrol-live.mjs` 都假定当前目录是应用根。外层仓库的应用清单在 `app/package.json`。
- **放弃的做法**：只把 `app/.github` 挪到根上、不改工作目录。那样会在仓库根找不存在的 `package.json`。删掉 `app/.github` 会让下一次上游快照同步丢基准，也不能让今天的规则开始执行。

## 决策：预览作业跑「全部减离线」，不手抄文件名

- **决定**：`app/tests/run.mjs` 增加预览入口，集合是现有文件名规则减去 `offlineSuites`。检查里的预览作业先 `npm start`，就绪后用 `U=http://127.0.0.1:8787` 调用该入口。
- **理由**：`--offline` 只跑名单中的 18 个文件。全量模式是 28 个。差集 10 个，默认基地址都是 8787：
  - `v12.js`、`v13.js`、`v14-xai.js`、`v15-modules.js`、`v17-history.js`、`v18-quick.js` 使用 `http://localhost:8787`
  - `dock-browsing-regressions.js`、`studio-materials-regressions.js` 使用 `http://127.0.0.1:8787`
  - `studio-regressions.js`、`paired-pose-generation-regressions.js` 使用 `http://localhost:8787`
  - 审查举例里的 `sweep.js` 不在这两种模式里。它只截图，页面错误不导致非零退出，所以不进阻断作业。
  - `local-engine-regressions.mjs` 虽写了 `http://127.0.0.1:8787`，那是进程内请求的地址，套件已在离线名单中，不需要先听端口。
- **放弃的做法**：在 YAML 里列出审查给出的例子。那样会漏掉 `paired-pose-generation-regressions.js`，也会把不是套件的 `sweep.js` 放进门禁。

## 决策：出站前拒绝，IPv6 字面量全部拒绝，公网 http 保持

- **决定**：按 [contracts/proxy-target.md](contracts/proxy-target.md) 在 `fetch` 之前拒绝。IPv6 字面量无论公私一律拒绝。公网自定义 `http` 继续允许。DNS 只在加载得到解析器时执行，并用注入结果做测试。
- **理由**：
  - `FORWARD` 包含 `authorization` 与 `x-goog-api-key`，自定义中转会把使用者密钥送出去。
  - 本地模拟、出站被替换为计数函数时：`https://172.16.0.1/...` 与 `https://172.31.1.1/...` 返回 200 且出站 1 次；`https://172.15.1.1/...` 同样 200，该地址不在 `172.16.0.0/12`，应继续允许。`http://0.0.0.0/...` 与 `http://metadata.google.internal/...` 返回 200 且出站 1 次。`10.1.2.3` 与 `192.168.1.5` 返回 403 且出站 0 次。
  - Node 22.24.0 中 `[::1]`、`fc00::1`、`fe80::1` 和 IPv4 映射地址的 `hostname` 带方括号，现有正则因此返回 403 且不出站。这只证明 Node 预览。页面运行时若采用不含方括号的主机名，同一正则匹配不到。无头 Chrome 核对挂起后已停止，没有改用线上请求。因此不把「IPv6 已经拦住」写成已证实。全部拒绝 IPv6 字面量，使两种写法与 Node 现状对齐。
  - `app/tests/v16-proxy.mjs` 断言自定义 `http` 非 443 必须放行。`app/AGENTS.md` 将此记为 2026-11-24 的定版。收紧会改变已有能力，本期不做。
  - 同一进程内第 21 次接口调用返回 429，前 20 次出站。源码注释写「尽力而为」，与本实例内存计数加非原子缓存一致。缓存失败时函数返回 0，共享计数等于没生效。
- **放弃的做法**：只给正则补上 `172.16.`。挡不住 `172.31.`、`0.0.0.0`、去掉方括号的 IPv6 和解析结果。在生产上对元数据地址发请求来证明漏洞。把公网 `http` 直接改成拒绝。

## 决策：扫描结果写入记录，实施时再自动化

- **决定**：本次扫描结论如下，实施时做成脚本和允许名单，不在规划分支改历史。
- **理由**：见下方扫描结果。没有需要立即轮换或清除的真实密钥。
- **放弃的做法**：在规划评审说明里粘贴任何相似字符串的原文。

## 扫描结果

范围：工作区文本文件，以及 `git log --all -p` 的增删行。提交数为 121。命中只按类型归类，不保留原文。

**真实密钥：没有。** 没有私钥块，没有云厂商令牌前缀，没有 JWT，没有 `.env`、`.pem` 或 `id_rsa` 进入历史。文件名里出现 `indexnow` 的是 `app/scripts/indexnow.py` 与历史中的 `scripts/indexnow.py`，不是密钥文件。`app/indexnow.key` 被忽略，且不在历史文件名中。

已核对、但不是密钥的相似文本：

| 位置 | 类型 |
| --- | --- |
| `README.md` 约第 52 行；`specs/001-xps13-cloud-generation/quickstart.md` 约第 29 行 | 环境变量名后接交互输入，没有字面密钥。历史提交中的同位置相同 |
| `app/post.py` 约第 49 行 | 名称里含 TOKEN 的样式变量，值是颜色声明 |
| `app/post.py` 约第 107 行 | 从环境变量读取分析令牌，默认空字符串 |
| `app/scripts/sync-r2.py` | 从环境变量读取令牌，或调用取令牌函数。历史中的 `scripts/sync-r2.py`、`post.py` 相同 |
| `app/AGENTS.md` | 文档中的公开 OAuth 客户端标识（wrangler 公开客户端），不是使用者密钥 |
| `app/scripts/local-engine.mjs` 约第 181 行 | 上游接口的运行时字段名，值是变量 |

**本机路径：**

| 位置 | 类型 |
| --- | --- |
| `AGENTS.md` 第 5 行 | 文档中的盘符路径：上级规则 `P:\AGENTS.md`、`P:\projects\AGENTS.md` |
| `AGENTS.md` 第 11 行 | 文档中的项目根 `P:\projects\K-PoseWear` |
| `PROJECT.md` 第 12 行 | 同上，项目根说明 |
| `README.md` 第 43 行 | 占位素材路径 `D:\你的素材目录` |
| `specs/001-xps13-cloud-generation/quickstart.md` 第 8、24 行 | 文档中的上游工作副本路径 `P:\projects\K-PoseWear\upstream\posewear` |
| `specs/001-xps13-cloud-generation/quickstart.md` 第 9 行 | 占位素材路径 `P:\你的素材目录` |
| `specs/001-xps13-cloud-generation/001.md` 第 5 行 | 文档中的项目根 |
| `.specify/scripts/powershell/common.ps1` 约第 62 行 | 注释里的盘符根示例，不是用户目录 |

未发现 `/Users/`、`/home/` 或真实 UNC 个人路径。`app/tests/start-studio-regressions.mjs` 里的双反斜杠是断言中的转义，不是 UNC。

这些文档路径进入允许名单。新的用户主目录路径和真实密钥仍会使以后的扫描失败。

## 模板脚本

`.specify/init-options.json` 的 `feature_numbering` 为 `sequential`。已有 `specs/001-xps13-cloud-generation/`，本专项目录为 `specs/002-ci-proxy-audit/`。没有 `.specify/extensions.yml`，没有 `templates/overrides/`，也没有 `.specify/presets/`。规划环境没有 `pwsh`，因此没有执行 `.specify/scripts/powershell/`。模板内容直接来自核心模板文件，与解析顺序在「无覆盖、无预设」时的结果一致。
