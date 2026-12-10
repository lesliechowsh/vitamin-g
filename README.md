# Procedural 3D Cinema & Game Studio (`vitamin-g` / `mov`)

纯 Bun 工具链驱动的 **Skill 炼化工厂 + 程序化影游一体工作室**（GitHub 仓库：[lesliechowsh/vitamin-g](https://github.com/lesliechowsh/vitamin-g)）。持续从开源 3D/WebGPU 仓库、交互短片与在线游戏源码中提炼图形、材质、声场与 QA 工程规范为可复用的 [`procedural-threejs-cinema-game`](./.agents/skills/procedural-threejs-cinema-game/SKILL.md) Skill（v4.5.1），并以 `showcase/` 下的可玩/影院作品实证落地。

**[打开作品索引 →](./showcase/index.html)** · **[仓库主页](https://github.com/lesliechowsh/vitamin-g)** · **[Skill 源码](https://github.com/lesliechowsh/vitamin-g/tree/main/.agents/skills/procedural-threejs-cinema-game)** · **[方法论与一手出处](./docs/ESSENCE.md)**

## 作品

| 作品 | 形态 | 入口 |
|---|---|---|
| The Alpenglow Cableway & Aeolian Harp Ridge | 32 秒六镜头影院短片 + 可玩山脊 | [开始](./showcase/alpenglow-cableway/release/ALPENGLOW.html) · [说明](./showcase/alpenglow-cableway/README.md) |
| 极光守望 · Aurora Watch | 第一人称波次防御 | [开始](./showcase/aurora-watch/release/AURORA-WATCH.html) · [说明](./showcase/aurora-watch/README.md) |

两个项目均为纯程序化、零外部素材；`release/` 下是可直接双击的单文件版本。作品索引只用本地截图与系统字体，不加载外部 CDN 或追踪脚本。

## 目录结构

| 目录 / 文件 | 用途 | Git 追踪状态 |
|---|---|---|
| [`.agents/skills/procedural-threejs-cinema-game/`](./.agents/skills/procedural-threejs-cinema-game/SKILL.md) | 影游一体规范与纯 Bun `tools/` 工具链 (v4.5.1) | 已追踪 |
| [`showcase/index.html`](./showcase/index.html) | 作品索引、截图与可玩入口 | 已追踪 |
| [`showcase/alpenglow-cableway/`](./showcase/alpenglow-cableway/package.json) | 双模项目源码 (`cinema` + `play`) 与单文件发布版 | 已追踪 (`dist/`/`review/`/`shots/` 忽略) |
| [`showcase/aurora-watch/`](./showcase/aurora-watch/package.json) | 第一人称波次防御源码、QA 与单文件发布版 | 已追踪 (`dist/`/`review/`/`shots/` 忽略) |
| [`docs/ESSENCE.md`](./docs/ESSENCE.md), [`docs/v4-experiment-scorecard.md`](./docs/v4-experiment-scorecard.md), [`docs/primary-sources-archive.md`](./docs/primary-sources-archive.md) | 方法论精髓、实验评估与一手源抓取线索 / 复现指令 | 已追踪 |
| [`study/`](./.gitignore#L25-L26) | 本地克隆的 8 个一手源仓 + 5 份无包装 Artifact HTML | **本地保留，`.gitignore` 严格忽略** |
| [`outputs/`](./outputs/) | 历史交付成片、对比图与可游玩归档包 | **本地保留，`.gitignore` 严格忽略** |
| [`.githooks/pre-commit`](./.githooks/pre-commit) | 版本化提交前三重门禁脚本 | 已追踪 |

## 常用 Bun 命令（仓库根目录）

```bash
bun install --frozen-lockfile   # 安装依赖并自动激活 core.hooksPath=.githooks
bun run lint                    # 静态工艺检查 (< 0.5s)
bun run build:fast              # 极速增量打包 dist/index.html（缓存 three vendor）
bun run build                   # 生产 Tree-Shaken 单文件打包
bun run inspect                 # 原生 CDP 无头 Chrome 拓扑/UV/FPS/裁剪检查
bun run render                  # 1080p30 混合 PBO+WS 无损捕获并输出 MP4
bun run sync:skill              # 同步工作区 Skill 到 ~/.gemini/config/skills/
```

Aurora Watch 使用独立工具链：

```bash
cd showcase/aurora-watch
bun install --frozen-lockfile
bun run build                   # 单文件产物 dist/index.html
bun run start                   # http://127.0.0.1:3000/
bun run e2e                     # 真实键鼠/音频/战斗全链路（37 项断言）
bun run inspect                 # 运行时场景审计 + 帧率
bun run beauty                  # 1920×1080 审片截图
```

## Git 科学管理规范

1. **分支规范**：`main` 为可发布基线；新场景或工具链改动建议在 `feat/<topic>` / `fix/<topic>` 分支开发并验证后再合入 `main`。
2. **原子提交（Conventional Commits）**：按关注点拆分提交，使用 `feat(...)` / `fix(...)` / `docs:` / `chore(...)` / `perf(...)`，里程碑使用附注标签（如 `v4.3.0`）。
3. **提交前门禁（`.githooks/pre-commit`）**：
   - 拦截 `outputs/`、`node_modules/`、`dist/`、`review/`、`render/`、`shots/`、`.mp4`/`.wav`/`.jsc` 及 `> 2 MB` 大文件误入 Git；
   - 自动对 `showcase/alpenglow-cableway` 运行 `inspect-static.mjs` 静态门禁；
   - 修改工作区 Skill 时强制校验与 `~/.gemini/config/skills/procedural-threejs-cinema-game` 完全一致（`diff -rq` 退出 `0`），严禁日常使用 `--no-verify` 绕过。

## 一手资料与炼化来源（Primary Sources）

Skill 规则与架构方法论由以下 10 份一手 GitHub 仓库、在线交互实验与可玩游戏源码逐层蒸馏而来；本地研究归档 `study/` 已由 `.gitignore` 忽略，精确 Commit 锚点、Claude Artifact 无包装直链与一键复现命令统一沉淀在 [`docs/primary-sources-archive.md`](./docs/primary-sources-archive.md)（详细逐仓技术拆解见 [`docs/ESSENCE.md`](./docs/ESSENCE.md) 与 [`docs/codevember-adam-catalog.md`](./docs/codevember-adam-catalog.md)）：

| 阶段 | 一手项目 | 仓库 / 作品原址 | 在线演示 / 合集与出处 |
|---|---|---|---|
| Wave 1 (`v4.0`) | `canopy-passage` | [github.com/shubhu121/canopy-passage](https://github.com/shubhu121/canopy-passage) | 零外链资源林冠短片与交互漫游 |
| Wave 1 (`v4.0`) | `shiomi-pier` | [github.com/shubhu121/shiomi-pier](https://github.com/shubhu121/shiomi-pier) | 雨夜码头 45 秒短片与交互视角 |
| Wave 1 (`v4.0`) | `room-at-dawn` | [github.com/Leonxlnx/room-at-dawn](https://github.com/Leonxlnx/room-at-dawn) | 写实晨光卧室（4K HDR10 短片 + 第一人称） |
| Wave 1 (`v4.0`) | `crimson-loong` | [github.com/ChetasLua/crimson-loong](https://github.com/ChetasLua/crimson-loong) | 90 秒纯代码东方龙影院短片 |
| Wave 1 (`v4.0`) | `saltline-fable-5.2` | [github.com/realcodebear/saltline-fable-5.2](https://github.com/realcodebear/saltline-fable-5.2) · [Artifact](https://claude.ai/artifact/BGY1SztrAYcJQHSsnHHGmp) (v0: [2UXyB49DrVHFfhTMdNDFTA](https://claude.ai/artifact/2UXyB49DrVHFfhTMdNDFTA)) | [在线镜像](https://realcodebear.github.io/saltline-fable-5.2/) · [发布帖](https://x.com/felixrieseberg/status/2119925633564463609) |
| Wave 2 (`v4.1`) | `Megasu/jimao-3a-game` (Saltline V1) | [github.com/Megasu/jimao-3a-game](https://github.com/Megasu/jimao-3a-game) · [Gitee](https://gitee.com/Megasu/jimao-3a-game) | [在线试玩](https://jimao-3a-game.vercel.app) · [Three Games 合集](https://claude.ai/artifact/MXxb36zKgN261ckbGhmNin) ([Felix Rieseberg](https://felixrieseberg.com/)) |
| Wave 2 (`v4.1`) | *The Clockmaker's Heart* | [claude.ai/artifact/6MjtQjf4ee1ZZjEpafaEpa](https://claude.ai/artifact/6MjtQjf4ee1ZZjEpafaEpa) | [Three Games 合集](https://claude.ai/artifact/MXxb36zKgN261ckbGhmNin) ([Felix Rieseberg](https://felixrieseberg.com/)) |
| Wave 2 (`v4.1`) | *Tidewright* | [claude.ai/artifact/JTgyEMn7sn1q2riWrMb7D4](https://claude.ai/artifact/JTgyEMn7sn1q2riWrMb7D4) | [Three Games 合集](https://claude.ai/artifact/MXxb36zKgN261ckbGhmNin) ([Felix Rieseberg](https://felixrieseberg.com/)) |
| Wave 3 (`v4.4`) | `ttillberg/codevember-2026`（鲁本斯画室） | [github.com/ttillberg/codevember-2026](https://github.com/ttillberg/codevember-2026) | [Live 作品页](https://ttillberg.github.io/codevember-2026/) · [x.com/theo_t](https://x.com/theo_t) · [原帖线索](https://x.com/thespite/status/2116974998212772095) |
| Wave 4 (`v4.5`) | `acher249/codevember-2026`（WebGPU/TSL 30 天） | [github.com/acher249/codevember-2026](https://github.com/acher249/codevember-2026) | [Live 作品页](https://adamwebsite.com/codevember/) · [30 天逐日目录](./docs/codevember-adam-catalog.md) |
