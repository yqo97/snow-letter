# 验收与测试报告 · 雪夜来信

- 日期：2026-12-19（Asia/Shanghai）
- 版本：公开部署版 1.0（GitHub Pages：<https://yqo97.github.io/snow-letter/>）
- 测试环境：Windows；Microsoft Edge 159.0.4402.55（Chromium 内核，headless + ANGLE/D3D11 硬件渲染）；Node.js v26.14.0；`playwright-core@1.66.1`；最新一轮页面由 **GitHub Pages 公开 HTTPS** 提供（`https://yqo97.github.io/snow-letter`），本地静态服务器 `http://127.0.0.1:8765` 的结果另存。
- 复现命令：本地先 `npm run serve`，再 `npm test`；公开地址在 PowerShell 里设 `$env:SNOW_URL='https://yqo97.github.io/snow-letter'` 后 `npm test`；公开冒烟 `npm run test:public`。
- 机器可读结果：公开 [`tools/tests/last-report.json`](../tools/tests/last-report.json)、公开终端记录 [`tools/tests/last-run.log`](../tools/tests/last-run.log)、本地 [`tools/tests/local-report.json`](../tools/tests/local-report.json) / [`tools/tests/local-run.log`](../tools/tests/local-run.log)、公开冒烟 [`tools/tests/public-smoke-report.json`](../tools/tests/public-smoke-report.json)

## 1 · 自动验收结果

**17 / 17 通过（ALL TESTS PASSED）** —— 最新一轮 `base=https://yqo97.github.io/snow-letter`（2026-12-19T09:30:26Z，即 17:30 +08）；此前本地 `base=http://127.0.0.1:8765` 也跑过一轮 17/17。下表是**公开地址轮次**的耗时。

| # | 用例 | 耗时 | 结果 |
|---|---|---:|---|
| 1 | `Math.random = 0.2499` → 命中表白页；键名 / 值正确 | 2.4s | ✓ |
| 2 | `Math.random = 0.25` → 不中第 1 档（严格 `< 0.25` 才命中） | 3.1s | ✓ |
| 3 | 连续 3 次不中递增 1→2→3，手动刷新第 4 次必中并保持表白页 | 11.0s | ✓ |
| 4 | 点击刷新指引连续重判：`NOT YET` → `CLOSER` → `ALMOST` → 第 4 次保底过渡 | 14.2s | ✓ |
| 5 | 6 块吊牌完整、布局不溢出、无验收痕迹 | 3.7s | ✓ |
| 6 | 错牌 / 错序 / 远投均不推进，轻柔提示后回位；正确拖拽 `我→喜欢→你` 完成显现 | 20.1s | ✓ |
| 7 | 完成态刷新保持 + 再拼一次 + 键盘放置可用 + 无外部请求 | 11.1s | ✓ |
| 8 | 自动播放被拦截 → 轻触「开启声音」后从当前时间点对齐播放；可静音 / 恢复 | 6.3s | ✓ |
| 9 | 声音锁定状态下点击刷新指引即可解锁，进入下一档时保持解锁（同文档重入） | 12.5s | ✓ |
| 10 | 演示台「模拟中奖」走雪夜过渡；「第 4 次保底」用更强过渡；正常链接无验收入口 | 19.6s | ✓ |
| 11 | 字体与图片资源全量自托管；无外链、无 404；标题 / 页面不包含现实个人信息 | 4.0s | ✓ |
| 12 | 布局断言 390×844：6 吊牌 / 锚点 / 最全完成句均不出界、不重叠关键控件 | 2.6s | ✓ |
| 13 | 布局断言 360×740 | 2.5s | ✓ |
| 14 | 布局断言 320×640 | 2.8s | ✓ |
| 15 | 布局断言 1440×900 | 2.6s | ✓ |
| 16 | 布局断言 1920×1080 | 3.2s | ✓ |
| 17 | 布局断言 844×390（手机横屏） | 2.3s | ✓ |

