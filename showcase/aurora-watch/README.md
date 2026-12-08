# 极光守望 · AURORA WATCH

北极地球物理观测站的第一人称波次防御射击游戏。**纯程序化、零外部素材**：地形、积雪、站房、穹顶、无线电塔、无人机、武器、PBR 贴图、招牌字与全部音效都在运行时由代码生成。

极夜下的哈弗森观测站（Halvorsen）只剩一座亮着暖灯的哨所。守夜人无人机群越过冰脊，朝穹顶与无线电塔逼近——守住这片雪原。

![极光守望主菜单](../gallery/assets/aurora-menu.jpg)

| 竞技场 | 观测站 |
| --- | --- |
| ![竞技场](../gallery/assets/aurora-arena.jpg) | ![观测站](../gallery/assets/aurora-station.jpg) |

## 运行

需要 Bun（项目使用纯 Bun 工具链，无 Vite / Playwright）。

```bash
bun install
bun run build           # release 单文件产物 dist/index.html（约 0.69 MiB）
bun run start           # http://127.0.0.1:3000/
```

也可以直接打开 `dist/index.html`。开发时 URL 参数：`?lite=1` 或 `?perf=1` 降低初始分辨率。

## 本地单文件

`release/AURORA-WATCH.html` 是可直接双击的离线版，725,903 B，单文件、零外部请求。

- 双击后用浏览器打开，点“进入哨位”即锁定指针，按 Esc 释放。
- 全屏用 F11，或 macOS 的 Control + Command + F；`requestFullscreen()` 也已实测可用。
- `file://` 顶层页不是 sandbox，指针锁可用，绘制比按 Retina 桌面给到 1.5×；Aona artifact 内仍受 CSP sandbox 限制，自动使用自由视角。

## 操作

| 输入 | 动作 |
| --- | --- |
| 鼠标 | 观察（可用时锁定指针；沙箱预览无法锁定时自动切换为自由视角，移动鼠标即转向；光标移出画面时视角暂停，移回后不跳视角） |
| WASD / Shift | 移动 / 冲刺 |
| Space | 跳跃（重力 22 m/s²，落地有轻微镜头反馈） |
| 左键 | 射击（按下即射，按住可自动连发） |
| 右键 | 全息瞄准（ADS） |
| R | 更换能量弹匣 |
| M | 静音 / 取消静音 |
| Esc | 释放光标（之后点击画面重新锁定；轻点仍会射击，拖动观察不再射击） |

命中无人机正面的琥珀色光学镜头会造成暴击；击毁累计分数与连杀加成。每波清空后恢复 22 点生命，并在 7 秒后迎来下一波。最高分写入 `localStorage`。

可活动雪原已扩展到 **56 m × 35 m**（x ∈ [-28, 28]，z ∈ [-5, 30]）。站房前的平整甲板之外是起伏的风成雪丘，脚部高度实时贴合雪面；三块场内冰岩提供真实掩体，碰撞体与地形网格共用同一张 `ICE_CRAGS` 表。南北向走满约需 8 秒，冲刺横穿约需 9 秒。

## 技术要点

- **Three.js r175 PBR + `onBeforeCompile`**，共享单一大气源：极光天穹、半球/月光/极光边缘光、PMREM IBL、双层雾（低空吹雪 + 封顶高空霾）与所有 PBR 材质耦合。
- **HDR 管线**：HalfFloat 线性渲染目标、5 级 Karis bloom、深度纹理接触 AO、混合 ACES 色调映射、TPDF 蓝噪声颗粒与暗角；直接高光在 bloom 前钳制 ≤ 40。
- **程序化工艺**：`roundedBox`、≥32 段 `latheProfile`、`arcTorus`、`tubeAlong`、SDF/Surface Nets 岩脊、顶点通道 `vColor` 锈蚀/空腔、512² Sobel PBR 与 256² 噪声图集、Canvas2D 站牌/箱体模板。
- **确定性**：`src/` 内禁用 `Math.random()`；全部随机来自 Mulberry32 的 `RNG` / `RNG.fork` 种子流，爆炸、抖动、无人机相位可复现。
- **游戏系统**：指针锁 + 自动自由视角回退的第一人称控制器（沙箱/iframe 拒绝指针锁定时，移动鼠标直接转向，靠边短暂停留后持续转向，光标移出画面即冻结视角并丢弃旧采样，移回不跳视角）、AABB 滑动碰撞、贴合雪丘的垂直跟随与 Space 跳跃（重力积分、落地镜头下沉）、冲刺步伐/后坐力/FOV 弹簧、命中扫描步枪与暴击判定、无人机绕飞/俯冲/延迟弹幕、波次导演、程序化 WebAudio、中文仪表式 HUD。
- **自适应画质**：沙箱/iframe 内初始绘制缓冲封顶 1×（Retina 桌面默认 1.5×）；启动前 30 帧测量真实帧时，必要时先降一档，持续低于目标帧率再关闭 AO 并继续降分辨率。精选 1920×1080 审片截图见 `../gallery/assets/`，完整序列由 `bun run beauty` 在本地生成到 `shots/beauty/`。

