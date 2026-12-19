# 雪夜表白互动页 · 美术资产记录（ART）

> 任务：`task-2`（雪夜主视觉与雪堆资产） · 执行：scene-artist
> 交付状态：**A) 四张背景完成**，**B) 三张透明雪堆完成**，**C) 冰牌底未做**（Lead 已用 inline SVG 实现六种冰晶吊牌，故不重复制作、不交占位）。
> 交付时间：2026-12-19（Asia/Shanghai）。最终文件已直接写入 `site/assets/img/`，Pillow 逐张读回校验通过。

---

## 1. 交付清单（最终文件）

### A. 背景（WebP，站点实际引用；源 PNG 保留在 `tools/art/exports/`）

| 文件（`site/assets/img/`） | 尺寸 | 模式 / 大小 | 源 PNG（`tools/art/exports/`） | 预览（`screenshots/art/`） |
|---|---|---|---|---|
| `bg-miss-portrait.webp` | 1440×2560 | RGB，约 338 KB | `bg-miss-portrait.png`（约 3.3 MB） | `preview-bg-miss-portrait.jpg`（760×1351） |
| `bg-miss-landscape.webp` | 2560×1440 | RGB，约 376 KB | `bg-miss-landscape.png`（约 3.4 MB） | `preview-bg-miss-landscape.jpg`（1280×720） |
| `bg-love-portrait.webp` | 1440×2560 | RGB，约 398 KB | `bg-love-portrait.png`（约 3.4 MB） | `preview-bg-love-portrait.jpg`（760×1351） |
| `bg-love-landscape.webp` | 2560×1440 | RGB，约 421 KB | `bg-love-landscape.png`（约 3.5 MB） | `preview-bg-love-landscape.jpg`（1280×720） |

- WebP 参数：`quality=91, method=6`（Pillow/libwebp）；PNG 为 8-bit RGB，带抖动量化（无可见色带）。
- 四张同源同构图语言：同一座月夜雪山 + 冻湖 + 雪原 + 雪松林，仅通过天光、云量、极光、积雪明度与暖色比例区分「失败 / 表白」。
- 全程序化绘制（numpy + Pillow，无外部贴图/照片/模型/字体），无任何文字、logo、人物、水印。

### B. 雪堆（RGBA PNG，透明底）

| 文件（`site/assets/img/`） | 整图尺寸 | 内容（alpha>0.02）宽×高 | 内容占画布宽 / 高 | 大小 | 源渲染 / 预览 |
|---|---|---|---|---|---|
| `mound-1.png`（小） | 863×344 | 800×268 | 94.6% / 83.7% | 约 353 KB | `exports/_mound-1-final.png`（1900×800 RGBA 原渲）· `preview-mound-1.jpg` |
| `mound-2.png`（中） | 1222×478 | 1140×408 | 94.5% / 88.5% | 约 642 KB | `exports/_mound-2-final.png` · `preview-mound-2.jpg` |
| `mound-3.png`（大） | 1587×627 | 1480×555 | 94.6% / 91.2% | 约 1019 KB | `exports/_mound-3-final.png` · `preview-mound-3.jpg` |

- **三档体量递增明确**：内容宽 800 → 1140 → 1480 px（1 : 1.43 : 1.85），内容高 268 → 408 → 555 px（1 : 1.52 : 2.07）；同时高宽比由 0.335 → 0.358 → 0.375 递增（小雪堆更低矮圆润、大雪堆有更高耸的风塑主峰与鞍部）。
- 三张画布左右各留约 2.8% 透明边距（28/32/41 px），上下约 26–36 px 透明边距；alpha trim 后内容占宽 94.5–94.6%。
- 底部为约 8% 高度的柔边 + 沿底缘的细雪粉与冷光；无硬切平线；直接叠放在 `bg-miss-portrait.webp` 的雪地上可自然融合（见 `preview-mound-tiers-390.jpg`）。
- 配套 `.blend`：`tools/art/exports/mound-1.blend` / `mound-2.blend` / `mound-3.blend`（可继续调灯/材质/网格）。

### C. 冰牌底
- **未制作 / 不交付**：Lead 已用 inline SVG 实现六种冰晶吊牌（square / wide / heart / leaf / hex / round），本任务不再产出 `plaque-*.png`，也没有低质量占位文件。

