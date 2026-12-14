# 约定：自动检查

托管方执行仓库根的检查规则。`app/.github/workflows/` 可以留在树里，但不是本仓库的执行入口。

## test

- 触发：推送、评审请求。对应 `CiJob.trigger`。
- 工作目录：`app`。对应 `CiJob.workingDirectory`。
- 依赖锁：`app/package-lock.json`。对应 `CiJob.lockfile`。
- 离线作业：`npm run test:offline`。包含中转单元测试。
- 预览作业：启动应用自己的预览，绑定 `8787`，在 60 秒内等到 `CiJob.previewOrigin`。然后运行 `kind=preview` 的套件，基地址用该回环源。
- 预览失败：作业失败。不得把基地址改成线上站点。
- 浏览器：不设置本机浏览器路径时使用检查环境安装的浏览器。仅当路径变量非空时才传入。

## patrol

- 触发保持现有的日程和手动触发。
- 工作目录为 `app`。
- 只保留现有的公开首页、跨源预检、目录和样图查看。
- 不增加指向内网、元数据或任意使用者地址的请求。
- 日程是否已跑，要在规则进入默认分支之后再看。评审请求上的测试运行不能代替日程。

## 套件划分

- `offline`：`app/tests/run.mjs` 的离线名单，现为 18 个。
- `preview`：全量文件名规则减去离线名单，现为 10 个。必须包含 `paired-pose-generation-regressions.js`。
- `sweep.js` 不是阻断套件。
