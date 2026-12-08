# AURORA WATCH — QA 证据与验收记录

日期：2026-12-08（本地）
产物：`dist/index.html`，725,903 B（约 0.692 MiB），release 树摇构建，单文件、零外部素材。
本地单文件：`release/AURORA-WATCH.html`，同一构建的独立副本，可直接双击。
SHA-256：`4d73ba536ecf9bed530d482b1442b008e7f83ef433803c22748f50c1296a474a`。
Aona artifact：key `aurora-watch-game`，v6 单文件 `725,903 B`，已通过签名预览冒烟测试。
平台：macOS Darwin 25.3.0，12 核；无头 Chromium，经 Skill 自带 `tools/cdp.mjs` 原生 CDP 驱动（无 Playwright）。

> 原始 JSON、截图与日志位于本地 `review/`、`shots/`，按仓库规范不入库；本文保留结论、命令与关键数值。

## 1. 结论

| 项目 | 结果 |
| --- | --- |
| 静态工艺 / 确定性 | **0 errors**，3 条刻意低模的特效圆柱提示 |
| 生产构建 | 通过，release 单文件 0.692 MiB |
| 本地单文件 | `release/AURORA-WATCH.html` 双击可玩，指针锁、音频、移动、跳跃全通过，0 外部请求 |
| 真实输入 e2e | **37 / 37 PASS**，0 window error / 0 runtime error / 0 failed asset |
| 运行时场景审计 | 结构全通过；低负载窗口 **59.9 fps** 通过，最终构建 30 Hz 窗口 29.9 fps，高负载窗口 15 fps 被主机合成器上限拦住 |
| 沙箱预览 | v5 行为冒烟全通过；v6 在 DPR=2 下 `constrained=true`、`pixelRatio=1.0`、0 error |
| 死亡结算一致性 | 6 发 / 5 中 / 2 击毁 / **83%**，与 `07-gameover.png` 一致，脚本内断言 |
| 5 轴 Critic | 初评 8.5 / 7.6 / 8.0 / 8.3 / 8.3 → 终审 **8.6 / 8.1 / 8.3 / 8.6 / 8.8**，全部 ≥ 8.0 |

## 2. 静态检查

```bash
bun run lint
```

- 扫描 29 个源文件，**0 errors**。
- 3 条 `LOW_CURVE_SEGMENTS` 均为刻意低模的战斗特效：
  - `src/game/drones.js:272` — 无人机弹体拖尾 12 段。
  - `src/game/drones.js:429` — 蓄力瞄准线 6 段。
  - `src/game/vfx.js:23` — 曳光弹 8 段。
- 确定性：`src/` 内无 `Math.random()`；所有随机数走 Mulberry32 `RNG` / `RNG.fork`。

## 3. 生产构建

```bash
bun run build
```

- 输出：`dist/index.html`，725,903 B（release 模式；`build:fast` 仅用于迭代，体积约 1.08 MB）。
- 运行时依赖仅 `three@0.175.0`，构建后无外部请求；可直接双击打开或 `bun run start`。

## 4. 真实输入 / 音频 / 战斗 e2e

```bash
bun run e2e   # 1600×900，真实 CDP 键鼠事件
```

最终记录：`shots/e2e-report.json`（v6 release 构建，37 项）。`shots/e2e.log` 保留的是旧版记录，仅作历史存档。

| 类别 | 断言 | 证据 |
| --- | --- | --- |
| 页面 | 画面推进、`visibilityState=visible` | frames 23 → 40 |
| 流程 | 菜单点击 → 部署 → 第 1 波 | deploying / wave=1 / 5 架 |
| 音频 | WebAudio 解锁、电平响应、M 静音/恢复 | level 0.2242 / 0.2558 |
| 移动 | W 前进 2.83 m、新边界夹紧、越过旧甲板 | x=28.00；z=17.48 |
| 跳跃 | Space 起跳并落地 | apex=0.63 m，grounded=true |
| 观察 | Esc 后拖拽回退 | yaw 3.14 → 2.81 |
| 自由视角 | 沙箱拒绝锁定后无需按键转向 | mode=free，cursorHidden=true，yaw 3.14 → 2.81 |
| 边界 | 光标移出后视角暂停、移回不跳 | inside=false / yawΔ=0.000；移回 yawΔ=0.000 |
| 边界 | 贴边停留后继续转向 | yawΔ=−0.976 rad / 900 ms |
| 射击时序 | 自由视角下 mousedown 立即开火 | shots 0 → 1（70 ms 内） |
| 边界 | 按住开火时移出画面立即停火 | shots 2 → 2 |
| 开镜 | ADS 满值、FOV 收紧 | aim=1.00，FOV 55.4° |
| 射击 | 弹匣消耗、命中、暴击/击毁、得分 | 10/24，hits 2，kills 1，score 180 |
| 装填 | R 启动、完成补满 | 10 → 24/24 |
| 死亡 | 伤害致死、结算层可见、重开复位 | opacity 1 / hp=100 |
| 波次 | 清空进入间歇、下一波开始 | kills=5 → wave=2，7 架 |
| 帧率 | 页内 rAF 采样 | 20.0 fps，scale 0.60，LOW（主机受限） |
| 错误 | window / runtime / asset | 全部为空 |