---

## 2. 背景构图与美术说明

公共设定：深蓝冬夜基调（夜空 `#030813 → #061428 → #0a1d3a → #122f50` 系），薄云遮月、细碎星点 + 极淡银河尘带、淡青绿/靛蓝极光帘幕、三层雪顶远山、镜面冻湖（含倒影、月路、冰裂细纹）、风塑雪原、远岸针叶林线、两侧羽状雪松框景、三层落雪（细粒 / 柔焦 / 前景散景光斑），最后统一做 Bloom、冷调分离、椭圆暗角、细颗粒与抖动量化。所有雪松均为程序化「枝干 + 细针叶束 + 枝上积雪团」的矢量式超采样绘制，非圆锥几何体。

### 2.1 `bg-miss-portrait.webp` — 失败页竖屏（更冷、更暗、更散）
- **地平线**：67.2%（y=1720 / 2560）；近岸雪线约 74.4%（y=1905）。
- **月亮**：偏右上（73.5%, 17.0%），半径约 47 px，冷银白、被薄云半掩；月晕较克制。
- **框景雪松**：左侧 x≈0–26%、右侧 x≈78–100%（主体仍在中央 75% 宽内可读），高度约 0.15–0.26 H；雪松顶端约在画面 52–58% 处，**天际线以上中央 45–50% 的区域留给字母**。
- **极光**：低强度（strength 0.44）冷青蓝，沿山脊上方横向铺开，不抢字。
- **雪原前景**：低对比蓝调风塑雪丘；底部中央（x 35–65%, y 76–100%）加了「平静区」压平起伏、减少反光与闪点，作为雪堆舞台。
- **为落字留暗区**：在天空阶段对椭圆区（中心 50%, 35%，σx 36%，σy 18.5%）做了 k=0.43 的压暗；再叠加整体暗角。
- **亮度实测（sRGB 0–1 亮度）**：字母安全区（x 14–86%，y 20–50%）mean 0.120 / p95 0.239；底部中央（x 30–70%，y 84–99%）mean 0.217；全图 mean 0.197。冷色、低饱和、暗部不死黑。
- **建议**：叠加浅色文字时加轻微深蓝投影/柔光即可；雪堆以 bottom center 锚定覆盖在 76% 以下区域最理想。

### 2.2 `bg-miss-landscape.webp` — 失败页横屏（同一冷夜，更开阔）
- **地平线**：64.0%（y=922 / 1440）；近岸雪线约 71.5%（y=1030）。
- **月亮**：约（77.5%, 16.5%），r≈27 px，小而远。
- **雪松**：左 x≈0–25%、右 x≈79–100%（16:10 居中裁切左右各 5% 后框景仍在），中部视野开阔；远岸林线加高加密（h 46–96 px）避免「枯枝感」。
- **留白**：字母安全区（x 14–86%，y 16–42%）mean 0.117 / p95 0.228；底部中央（x 30–70%，y 84–99%）mean 0.205；全图 mean 0.176。
- **裁切**：2560×1440 为 16:9；`background-size: cover` 在 16:10 下会裁掉左右各 128 px（≈5%），关键元素均在安全区内。

### 2.3 `bg-love-portrait.webp` — 表白页竖屏（更亮、更稳、更落定）
- **地平线**：56.0%（y=1434 / 2560）；近岸雪线约 64.4%（y=1649）。更开阔的雪原（占画面下部 35.6%）。
- **月亮**：偏右上（74.2%, 15.8%），r≈52.5 px，暖香槟银白 `#fff3d8`，月晕更大更柔，带极淡 22° 冰晕环；薄云被月染出暖边。
- **极光**：明显更亮（strength 0.74），青绿→靛蓝，中心略偏左（x≈0.26 & 0.80 双幕），另有一层淡香槟色低位辉光（`#d8b78b`），山脊上方呈放射状光幕。
- **暖意**：地平线带 `#e0bb8c` 暖雾（0.30），月光路 `#f0dcc0`，雪面高光混入 24% 香槟金 `#e8c7a2`，高光分离调色 +0.035 R / −0.05 B，阴影仍为冷蓝。
- **雪松**：两侧框景 x≈0–25% / 79–100%，积雪更多更亮（snow 0.86–0.93），带少量香槟高光。
- **顶部**：为吊牌保留偏暗的深蓝天幕（在 50%, 26.5% 处 k=0.30 压暗，σx 43%, σy 17.5%）；6 枚吊牌（约 600×680 显示）挂在 0–30% 区域仍能靠冰牌自身亮度读清。极光/亮部主要在 35–58% 区域。
- **亮度实测**：上半「吊牌区」（x 14–86%，y 12–46%）mean 0.276 / p95 0.552（含月亮、月晕与极光）；底部中央 mean 0.355；全图 mean 0.331。比失败页整体亮约 1.7×。
- **中下部**：雪原做低反差银蓝起伏 + 香槟高光，底部中央同样有平静区；浅色冰牌/白字落在 56% 以下雪地时注意加文字阴影或压暗衬底。

