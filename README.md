# Procedural 3D Cinema & Game Studio (`mov`)

纯 Bun 工具链驱动的程序化 Three.js / WebGL2 影游一体工作室，集成静态代码下限门禁、原生 CDP 运行时质检、高速无损异步 PBO + WebSocket 帧捕获与 Git 工程治理规范。

## 目录结构

| 目录 / 文件 | 用途 | Git 追踪状态 |
|---|---|---|
| [`.agents/skills/procedural-threejs-cinema-game/`](./.agents/skills/procedural-threejs-cinema-game/SKILL.md) | 影游一体规范与纯 Bun `tools/` 工具链 (v4.3) | 已追踪 |
| [`showcase/alpenglow-cableway/`](./showcase/alpenglow-cableway/package.json) | 当前标杆双模项目源码 (`cinema` + `play`) | 源码已追踪 (`dist/`/`review/` 忽略) |
| [`docs/ESSENCE.md`](./docs/ESSENCE.md), [`docs/v4-experiment-scorecard.md`](./docs/v4-experiment-scorecard.md) | 方法论精髓与实验评估记录 | 已追踪 |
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

## Git 科学管理规范

1. **分支规范**：`main` 为可发布基线；新场景或工具链改动建议在 `feat/<topic>` / `fix/<topic>` 分支开发并验证后再合入 `main`。
2. **原子提交（Conventional Commits）**：按关注点拆分提交，使用 `feat(...)` / `fix(...)` / `docs:` / `chore(...)` / `perf(...)`，里程碑使用附注标签（如 `v4.3.0`）。
3. **提交前门禁（`.githooks/pre-commit`）**：
   - 拦截 `outputs/`、`node_modules/`、`dist/`、`review/`、`render/`、`.mp4`/`.wav`/`.jsc` 及 `> 2 MB` 大文件误入 Git；
   - 自动对 `showcase/alpenglow-cableway` 运行 `inspect-static.mjs` 静态门禁；
   - 修改工作区 Skill 时强制校验与 `~/.gemini/config/skills/procedural-threejs-cinema-game` 完全一致（`diff -rq` 退出 `0`），严禁日常使用 `--no-verify` 绕过。
