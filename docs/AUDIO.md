# 音频剪辑与节拍清单 · AUDIO

> 产出：`site/assets/audio/{tier1,tier2,tier3,arrival,finale}.mp3` + `site/assets/audio/manifest.json`
> 可复现脚本：`tools/audio/`　·　分析证据与图表：`tools/audio/analysis/`
> 素材：`G:\MUSIC2` 本地 MP3（用户已授权）　·　工具：ffmpeg / ffprobe 9.1 + Python 3.12 / numpy / Pillow
> 所有 `drop` / `bloom` / `hush` / `revealBeats` 都是**相对成片片段起点（0 s = 第一帧）**的秒数；`sourceXxx` 是原 MP3 内的秒数。

---

## 1. 交付速览

| 成片 | 用途 / 情绪 | 源曲 | 源内起止 (s) | 时长 (s) | 关键时间点（片段内 s） | 响度 LUFS | 真峰值 dBTP | 码率 | 大小 |
|---|---|---|---|---|---|---|---|---|---|
| `tier1.mp3` | NOT YET · 最轻盈 | Cécile Corbel、DAISHI DANCE《Take Me Hand》 | 138.34 → 164.50 | 26.16 | **drop 11.74**（6.8+drop = 18.54） | −15.8 | −6.3 | 192.6 kbps | 615 KB |
| `tier2.mp3` | CLOSER · 重拍更明显，居中 | The Chainsmokers、Halsey《Closer》 | 180.42 → 209.00 | 28.58 | **drop 11.80**（18.60） | −14.4 | −6.2 | 192.6 kbps | 672 KB |
| `tier3.mp3` | ALMOST · 最强爆发 | YOASOBI《群青》 | 27.46 → 57.00 | 29.54 | **drop 12.08**（18.88）；副重拍 `accent` 13.01 | −13.0 | −4.5 | 192.4 kbps | 694 KB |
| `arrival.mp3` | 雪夜过渡 + 表白页待拼背景 | JVKE《golden hour》 | 42.38 → 90.60 | 48.22 | **bloom 3.80**；`hush` 3.44（`hushStart` 3.22，谷底 3.645）；`lift` 0.72 | −15.5 | −8.1 | 192.3 kbps | 1132 KB |
| `finale.mp3` | 完成定格 · 最强高潮段 | JVKE《golden hour》 | 122.20 → 143.00 | 20.80 | **hit 0.06**；**revealBeats [0.505, 1.623, 2.581, 3.997]** | −13.3 | −6.7 | 192.8 kbps | 489 KB |

- 5 首合计 **3,688,665 B ≈ 3.52 MB**（预算 ≤ 18 MB）；全部 **MP3 / 44.1 kHz / stereo / 约 192 kbps CBR**。
- 全部为 **纯线性衰减增益** 到目标响度（源母带本身很热：−8.7…−5.7 LUFS、真峰值 +0.3…+1.3 dBTP），**没有使用 limiter**，不引入限幅抽吸；输出真峰值最高 −4.5 dBTP，离 −1 dBTP 上限还有 ≥ 3.5 dB 余量。
- `drop` 在最终 MP3 上复核：`tier1` 11.740（Δ 0.000）、`tier2` 11.800（Δ 0.000）、`tier3` 12.089（Δ +0.009）；`tier3` 副重拍 13.017（Δ +0.007）；`arrival` bloom 的 RMS 跃升在 3.785（Δ −0.015）、通量峰 3.808（Δ +0.008）；`finale` 四个 `revealBeats` 的起音峰全部命中（Δ ≤ 0.010）。**均 ≤ ±0.015 s，优于 ±0.03 s 要求。**
- 响度阶梯：tier1 −15.8 → tier2 −14.4 → tier3 −13.0（每档 +1.4 LU，听感由轻到强）；arrival −15.5（与 tier1 同档，待拼背景不抢戏）；finale −13.3（与 tier3 同档，定格高潮）。五首全部落在 2.8 LU 窗口内，切换不跳音量。

> 证据图：`tools/audio/analysis/final_tier1_annotated.png`、`final_tier2_annotated.png`、`final_tier3_annotated.png`、`final_arrival_annotated.png`、`final_finale_annotated.png`、`summary_loudness.png`（均为**最终 MP3 解码后**实测）。

---

## 2. 方法与判定规则（可复核）

1. **解码**：ffmpeg 把源/成片解成 44.1 kHz stereo float32（构建）或 22.05 kHz mono（分析）；全程用 Python `subprocess` 参数列表，中文文件名无编码问题。
2. **能量**：短时 RMS，最终 MP3 上 10 ms hop、20 ms 平滑（图表为 20 ms hop、60 ms 平滑），单位 dBFS。
3. **起音（onset）**：STFT `nfft=2048 / hop=220`（22.05 kHz 下 10 ms）、Hann 窗；对幅度谱取 `log1p(50·|X|)`，正向差分后对频点求均值 = **谱通量**；再做 3 帧（30 ms）平滑、按全曲最大值归一化。`flux` 峰即“起音峰”。
4. **分频段**：同一 STFT 求 30–160 Hz（底鼓/贝斯，`low`）与 2–9 kHz（镲片/空气感，`high`）能量，辅助判断“重拍是否真的落地”。
5. **drop 定义**：一段安静/拆解/停顿之后，**第一个强起音峰 + RMS 台阶跳升**所在时刻（10 ms 分辨率，误差 ±0.015 s）。同时记录副重拍 `accent`。
6. **粗读 / 定向**：`analyze_sources.py` 先用 50 ms 能量 + 1.2 s 窗能量抬升候选 + 24 s 局部 BPM 给全曲地图；`zoom.py / inspect_ranges.py` 做 20–125 ms 细看；`beatgrid.py / lowonsets.py` 用自相关/梳状拟合求拍网格与重拍相位；最后 `build_audio.py` 构建，`verify_audio.py` **只读最终 MP3** 重新独立验收。

