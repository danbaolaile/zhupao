# 助跑 ZHUPAO

> 把一圈操场，变成可交付的 FIT 数据。

助跑（ZHUPAO）是一个**本地优先**的操场环形轨迹生成器：输入操场中心与范围，批量生成绕圈轨迹，一次打包 `FIT + TCX + GPX`。不需要安装、不需要服务器、不需要上传任何数据。

![助跑 ZHUPAO banner](./banner.svg)

![助跑 ZHUPAO 界面](./screenshot.png)

### 视频介绍

- [无声横屏 MP4](./zhupao-demo.mp4)（16:9，适合社交媒体静音自动播放）
- [氛围音横屏 MP4](./zhupao-demo-audio.mp4)（16:9，适合 B 站 / 官网）
- [中文配音横屏 MP4](./zhupao-demo-voice.mp4)（16:9，edge-tts 云希男声）
- [竖屏 MP4](./zhupao-demo-vertical.mp4)（9:16，适合抖音 / 视频号）
- [竖屏配音 MP4](./zhupao-demo-vertical-voice.mp4)（9:16 + 中文口播）
- [模型选型、提示词与分镜脚本](./VIDEO_PROMPTS.md)

## 特性

| 能力 | 说明 |
| --- | --- |
| 三种几何 | 标准 400m 操场（R36.5 + 直道 84.39）、圆形、自定义椭圆 |
| 批量生成 | 一次最多 200 份，每份独立开始时间、配速、轨迹漂移与心率曲线 |
| 随机范围 | 指定日期范围、时段、公里数范围、配速范围、圈数范围，一键生成清单 |
| 严格贴操场 | 尺寸固定为真实跑道，仅用圈数命中距离，轨迹始终落在操场上 |
| 多格式 | FIT（Garmin）、TCX、GPX，兼容 Keep / 佳明 / 悦跑圈 / 咕咚 |
| 真实坐标 | GCJ-02 与 WGS-84 双向转换；支持浏览器定位取当前 GPS |
| 离线优先 | PWA + Service Worker，首次加载后可断网使用 |
| 自洽数据 | 距离、速度、心率、步频、步幅、触地时间逐点自洽 |

## 快速开始

### 在线使用

打开 GitHub Pages 地址：

```
https://danbaolaile.github.io/zhupao/
```

### 本地使用

```bash
git clone https://github.com/danbaolaile/zhupao.git
cd zhupao
# 直接双击 index.html 即可；或起一个本地静态服务器
npx serve .
```

### 安装为应用

用手机浏览器打开在线地址，菜单里选择「添加到主屏幕 / 安装应用」。首次加载后会缓存全部资源，之后断网也能生成。

## 使用流程

1. **轨迹形状**：选跑道类型，填操场中心坐标（或用「用手机定位」），设置圈数与每圈点数。
2. **运动参数**：静息/最大心率、步频、步幅、触地时间；按需勾选「兼容 Keep」。
3. **批量导出**：填份数；可逐条设置时间与配速，也可用随机面板按日期/公里数范围一次生成。
4. **预览与生成**：确认 Canvas 轨迹，点「生成全部并下载 ZIP」。

下载的 ZIP 结构：

```
run_01.fit
run_01.tcx
run_01.gpx
run_02.fit
...
manifest.csv
```

`manifest.csv` 记录每份的文件名、开始时间、配速、目标/实际距离、圈数、半径、用时、记录点、平均心率、平均步频与平均步幅。

## 导入运动 App

- **Keep**：我的 → 数据同步 → 运动数据文件导入 → 选择 ZIP 或单个 TCX/GPX。Keep 各版本支持的格式不一致，因此 ZIP 内同时提供三种。
- **佳明 / 悦跑圈 / 咕咚**：直接选 `.fit`。
- 网页无法代替 App 完成文件选择，也无法直接跳到 Keep 的导入页；界面里的「打开 Keep 导入」只是尽力唤起 App。

## 开发

```bash
npm install          # 仅安装 jsdom，用于界面冒烟测试
npm run verify       # FIT 头/CRC/RECORD、ZIP 结构、随机模式、严格模式、TCX/GPX
npm run smoke        # jsdom 跑真实 DOM：初始化、随机清单、预览、打包
npm run serve        # http://localhost:4173
```

目录：

```
index.html            界面（含全部前端逻辑）
fit-batch.js          FIT SDK + 轨迹核心 + 批量/随机/打包（单文件，无构建）
sw.js                 Service Worker 离线缓存
manifest.webmanifest  PWA 清单
icon-192.png          图标
icon-512.png          图标
verify.cjs            Node 自检脚本
deploy/               仅含线上所需文件的部署目录
```

`fit-batch.js` 由原「FIT 轨迹生成工具 v3」单文件 HTML 逆向提取，保留原始 Garmin FIT 编码器与轨迹算法，移除了地图与 UI 依赖。

## 隐私

- 所有轨迹、心率、步频均在浏览器内计算，不上传服务器。
- 定位仅在点击「用手机定位」时调用，且需要 HTTPS 与用户授权；不点不请求。
- 生成数据仅用于课堂模拟、测试与演示，请勿用于伪造真实运动记录。

## 已知限制

- FIT 不写 LAP 分段圈速与海拔（原始工具同样不写）。
- 轨迹为算法生成的平滑曲线叠加正弦漂移，不是真实 GPS 采样。
- 严格模式下实际距离仍会受漂移影响，通常比标称多 1–3%。
- Keep 的导入格式随版本变化，无法保证所有版本都能识别 ZIP。

## License

[MIT](./LICENSE)