说明：e2e 的 20 fps 门槛是“可玩性下限”，不是性能目标；本轮主机负载很高，运行以 20.0 fps 擦线通过。真实性能证据见下一节。

## 5. 运行时审计与帧率上限

```bash
bun run inspect   # 场景拓扑 + Canvas UV + 遮挡 + 4 s rAF
bun run baseline  # 同一浏览器会话：空白页 vs 游戏
```

### 5.1 通过运行（低负载窗口）

存档：`review/inspect/pass-59.9.json`

```json
"passed": true,
"failures": [],
"fpsStats": { "samples": 143, "medianMs": 16.7, "p95Ms": 66.7, "medianFps": 59.9 },
"meshCount": 190,
"totalTriangles": 365984,
"nanVerts": 0,
"degenerateTris": 0,
"canvasSignageIssues": [],
"runtimeErrors": [],
"failedAssets": []
```

8 个 `CanvasTexture` 招牌/模板（`station-gauge`、`station-plaque`、6 个 `crate-stencil`）UV 跨度均为 `[0,1]`；遮挡审计无严重遮挡。

### 5.2 主机受限运行（高负载）

存档：`review/inspect/loaded-20fps.json`、`review/inspect/loaded-20fps-retry.json`

```json
"passed": false,
"failures": ["lowRealTimeFps(20)"],
"medianMs": 50,
"medianFps": 20
```

对照实验 `shots/baseline.json`（20:39，loadavg 8.46，12 核）：

| 页面 | 中位帧率 |
| --- | --- |
| 空白页（仅 rAF 计数） | **24.0 fps** |
| 游戏主菜单 | 22.7 fps |
| 游戏实战 | 24.3 fps |

即：同一时刻空白页本身只有 24 fps，游戏实战与其持平略高；`lowRealTimeFps` 的 30 fps 绝对阈值在此主机上不可达，属于合成器/主机资源上限，而非场景逻辑失败。自适应画质会把内部分辨率降至 0.60–0.85 并关闭 AO，以贴合上限。

> 通过运行早于最后的握把背板/LED（+332 三角）、预警线加粗和风声接线；这些改动不改变场景拓扑、UV 或碰撞。最终交付的 release 构建（723,659 B）另见 5.3 的审计。

### 5.3 release 构建的最终审计

存档：`review/inspect/free-look-29.9.json`（自由视角改动后）、`review/inspect/free-look-loaded-20fps.json`（最终构建，高负载窗口）。

自由视角改动后的 release 构建落在 **30 Hz 合成器窗口**：

```json
"passed": false,
"failures": ["lowRealTimeFps(29.9)"],
"fpsStats": { "medianMs": 33.4, "medianFps": 29.9 },
"meshCount": 190,
"totalTriangles": 366292,
"nanVerts": 0,
"degenerateTris": 0,
"canvasSignageIssues": [],
"runtimeErrors": [],
"failedAssets": []
```

最终构建（仅再调自适应阈值）的高负载重跑落在 **20 Hz 窗口**：

```json
"passed": false,
"failures": ["lowRealTimeFps(20)"],
"fpsStats": { "medianMs": 49.9, "medianFps": 20 },
"meshCount": 191,
"totalTriangles": 366304,
"nanVerts": 0,
"degenerateTris": 0,
"canvasSignageIssues": [],
"runtimeErrors": [],
"failedAssets": []
```