脚本一览（`tools/audio/`）：

| 脚本 | 作用 |
|---|---|
| `audio_common.py` | 路径、ffmpeg/ffprobe、解码、STFT、RMS、谱通量、tempo、JSON |
| `analyze_sources.py` | 通读 4 首源曲 → `analysis/source_*.json` + `source_summary.txt` |
| `inspect_ranges.py` / `zoom.py` / `onsets_in.py` | 0.25 s / 20 ms / 起音峰级别的细看工具 |
| `beatgrid.py` / `lowonsets.py` / `acpeaks.py` | 拍网格、低频重拍、自相关 tempo 峰 |
| `measure_windows.py` | 候选源窗口的 ebur128 响度/真峰值 |
| **`build_audio.py`** | **唯一构建入口**：剪切→淡入淡出→响度增益→192k MP3→复核→`manifest.json` |
| `verify_audio.py` | 独立验收：ffprobe、ebur128、manifest 约束、最终 MP3 起音/能量再检测、防爆音边缘 |
| `make_charts.py` | 用最终 MP3 + manifest 画 5 张标注图 + 1 张总览图 |

---

## 3. 三档失败页卡点曲

### 3.1 `tier1.mp3` — NOT YET ·《Take Me Hand》· 最轻盈

| 项 | 值 |
|---|---|
| 源文件 | `G:\MUSIC2\Cécile Corbel、DAISHI DANCE - Take Me Hand.mp3` |
| 源内起止 | **138.34 → 164.50 s**（26.16 s） |
| drop（片段内） | **11.74 s** ⟵ 源内 **150.08 s**；`6.8 + 11.74 = 18.54 s`（∈ 18.4–20.0） |
| 蓄力窗口 | 9.94 → 11.74 s（源 148.28 → 150.08）：长渐弱 → 近静音 → 命中 |
| drop 后余韵 | **14.42 s**（11.74 → 26.16） |
| 淡入 / 淡出 | 0.08 s（sin²）/ 4.50 s（cos²，21.66 → 26.16，源 160.00 → 164.50） |
| 响度（最终 MP3） | **I = −15.8 LUFS**，LRA 8.1 LU，**TP −6.3 dBTP**；源窗口 −8.7 LUFS / +0.3 dBTP，增益 **−6.80 dB**（无 limiter） |
| 文件 | 192.6 kbps CBR · 44.1 kHz · stereo · **629,841 B（615 KB）** |
| 最终 MP3 复核 | 通量峰 **11.740 s（Δ 0.000）**；1.5 s 前 RMS −36.6 dBFS → 1.0 s 后 −14.1 dBFS（**+22.5 dB**） |

**为什么剪 138.34 → 164.50 / 为什么是 150.08**

- 《Take Me Hand》在 119–149 s 是一段安静的分解段落（每秒 RMS −12…−15 dBFS），**150.08 s 是整首歌最干净的一次“停顿 → 副歌”**：149.50–150.02 s 20 ms RMS 约 **−46 dBFS**（数字静音级），150.04 起能量出现，150.08 谱通量峰 1.00，150.24 已到 −7.0 dBFS。它比另一个候选（90.08 s，前一段热副歌尾巴 + 停顿）更适合“最温柔”的 tier1：前 12 s 是安静铺底，drop 后是 `Take Me Hand` 最饱满但不炸的终段副歌。
- **起点 138.34 s**：此处处于 138.30–138.40 的 −18 dBFS 气口；紧跟的 138.42 s 是一个乐句起音（flux 0.92，源内 RMS 从 −18.3 → −12.8 dBFS）。0.08 s 淡入正好落在气口里，把“从半句歌词切进去”的硬边抹掉，又完全保留 138.42 s 的起音。随后 139.44 s 又起一个 −8.2 dBFS 的乐句，音乐是自然往前走的。
- **蓄力**：148.3 s 起 RMS 从 −23 dBFS 一路滑到 149.0 的 −34、149.5 的 −41、149.75 的 −46；drop 前 1.8 s 是完整的“吸一口气 → 近静音 → 释放”，不是突然截断。
- **收尾**：150.08 → 160.0 约 10 s 为完整副歌；160.0 s 起做 4.5 s cos² 淡出，164.50 s 结束在下一段转场之前（源 164.9–165.4 自然回落），不切半句。淡出从 drop+10.0 s 才开始，**不碰蓄力与爆发段**。

### 3.2 `tier2.mp3` — CLOSER ·《Closer》· 重拍更明显

| 项 | 值 |
|---|---|
| 源文件 | `G:\MUSIC2\The Chainsmokers、Halsey - Closer.mp3` |
| 源内起止 | **180.42 → 209.00 s**（28.58 s） |
| drop（片段内） | **11.80 s** ⟵ 源内 **192.22 s**；`6.8 + 11.80 = 18.60 s` |
| 蓄力窗口 | 10.00 → 11.80 s（源 190.42 → 192.22）：pre-chorus 抬升 + 短回落 + 重拍 |
| drop 后余韵 | **16.78 s**（11.80 → 28.58） |
| 淡入 / 淡出 | 0.18 s / 5.00 s（23.58 → 28.58，源 204.00 → 209.00） |
| 响度（最终 MP3） | **I = −14.4 LUFS**，LRA 4.0 LU，**TP −6.2 dBTP**；源窗口 −7.0 LUFS / +1.3 dBTP，增益 **−7.10 dB**（无 limiter） |
| 文件 | 192.6 kbps CBR · 44.1 kHz · stereo · **688,120 B（672 KB）** |
| 最终 MP3 复核 | 通量峰 **11.800 s（Δ 0.000）**；1.5 s 前 −16.0 dBFS → 1.0 s 后 −13.3 dBFS（**+2.74 dB**）；低频 30–160 Hz 同时在 192.24 s 抬升 |