### 公开 GitHub Pages 验收（2026-12-19）

- Pages 由 GitHub Actions 部署：workflow run **50469787463**（push 事件，`ccf6c01`）completed / success；完整步骤为 Checkout → Setup Pages → Upload static site artifact → Deploy to GitHub Pages；Pages deployment id **8684709688**。详见 [`docs/DEPLOYMENT.md`](DEPLOYMENT.md)。
- 首页 `GET https://yqo97.github.io/snow-letter/` → **HTTP 200**、`text/html; charset=utf-8`、`Server: GitHub.com`、标题 `雪夜来信`。`css/main.css`、`js/app.js`、`assets/fonts/fonts.css`、favicon、manifest、背景、雪堆、5 个 MP3 的 HEAD / GET 均为 200。
- 音频 Range：5 个文件对 `Range: bytes=1000-2023` 均返回 **HTTP 206**、`Content-Type: audio/mp3`、`Content-Range` 正确、响应体 1024 字节；完整回归和公开冒烟中的实际播放也成功。
- 公开真实 HTTPS 冒烟 [`tools/tests/public-smoke.mjs`](../tools/tests/public-smoke.mjs)：**5 / 5 阶段通过**，约 18 秒；`location.origin=https://yqo97.github.io`、`pathname=/snow-letter/`；`?demo=1` 验收台可见；真实鼠标拖拽 `我 → 喜欢 → 你` 完成，刷新后仍为 complete；共 72 个请求（200 / 206）、**0 失败、0 外链、0 页面报错、0 console error**。报告 [`public-smoke-report.json`](../tools/tests/public-smoke-report.json)，截图 [`screenshots/deploy/`](../screenshots/deploy/)。
- 公开轮次回归重拍了 [`screenshots/qa/`](../screenshots/qa/) 下的自动验收截图；重新部署前后 `site/` 文件内容未改。
- **未做 / 保留提醒**：没有实体手机 / iOS Safari / Firefox 真机手测，也没有人工无痕窗口手测；手机端结论来自 Chromium 设备仿真 + 触屏事件，详见第 4 节。

### 测试实现要点（不是只测“能点”）

- **入口测试**只对入口函数 `enterInitial / enterAfterCta` 里的 `Math.random` 调用注入测试值，粒子 / 雪花的随机数不受影响；同时测了 0.2499 与 0.25 的边界。
- **手动刷新流程**：同一 context 连续 3 次 `page.reload()`，读到的 `miss_count` 逐次为 1、2、3，第 4 次在随机值仍为 0.99 时也必中；再刷新仍保持 success，`done` 不丢。
- **点击指引流程**：把当前场景的时钟推进到 CTA 出现，真实 `page.click('#refresh-cta')`，验证同文档重入后的 tier / `miss_count` / 文案推进，第三档必中；没有走浏览器刷新。
- **严格显现**：用 `MutationObserver` 记录 `我`、`喜欢`、`你` 的 `is-lit` 与四个 `仅你可见` 字的 `is-on`、逗号的 `is-on` 的先后；同时计算它们相对 `revealStartT` 与 manifest 拍点的偏移。实测顺序恒为 `wo → like → ni → comma → whisper[0..3] → footer → replay`。
- **音画对齐**：比较事件发生时 `state.successT` 与 `revealStartT + revealBeats[i]`（阈值 0.16s），以及 `audio.currentTime` 与 `revealBeats[i]`（阈值 0.22s）；headless 硬件渲染下通过。
- **错误处理**：用真实鼠标事件拖拽（非直接调用方法）测了干扰牌上锚点、错序、远投、正确三次；断言进度保持 0、回位、轻提示、锚点 `is-refusing`；随后正确拖拽并完成。
- **自动播放拦截**：在页面加载前把 `HTMLMediaElement.play()` 改为“仅当已收到 pointerdown / keydown 才放行”，复现严格自动播放策略。未交互时页面状态为 `locked`、按钮文案「轻触开启声音」；点击按钮后 `playing`，`currentTime ≈ timeline − 6.8s`（从当前时间对齐）；再测静音→恢复；并测在锁定状态直接点刷新指引，进入下一场后保持 unlocked 且 arrival 开始播放。
- **静态约束**：监听所有请求，无 4xx/5xx、无失败请求、无外部域名请求；DOM 中无外链 script/style/img；self-hosted 字体全部 loaded；页面文本无邮箱 / 年龄 / 城市 / 粉丝数等字段。站点共 32 个文件、7.78 MB（含全部音频 3.52MB、背景 1.57MB、雪堆 2.0MB、字体 0.5MB）。