33.4 ms 即 30 Hz 垂直同步周期；阈值要求 ≥30.0 fps，实测 29.9，相差 0.1。49.9 ms 对应当时 Lark/ego/Defender 占满 CPU 的高负载窗口。两次场景结构项全部通过；低负载 60 Hz 窗口的近乎同一场景实测 59.9 fps，说明渲染成本本身有约 2× 余量，差异来自无头 Chromium 当前选择的合成器刷新率与主机负载，而不是场景故障。

扩展雪原与跳跃改动后的最终审计（存档 `review/inspect/expanded-arena.json`）：

```json
"passed": false,
"failures": ["lowRealTimeFps(15)"],
"fpsStats": { "medianMs": 66.6, "p95Ms": 66.7, "medianFps": 15 },
"meshCount": 184,
"totalTriangles": 360984,
"nanVerts": 0,
"degenerateTris": 0,
"canvasSignageIssues": [],
"runtimeErrors": [],
"failedAssets": []
```

66.6 ms 正好是 60 Hz 的 1/4，即宿主合成器把无头页压到 15 Hz。同期 `WindowServer` 约占 50% CPU、ego 渲染进程合计约 45%，三角数反而从 366,304 降到 360,984（移除场内漂雪丘），因此这不是场景变重。相同构建在 Aona 沙箱预览中以 28.3 fps 跑在 1.0× 绘制比、HIGH 后处理，证明实际交互路径没有回退。

光标边界修复后的 v5 构建落在 **30 Hz 合成器窗口**（存档 `review/inspect/boundary-v5.json`）：

```json
"passed": false,
"failures": ["lowRealTimeFps(29.9)"],
"fpsStats": { "medianMs": 33.4, "p95Ms": 66.7, "medianFps": 29.9 },
"meshCount": 184,
"totalTriangles": 360984,
"nanVerts": 0,
"degenerateTris": 0,
"canvasSignageIssues": [],
"runtimeErrors": [],
"failedAssets": []
```

33.4 ms 是 30 Hz 的垂直同步周期，阈值要求 ≥30.0，实测 29.9，差 0.1；结构项全通过。v5 在沙箱预览里以 0.85× 绘制比 + HIGH 跑到 27.0 fps，自适应画质按预期工作。

v6 只改了 `file://` 的绘制比判定，HTTP 顶层页的行为不变。最终审计存档 `review/inspect/local-release-v6.json`，同为 29.9 fps / 30 Hz 窗口，184 meshes、360,984 三角、0 NaN、0 退化三角、0 招牌 UV 问题、0 runtime error。

### 5.4 Aona sandbox 预览冒烟（v5）

签名预览即使顶层打开，响应本身仍带 sandbox CSP：

```text
content-security-policy: sandbox allow-scripts allow-forms allow-downloads; ...
```

其中没有 `allow-pointer-lock`。因此 `window.origin = "null"`，指针锁被拒绝；这不是仅靠去掉 iframe 就能解决的，CSP sandbox 作用于文档本身。普通未沙箱的顶层页面实测 `origin=http://127.0.0.1`、`locked=true`、`lookMode=locked`，按 Esc 后回到 drag，证明 Pointer Lock 机制本身可用。

`requestPointerLock` 在 artifact 中返回：

```text
SecurityError: Blocked pointer lock on an element because the element's frame is
sandboxed and the 'allow-pointer-lock' permission is not set.
```

游戏在 1.2 s 内自动进入 `lookMode = "free"`，光标隐藏并显示一次性提示。v5 签名预览实测：

- 菜单点击 → 部署 → 第 1 波，`state=playing`，`lookMode=free`。
- 光标边界：移到 `x=1560`（窗口宽 1440）后 `pointerInside=false`，yawΔ=**0.000**；移回中心第一帧 yawΔ=**0.000**，不再出现 0.336 rad 的跳视角。
- 贴边停留：鼠标停在 `x=1436` 900 ms，yawΔ=−1.056 rad，边界转向仍可用。
- 扩展雪原：传送至 z=14 后按 W 前进 0.95 s，`z=16.78`，越过旧 11.4 m 甲板边界。
- 跳跃：Space 后 230 ms，apex `0.70 m`；0.85 s 后 `grounded=true`。
- 按住开火后移出画面，`shots 1 → 1`，不再出现松开位置在窗口外导致的卡开火。
- 绘制预算：`constrained = true`，`devicePixelRatio = 1`，自适应降至 `pixelRatio = 0.85`，HIGH 后处理。
- 2.4 s 帧计数 **27.0 fps**（当时 WindowServer/ego 高负载），`window.__errors = []`。
- 截图 `/tmp/artifact-v5.png`（1440×810）。
- 无头页必须开启 `Page.bringToFront` + 焦点模拟，否则 rAF 会被 Chromium 压到 0；开启后全部通过。