**为什么剪 180.42 → 209.00 / 为什么是 192.22**

- 《Closer》全曲最响、最持续的一段是 **192.2 → 232.8 s 的最终副歌**（每秒 RMS ≈ −5.6 dBFS），比第一段 drop 区（约 100.3 s 起，之后多在 −9…−11 dBFS 的稀疏 future-bass 段）响约 4–5 dB、鼓组更满。选它作为 CLOSER 的“重拍更明显”高潮更合理。
- **192.22 s 的起音/能量证据**（源 20 ms 网格）：192.10–192.16 s 在 −10.2…−9.1 dBFS；192.18 −6.2；**192.20 −2.1**；192.22 −3.9（谱通量峰 **0.74**，位于 192.21–192.24 帧）；192.24 −3.7，低频 30–160 Hz 从 38.0 dB 跳到 **50.8 dB**，192.26 52.7 dB。之后 192.25–193.25 平均约 −5.4 dBFS 并持续稳定到 209 s 以后 → 是整个最终副歌的开头一击。
- **起点 180.42 s**：在最终 pre-chorus 的轻声句首（−12.6 dBFS，随后 180.54–180.60 有一对轻起音），0.18 s 淡入把切点藏进气口；紧接着 181.14–181.20 s 有一次 −7.1 dBFS 的小落点，提前 11.8 s 就把“要来了”的律动铺好。
- **蓄力**：190.42–192.22 这 1.8 s 里，190.75–191.0 还在 −9.8…−12.5，191.25–191.50 升到 −6.8/−7.0，191.75 回落 −8.7，192.0 再 −7.3，然后 192.20 一击落下；不是平接，而是有起伏的 pre-chorus 推高 → 重拍。
- **收尾**：204.0 → 209.0 做 5.0 s cos² 淡出，drop 后完整保留 16.8 s 的副歌；结束时仍是副歌能量中段，所以用足够长的淡出（5 s）让它像“推远”而不是“切断”。**未选 100.30 s**（那里有 1 s 全停后 stutter 的 drop，但后段能量明显更弱，且峰值余量/响度不如最终副歌）。

### 3.3 `tier3.mp3` — ALMOST ·《群青》· 最强爆发

| 项 | 值 |
|---|---|
| 源文件 | `G:\MUSIC2\YOASOBI - 群青.mp3` |
| 源内起止 | **27.46 → 57.00 s**（29.54 s） |
| drop（片段内） | **12.08 s** ⟵ 源内 **39.54 s**（副歌全编制进入，谱通量峰 0.98）；`6.8 + 12.08 = 18.88 s` |
| 副重拍 `accent` | **13.01 s** ⟵ 源内 **40.47 s**（底鼓/低频落实：flux 1.00，20 ms RMS −2.8 dBFS）；比 drop 晚 0.93 s，可做“第二段爆点”同步 |
| 蓄力窗口 | 10.28 → 12.08 s（源 37.74 → 39.54）：38.0 小抬升 → 38.5–39.48 静下来 → 39.54 起爆 |
| drop 后余韵 | **17.46 s**（12.08 → 29.54） |
| 淡入 / 淡出 | 0.06 s / 4.50 s（25.04 → 29.54，源 52.50 → 57.00） |
| 响度（最终 MP3） | **I = −13.0 LUFS**，LRA 2.6 LU，**TP −4.5 dBTP**；源窗口 −7.0 LUFS / +0.9 dBTP，增益 **−5.70 dB**（无 limiter） |
| 文件 | 192.4 kbps CBR · 44.1 kHz · stereo · **710,606 B（694 KB）** |
| 最终 MP3 复核 | 通量峰 **12.089 s（Δ +0.009）**；副重拍 **13.017 s（Δ +0.007）**；1.5 s 前 −18.2 dBFS → 1.0 s 后 −11.6 dBFS（**+6.63 dB**） |

**为什么剪 27.46 → 57.00 / 为什么是 39.54（+ accent 40.47）**

- 《群青》从 0 s 就是满编制副歌，26.4 s 第一段结束。**27.54 s 是主歌的强起音**（27.42–27.48 气口 −19.4 dBFS → 27.54 −7.9 dBFS，flux 0.93），随后 28–38.2 s 是只有人声/吉他的安静主歌（每秒 −9.5…−11 dBFS，低频段比副歌低约 20 dB）。**38.50–39.48 s 收成 −15…−17.6 dBFS 的 hush**（鼓/低频撤走），39.50 → −12.0、39.52 → −9.2、**39.54 → −6.6 dBFS（谱通量峰 0.98）**，中频/高频齐刷刷抬起；**40.46–40.52 s** 底鼓/贝斯砸下：flux **1.00**，20 ms RMS **−2.8 / −2.1 dBFS**，低频段跳到 50–55 dB。quiet verse → hush → 全编制副歌 → 低频重拍，这是全曲唯一“由静到最强”的落差，用来做 ALMOST 的“最强爆发”最有戏。
- 另一个候选 132.45 s（“Are you ready?” 停顿后）虽然也响（后续每秒 −3.2…−5），但前面 90–132 s 一直是 −4.5…−6 dBFS 的满编段落，**drop 的对比不足**；且起点 120 s 落在副歌中间，没有柔和的引子。故不选。
- **起点 27.46 s**：落在 27.42–27.48 的 −19 dBFS 气口里，0.06 s 淡入结束于 27.52，正好让 27.54 的起音完整出现。之后 27.54–38.2 是约 11 s 的干净主歌 → 自然的“由轻到强”。
- **收尾**：52.5 → 57.0 做 4.5 s cos² 淡出（此时仍是副歌 −5…−6 dBFS，和 tier2 同样的“推远”处理）；drop 后完整保留 17.46 s，包含 40.47 副重拍与 45–50 s 的副歌高峰。
- **“tier3 最强”是三重保证**：a) 响度最高档 −13.0 LUFS（比 tier1 高 2.8 LU、比 tier2 高 1.4 LU）；b) 曲目本身的 RMS/LRA 最高（LRA 2.6，能量最饱满、最密）；c) 前后对比最大（+6.6 dB 台阶，且 drop 后 1 s 内还有 +4 dB 的 40.47 低频重拍）。真峰值 −4.5 dBTP 也是五首里最高，但离上限仍 ≥3.5 dB。

