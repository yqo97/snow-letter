# GitHub Pages 发布与验收记录

- 状态：**已发布上线**
- 公开体验：**https://yqo97.github.io/snow-letter/**
- 公开验收台（仅加 `?demo=1` 时出现）：**https://yqo97.github.io/snow-letter/?demo=1**
- 公开仓库：**https://github.com/YqO97/snow-letter**
- Actions 记录：<https://github.com/YqO97/snow-letter/actions>
- 发布日：2026-12-19（Asia/Shanghai）
- 发布依据：用户已在本地验收，并明确说「继续吧」。

## 1 · 发布参数

| 项目 | 值 |
|---|---|
| 仓库 | `YqO97/snow-letter`，公开（public），默认分支 `main` |
| Pages 来源 | **GitHub Actions**（API 创建时 `build_type=workflow`），不是 `main / root` 或 `gh-pages` |
| 部署工作流 | [`.github/workflows/pages.yml`](../.github/workflows/pages.yml)：`Deploy Snow Letter to GitHub Pages` |
| 触发方式 | `push` 到 `main`，或手动 `workflow_dispatch` |
| 发布目录 / Artifact | 仅 `site/`（33 个文件，约 7.8 MB，含 `.nojekyll`） |
| HTTPS | 已强制 HTTPS；`https://yqo97.github.io/snow-letter/` |
| 缓存 | 实测首页与静态资源 `Cache-Control: max-age=600`（约 10 分钟） |
| 部署方式 | 本机没有可用的 `git` / `gh`，使用 GitHub 官方 REST API 写入相同提交内容并触发 Actions；未绕过 Pages 流程 |

上传到公开仓库的是站点与工程归档共 **220 个文件 / 131.6 MiB**（不含 `node_modules/`、`.tmp/`、`screenshots/dev/`、`*.blend1` 和系统缩略文件）。`tools/`、`docs/`、`screenshots/` 只是仓库里的工程文档，**不在 Pages artifact 中**；线上只会有 `site/`。

## 2 · 执行记录

1. 创建公开仓库 `YqO97/snow-letter`，默认分支 `main`；启用 GitHub Pages 的 GitHub Actions 构建。
2. 通过 Contents API 建初始提交 `c0ad870`（只含 `.gitignore`），解决 GitHub 对空仓库拒绝创建 blob 的限制。
3. 上传站点与工程文件，创建首个正式提交 **`ccf6c01f5f9aca2042043a11e1a49944f2e7e01c`**：`init: publish Snow Letter site and project archive`（220 个文件）。
4. 该提交推送后自动触发 workflow **run 50469787463**（push 事件，17:17 +08 开始）。结果 **completed / success**，部署 job 的每一步都是 success：Checkout → Setup Pages → Upload static site artifact → Deploy to GitHub Pages。
5. Pages 生成 deployment **id 8684709688**，SHA `ccf6c01`，environment `github-pages`，创建时间 2026-12-19T09:17:03Z。
6. 17:20 +08 左右首次验证公开地址返回 **HTTP 200**，`Server: GitHub.com`，`Content-Type: text/html; charset=utf-8`，标题 `雪夜来信`。
7. 17:30 +08 对公开地址跑完整自动化回归：**17 / 17 passed（ALL TESTS PASSED）**，报告 `base=https://yqo97.github.io/snow-letter`。
8. 公开真实 HTTPS 冒烟：**5 / 5 阶段通过**；收尾报告 72 个同源请求全部 200 / 206，0 请求失败、0 外部请求、0 页面报错、0 console error。
9. 发布后回写 README、QA、发布记录和公开运行证据，再进行一次提交；该文档提交会由 workflow 自动重新部署**内容未变的 `site/`**，以 Actions 最新一次 success 为准。

> 公开网络从本机到 GitHub Pages/Fastly 的延迟有波动（17:19–17:25 左右单资源 TTFB 偶发 7–25 秒，曾导致第一轮公开回归的导航超时）。网络恢复后，使用**未放宽的原始测试脚本**重跑，公开地址 17/17 全部通过，且公开冒烟 0 失败。这里如实保留这次波动；它不是页面代码或资源错误。

## 3 · 公开地址验收清单

| 检查 | 结果 | 证据 |
|---|---|---|
| 首页 HTML 200、标题 / 编码正确、子路径 `/snow-letter/` 可访问 | ✅ | 直接请求；公开回归与冒烟实际导航 |
| CSS / JS / 字体 / favicon / manifest / 背景 / 雪堆 / 音频全部可加载 | ✅ | 逐项 HEAD / GET 为 200；公开完整回归 17/17（含「无外链、无 404、字体全部 loaded」用例）；冒烟 72 个同源请求成功 |
| 四张背景、三张雪堆、五段 MP3、字体均相对定位、不依赖外链 | ✅ | 页面相对路径；公开回归「字体与图片资源全量自托管」通过；无外部请求 |
| Audio Range | ✅ | 5 个 MP3 的 `Range: bytes=1000-2023` 均返回 **HTTP 206**、`Content-Type: audio/mp3`、`Content-Range` 正确、下载 1024 字节；冒烟中 `arrival.mp3` / `finale.mp3` 实际以 206 分段播放 |
| 自动播放被拦截 → 轻触解锁 → 从当前时间点对齐 → 可静音 / 恢复 | ✅ 自动化 | 公开回归用例 8、9 通过 |
| 三档失败页、第四档保底、随机命中与过渡 | ✅ 自动化 | 公开回归用例 1–4、10 通过；本地验收时已人工体验 |
| 拖拽拼句 `我 → 喜欢 → 你`、严格显现、完成句 | ✅ 自动化 + 用公开地址真实拖拽 | 公开回归用例 5–7 通过；公开冒烟真实鼠标拖拽三牌完成并截图 |
| localStorage 落在 `https://yqo97.github.io` 域下、刷新保持 | ✅ | 公开回归用例 3、7 通过；公开冒烟读到 `location.origin=https://yqo97.github.io`、`location.pathname=/snow-letter/`，完成态刷新仍为 complete |
| 桌面 / 多视口布局 | ✅ 自动化 | 公开回归用例 12–17：390×844、360×740、320×640、1440×900、1920×1080、844×390 全部通过 |
| 真机手机实际打开并试听音量 / 自动播放提示 | ⚠️ 未做 | 只做了 Chromium 移动设备仿真 + 触屏事件；没有实体 Android / iOS 真机手测 |
| 无痕窗口手动验 25% 随机路径 | ⚠️ 未手测 | 纯静态 localStorage 的新访客 / 清缓存路径由自动化用例受控覆盖；未另做无痕手测 |