v6 复测（DPR=2 的 CDP 模拟）：artifact 仍为 `constrained=true`、`pixelRatio=1.0`、`window.__errors=[]`，说明 CSP sandbox 路径没有被本地文件的绘制比修复误放行。

### 5.5 本地单文件（file://）

`release/AURORA-WATCH.html` 是 `dist/index.html` 的独立副本，725,903 B，SHA-256 `4d73ba536ecf9bed530d482b1442b008e7f83ef433803c22748f50c1296a474a`。实测：

- `file://` 打开后 `origin="null"`、`isSecureContext=true`、`document.fullscreenEnabled=true`；用户手势内调用 `requestFullscreen()` 实测 `fullscreenElement=true`。
- 点开始后 `document.pointerLockElement` 为 canvas，`lookMode=locked`，`audio.ready=true`，`director.state=playing`。
- 指针锁下 W 前进、Space 跳跃 apex 0.73 m、落地 `grounded=true`。
- `performance.getEntriesByType('resource')` 无外部资源；window error 0、runtime error 0。
- DPR=2 模拟下 `constrained=false`、`pixelRatio=1.5`，与 artifact 的 `1.0` 形成对照。
- 无头/高负载窗口帧率 23.3–26.5 fps，自适应降至 0.85× / HIGH；真实桌面无头环境的上限仍受宿主合成器影响。
- 截图 `shots/local-file.png`。

注意：`file://` 的 `origin` 同样是 `"null"`，但它没有 CSP sandbox 标志，所以指针锁可用。判定条件是 `origin === "null" && location.protocol !== "file:"`，不能只看 origin。

## 6. 审片与结算不变量

```bash
bun run beauty
```

产出 `shots/beauty/01-menu.png` … `07-gameover.png`（1920×1080，强制 1× 像素比 + HIGH 后处理），日志 `shots/beauty.log`。

- 截图前用真实鼠标点击累计 6 发，随后由脚本读取 `director.report()` 并断言：
  - `shots > 0`、`hits > 0`、`accuracy > 0`、`hits <= shots`。
- 本次报告：**shots 6 / hits 5 / kills 2 / critKills 1 / accuracy 83%**。
- `07-gameover.png` 同步显示 2 击毁、83%、308 分，与报告一致；修复了初版“1 击毁 / 0%”的自相矛盾。

## 7. 5 轴 Critic

独立 Critic（无写作上下文，仅读源码、合同与截图）两轮评分：

| 轴 | 初评 | 终审 | 结论 |
| --- | --- | --- | --- |
| 构图与气氛 | 8.5 | **8.6** | PASS |
| 材质与剪影 | 7.6 | **8.1** | PASS（窄幅） |
| 运动与战斗可读性 | 8.0 | **8.3** | PASS |
| 声学与界面一致性 | 8.3 | **8.6** | PASS |
| 技术 QA 与性能 | 8.3 | **8.8** | PASS |

两轮之间修复的必改项：

1. 结算页自相矛盾：真实射击 staging + 报告不变量断言，重拍 `07`。
2. 左键拖拽与射击冲突：指针锁定与自由视角下按下即射；仅 Esc 后的拖拽观察延迟到 mouseup，且位移 < 6 px、时长 < 450 ms 才生效，拖拽永不射击。菜单与 README 文案同步。
3. ADS 剪影：移除近景枪托，ADS 后拉、偏航与侧倾，补机加工高光棱线、护木青色环、弹匣/握把细节；复审 7.6 → 8.1。
4. 爆点偏软：增加面向相机的冲击波环、增大核心闪光与火星、击毁震动。
5. 雪与极光：降低近景雪花尺寸/亮度并纵向拉伸，增加极光射线调制打破“梳齿”。