---

## 4. `arrival.mp3` — 雪夜过渡 + 表白页待拼背景（golden hour 42.38 → 90.60）

| 项 | 值 |
|---|---|
| 源文件 | `G:\MUSIC2\JVKE - golden hour.mp3` |
| 源内起止 | **42.38 → 90.60 s**（**48.22 s**，∈ 45–60） |
| bloom（片段内） | **3.80 s** ⟵ 源内 **46.18 s** |
| hush（给前端的“雪停/汇聚”起点） | **3.44 s** ⟵ 源内 45.82 s（= bloom − 0.36，与 `transition.js` 默认关系一致，且落在 clamp 范围 1.8…bloom−0.12 内） |
| 其他时间点 | `hushStart` **3.22**（45.60）；`hushTrough` **3.645**（46.025，最深谷底）；`lift` **0.72**（43.10，第一次起势）；`transition` **3.8** |
| 淡入 / 淡出 | 0.25 s / 4.50 s（43.72 → 48.22，源 86.10 → 90.60） |
| 响度（最终 MP3） | **I = −15.5 LUFS**，LRA 6.9 LU，**TP −8.1 dBTP**；源窗口 −6.6 LUFS / +0.8 dBTP，增益 **−8.60 dB**（无 limiter） |
| 文件 | 192.3 kbps CBR · 44.1 kHz · stereo · **1,158,878 B（1132 KB）** |
| 循环字段 | `loopStart: 3.80`，`loopEnd: 48.22`，`loopMode: "restart-at-bloom"`（见下） |
| 最终 MP3 复核 | bloom 主跃升：40 ms RMS 在 **3.785 s** 抬起 **+15.5 dB**（Δ −0.015）；通量峰 **3.808 s**（Δ +0.008）；hush 谷底 20 ms 能量 **−57.5 dBFS** @3.645；bloom 前 0.33 s 平均 −41.9 dBFS → 后 0.40 s 平均 −13.9 dBFS（**+28.1 dB**） |

### 4.1 3.8 s 过渡 ↔ 音乐逐帧对照（全部为源内时间 / 片段内时间）

| 源内 (s) | 片段内 (s) | 事件 | 实测证据 | 对应画面（transition.js 节奏） |
|---|---|---|---|---|
| 42.38–43.00 | 0.00–0.62 | 上一乐句尾音渐弱 | −8.4 → −11.9 dBFS；0.25 s 淡入 | 夜空白场 → 雪从少到密（起） |
| 43.10 | **0.72** | `lift`：第一波起势 | flux **1.00**；−11.8 → −5.4 dBFS（50 ms 内）；43.1–45.0 稳定在 −5.5…−6.5 dBFS | 雪势变密、光晕出现 |
| 45.00–45.60 | 2.62–3.22 | 第二句尾音收束 | −7.5 → −8.6 → −14.7 → −21 → −36 dBFS | 雪速放慢、向中心汇聚 |
| **45.60** | **3.22** | `hushStart` | 开始跌入近静音 | 短暂雪停开始 |
| 45.82 / 46.00 | **3.44** / 3.62 | `hush`（第一谷底）/ 第二谷底 | 20 ms 网格：45.82 −44.6 dBFS；45.86–45.98 有一丝 −31 dBFS 的吸气式小回潮；**46.025 最深 −57.5 dBFS** | hush→bloom 的 `smoothstep` 汇聚段（0.36 s） |
| 46.06–46.08 | 3.68–3.70 | 预起音（吸气/镲） | 源 flux 峰 0.89–1.00；RMS −26.6 → −20.8 dBFS | 光收成一点 |
| **46.18** | **3.80** | **bloom：主爆发** | 46.14 −17.6 → 46.16 −8.4 → **46.18 −3.4 dBFS**；低频 30–160 Hz 在 46.20–46.22 起跳到 50.8 dB；20 ms RMS −3.3 | 绽放 → 淡入表白页 |
| 46.2–76.5 | 3.80–34.1 | 副歌全编制（约 30 s） | 每秒 −4.5…−6.5 dBFS | 表白页待拼背景（稳定、偏亮、浪漫） |
| 77.0–90.6 | 34.6–48.22 | 第二段主歌，安静收束 | 每秒 −9…−15 dBFS；86.10 起 4.5 s cos² 淡出 | 继续待拼，音乐自然淡出 |

> `hush` 的语义按 `site/js/transition.js` 是 `hushK = smoothstep(hush, bloom, t)` 的**起点**（汇聚/雪停开始），所以给 3.44（第一谷底，且 = bloom−0.36）而不是 deepest trough；`hushTrough: 3.645` 另给，供需要“最静一帧”的效果使用。`hushStart: 3.22` 是能量开始掉落的时刻（−36 dBFS 级）。

### 4.2 剪辑理由

