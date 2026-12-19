# 雪夜来信 · SNOW LETTER

> 一场只落在你屏幕里的雪。
> 表面是一次随机抽签；没中，就看字母在风雪里聚成 `NOT YET / CLOSER / ALMOST`，看雪堆在重拍里崩解升华；连续三次没中，第四次一定落进表白页——访客亲手把「我 / 喜欢 / 你」三块冰牌拖到雪地里连起来，最后「仅你可见」自己浮现。

**当前状态：已发布上线 → [https://yqo97.github.io/snow-letter/](https://yqo97.github.io/snow-letter/)**（公开仓库：[YqO97/snow-letter](https://github.com/YqO97/snow-letter)）。2026-12-19 公开地址完整回归 **17 / 17 通过**；本地预览仍保留在 `http://127.0.0.1:8765/`。发布与回滚记录见 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)。

![预览总览](screenshots/final/contact-sheet.jpg)

---

## 1 · 现在就能看

| 项目 | 地址 / 位置 |
|---|---|
| **正式体验（公开 · GitHub Pages）** | **https://yqo97.github.io/snow-letter/** |
| **验收台（公开，加 `?demo=1`）** | **https://yqo97.github.io/snow-letter/?demo=1** |
| 公开仓库（源码 / 发布记录） | <https://github.com/YqO97/snow-letter> |
| 正式体验（本地） | **http://127.0.0.1:8765/** |
| 验收台（本地） | **http://127.0.0.1:8765/?demo=1** |
| 项目文件夹 | `G:\dsh-workspace\default-workspace\snow-confess` |
| 纯静态站点根目录 | `site/`（可整目录直接发布） |
| 本地服务推荐启动方式 | 双击 [`start-preview.cmd`](start-preview.cmd)；或在本目录运行 `npm run serve` |
| 重启本地服务 | 双击 [`restart-preview.cmd`](restart-preview.cmd)；或在命令行结束占用 8765 的进程后 `npm run serve` |
| 自动化验收 | `npm test`（需本机有 Edge 与已安装的 `playwright-core`；当前本机已装好） |
| 公开地址冒烟验收 | `npm run test:public`（真实 HTTPS；报告 [`public-smoke-report.json`](tools/tests/public-smoke-report.json)） |

> 公开体验请直接用上面的 `https://yqo97.github.io/snow-letter/`。本地预览服务只监听 `127.0.0.1:8765`，所以只在本机可访问。建议用 Edge / Chrome 打开。
> 想在真机手机上看：在项目目录运行 `node tools/serve.mjs 8765 0.0.0.0`，手机与电脑连同一个 Wi‑Fi，打开 `http://电脑的局域网IP:8765/`（Windows 防火墙若弹窗需允许 Node.js）。

### 声音怎么开

浏览器（尤其手机）默认会拦截带声音的自动播放。页面已经处理：

- 右上角胶囊按钮会显示 **「轻触开启声音」**，并轻轻呼吸提示；轻触它，或轻触页面任意位置，声音就会从**当前时间点对齐**接入，不会从头乱播。
- 成功解锁后，按钮显示 **「雪夜有声」**（带跳动音量条）；再点一下静音 / 取消静音，不会影响播放进度。
- 音乐在字母碎成雪的那一刻（约第 6.8 秒）进入；失败页重拍在 18.5–18.9 秒左右；**第 4 次保底与随机中奖**都会先走约 4.9 秒的雪夜过渡，配乐正好在过渡里蓄势、在绽放处落下。
- 点击失败页的刷新指引触发下一次判定时，声音解锁状态会保留；手动刷新页面后若被浏览器再次拦截，会重新出现「轻触开启声音」，点一下即可。

如果声音一直没响，检查右上角按钮状态：显示「轻触开启声音」= 尚未解锁；显示「声音未载入」= 音频请求失败，可再点重试或检查网络 / 控制台。页面不存在静默失败。

---

## 2 · 一分钟验收路线

推荐直接打开验收台：公开 **https://yqo97.github.io/snow-letter/?demo=1**，本地 **http://127.0.0.1:8765/?demo=1**（验收台只在带 `?demo=1` 时出现，正式链接没有它；它只帮你直达某档 / 模拟命中，不改变正式逻辑）。

1. **三档没中页**：点验收台的 `03 ALMOST`（或 `01 NOT YET` / `02 CLOSER`），看字母无规则落下 → 聚成英文 → 消散成光点转雪 → 雪堆从小到大 → 蓄力震颤、透亮 → 重拍消融、粒子升华、水光涟漪 → 刷新指引浮现。三次雪堆分别为小 / 中 / 大，消融逐次增强；第三档「最炸」，刷新指引最强。
2. **第 4 次必中**：在 `03 ALMOST` 的刷新指引出现后点击它（或在验收台点「第 4 次保底」）。先看雪夜过渡（夜空 → 雪由少到密 → 雪光汇聚、短暂停住 → 绽放），再进入表白页。
3. **随机命中**：验收台点「模拟随机命中」，同样先走雪夜过渡，再进表白页。
4. **表白页拖拽**：把「我」「喜欢」「你」依次拖进雪地上发光的雪圈。可故意先把「等 / 雪 / 灯」或「喜欢 / 你」拖到雪圈上——细线会断开缩回、轻雪散开、吊牌飘回原位，没有生硬报错，可立刻再试。正确时细线亮起、吊牌固定在雪圈上。
5. **严格显现**：第三块落定后，按音乐拍点依次亮起 **我 → 喜欢 → 你 →「仅你可见」自动浮现**；`仅你可见` 不是吊牌、不用拖。最后定格完整句：**我喜欢你，仅你可见**。
6. **刷新保持**：拼完后按浏览器刷新，仍然是表白页且保留定格；未拼完时刷新也仍是表白页（会回到待拼状态，不再抽签）。
7. **真实概率**：验收台点「重置为新访客 · 清空本地进度」或使用无痕窗口。正式链接每次进入 / 点击刷新指引 / 手动刷新，都按 `Math.random() < 0.25` 判定；连续 3 次未中后，第 4 次必进表白页。验收台的重置按钮只清 localStorage 并重新载入正式入口。

更细的逐项对照表见 [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md)。

---

## 3 · 规格对照：已经做到的

### 概率、保底与本地计数

- 入口判定完全使用 `localStorage` + 入口调用次数，不依赖 `beforeunload` / 刷新事件：
  - `snow_confess_miss_count_v1`：连续未中 0–3；
  - `snow_confess_reached_v1`：到达过表白页则为 `'true'`；
  - 额外一项 `snow_confess_done_v1`：记录句子已拼成，刷新直接定格展示（`reached` 仍是永久保持的关键）。
- 流程：`reached === 'true'` → 永远表白页；否则 `miss_count >= 3` → 第 4 次保底 + 雪夜过渡；否则 `Math.random() < 0.25` → 命中 + 雪夜过渡；不中则 `miss_count += 1` → 对应 1 / 2 / 3 档。
- 命中或保底时：写 `reached='true'`、`miss_count='0'`、清空 `done`；三档没中页只负责展示与提示，不在展示时重复加计数。
- 手动刷新浏览器 = 新入口判定；点击刷新指引 = 同文档内完成 0.42 秒冷色雪雾收场后做一次新入口判定（保留声音解锁，不白屏）。
- 验收台只存在于 `?demo=1`；正式 URL 没有测试入口、没有概率覆盖。

### 三档失败页

| 档位 | 拼出的英文 | 雪堆显示宽度（390 宽手机） | 刷新指引文案 | 音乐 |
|---|---|---:|---|---|
| 第 1 次 | `NOT YET` | 172 CSS px（小） | 刷新，再等一场雪 | Take Me Hand · drop 11.74s |
| 第 2 次 | `CLOSER` | 258 CSS px（中） | 再刷新一次，雪更近了 | Closer · drop 11.80s |
| 第 3 次 | `ALMOST` | 312 CSS px（大、接近临界） | 最后刷新一次，有些话藏不住了 | 群青 · drop 12.08s |

- 随机字母为大小写混合 A–Z，无规则下落、错位、飘散；目标词由字母聚拢而成，停留后碎成光点转为雪；中文拒绝文案不出现。
- 雪堆不是简单缩放同一团：三张 Blender 渲染的雪堆素材（内容宽 800 / 1140 / 1480 px）分别制作；三档消融参数独立：粒子 360→680→1180、冰片 26→64→150、涟漪范围 118→182→270，另有第三档专属全屏风雪流线。
- 雪堆的消融不是淡出：WebGL 溶解着色器从内部开始蚀刻、冰晶碎裂成片，叠加边缘透光、雪尘、冰片、雪雾、反重力闪晶、底部水光 / 涟漪、残光与残雪；结束后还保留约 4–6 秒的冷色余辉再退场。
- 三档刷新指引都在粒子散开到峰值之后淡入（`DROP + 2.15 / 2.05 / 1.85s`）；第三档用更粗字重、香槟银金点缀、呼吸光晕与更强按钮。
- 刷新后下一次开场由约 0.42 秒的冷色雪雾 / 近黑场承接，并保留上一次消融的冷色残光，不会突兀白屏。
- 音画同步：视觉时钟与音频片段起点对齐；`DROP = 6.8s + manifest.drop`，分别为 18.54 / 18.60 / 18.88 秒；重拍位置和逐词显现拍点均由实际 MP3 的起音 / 能量曲线分析得到，不是凭感觉切歌（详见 [`docs/AUDIO.md`](docs/AUDIO.md)）。

### 表白页

- 固定 6 块悬挂冰牌，高低错落、轻微摆动：
  - 正确 3 块：**我**（方形冰牌）、**喜欢**（宽冰牌）、**你**（心形冰牌）；
  - 干扰 3 块：**等**（叶形）、**雪**（六边形冰晶）、**灯**（圆形）。
- 六块牌均为内联 SVG + 霜噪纹理手工绘制：磨砂冰体、银质挂环、双层冰缘、冰花蚀纹、冷光高光；不依赖外部贴图。
- 拖拽：任意牌都可被抓起；拖到下方雪地星芒锚点附近才尝试连接；正确则吊牌滑到雪圈、冷光细线固定并点亮横向连线；干扰牌或顺序不对则「细线断开缩回 + 轻雪散开 + 吊牌飘回原位 + 一句轻声提示」，没有红色报错 / 生硬弹窗，可马上重试。丢在远处雪地则安静飘回。
- 严格显现：三块都落定后，按成曲的拍点依次点亮：
  `我 (0.505s) → 喜欢 (1.623s) → 你 (2.581s) → 仅你可见 (3.997s)`。
  `仅你可见` 是独立的四字书法文字，自动逐字浮现，不参与拖拽、不是吊牌；`我 / 喜欢 / 你` 先各自落定，之后才轮到它。
- 定格：`我喜欢你，仅你可见`；轻点主题句 `雪落给所有人，这句话只落在你的屏幕里。` 在下方淡入，不打断体验。之后可点很小的「再拼一次」，重置拼句但保持表白页（不重新抽签）。
- 持久化：到达后刷新 / 重开不再抽签；完成态刷新直接保留完整定格；未完成刷新回到待拼表白页。
- 键盘可玩：Tab 聚焦字牌，Enter / 空格尝试放入当前雪圈（正确落定、错误轻柔回位），不是只支持鼠标 / 触屏。
- 可访问性：`aria-live` 同步宣布英文词、落定、柔和断线提示与完整句；按钮有可读标签、44px 左右触控尺寸、焦点样式；`prefers-reduced-motion` 下减少粒子与晃动、保留完整流程与结果。

### 美术与素材

- 背景：四张原创雪夜场景（失败竖 / 横、表白竖 / 横），由 `tools/art/` 的 Python 程序化绘制 + 后期完成；不是外链素材，也无文字 / 水印 / 人物。失败页偏冷、偏暗、偏散；表白页更亮、更稳、暖银月光与极光更足。
- 雪堆：三张透明 PNG 来自 Blender 渲染 + OIDN 降噪 + Pillow 后期，透明底、自然风塑雪脊、颗粒与轮廓冷光；不是规则几何补贴图。尺寸与预览见 [`docs/ART.md`](docs/ART.md) 和 [`screenshots/art/`](screenshots/art/)。
- 雪花与粒子全部运行时用 Canvas 现画预渲染成精灵，不依赖外链白点图：六出枝晶、羽状晶、六角冰板、四芒星、近景虚焦雪片、柔光雪尘等；避免「千篇一律的小圆点」。
- 字体：全部本地自托管（OFL 授权）：`Noto Serif SC`（正文 / 字牌）、`Ma Shan Zheng`（仅你可见）、`Cormorant Garamond`（英文目标词 & 微文案），子集只包含页面实际用到的字形，无 Google Fonts 等运行时外链。字体通过 `tools/fetch_fonts.py` 可重建。

### 音乐（已获你授权由我决定）

用户此前把 `G:\MUSIC2` 中转格式 / 解密出的本地音乐授权用于本项目；本轮选定并完成：

| 用途 | 曲目 | 源内起止 | 片段 | 关键拍点（相对片段起点） | 页面时间线 |
|---|---|---|---:|---|---|
| 第 1 次 NOT YET | Cécile Corbel、DAISHI DANCE《Take Me Hand》 | 138.34–164.50s | 26.16s | `drop 11.74s`（源 150.08） | 音乐 6.8s 入，18.54s 消融 |
| 第 2 次 CLOSER | The Chainsmokers、Halsey《Closer》 | 180.42–209.00s | 28.58s | `drop 11.80s`（源 192.22） | 音乐 6.8s 入，18.60s 消融 |
| 第 3 次 ALMOST | YOASOBI《群青》 | 27.46–57.00s | 29.54s | `drop 12.08s`（源 39.54）；accent 13.01s | 音乐 6.8s 入，18.88s 消融 |
| 中奖 / 保底过渡 + 表白页待拼 | JVKE《golden hour》 | 42.38–90.60s | 48.22s | `bloom 3.80s`、`hush 3.44s`、`hushTrough 3.645s` | 过渡从 0s 起，3.80s 绽放并淡入表白页 |
| 完成定格 | JVKE《golden hour》高潮段 | 122.20–143.00s | 20.80s | `hit 0.06s`；`revealBeats [0.505, 1.623, 2.581, 3.997]` | 第三块落定后即时切入，逐词显现 |

- 5 段 MP3 均为 192kbps CBR / 44.1kHz / stereo；总体 3.52MB。响度阶梯：tier1 −15.8 → tier2 −14.4 → tier3 −13.0 LUFS（每档 +1.4 LU），arrival −15.5，finale −13.3 LUFS；真峰值 −8.1 … −4.5 dBTP，无削波。
- 全部文件在 [`site/assets/audio/`](site/assets/audio/)，节拍清单 [`manifest.json`](site/assets/audio/manifest.json) 是前端唯一依据；源内起止、剪辑理由、起音 / 能量 / 响度证据、复现脚本均在 [`docs/AUDIO.md`](docs/AUDIO.md) 与 `tools/audio/`。
- 音频文件来自您本地的已转换音乐，按您对本次项目的授权随站点公开在 GitHub Pages；这些录音的**公开传播 / 商用授权仍属于需要您确认的外部版权事项**。若后续需要下架或换曲，可替换 `site/assets/audio/` 中 5 段 MP3 并重跑音频验证与自动验收。

### 提醒与边界

- 纯静态、无后端、无账号、无收集任何个人信息；除了三个带前缀的 localStorage 键之外不保存任何东西。
- 无痕模式 / 清缓存会归零计数，这是纯静态网页的客观限制。
- 已在 Windows Edge 159（Chromium 内核）下以 390×844、360×740、320×640、768×1024、844×390、1440×900、1920×1080 验收；公开 GitHub Pages 地址上也完成了完整 17 项回归与真实 HTTPS 冒烟。手机端为 Chromium 设备仿真 + 触屏拖拽事件测试；**尚未在真机 iOS Safari / Firefox / 实体手机上实机验证**（代码已避免依赖私有 API；WebGL 不可用时雪堆有 2D 回退）。
- 音乐版权仍属原权利人，公开使用授权需由您确认；GitHub 仓库与 Pages 已按您的「继续」发布，后续更新 / 回滚见 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)。