终审结论：**无剩余 critical / must-fix**；最低轴材质 8.1。终审同时确认：加粗后的预警线、握把背板没有造成回退；风床与 `gustEnvelope` 耦合把声学轴从 8.5 提到 8.6，`RESEARCH.md` 与代码对齐把技术轴从 8.7 提到 8.8。

## 8. 已知限制与真实说明

- **帧率随主机负载/刷新率漂移**：同一场景在 60 Hz 窗口 59.9 fps，在 30 Hz 窗口 29.9 fps，高负载时 20 fps；空白页基线证明上限在主机侧。所有原始 JSON 已存档，不隐藏失败运行。
- **桌面优先**：触屏层不在本轮范围。沙箱预览拒绝指针锁定时自动启用自由视角：移动鼠标转向，光标到边缘时持续转向；这是无锁环境的固有限制。独立打开时优先指针锁定。
- **自由视角的边界**：无指针锁定时浏览器光标无法回中。当前实现会在光标移出画面时冻结视角并丢弃旧采样，移回不跳视角；贴边停留 0.3 s 后才开始持续转向。彻底消除边界限制需要宿主在 artifact 响应的 CSP sandbox 与 iframe sandbox 中同时加入 `allow-pointer-lock`，必要时再加 Permissions-Policy 的 `pointer-lock`；只去掉 iframe 不够。这不在游戏代码可控范围内。
- **光标移出后的输入**：开火与 ADS 会在 `lookpointerleave` 时释放，避免松开事件落在窗口外导致按键卡住；回到画面后需要重新按下扳机或右键。
- **极光**：艺术化实时体积近似，不追求天文光谱精度。
- **战斗数值**：无人机攻击门限为水平 5.5–30 m，轨道半径 14.5–23.5 m，悬停 2.2–6.2 m；`RESEARCH.md` 已与实现同步。
- **跳跃**：单段跳，起跳速度 6.4 m/s、重力 22 m/s²、apex ≈0.93 m；不可二段跳，也不能越过 0.92 m 的冰墙（水平碰撞为 2D）。
- **扩展区**：56 × 35 m 内只有三块场内冰岩作掩体，外围是开阔雪丘；这是刻意的防守视野，不是内容缺口。
- **仓库状态**：源码、文档与发布单文件随仓库提交；原始 QA 证据（`review/`、`shots/`）按仓库规范不入库。

## 9. 证据索引

> 以下为本地证据路径，不随仓库分发；关键字段已摘录在正文。

| 文件 | 内容 |
| --- | --- |
| `shots/e2e-report.json` | v6 最终 37/37 e2e（含跳跃、新边界、扩展区、光标移出/移回、贴边转向、移出停火） |
| `release/AURORA-WATCH.html` | 本地单文件离线版，725,903 B，双击即玩 |
| `shots/local-file.png` | `file://` 本地单文件实机截图 |
| `shots/e2e.log` | 旧版 29/29 运行，历史存档 |
| `review/inspect/` | 运行时审计原始 JSON（通过运行 + 受限运行） |
| `review/inspect/pass-59.9.json` | 低负载 59.9 fps 通过运行 |
| `review/inspect/loaded-20fps*.json` | 高负载 20 fps 受限运行 |
| `review/inspect/release-29.9.json` | 720,543 B release 的 30 Hz 窗口 29.9 fps 运行 |
| `review/inspect/free-look-29.9.json` | 自由视角改动后的 30 Hz 窗口 29.9 fps 运行 |
| `review/inspect/free-look-loaded-20fps.json` | 自由视角构建的高负载 20 fps 运行 |
| `review/inspect/expanded-arena.json` | v4 扩展雪原构建的高负载 15 Hz 运行 |
| `review/inspect/boundary-v5.json` | v5 光标边界构建的 30 Hz 窗口 29.9 fps 运行 |
| `review/inspect/local-release-v6.json` | v6 本地发布构建的 30 Hz 窗口 29.9 fps 运行 |
| `shots/baseline.json` | 空白页 / 菜单 / 实战对照 |
| `shots/beauty/*.png` | 7 张 1920×1080 审片 |
| `shots/beauty.log` | 审片日志与报告断言 |
| `shots/01-menu.png` … `08-gameover.png` | e2e 过程中的 1600×900 截图 |

## 10. 复现

```bash
bun install
bun run lint
bun run build
bun run e2e
bun run inspect
bun run beauty
bun run baseline
```