- 这一整段是 golden hour **前半段的副歌（46.2 起）+ 第二段主歌（77 起）**，天然自带“安静铺底 → 起势 → 雪停 → 绽放 (3.80 s) → 全副歌 → 轻柔退场”的完整弧线，不需要拼接或变速：**bloom 就是原曲 46.18 s 的副歌落点**（46.16→46.18 两帧内 RMS 从 −17.6 跳到 −3.4 dBFS，主爆发前有 0.42 s 的近静音，完全贴合“短暂雪停 → 绽放”）。
- **结尾不是硬切**：86.10 s 起 4.5 s cos² 淡出，90.60 s 结束；结束点选在 90.88 s 的低频回归（pre-chorus 进入）**之前**，所以不会在“下一段刚要起势”时把歌掐断。原曲在 76.5–90.6 s 是明显更轻的第二段主歌，淡出时背景是 −9…−10 dBFS 的柔声。
- **为什么不用 166.4 s 的 final drop 做 arrival**：那一段（166.5–183.2，全曲最炸的结尾副歌）留给 `finale.mp3` 做“完成定格”的专属高潮；arrival 用 46.2 的第一段副歌，既保留 bloom 的明亮，又让 finale 真正“独占最强”。（arrival 用 46.2，finale 用 122.3，两首不重复同一段音乐。）

### 4.3 循环 / 超时策略

- **默认单次播放 48.22 s，自然淡出至 −87 dBFS**（不设首尾硬循环，避免把 3.8 s 的 build 重播一遍）。
- 若玩家长于 48.22 s 仍在拖字牌：manifest 给 `loopStart: 3.80`、`loopEnd: 48.22`、`loopMode: "restart-at-bloom"`。前端在 `ended` 时 `currentTime = loopStart` 重新 `play()`（建议前后各做 40–80 ms 增益斜坡 / 交叉淡化）即可从 bloom 段无缝续上；`loopEnd` 即文件末尾。若前端有自己的 `Audio` 循环逻辑，可忽略这两个字段，按单次播放处理。

---

## 5. `finale.mp3` — 完成定格 · 最强高潮段（golden hour 122.20 → 143.00）

| 项 | 值 |
|---|---|
| 源文件 | `G:\MUSIC2\JVKE - golden hour.mp3` |
| 源内起止 | **122.20 → 143.00 s**（**20.80 s**，∈ 18–24） |
| 开场重拍 `hit` | **0.06 s** ⟵ 源内 **122.26 s**（谱通量峰 1.00，−30 → 约 +0.9 dBFS 的 0.2 s 内暴起）；片段开头 0.06 s 是 hush 尾巴 + 60 ms 淡入，**0.06 s 即强起势** |
| revealBeats | **[0.505, 1.623, 2.581, 3.997]** s ⟵ 源内 [122.705, 123.823, 124.781, 126.197] |
| revealWords | `["我", "喜欢", "你", "仅你可见"]` |
| 间隔 | **1.118 / 0.958 / 1.416 s**（前两段 ∈ 0.8–1.3；第四段 ∈ 1.2–1.8） |
| 第 4 拍后余韵 | **16.80 s**（3.997 → 20.80，其中 139.0 起 4.0 s 淡出） |
| 淡入 / 淡出 | 0.06 s / 4.00 s（16.80 → 20.80，源 139.00 → 143.00） |
| 响度（最终 MP3） | **I = −13.3 LUFS**，LRA 2.1 LU，**TP −6.7 dBTP**；源窗口 −5.7 LUFS / +0.4 dBTP，增益 **−7.40 dB**（无 limiter） |
| 文件 | 192.8 kbps CBR · 44.1 kHz · stereo · **501,220 B（489 KB）** |
| 最终 MP3 复核 | 开场 hit 通量峰 **0.066 s（Δ +0.006）**；四个拍点通量峰 **0.505 / 1.623 / 2.581 / 3.997（Δ 均 ≤ 0.010）**；第 4 拍后 70 ms 比前 300 ms RMS **+5.1 dB** |

### 5.1 为什么是 golden hour 122.20 → 143.00

- **全曲最锋利的一次 drop 在 122.26 s**：121.5–122.2 s 乐队几乎全停（122.0 附近 −30 dBFS，局部 −41.7），122.26 s 谱通量峰 **1.00**，122.34 20 ms RMS **−2.4**、122.38–122.42 **+0.8 / +0.9 dBFS**（源母带很热），随后 122.5–129.9 稳定在 −4.5…−5.5 dBFS；130.02 s 又一次 +2 dB 抬升（−2.0 dBFS / low 57.5 dB），130–137.5 s 是整首歌最响的连续段（每秒 −3.1…−3.7 dBFS）；138–143 s 仍保持 −4.3…−5.3 dBFS。**整段 20.8 s 是 golden hour 能量最集中、最连续的“最强高潮段”**。
- 对比另一候选 166.4–188.6 s（结尾副歌）：那段有全曲单点最高的 −0.9 dBFS 瞬态，但 drop 是 ~0.5 s 的慢爬升（RMS 从 −11 逐步升到 −4），且 166.4–183.2 的整段响度为 −5.9 LUFS / RMS −8.3 dBFS，比 122.2 段的 −5.5 LUFS / −7.1 dBFS 略低；122.26 s 的 hush→hit 是 30 dB 级瞬跳，作为“完成定格”的触发更干净、更有仪式感。两段都用原曲开头/结尾最响处，**不拼接、不变速**。
- **起点 122.20 s**（源内 121.90–122.20 为 −37…−30 dBFS 的静音尾）让 60 ms 淡入完全落在静音里，122.26 的 hit 一根毛都不伤；听感上就是“啪”地从最强重拍开场。
- **结束 143.00 s**：139.0 → 143.0 做 4.0 s cos² 淡出（此时仍是 −4.6…−5.5 dBFS 的副歌），避免在 145.25 s 新一记 −2.0 dBFS 大重拍上硬停；淡出前第 4 拍之后仍有 13.8 s 满能量副歌 + 4.0 s 淡出 = 16.8 s 余韵，满足 ≥8 s。

### 5.2 revealBeats 逐拍证据（最终 MP3 解码复核）

