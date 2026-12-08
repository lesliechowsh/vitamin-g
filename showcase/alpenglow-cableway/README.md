# The Alpenglow Cableway & Aeolian Harp Ridge

暮色中的高山缆车与风弦山脊。一个 32 秒的六镜头程序化短片，和一座可步行、可调弦、可让缆车合拢的第一人称世界，共用同一套地形、光照、材质与声场。

虚构的 Krongrat 山脊，海拔 2,480 米。黄昏最后一道暖光落在 Krongrat Bahn 的木质站房上，三座铜与板岩的 Aeolian 竖琴沿山脊排开。把三根弦调到共振频率，再合上缆车制动离合器，山谷里的吊舱会缓缓归位。

![暮色中的 Krongrat 缆车站](../gallery/assets/alpenglow-title.jpg)

| 风弦竖琴 | 山脊行走 |
| --- | --- |
| ![铜与板岩风弦竖琴](../gallery/assets/alpenglow-harps.jpg) | ![第一人称山脊行走](../gallery/assets/alpenglow-play.jpg) |

## 运行

需要 Bun。项目使用纯 Bun 工具链，没有 Vite、Webpack 或 Playwright。

```bash
# 从仓库根目录安装依赖
bun install --frozen-lockfile

# 构建单文件产物 showcase/alpenglow-cableway/dist/index.html
bun run build

# 静态检查 / 运行时审计
bun run lint
bun run inspect
```

也可以进入本目录运行 `bun run build`、`bun run lint`、`bun run inspect`。

### 本地单文件

`release/ALPENGLOW.html` 是当前构建的独立副本，**809,551 B**，单文件、零外部请求，可直接双击打开。

- SHA-256：`3beca77929ac5a80c7dbf0582d1ddfa5c044fc36319b24b07faf999a8c75a09d`
- 双击后用浏览器打开；点击右上角 `Explore Ridge [C]` 或按 `C` 进入可玩模式。
- 影院模式按 32 秒时间轴循环播放，任意时刻可 seek；可玩模式使用拖拽 / 点击观察与 WASD 移动。

## 操作

| 输入 | 动作 |
| --- | --- |
| `WASD` | 移动 |
| 拖拽 / 点击 | 观察 |
| `Shift` | 冲刺 |
| `E` | 调弦 / 合上制动离合器 |
| `C` | 在影院与可玩山脊之间切换 |
| `M` | 静音 / 取消静音 |
| `R` | 重置玩家位置与机关状态 |

## 两种模式

- **Cinema**：32 秒、六个镜头的确定性短片。从山脊与峡谷的建立镜头，经过风弦竖琴、吊舱上升、导向轮与站房炉火，最后在暮色中拉远。镜头、机械张力、吊舱位置、标题透明度全部由 `evalFilm(t)` 求值，可随机访问。
- **Playable Ridge**：第一人称山脊。三座竖琴各有初始张力与目标张力；全部锁定后，站台上的制动离合器可以合上，吊舱沿缆索归位。HUD 使用仪表式排版，只在可玩模式出现。

## 技术要点

- **Three.js r175 PBR + `onBeforeCompile`**：共享大气源耦合天空、半球光、月光、PMREM IBL、双层雾与所有 PBR 材质。
- **HDR 管线**：HalfFloat 线性渲染目标、Karis bloom、接触 AO、混合 ACES 色调映射、暗角与高光钳制。
- **程序化工艺**：`roundedBox`、`latheProfile`、`arcTorus`、`catenaryTube`、SDF / Surface Nets 岩体、顶点通道锈蚀与空腔、512² Sobel PBR 贴图、Canvas2D 站牌。
- **确定性**：`src/` 内禁用 `Math.random()`；全部随机数来自 Mulberry32 的 `RNG` / `RNG.fork` 种子流。
- **同源声音**：实时 `AudioContext` 与离线 `OfflineAudioContext` 共用同一套合成图；影院音轨可按 48 kHz 立体声导出 WAV。
- **零外部素材**：没有 `.glb`、`.png`、`.jpg`、`.hdr`、`.wav` 或 `.mp3`。地形、木纹、金属、站牌与全部声音都在运行时生成。

## 质量记录

- 双盲 A/B 评测：**88.2 / 100**，六个轴分别为 8.6 / 8.8 / 8.9 / 8.7 / 9.1 / 8.8。
- 可玩性能硬门槛：1280×720 无头 Chromium，**59.9 FPS** 中位帧率，p95 33.4 ms。
- 运行时清洁度：0 页面错误、0 控制台错误、0 shader 编译错误。
- 视频完整性：1920×1080 / 30 fps / 32 秒，非黑屏、非冻结。
- 音频完整性：48 kHz 立体声，平均 -16.3 dBFS，峰值 -3.1 dBFS，左右声道不相等。

完整评测记录见 [`docs/v4-experiment-scorecard.md`](../../docs/v4-experiment-scorecard.md)。

## 目录

```text
src/
  cinema/     evalFilm(t) 时间轴与镜头
  core/       rng, layout, atmosphere, postfx
  craft/      geo, textures
  world/      terrain, station, mechanisms, foliage
  game/       first-person controller
  audio/      procedural WebAudio + offline WAV
index.html    影院 / 可玩双模入口
release/      可直接打开的单文件发布版
```

## 已知限制

- 桌面优先。目标体验建立在鼠标观察与 WASD 移动上，触屏层不在本轮范围。
- 影院模式是实时渲染的交互式短片，不是预渲染视频；`render/film.mp4` 由 `bun run render` 单独生成，不随仓库分发。
- 极光与晚霞是艺术化实时近似，不追求天文级光谱精度。
- 单文件发布版包含完整运行时，体积约 791 KiB；`dist/` 与 `review/` 按仓库规范忽略，`release/` 保留可分发副本。

---

[返回作品索引](../index.html) · 程序化工艺与 QA 流程基于 `procedural-threejs-cinema-game` Skill v4.5；运行时仅依赖 `three@0.175.0`。