## 2 · 视觉与动效 QA

- 干净成品截图（无验收台按钮）：[`screenshots/final/`](../screenshots/final/)
  - 手机：`ALMOST` 词成形、第三档崩解瞬间、第三档刷新指引、表白页待拼、完成定格；
  - 平板：完成定格；
  - 桌面 1440×900：`ALMOST`、第三档刷新指引、待拼、完成定格。
- 总览：[`screenshots/final/contact-sheet.jpg`](../screenshots/final/contact-sheet.jpg)。
- 多视口巡检（?demo=1，含验收台）：[`screenshots/viewports/`](../screenshots/viewports/)；覆盖 390×844、360×740、320×640、768×1024、844×390、1440×900、1920×1080。
- 自动验收过程截图：[`screenshots/qa/`](../screenshots/qa/)（保底过渡、三档 CTA、拖拽过程、显现、完成、自动播放锁定提示等）。
- 美术原始预览：`screenshots/art/`（四张背景 2×2 总览、三档雪堆真实尺寸比例与 390 真机叠放预览）。

人工目视结论：
- 深蓝雪夜、月色、雪松、极光与雪原整体统一，失败页更暗更冷，成功页更亮更稳；所有主要文字叠在暗 / 雪原区域，清晰可读。
- 雪堆是三档独立渲染的真实大图，颗粒、冰蓝阴影、轮廓光与背景融合；第三档明显最大。
- 6 块冰牌风格统一（磨砂冰晶 + 银挂环 + 冰花蚀纹），高矮错落，三块落定后长垂线、冷光横向连线与 `仅你可见` 书法形成完整的定格构图。
- 消融：WebGL 溶解 + 粒子 / 冰片 / 雪雾 / 涟漪 / 残光；第三档有全屏风雪流线；不是静态淡出。
- 过渡：夜空 → 雪渐密、环绕 → 汇聚 + 亮核短暂停顿 → 绽放淡入成功页；逐帧查看通过。
- 动态过程另有手工浏览器观察（真实播放而非冻结帧）；`screenshots/final/02-mobile-miss-burst.png` 是冻结在第三档爆发中段的静态代表帧（真实播放中间白亮闪光会快速衰减，建议直接观看本地动画）。

## 3 · 音频验收（独立交付复核）

声学剪辑交付了独立验收脚本：`tools/audio/verify_audio.py` → ALL CHECKS PASSED / 0 failed。

| 文件 | 源 | 时长 | 关键点 | 响度 / 真峰值 |
|---|---|---:|---|---|
| `tier1.mp3` | Take Me Hand（138.34–164.50s） | 26.16s | drop 11.74s（实测 11.73–11.74） | −15.8 LUFS / −6.3 dBTP |
| `tier2.mp3` | Closer（180.42–209.00s） | 28.58s | drop 11.80s（实测 11.80） | −14.4 LUFS / −6.2 dBTP |
| `tier3.mp3` | 群青（27.46–57.00s） | 29.54s | drop 12.08s（实测 12.089）；accent 13.01s | −13.0 LUFS / −4.5 dBTP |
| `arrival.mp3` | golden hour（42.38–90.60s） | 48.22s | bloom 3.80s（flux 峰 3.808）、hush 3.44s | −15.5 LUFS / −8.1 dBTP |
| `finale.mp3` | golden hour（122.20–143.00s） | 20.80s | hit 0.06s；revealBeats 0.505 / 1.623 / 2.581 / 3.997 | −13.3 LUFS / −6.7 dBTP |