| 词 | revealBeat (s) | 源内 (s) | 间隔 (s) | 最终 MP3 起音峰（Δ） | 音乐依据 |
|---|---|---|---|---|---|
| 我 | **0.505** | 122.705 | — | 0.505（0.000），flux 0.203 | 副歌钢琴琶音局部起音峰（源 122.705，16 分/8 分律动内） |
| 喜欢 | **1.623** | 123.823 | 1.118 | 1.623（0.000），flux 0.201 | 钢琴琶音局部起音峰（源 123.823） |
| 你 | **2.581** | 124.781 | 0.958 | 2.581（0.000），flux 0.216 | 源 124.78 处钢琴重音 + RMS 由 −5.7 抬到 −4.5 dBFS |
| **仅你可见** | **3.997** | 126.197 | **1.416** | **3.997（0.000）**，flux 0.362 | **鼓组大重拍**：126.18–126.22 的 20 ms RMS 为 **−0.6 / −0.8 dBFS**（前一拍同一位置 −4.6…−6.8），低频 30–160 Hz 峰 57.3 dB；同型重拍每 6 拍一次（130.02 / 133.85 / 136.24…，3.82 s 周期），是这一段的节拍锚点 |

- 拍网格：自相关得 quarter-note ≈ **94.2 BPM（0.6367 s/拍）**，16 分琶音 ≈ 0.16 s；beatgrid 起拍 122.385、123.021、123.658、124.295、124.931、125.568、126.205…。四个落点都钉在实测谱通量局部峰上（在最终 MP3 上重新检测偏移 0.000 s）；第 4 个同时是“鼓组重拍 + RMS 凸起”的强拍，**“仅你可见”落在这里**。
- 满足约束：t1 = 0.505 ≥ 0.45；t2−t1 = 1.118 ∈ [0.8, 1.3]；t3−t2 = 0.958 ∈ [0.8, 1.3]；t4−t3 = 1.416 ∈ [1.2, 1.8]；t4 之后 16.80 s ≥ 8 s；总长 20.80 ∈ [18, 24]。
- 可选：若前端想要“余震”，在 rel **7.825 s**（源 130.02 s）还有一记同级大重拍（RMS −2.0 dBFS，低频 57.5 dB），可作第二次点亮/光效；manifest 未强制，按 `revealBeats` 四拍执行即可。

---

## 6. 响度、峰值与防爆音

**源与目标**（ffmpeg `ebur128=peak=true` 实测；`raw` 为淡入淡出后、增益前的信号）：

| 成片 | 目标 LUFS | 源窗口 I (LUFS) | 源窗口 TP (dBTP) | 施加增益 (dB) | limiter | 最终 I (LUFS) | LRA (LU) | 最终 TP (dBTP) | 解码后样本峰 (dBFS) |
|---|---|---|---|---|---|---|---|---|---|
| tier1 | −15.8 | −8.7 | +0.3 | **−6.80** | 否 | **−15.8** | 8.1 | −6.3 | −3.9 |
| tier2 | −14.4 | −7.0 | +1.3 | **−7.10** | 否 | **−14.4** | 4.0 | −6.2 | −4.1 |
| tier3 | −13.0 | −7.0 | +0.9 | **−5.70** | 否 | **−13.0** | 2.6 | −4.5 | −2.3 |
| arrival | −15.5 | −6.6 | +0.8 | **−8.60** | 否 | **−15.5** | 6.9 | −8.1 | −5.7 |
| finale | −13.3 | −5.7 | +0.4 | **−7.40** | 否 | **−13.3** | 2.1 | −6.7 | −4.4 |

- **做法**：对淡入淡出后的 float 信号测 `I` → `gain_db = target − I` → 乘线性增益 → 编码 192k MP3 → 再测 MP3 的 `I`，若偏差 > 0.05 LU 则微调增益重编（通常 2 次收敛到 ±0.05 LU）。全程**无 limiter / 无动态压缩**，不破坏原曲律动；由于源本身极热，全部是负增益，真峰值从 +1.3…+0.3 降到 −8.1…−4.5 dBTP，**离 −1 dBTP 上限 ≥3.5 dB**（MP3 编码过冲也已计入）。
- **响度匹配**：tier 阶梯 +1.4 LU/档；arrival −15.5 贴近 tier1 −15.8（待拼背景更轻）；finale −13.3 贴近 tier3 −13.0（定格高潮更饱满）；五首极差 2.8 LU，切换不会“突然变大声/小声”。tier3 是五首里最响的（与 finale 同量级，比 finale 高 0.3 LU），tier1 最轻。
- **防爆音 / 淡入淡出**：所有起点用 0.5−0.5cos(πu)（sin²）淡入，终点用 0.5+0.5cos(πu)（cos²）淡出，采样级起止均为 0。
  - tier1 淡入 80 ms、淡出 4.5 s；tier2 淡入 180 ms、淡出 5.0 s；tier3 淡入 60 ms、淡出 4.5 s；arrival 淡入 250 ms、淡出 4.5 s；finale 淡入 60 ms、淡出 4.0 s。
  - 前 20–80 ms 是“防爆音窗”（tier2/arrival 稍长的淡入是音乐性气口，前 80 ms 已到 −40 dB 以下，等效防爆音）；所有淡出都只在尾部，**没有任何包络碰到 drop / bloom / revealBeats 或蓄力段**。
  - 验收：首 4 ms RMS −72…−102 dBFS；末 60 ms RMS −82…−92 dBFS；无削波（样本峰 ≤ −2.3 dBFS，真峰值 ≤ −4.5 dBTP）。