公开验收的可复现证据：

- 公开完整回归（最新一轮）：[`tools/tests/last-report.json`](../tools/tests/last-report.json)（`base=https://yqo97.github.io/snow-letter`，`at=2026-12-19T09:30:26.350Z`，`passed=17`）、[`tools/tests/last-run.log`](../tools/tests/last-run.log)。
- 本地完整回归（此前一轮）：[`tools/tests/local-report.json`](../tools/tests/local-report.json)（`base=http://127.0.0.1:8765`，`passed=17`）、[`tools/tests/local-run.log`](../tools/tests/local-run.log)。
- 公开 HTTPS 冒烟：[`tools/tests/public-smoke-report.json`](../tools/tests/public-smoke-report.json)、[`screenshots/deploy/`](../screenshots/deploy/)（完成态与刷新保持截图）；脚本 [`tools/tests/public-smoke.mjs`](../tools/tests/public-smoke.mjs)。
- 公开回归截图（由该轮自动重拍，真实手机视口）：[`screenshots/qa/`](../screenshots/qa/)。

复现命令（在项目目录）：

```powershell
# 公开地址完整回归（最新报告 base 应显示 https://yqo97.github.io/snow-letter）
$env:SNOW_URL = 'https://yqo97.github.io/snow-letter'
npm test

# 公开地址真实 HTTPS 冒烟（默认就访问公开地址，报告写到 tools/tests/public-smoke-report.json）
npm run test:public
```

网络慢时，公开地址的完整回归可能卡在单次导航的 30 秒超时上（见第 2 节）；设计上有网络重试余地的冒烟脚本对单次导航给了 180 秒。两者都不修改页面内容。

## 4 · 回滚 / 更新

- **更新**：修改 `site/` → 提交并推送到 `main` → workflow 自动重新上传 `site/` 并部署。Pages 缓存默认约 10 分钟；若没看到最新改动，可加临时 `?v=...` 或硬刷新。
- **回滚**：在 GitHub Actions 里重新运行上一个成功部署的 commit；或 `git revert` 后重新提交。
- **临时停用**：仓库 Settings → Pages → Unpublish。
- **快速排查**：确认 Pages 的 Source 仍为 GitHub Actions；看最新 run 是否 success；若只是缓存，等 10 分钟或强制刷新。

## 5 · 版权、隐私与凭据

- **音乐**：5 段 MP3 来自用户本地的 `G:\MUSIC2` 中转换后的音乐，按用户对本次项目的授权使用；用户已说「继续吧」。公开仓库只放这 5 段剪辑（`site/assets/audio/`），不放原始音乐文件。录音的公开传播 / 商用授权仍属于需要用户确认的版权事项；如需下架或换曲，替换这 5 段并重跑音频验证和自动验收即可。
- **隐私**：公开仓库 / 站点不含 GitHub token、账号密码、真实姓名、邮箱、手机号或访客收集代码；页面只使用三个带 `snow_confess_` 前缀的 localStorage 键。工程文档里有本机项目路径 `G:\...`，不含 Windows 用户名或其他私人信息。
- **凭据**：GitHub 凭据从 Windows Credential Manager 读取到进程内使用，未写入仓库、提交历史、页面、日志或本次输出；发布脚本仅保存在本机临时目录。仓库里没有凭据缓存。
- **未包含**：`node_modules/`、`.tmp/`、`screenshots/dev/`、Blender `.blend1` 自动备份；已检查待提交文件无 token / Bearer / 用户目录路径 / 邮箱模式。

## 6 · 发布方式备注

本机 PATH 中没有 `git` / `gh`，临时下载便携 Git 的官方 release 过慢，于是改用 GitHub REST API：

1. `POST /user/repos` 创建公开仓库；`POST /repos/{owner}/{repo}/pages`（`build_type=workflow`）启用 Pages。
2. `PUT /repos/{owner}/{repo}/contents/.gitignore` 建初始提交；`POST /git/blobs` 逐文件上传、`POST /git/trees` 生成树、`POST /git/commits` 建提交、`POST /git/refs` 建 `main` 分支。
3. 推送产生 `push` 事件，由仓库内已准备好的 `pages.yml` 完成既有 GitHub Actions 构建与部署，未改变站点纯静态属性。