---

## 4 · 验收、测试与截图

- 自动验收：`npm test`。**本地与公开地址各跑一轮，均为 17 / 17 通过**。最新一轮 `tools/tests/last-report.json` 记录的是公开地址 `https://yqo97.github.io/snow-letter`（2026-12-19 17:30 +08）；本地那一轮保存在 `tools/tests/local-report.json`，日志为 `last-run.log` / `local-run.log`。测试脚本：`tools/tests/run-tests.mjs`；详细说明见 [`docs/QA.md`](docs/QA.md)。
- 公开地址真实 HTTPS 冒烟：`npm run test:public` → **5 / 5 阶段通过**；72 个同源请求全部 200 / 206，0 失败、0 外链、0 页面报错。报告 [`tools/tests/public-smoke-report.json`](tools/tests/public-smoke-report.json)，截图 [`screenshots/deploy/`](screenshots/deploy/)。
- 人工验收清单：[`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md)。
- 干净成品截图（无验收台按钮）：[`screenshots/final/`](screenshots/final/)；总览 [`contact-sheet.jpg`](screenshots/final/contact-sheet.jpg)。
- 多视口巡检截图：[`screenshots/viewports/`](screenshots/viewports/)；美术原始预览：[`screenshots/art/`](screenshots/art/)；自动验收截图：[`screenshots/qa/`](screenshots/qa/)（最新一轮来自公开地址）；公开冒烟截图：[`screenshots/deploy/`](screenshots/deploy/)。
- 音频独立验收：`tools/audio/verify_audio.py`（声学工程师交付，ALL CHECKS PASSED）；美术资产用 Pillow 读回尺寸 / alpha 自检（`docs/ART.md`）。

---

## 5 · 目录结构

```text
snow-confess/
├─ start-preview.cmd / restart-preview.cmd   # 一键启动 / 重启本地预览
├─ package.json                              # npm run serve / test / test:public（仅测试需要 playwright-core）
├─ site/                                     # 可直接发布到 GitHub Pages 的纯静态目录
│  ├─ index.html
│  ├─ favicon.svg
│  ├─ css/main.css
│  ├─ js/{config,snow,mound,letters,transition,audio,app}.js
│  └─ assets/{audio,img,fonts}/               # 全本地资源，无外链
├─ tools/
│  ├─ serve.mjs                              # 零依赖静态服务器（支持 Range）
│  ├─ start-preview.ps1
│  ├─ fetch_fonts.py / make_noise.py / make_contact_sheet.py
│  ├─ audio/                                 # 剪辑、重拍分析、波形图、独立验收脚本
│  ├─ art/                                   # 背景绘制、雪堆 Blender 场景、后期与校验
│  └─ tests/                                 # Playwright 自动验收 + 公开 HTTPS 冒烟 + 视口/演示诊断脚本
├─ docs/
│  ├─ ACCEPTANCE.md                          # 人工验收清单
│  ├─ QA.md                                  # 自动化 / 视觉 / 兼容性报告
│  ├─ DEPLOYMENT.md                          # 已执行：发布参数、运行记录、验收与回滚
│  ├─ AUDIO.md / ART.md                      # 音乐 / 美术来源、证据与复现
│  └─ DESIGN_BRIEF.md                        # 制作总纲
├─ screenshots/{final,viewports,art,qa,deploy}/
└─ .github/workflows/pages.yml               # 已执行：push main 自动上传 site/ 并部署 Pages
```

---

## 6 · 重启本地服务（三种方式）

1. **双击** [`restart-preview.cmd`](restart-preview.cmd) —— 自动结束占用 8765 的预览进程，重新在后台启动并打开浏览器。
2. 在本目录打开终端：`npm run serve`（等价于 `node tools/serve.mjs 8765 127.0.0.1`）；按 Ctrl+C 停掉前台服务。
3. 没有 Node.js 时：`python -m http.server 8765 --bind 127.0.0.1 --directory site`。

前两种都只需要 Node.js，无需 `npm install`（项目运行时零依赖；`npm install` 只用于自动验收的 Playwright）。`start-preview.cmd` 如果发现端口已有服务会直接打开页面，不会重复启动。端口被占或要换端口：`node tools/serve.mjs 8777 127.0.0.1`。

---

## 7 · 上线后更新 / 回滚

1. 公开体验：**https://yqo97.github.io/snow-letter/**；验收台加 `?demo=1`。
2. 更新：改 `site/` 后提交到 `main`，[`pages.yml`](.github/workflows/pages.yml) 会自动重新上传 `site/` 并部署。Pages 默认缓存约 10 分钟；若没立即看到改动，可加临时 `?v=...` 查询参数或硬刷新。
3. 回滚：在 Actions 里重新运行上一个成功部署的 commit；或 revert 后重新提交。详细发布参数、运行 ID、公开验收记录和未做的真机手测项见 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)。