- **源母带的注意事项（无法修复、如实记录）**：《Closer》《群青》《golden hour》网上流通版本本身就是热母带（源窗口真峰值 +0.3…+2.3 dBTP）。选段内的源级削波（|x|>0.999 的样本占比）：tier1 0.013%、tier2 0.152%、tier3 0.237%、golden 42.4–90.5 0.010%、golden 117.8–142 0.026%，主要集中在重拍瞬态前 1–2 帧，属于原曲母带失真；我做纯线性衰减，不二次限幅、不额外削波。若日后有更高键无损母带，替换源码后 `build_audio.py` 可原样重跑得到更干净的输出（时间点不变）。

---

## 7. `manifest.json` 契约（供前端读取）

位置：`site/assets/audio/manifest.json`（浏览器相对站点根：`assets/audio/manifest.json`）。顶层：

| 字段 | 说明 |
|---|---|
| `version: 1`、`schema: "snow-confess.audio/1"` | 与 `site/js/config.js` 的 `FALLBACK_MANIFEST` 同形（数字 version 1） |
| `basePath: "assets/audio/"` | 站点根相对目录；`tracks.*.url` 已是完整站点相对路径 |
| `timeline` | `musicIn: 6.8`、`dropWindow: [18.4, 20.0]`、`chargeLead: 1.8`、`guidanceDelay: [1.8, 2.2]`、`transition: 3.8`（来自 DESIGN_BRIEF，只读参考） |
| `format` | `codec, bitrateKbps, sampleRate, channels, loudnessTargetsLUFS` |
| `tracks.{tier1,tier2,tier3,arrival,finale}` | 见下 |
| `totalSizeBytes / totalSizeMB / files[]` | 总体积与文件清单 |
| `files[].url` | `assets/audio/xxx.mp3` 可**直接给 `<audio src>` / `new Audio(url)`**（相对于站点根；若当前页面路径不是站点根请用 `new URL(url, 站点根)`） |

每个 track 的公共字段：`id`、`file`（裸文件名，如 `tier1.mp3`）、`url`（`assets/audio/tier1.mp3`）、`source`（原始文件名）、`sourceTitle`、`sourceArtist`、`sourceStart`、`sourceEnd`、`duration`（= ffprobe 实测 = 剪辑时长，3 位小数）、`editDuration`、`fadeIn`、`fadeOut`、`fadeOutStart`、`integratedLUFS`、`truePeakDb`、`bitrateKbps`、`sampleRate`、`channels`、`sizeBytes`、`word`、`role`。

| 曲目 | 额外关键字段 |
|---|---|
| tier1 / tier2 / tier3 | `drop`（片段内，秒）、`sourceDrop`、`dropAbsoluteAtMusicIn`（= 6.8 + drop）、`chargeAt`（= drop − 1.8）、`postDropTail`、`accent` / `sourceAccent` / `accentNote`（仅 tier3）、`energy{rmsBeforeDropDb,rmsAfterDropDb,rmsJumpDb}`、`onset.fluxPeak` |
| arrival | `bloom` 3.80、`hush` 3.44、`hushStart` 3.22、`hushTrough` 3.645、`transition` 3.8、`lift` 0.72、`sourceBloom`、`sourceHush`、`loopStart` 3.80、`loopEnd` 48.22、`loopMode`、`loopNote`、`energy{...}`、`verification{...}` |
| finale | `hit` 0.06、`sourceHit` 122.26、`revealBeats` [0.505,1.623,2.581,3.997]、`revealWords`、`revealSourceTimes`、`revealIntervals` [1.118,0.958,1.416]、`revealNote`、`postFourthTail` 16.803、`verification{...}` |

前端读取示例：

```js
const m = await (await fetch('assets/audio/manifest.json')).json();
const t1 = m.tracks.tier1;
const dropAtScene = 6.8 + t1.drop;            // 18.54 s（失败页场景时钟）
const audio = new Audio(t1.url);              // "assets/audio/tier1.mp3"
// arrival:
const ar = m.tracks.arrival;                  // ar.bloom=3.80, ar.hush=3.44
// finale（第三枚吊牌落定后立刻播，按拍点依次显现）：
const f = m.tracks.finale;
f.revealBeats.forEach((t, i) => scheduleReveal(f.revealWords[i], t)); // 我/喜欢/你/仅你可见
```

> ⚠️ **给 lead / 前端**：`site/js/config.js` 里的 `FALLBACK_MANIFEST` 目前是占位值（`tier1 21.0/drop 12.0`、`arrival 55.0/bloom 3.3/hush 2.95`、`finale 20.0/revealBeats [0.75,1.7,2.65,4.25]`），**与已交付 manifest 不一致**。该文件不在我的写入范围，请前端把它更新为下方实际值或只作极端兜底：
> `tier1 {file:'tier1.mp3', duration:26.16, drop:11.74}`、`tier2 {…, duration:28.58, drop:11.80}`、`tier3 {…, duration:29.54, drop:12.08}`、`arrival {…, duration:48.22, bloom:3.80, hush:3.44}`、`finale {…, duration:20.80, revealBeats:[0.505,1.623,2.581,3.997]}`。

---

## 8. 验收与测试命令

环境（本机）：
`PY = G:\dsh-home\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`；`ffmpeg / ffprobe` 已在 PATH（`Gyan.FFmpeg 9.1-full_build`）。以下命令在 `snow-confess/` 目录执行：

```powershell
$py = 'G:\dsh-home\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'

# 1) 独立验收（只读最终 MP3；exit 0 = 全部 PASS）
& $py -X utf8 tools/audio/verify_audio.py

# 2) 全量重建（切源 → 淡入淡出 → LUFS 增益 → MP3 → 复核 → manifest；约 24 s）
& $py -X utf8 tools/audio/build_audio.py

# 3) 重新生成证据图（最终 MP3 → tools/audio/analysis/*.png）
& $py -X utf8 tools/audio/make_charts.py

# 4) 源曲地图 / 细看 / 拍网格（可复现选点）
& $py -X utf8 tools/audio/analyze_sources.py
& $py -X utf8 tools/audio/zoom.py golden 45.5 46.6 0.02
& $py -X utf8 tools/audio/beatgrid.py golden 122.3 137.0 92 96
& $py -X utf8 tools/audio/measure_windows.py
```