### 2.4 `bg-love-landscape.webp` — 表白页横屏
- **地平线**：56.0%（y=806 / 1440）；近岸雪线约 64.1%（y=924）。
- **月亮**：（78.2%, 15.5%），r≈29.5 px，暖白；宽幅月路横跨湖面右侧。
- **雪松**：左 0–25%、右 79–100%；远岸林线 h 66–138 px，读作连续林缘。中央 x 28–72% 留空做吊牌与拖拽区。
- **亮度实测**：上半区（x 14–86%，y 12–40%）mean 0.221 / p95 0.433；底部中央 mean 0.368；全图 mean 0.315。
- **裁切**：16:10 裁掉左右各 5% 后，框景雪松与月路仍完整。

### 2.5 预览 / 审阅顺序（`screenshots/art/`）
1. `preview-bg-contact.jpg` — 四张背景 2×2 总览（快速看统一性）。
2. `preview-bg-miss-portrait.jpg`、`preview-bg-love-portrait.jpg` — 两张竖屏大图。
3. `preview-bg-miss-landscape.jpg`、`preview-bg-love-landscape.jpg` — 两张横屏大图。
4. `preview-mound-sheet.jpg` — 三档雪堆同屏、按真实宽度比例底对齐（一眼看出体量递进）。
5. `preview-mound-tiers-390.jpg` — 按前端真实尺寸（390×844 视口，雪堆宽 172 / 258 / 312 CSS px，底锚 91.5% 视高）叠在 `bg-miss-portrait` 上的效果（2× 放大展示）。
6. `preview-mound-1.jpg` / `preview-mound-2.jpg` / `preview-mound-3.jpg` — 单张雪堆在深蓝底上的大图预览；`preview-context-mound-*.jpg` 为各档在竖屏背景上的实际比例位置。

---

## 3. 源脚本与复现

全部脚本在 `tools/art/`，只依赖 Python 3.12 + numpy 2.3.5 + Pillow 12.3.0；雪堆渲染依赖 Blender 5.3.1（`D:\Apps\Blender\blender.exe`，Cycles / CUDA / OptiX 未用到，仅 CUDA + OpenImageDenoise）。

| 脚本 | 作用 |
|---|---|
| `paint_lib.py` | 浮点 sRGB 噪声/分形/域扭曲/可分离盒式高斯模糊/星点 splat/8-bit 抖动量化工具 |
| `fir_tree.py` | 程序化雪松：超采样 Pillow 描边生成 body + snow 双蒙版，针叶束、侧枝、雪枕（沿枝顶连续雪团）、月光侧受光渐变、迎光轮廓边、接触阴影与雾化 |
| `bg_paint.py` | 四张背景完整管线 + 调色/BlurM/Vignette/颗粒；`--only <name>`、`--tag draft` 可单张/草稿 |
| `mound_scene.py` | Blender 雪堆：超椭圆包络 + 多瓣高斯堆体 + 风切变 + 檐口 + 凹窝 + 风脊/沙波/微起伏位移 → 高密网格；Principled 雪材质（SSS 半径 0.32/0.62/1.0、scale 0.115、三层 Bump、粗糙度/基色斑驳）；6 盏灯（正面左上柔主光、背面左上硬轮廓光、右侧弱冷补光、底部冰蓝反弹光、右后暖香槟 rim、顶部冷银 kicker）；18.5° 俯角 70mm 透视；RGBA film transparent |
| `mound_post.py` | 雪堆后期：轻微调色/阴影加蓝/右侧暖高光 → 底部 8% 不规则 alpha 柔边 + 冰蓝底部透光 → 轻微反锐化 + 高光 bloom → premultiplied 缩放至目标内容宽 → 晶体闪点（约 0.00055×W×H 个）+ 20–48 个四芒星芒 → 沿轮廓的雪粉/冰晶散点与柔焦光点 → 轮廓外冷光晕 → alpha trim + 2.8% 侧边距/小上下边距 → RGBA PNG |
| `contact_sheet.py` | 生成背景拼图、雪堆三档对比表、390 手机真实尺寸合成图 |

