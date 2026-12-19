# tools/audio — 雪夜表白页音频流水线

全部脚本只依赖 **ffmpeg / ffprobe（PATH）**、**Python 3.12 + numpy + Pillow**。
中文源文件名全部通过 Python `subprocess` 参数列表传递，无编码问题。

在 `snow-confess/` 目录下：

```powershell
$py = 'G:\dsh-home\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'

# 构建全部成片 + manifest（调源内时间点的地方：EDITS 决策表）
& $py -X utf8 tools/audio/build_audio.py

# 独立验收（只读最终 MP3；exit 0 = 全部 PASS）
& $py -X utf8 tools/audio/verify_audio.py

# 由最终 MP3 + manifest 重画能量/低频/通量标注图
& $py -X utf8 tools/audio/make_charts.py
```

## 文件

| 文件 | 说明 |
|---|---|
| `audio_common.py` | 公共库：路径、ffmpeg/ffprobe、解码、STFT、RMS、谱通量、tempo、JSON |
| `build_audio.py` | **唯一构建入口**。`EDITS` 表即剪辑决策（源起止 / drop / bloom / revealBeats / 淡入淡出 / 目标 LUFS）。流程：解码→sin²/cos² 淡入淡出→ebur128 测 I→线性增益→192k CBR MP3→回测 MP3 微调增益→在成片上复核起音→写 `site/assets/audio/manifest.json` 与 `analysis/final_measurements.json` |
| `verify_audio.py` | 独立验收：ffprobe / ebur128 / manifest 约束 / 在最终 MP3 上重新检测起音与能量 / 首尾防爆音 |
| `make_charts.py` | 最终成片的 RMS、30–160 Hz 低频、谱通量三联标注图 + 响度总览图 |
| `analyze_sources.py` | 通读 4 首源曲：50 ms 能量、1.2 s 窗能量抬升候选、3 s 最响窗口、全局/局部 tempo → `analysis/source_*.json`、`source_summary.txt` |
| `inspect_ranges.py` | 0.25 s 网格看某段：RMS / low / mid / high / flux 峰 |
| `zoom.py` | 20–125 ms 细看（20 ms 帧），找精确 onset |
| `onsets_in.py` | 列出窗口内谱通量起音峰（时间/强度/低频） |
| `beatgrid.py` | 自相关选周期 + 梳状相位 → 拍网格；按 beat mod 4 折叠 accent 找重拍相位 |
| `lowonsets.py` / `acpeaks.py` | 低频段 kick onset / 自相关 tempo 峰的探索工具 |
| `measure_windows.py` | 候选源窗口的 ebur128 响度 / 真峰值 / 源削波占比 |

## 产物

- `site/assets/audio/{tier1,tier2,tier3,arrival,finale}.mp3`、`manifest.json`
- `tools/audio/analysis/final_measurements.json`（构建实测全表）
- `tools/audio/analysis/final_{tier1,tier2,tier3,arrival,finale}_annotated.png`、`summary_loudness.png`
- `tools/audio/analysis/source_*.json`、`source_summary.txt`、`range_*.txt`（选点原始证据）
- 文档：`docs/AUDIO.md`

> `analysis/_build/` 是构建时的临时 float PCM，可随时删除；`build_audio.py` 会重建。
> 决策数字若改动：只改 `build_audio.py` 顶部 `EDITS`，然后依次跑 build → verify → charts，并同步 `docs/AUDIO.md`。