手动核对（ffprobe / ffmpeg）：

```powershell
ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_name,sample_rate,channels,bit_rate -of json site/assets/audio/tier1.mp3
ffmpeg -hide_banner -nostats -i site/assets/audio/tier1.mp3 -af ebur128=peak=true -f null - 2>&1 | Select-String -Pattern 'Integrated|I:|Peak:|LRA:' -Context 0,1
# 一次测完 5 首
Get-ChildItem site/assets/audio/*.mp3 | ForEach-Object {
  $o = & ffmpeg -hide_banner -nostats -i $_.FullName -af ebur128=peak=true -f null - 2>&1 | Out-String
  $i = [regex]::Match($o, 'I:\s*(-?[\d.]+)\s*LUFS').Groups[1].Value
  $p = [regex]::Match($o, 'Peak:\s*(-?[\d.]+)\s*dBFS').Groups[1].Value
  "{0}: I={1} LUFS  TP={2} dBTP" -f $_.Name, $i, $p
}
```

`verify_audio.py` 检查项（全部已 PASS，0 失败）：manifest 存在/字段齐全；5 个文件存在且 `url` 解析正确；ffprobe 编码/采样率/声道/码率/时长/大小与 manifest 一致；ebur128 积分响度 ±0.15 LU；真峰值 ≤ −1 dBTP；总大小 ≤18 MB；响度阶梯与不跳音量；tier drop ∈ [11.4,13.2] 且 6.8+drop ∈ [18.4,20.0]、drop 后余韵 ≥8 s；arrival 时长/bloom/hush/loopStart；finale 时长、revealBeats 严格递增与间隔约束、第四拍后 ≥8 s；在**最终 MP3 解码音频**上重新检测 drop/bloom/reveal 起音峰（阈值 ±0.03 s）；第四拍重拍能量跳升 ≥3 dB；首 4 ms / 末 60 ms 边缘安全；淡入淡出时长。完整输出见本轮执行记录（ALL CHECKS PASSED，0 failed）。

---

## 9. 选点日志（为什么不是别处）

| 曲目 | 采用 | 放弃的候选 | 原因 |
|---|---|---|---|
| tier1 | **150.08 s**（源 138.42 乐句起 → 150.08，全曲最干净的“静音→副歌”） | 90.08 s | 90.08 前是 68–88 s 的热副歌，要凑 11.4–13.2 s 就必须切在 78 附近（副歌中段、半句歌词），缺少柔和引子；150.08 前天然有 12 s 安静段和 1.8 s 渐弱到 −46 dBFS 的蓄力。 |
| tier2 | **192.22 s**（最终副歌，全曲最响最连续） | 100.30 s（0.8 s 全停后 stutter drop，源内 flux 0.96） | 100.3 后段能量只有 −9…−11 dBFS（稀疏 future-bass），比最终副歌 −5.5 dBFS 弱 4–5 dB，不符合“重拍更明显、居中”；192.22 低频跳 38→52.7 dB 且连续 16.8 s 强拍。 |
| tier3 | **39.54 s**（安静主歌 → hush → 全编制副歌；+40.47 低频重拍） | 132.45 s（“Are you ready”停顿后） | 132.45 前后 90–150 s 全是 −4.5…−6 dBFS 满编段落，drop 对比小、起点在副歌中段；39.54 有 12 s 安静主歌 + hush + 全曲最大静→强落差（+6.6 dB 台阶 + 0.93 s 后 +4 dB 低频重拍）。 |
| arrival | **golden hour 46.18 s** 作 bloom（42.38→90.60） | 122.26 s、166.3 s | 166.3 留给 finale 的“最强高潮”；122.26 段留给 finale 的 hit；46.18 有“近静音→爆发”，且之后 30 s 副歌 + 14 s 轻主歌，正好当待拼背景并自然淡出。 |
| finale | **122.20 → 143.00**，hit 122.26，reveal 0.505/1.623/2.581/3.997 | 166.4 → 188.6（结尾大副歌） | 122.26 的 hush→hit 最锋利（flux 1.00、RMS 暴起 ~30 dB），整段响度 −5.5 LUFS / RMS −7.1 dBFS 高于 166.4 段的 −5.9 / −8.3；且 126.20 s 有落地的 6 拍周期重拍可作“仅你可见”的强拍，间隔刚好 1.416 s ∈ 1.2–1.8。166.4 段 drop 是 0.5 s 慢爬升，作为起势/第 4 拍不够“点状”。 |

---

## 10. 文件清单

```
site/assets/audio/
  tier1.mp3  629,841 B   26.160 s   NOT YET
  tier2.mp3  688,120 B   28.580 s   CLOSER
  tier3.mp3  710,606 B   29.540 s   ALMOST
  arrival.mp3 1,158,878 B 48.220 s  ARRIVAL
  finale.mp3  501,220 B  20.800 s   FINALE
  manifest.json 9,732 B  （含响应式字段与全部关键时间点）
tools/audio/
  audio_common.py  analyze_sources.py  inspect_ranges.py  zoom.py  onsets_in.py
  beatgrid.py  lowonsets.py  acpeaks.py  measure_windows.py
  build_audio.py  verify_audio.py  make_charts.py  README.md
  analysis/
    source_tier1.json source_tier2.json source_tier3.json source_golden.json
    source_summary.txt  range_*.txt
    final_measurements.json
    final_tier1_annotated.png … final_finale_annotated.png  summary_loudness.png
docs/AUDIO.md
```