## 质量保证

```bash
bun run lint      # 静态工艺/确定性/招牌 UV 检查
bun run build     # 单文件生产构建
bun run inspect   # 运行时场景审计 + 帧率 + 自动投影裁切
bun run e2e       # 真实键鼠/音频/战斗全链路（37 项断言）
bun run beauty    # 1920×1080 强制原生画质审片截图
bun run baseline  # 空白页 vs 游戏帧率，判定主机合成器上限
```

最近一次结果（2026-12-08）：

- 静态检查：**0 errors**；仅剩 3 条特效圆柱的低分段提示（曳光弹/弹道/无人机弹体，属刻意低模）。
- 端到端：**37 / 37 PASS**（部署、移动、Space 跳跃并落地、新边界夹紧、越过旧甲板边界、拖拽观察、自由视角跟踪鼠标、光标移出暂停且移回不跳、贴边停留转向、按下即射、移出后松开不卡开火、ADS、射击/暴击/得分、装填、静音、波次清空、下一波、死亡/重开、帧率、零错误/零失败资源）。证明：`shots/e2e-report.json`。
- 运行时审计：结构项全部通过；低负载 60 Hz 窗口实测 **59.9 fps**，最终构建落在 30 Hz 窗口 29.9 fps，高负载时曾被压到 15 Hz（66.6 ms = 60 Hz 的 1/4）。NaN 顶点 0、退化三角 0、Canvas 招牌 UV 跨度均为 1、无显式遮挡失败；原始记录见 `review/inspect/`。
- 沙箱预览实测（v5/v6）：`window.origin = null`，指针锁被拒绝后自动自由视角；光标移出 yawΔ=0.000 且暂停，移回 yawΔ=0.000，贴边停留仍可转向；扩展区 z=16.78、跳跃 apex 0.70 m、移出后开火立即停止，**27.0 fps** 跑在 0.85× 绘制比 + HIGH，window error 为 0。v6 在 DPR=2 下复测 `constrained=true`、`pixelRatio=1.0`。
- 本地单文件实测：`file://` 打开 `release/AURORA-WATCH.html`，点开始后 `document.pointerLockElement` 为 canvas、`lookMode=locked`、音频解锁、移动与跳跃正常、外部资源请求为 0、window/runtime error 为 0；DPR=2 下 `constrained=false`、`pixelRatio=1.5`。
- 审片报告不变量：6 发 / 5 中 / 2 击毁 / 命中率 83%，由 `beauty` 脚本断言，死亡结算页与之一致。
- 帧率说明：同一台机器在高负载时，空白页本身只有 22–26 fps；游戏自适应后会贴近该合成器上限。`QA.md` 汇总了通过/受限/30 Hz 三类记录；原始 JSON 在本地 `review/inspect/`。

## 目录

```
src/
  core/       rng, layout, atmosphere, postfx
  craft/      geo (bevel/lathe/torus/tube/SDF), textures
  world/      terrain, station, props, snowfall
  game/       controller, weapon, drones, vfx, director, hud
  audio/      procedural WebAudio engine
scripts/      e2e, beauty, baseline, serve, diagnostics
tools/        (skill-provided) static/runtime watchdogs, build, CDP
```

## 已知限制

- 桌面优先：触屏层未纳入本轮；目标体验建立在鼠标精确瞄准上。
- 沙箱化预览（如 Aona artifact iframe）不允许指针锁定，游戏会自动使用自由视角；光标到屏幕边缘时持续转向，这是无锁环境的固有限制。独立打开 `release/AURORA-WATCH.html` 或 `dist/index.html` 时优先使用指针锁定。
- 极重负载或无 GPU 的远程环境会触发自适应降分辨率/关 AO；原生审片截图使用强制 HIGH 画质。
- 极光为艺术化实时体积近似，不追求天文级光谱精度。

---

[返回作品索引](../index.html) · 程序化工艺与 QA 流程基于 `procedural-threejs-cinema-game` Skill v4.5；运行时仅依赖 `three@0.175.0`。