复现命令（在 `snow-confess/tools/art/` 下）：

```powershell
$py = 'G:\dsh-home\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'

# 四张背景（最终，约 1–3 分钟/张，视机器负载）
& $py bg_paint.py
# 单张： & $py bg_paint.py --only love-portrait
# 草稿命名： & $py bg_paint.py --only love-portrait --tag draft

# 三张雪堆：Blender 渲染（最终 1900×800 @ 72 spp + OIDN 降噪，约 70–150 s/张）
foreach ($k in 1,2,3) {
  & 'D:\Apps\Blender\blender.exe' --background --factory-startup --python mound_scene.py -- --mound $k --tag final --spp 72 --scale 1.0
}
# 后期 + 落盘 site/assets/img/mound-{k}.png + 预览
& $py mound_post.py --all --tag final
# 审阅拼图
& $py contact_sheet.py
```

说明：Blender 在 Windows 下会把 `use_nodes` 的 DeprecationWarning 写到 stderr，PowerShell 因此显示 `[exit code: 1]`，但渲染与 `.blend` 保存均已正常完成（以 `exports/_mound-k-final.png` 是否更新为准）；脚本在 Blender 5.3.1 下运行通过。
`contact_sheet.py` 生成 `preview-bg-contact.jpg`、`preview-mound-sheet.jpg`、`preview-mound-tiers-390.jpg`。

---

## 4. 资产使用注意事项（给前端 / Lead）

1. **雪堆尺寸与体量**：整图宽高比分别为 863/344 = **2.509**、1222/478 = **2.556**、1587/627 = **2.531**；三者接近，所以「按宽度显示」时高度随宽度等比递增。JS 现有 `getWidthForTier`（172 / 258 / 312 CSS px @ 390 宽）可直接使用。实际雪体内容占整图宽 **94.5–94.6%**（左右各约 1.4% 透明边距加少量雪粉溢出），视觉宽度约为 162 / 244 / 295 CSS px。
2. **雪堆底部锚点**：源 PNG 的下边距为 26–36 px（约整图高的 4.5–7.5%）；`baseY` 对齐**整图底边**时，雪体底缘会比锚点高约 `0.04–0.06 × 显示高度`（≈ 3–8 CSS px），底部那一段是柔化雪雾/雪粉，正好贴地；若可见缝隙，将容器 `translateY(3%)` 或把锚点上移 2–4 px 即可。alpha 在最低处已渐隐到 ~0，不需要额外裁切或 CSS mask。
3. **雪堆发光/消融动效**：纹理亮区集中在上半部与迎光（左）侧，底部带冰蓝透光与柔边，可用 `screen`/`lighter` 叠加轻微泛光；粒子上扬可由 `mound.js` 现有采样（`getSamples`）从亮部取点。
4. **背景**：`object-fit: cover` / `background-size: cover` 即可；竖屏关键物在中央约 75% 宽内（两侧雪松允许被裁边）。`bg-love-portrait` 顶部 0–30% 较暗（吊牌区），极光与亮部集中在 35–58%；底部 78% 以下为干净雪地。`bg-miss-portrait` 字母安全区在中央上中部（25–50% 高度）且有压暗。
5. **文字对比**：两张 miss 背景在字母安全区的平均亮度约 0.12，白/冰蓝字可直接读；两张 love 背景整体更亮（0.31–0.33），白色吊牌/浅色文案请保留深蓝投影或使用深蓝字；雪堆为高亮冷白，浅色字在雪堆上会发虚，建议文字落在雪堆上方区域或加深色衬底。
6. **WebP 兼容**：仅输出 `.webp` 背景（全部为 8-bit 有损 WebP，Pillow 读回正常）；alpha 雪堆为 8-bit RGBA PNG（Pillow 读回、size/mode 校验通过）。`mound.js` 的 `.webp` fallback 不需要（无同内容 webp 版本）。
7. **冰牌**：本任务不交付 `plaque-*.png`（Lead 已用 inline SVG 实现）；若后续要改成位图冰牌，可在 `tools/art/` 新增 `plaque_paint.py`，不影响现有资产。

