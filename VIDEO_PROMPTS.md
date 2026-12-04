# 助跑 ZHUPAO · 介绍视频制作说明

仓库内已提供 30 秒成片的多个版本：

- `zhupao-demo.mp4`：横屏无声版，适合社交媒体静音自动播放
- `zhupao-demo-audio.mp4`：横屏氛围音版，适合 B 站 / 官网
- `zhupao-demo-voice.mp4`：横屏中文配音版（edge-tts 云希男声）
- `zhupao-demo-vertical.mp4`：9:16 竖屏氛围音版，适合抖音 / 视频号
- `zhupao-demo-vertical-voice.mp4`：9:16 竖屏中文配音版

横屏规格：1280×720，30fps，H.264，30 秒，6 个镜头，中文字幕烧录。
竖屏规格：1080×1920，中央画面 + 模糊背景填充，30fps，30 秒。

## 一、模型怎么选

AI 视频模型**不适合生成软件界面**：它会把中文按钮和 UI 文字写歪。正确做法是「真实界面 + AI 片头/氛围镜头 + 字幕配音」。

| 模型 | 适合做什么 | 备注 |
| --- | --- | --- |
| Veo 3.1（Google） | 8 秒高质感片头、真实感镜头 | 提示词遵循最好，适合最终成片镜头 |
| 可灵 Kling 3.0 / 4.0 | 中文口型、动作、15–30 秒分镜 | 国内可直接用，性价比高 |
| Seedance 2.5 / 即梦 | 30 秒、4K、多镜头一致性 | 与剪映打通，适合完整叙事 |
| Runway Gen-4.5 | 精确运镜、参考图一致性 | 适合产品广告镜头 |
| 海螺 H3（MiniMax） | 人物微表情、情绪镜头 | API 便宜，适合批量试错 |
| Vidu | 低成本多主体一致 | 单条几块钱，适合打草稿 |

Sora 2 已停服，不要作为选型。

## 二、片头提示词（可直接复制）

### 中文版

```text
电影级微距镜头，深夜的深色背景，一条发光的青绿色跑道从画面中心向远处延伸，
跑道由细密的光点组成，光点像数据一样缓慢流动；低角度缓慢前推，景深极浅，
空气中漂浮着微光尘埃；画面右侧有一个橙色起点标记在呼吸式闪烁；
整体色调深黑、青绿、冷蓝，克制、高级、科技感，无文字，无人物，无标志，
8 秒，16:9，24fps，真实光学质感。
```

### 英文版（Veo / Runway 更稳）

```text
Cinematic macro shot at night: a glowing teal running track made of tiny data particles
stretches from the center into darkness. Low-angle slow dolly forward, extremely shallow
depth of field, floating dust motes, a single amber start marker pulsing on the right.
Deep black, teal and cold-blue palette, premium tech aesthetic. No text, no people, no logos.
8 seconds, 16:9, 24fps, photorealistic.
```

### 图生视频（只用图标/抽象图，别用 UI 截图）

```text
镜头缓慢推近 5%，画面中的光点轻微流动，起点标记呼吸闪烁；
保持几何形状稳定，不改变构图，不新增文字，不出现人物；
5 秒，16:9，1080p，平稳无抖动。
```

### 负面提示词

```text
文字, 字幕, 水印, logo, 广告牌, 人物, 手, 畸形, 抖动, 闪烁, 过曝,
低清晰度, 卡通, 塑料感, 扭曲的界面, 乱码中文
```

## 三、30 秒分镜脚本

| 时间 | 画面 | 字幕 |
| --- | --- | --- |
| 0–5s | Hero 区域，缓慢推近 | 把一圈操场，变成可交付的 FIT 数据 |
| 5–10s | 轨迹形状与运动参数 | 标准 400m / 圆形 / 椭圆，参数一次设好 |
| 10–15s | 随机面板与清单表格 | 日期范围 + 公里数范围，整批随机生成 |
| 15–20s | 轨迹预览与按钮区 | 轨迹预览与批量清单，确认无误 |
| 20–25s | 底部按钮与日志 | FIT + TCX + GPX，一键打包下载 |
| 25–30s | 落版 | 助跑 ZHUPAO · 本地运行 · 不上传数据 |

## 四、口播文案（约 30 秒）

```text
不用一圈圈点地图。打开助跑，定位操场，设好日期和公里数范围，
一键生成整批 FIT、TCX、GPX。导入 Keep 或佳明，轨迹、配速、心率全部自洽。
全程本地计算，不上传数据。助跑，让模拟训练数据一次到位。
```

## 五、参数建议

- 官网 / B 站：16:9，1920×1080，30fps（本仓库成片为 1280×720）
- 抖音 / 视频号：9:16，1080×1920，30fps，需重新裁切
- 每条 AI 镜头只生成 5–8 秒，生成 3–4 条挑 1 条
- 固定色板：黑 `#0B0F14`、青绿 `#5EEAD4`、冷蓝 `#38BDF8`、橙 `#FBBF24`

## 六、用 ffmpeg 复现本仓库成片

```bash
# 需要 ffmpeg 和支持中文的字体（示例使用微软雅黑）
# 1. 从 screenshot.png 裁出 6 个 16:9 镜头，缓慢推近并烧录字幕
# 2. 第 6 镜用纯色落版
# 3. concat 合并
# 详细片段命令见历史构建脚本思路，核心滤镜：
crop=1440:810:0:Y,scale=1280:720,
zoompan=z='min(zoom+0.0006,1.05)':d=150:s=1280x720:fps=30,
drawtext=fontfile='C\:/Windows/Fonts/msyh.ttc':textfile=capN.txt:fontsize=42
```
