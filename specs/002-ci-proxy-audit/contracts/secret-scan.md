# 约定：密钥与本机路径扫描

输出每一条发现的 `ScanFinding.location`、`ScanFinding.kind` 和 `ScanFinding.type`。`ScanFinding.material` 必须为空：标准输出、标准错误、评审说明和日志都不得回显密钥原文。

## 必须失败

- 私钥块。
- 常见托管令牌前缀（云厂商访问键、代码托管令牌、包令牌、JWT）。
- 赋给密钥、令牌或口令且值为高熵字面量的赋值。环境变量读取、交互输入和空默认值不是字面量。
- 用户主目录形式的路径：`C:\Users\`、`/Users/`、`/home/` 后接具体目录名。
- 真实 UNC 个人共享路径。

## 必须允许

研究记录里已经核对的文档位置：

- `AGENTS.md`、`PROJECT.md`、`specs/001-xps13-cloud-generation/001.md` 中的 `P:\` 项目根说明
- `README.md` 与 `specs/001-xps13-cloud-generation/quickstart.md` 中的占位素材路径
- `specs/001-xps13-cloud-generation/quickstart.md` 中的上游工作副本路径
- `.specify/scripts/powershell/common.ps1` 注释中的盘符根示例
- `app/AGENTS.md` 中的公开 OAuth 客户端标识（类型如此，不记录原文字符）
- 名称含 TOKEN 的样式变量、从环境变量读取令牌、运行时字段名

允许名单写路径和类型，不写密钥材料。

## 本次已核实的结果

真实密钥：无。

本机路径：有，类型均为文档盘符、占位素材路径或注释中的盘符根。详见 [research.md](../research.md)。