全部 192kbps CBR / 44.1kHz / stereo，合计 3.52MB；未二次限幅（仅线性响度校正，无削波）；两首源文件原有热母带失真比例极小，已在 `docs/AUDIO.md` 中披露。详细证据、源内偏移、能量/起音图见 [`docs/AUDIO.md`](AUDIO.md) 与 `tools/audio/analysis/`。

## 4 · 未覆盖 / 已知限制（如实说明）

1. **浏览器实机**：本机只有 Edge / Chromium 自动化验证；没有真机 iOS Safari、Firefox、Android 实机。代码用标准 Pointer Events / WebGL1 / Canvas 2D / CSS 自定义属性，没有私有 API；公开地址已部署，如需重点验证 Safari，可直接在真机打开复测。
2. **人工听感**：自动化只能核对音频时间、响度、显隐与拍点偏移；三首曲目与雪夜 / 表白氛围的听感匹配度，请你实际试听后在验收中确认（可以随时换歌或换段落，`manifest.json` 与 `tools/audio/build_audio.py` 支持重建）。
3. **音乐公开授权**：曲目来自你本地 `G:\MUSIC2` 并在你授权下使用；用户说「继续吧」后已随站点公开发布。录音的公开传播 / 商用授权仍属需要用户确认的外部版权事项，不属于技术 QA；若要下架或换曲，替换 `site/assets/audio/` 中 5 段并重跑验证即可。
4. **持久化范围**：纯静态 localStorage；无痕 / 清缓存 / 换浏览器 / 换设备会回到新访客状态，这是规格已接受的客观限制。`done` 为额外键；`reached` 是永久保持的关键，不受 `done` 影响。
5. **后台标签页**：浏览器会节流后台 rAF，计时以页面时钟为准，切回后可能直接跳过中间画面；这是正常浏览器行为，不影响正常前台体验。
6. **演示台**：仅 `?demo=1` 出现；自动化演示中「模拟随机命中」是强制命中演示，正式入口仍是 25% 随机 + 第 4 次保底（边界与序列已自动测）。
7. **音效**：除 5 首背景音乐外，另有很轻的 WebAudio 合成音效（落定冰晶轻响、断线柔响、消融 / 定格泛音）；它们不依赖外部文件，且和音乐一起受静音 / 解锁状态控制。若你希望完全关闭 SFX，可以再改。
8. **文件体积 / 公开网络**：站点 7.78MB；首屏会用到的资源约 1–2MB，外加按需加载的音频 / 雪堆。公开 GitHub Pages 能正常提供 206 分段音频；本机到 GitHub Pages/Fastly 的延迟会波动（发布时曾观察到偶发 7–25 秒 TTFB），重试 / 等待后恢复。如果希望更小可以再转 AVIF / 压缩音频，但会牺牲一点画质 / 听感。

## 5 · 变更记录

- 2026-12-19：完成本地验收版；接入 4 张背景、3 张雪堆、5 段音频与 manifest、本地字体；实现完整状态机 / 三档时间轴 / 粒子消融 / 过渡 / 6 吊牌拖拽与键盘 / 严格显现 / 持久化 / 验收台 / 自动播放解锁；本地自动验收 17/17 通过；生成最终截图与记录（当时尚未推送）。
- 2026-12-19（发布）：用户说「继续吧」；创建公开仓库 `YqO97/snow-letter`，提交 `ccf6c01` 并由 GitHub Actions run 50469787463 部署成功。公开地址完整回归 **17/17**（报告 base 为公开 URL），真实 HTTPS 冒烟 **5/5**（72 请求全成功）；回写文档与公开运行证据，`site/` 未改。