---

## 5. 自检与验收记录

- [x] 四张背景尺寸与简报一致（1440×2560 / 2560×1440 / 1440×2560 / 2560×1440），Pillow `Image.open` 读回成功、可完整解码；WebP 各约 0.34–0.42 MB。
- [x] 构图自检（read_image 人工审阅 + 数值）：失败页地平线 67.2% / 64.0%；表白页地平线 56.0% / 56.0%；月亮、雪松、极光、雪原位置见上。
- [x] 中央暗区 / 底部雪地亮度实测见 2.1–2.4，未过曝、无中心死黑。
- [x] 反复迭代记录的中间草稿：`exports/*-draft.png`、`screenshots/art/*-draft.jpg` 保留作过程证据（最终正式文件不含 draft 后缀，站点只引用最终文件）。
- [x] 雪堆：Blender 1900×800 @ 72 spp（预览 24 spp 迭代 4 轮：修灯比 → 改多峰形 → 加风脊/沙波 → 修雪粉色彩与底缘）；OIDN 降噪；alpha 体积占比 34% 左右；三张同底对齐基线（底缘）。
- [x] 雪堆透明验证：RGBA PNG，四角 alpha=0，底缘 alpha 渐隐；内容占宽 94.5–94.6%（符合 92–97% 要求）。
- [x] 390×844 真机尺寸合成（`preview-mound-tiers-390.jpg`）：三档宽度 172 / 258 / 312 CSS px、底锚 91.5% 视高时，小雪堆明显最小、大雪堆最大，融入雪地，无硬边贴纸感。
- [x] 源脚本 / `.blend` / 源 PNG / 预览齐全且均在允许写入范围内（`tools/art/`、`site/assets/img/`、`docs/ART.md`、`screenshots/art/`）；未修改 JS/CSS/音频。
- 已知取舍：雪堆为 3D 渲染的柔光雪堆，颗粒/闪点主要在后期叠加；在 3× 超大屏（>1500 CSS px 宽）下，mound-3 的原图宽 1587 px 会被放大，建议 `.mound` 容器 `max-width: 780px`。背景在 4K 屏会由 WebP 上采样，属正常设计分辨率（1440 宽竖屏 / 2560 宽横屏）。

---

## 6. 文件位置速查

```
snow-confess/
├─ docs/ART.md                          ← 本文件
├─ site/assets/img/
│  ├─ bg-miss-portrait.webp   1440×2560
│  ├─ bg-miss-landscape.webp  2560×1440
│  ├─ bg-love-portrait.webp   1440×2560
│  ├─ bg-love-landscape.webp  2560×1440
│  ├─ mound-1.png             863×344   RGBA（内容 800×268）
│  ├─ mound-2.png             1222×478  RGBA（内容 1140×408）
│  └─ mound-3.png             1587×627  RGBA（内容 1480×555）
├─ tools/art/
│  ├─ paint_lib.py  fir_tree.py  bg_paint.py  mound_scene.py  mound_post.py  contact_sheet.py
│  └─ exports/  bg-*.png（源 PNG）, _mound-*-final.png（RGBA 原渲）, mound-*.png（后期成品副本）, mound-*.blend
└─ screenshots/art/
   ├─ preview-bg-{miss,love}-{portrait,landscape}.jpg
   ├─ preview-mound-{1,2,3}.jpg · preview-context-mound-{1,2,3}.jpg
   ├─ preview-mound-sheet.jpg · preview-mound-tiers-390.jpg · preview-bg-contact.jpg
   └─ （另有 *-draft.jpg 过程草稿）
```
