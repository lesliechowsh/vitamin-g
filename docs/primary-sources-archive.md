# Primary Sources Archive & Fetch Leads (`study/`)

本仓库将全部第三方一手源码本地归档在 [`study/`](../.gitignore#L25-L26)（磁盘总占用约 `2.7G`，已在 `.gitignore` 中全量忽略、不入公开 Git 历史），并在本文档永久沉淀 **8 个 GitHub 仓库的精确提交锚点** 与 **5 个非 GitHub Claude Artifacts 的无包装真实源码直链与抓取方法**，确保任何机器均可一键复现研究环境。

---

## 1. 8 个 GitHub 一手仓库锚点与复现命令

| 本地路径（忽略） | 上游 GitHub 仓库 | 实测 `HEAD` Commit SHA | 规模（目录 / 追踪文件 / 磁盘） | 重点研究入口 |
|---|---|---|---|---|
| `study/codevember-adam` | https://github.com/acher249/codevember-2026.git | `3607d4d82bc9835a6d5fd9616033255b2b324c56` | 30 天 / 1,229 文件 / `1.9G` | `README.md`, `AGENTS.md`, `shared/engine/`, `shared/hub/`, `01-fold/`..`30-dissolve/` |
| `study/codevember-ttillberg` | https://github.com/ttillberg/codevember-2026.git | `72e7dbe9fabcf8473c2302ff1e5f39b1d6ab9c26` | 25 天 / 860 文件 / `294M` | `README.md`, `CLAUDE.md`, `docs/`, `scripts/`, `29/RESEARCH.md`, `.claude/skills/demo/SKILL.md` |
| `study/canopy-passage` | https://github.com/shubhu121/canopy-passage.git | `bb85b26fc82cd7e3d2b86f5722c201e978c92c9c` | 166 文件 / `319M` | `README.md`, `AGENTS.md`, `index.html`, `src/main.js`, `film/`, `review/` |
| `study/shiomi-pier` | https://github.com/shubhu121/shiomi-pier.git | `2fd8c27b1890f238d8fbfc24b90a7245cb2e5af9` | 29 文件 / `161M` | `README.md`, `index.html`, `src/main.js`, `src/bus.js`, `film/`, `scripts/`, `test/` |
| `study/room-at-dawn` | https://github.com/Leonxlnx/room-at-dawn.git | `aab8be218aa051bbb2e22b82916962619c951747` | 48 文件 / `38M` | `README.md`, `CREDITS.md`, `index.html`, `src/main.js`, `src/render/pipeline.js`, `docs/` |
| `study/crimson-loong` | https://github.com/ChetasLua/crimson-loong.git | `264b9d1c63f298a206f53d18ddc1e49d0b10c334` | 44 文件 / `21M` | `README.md`, `index.html`, `src/shell.html`, `src/90_main.js`, `tools/` |
| `study/saltline-fable-5.2` | https://github.com/realcodebear/saltline-fable-5.2.git | `09c51774cd77aad750bd2d6c42af2b1020cb668d` | 2 文件 / `1.9M` | `README.md`, `index.html` |
| `study/jimao-3a-game` | https://github.com/Megasu/jimao-3a-game.git | `d8107837b3c834d7df3267be1824023cddfea895` | 8 文件 / `32M` | `README.md`, `THIRD_PARTY_NOTICES.md`, `index.html`, `docs/` |

在仓库根目录一键浅克隆复现：

```bash
mkdir -p study
git clone --depth 1 https://github.com/acher249/codevember-2026.git study/codevember-adam
git clone --depth 1 https://github.com/ttillberg/codevember-2026.git study/codevember-ttillberg
git clone --depth 1 https://github.com/shubhu121/canopy-passage.git study/canopy-passage
git clone --depth 1 https://github.com/shubhu121/shiomi-pier.git study/shiomi-pier
git clone --depth 1 https://github.com/Leonxlnx/room-at-dawn.git study/room-at-dawn
git clone --depth 1 https://github.com/ChetasLua/crimson-loong.git study/crimson-loong
git clone --depth 1 https://github.com/realcodebear/saltline-fable-5.2.git study/saltline-fable-5.2
git clone --depth 1 https://github.com/Megasu/jimao-3a-game.git study/jimao-3a-game
```

> 注：`study/codevember-ttillberg` 上游当前包含 25 个日期目录（`01`–`09`、`12`–`14`、`16`–`20`、`22`、`24`–`30`；`10`、`11`、`15`、`21`、`23` 缺失）。

---

## 2. 5 个非 GitHub Claude Artifacts 抓取线索与直链锚点

以下 5 份作品原址托管于 Claude Artifacts，本地归档在 `study/artifacts/<slug>/index.html`（共 `8.9M`）：

| 本地目标路径 | 公开 Artifact 分享页 | 解析后的无包装直链 (`/_f/<ver>/index.html`) | 字节数 / 行数 | SHA-256 (前12位) |
|---|---|---|---:|---|
| `study/artifacts/clockmakers-heart/index.html` | https://claude.ai/artifact/6MjtQjf4ee1ZZjEpafaEpa | https://2b62ff94-a884-4408-acb0-10d703fd9703.frame.claudeusercontent.com/_f/1794245084-357f/index.html | `1,191,286 B` / `5,555` | `5c08a8530245` |
| `study/artifacts/tidewright/index.html` | https://claude.ai/artifact/JTgyEMn7sn1q2riWrMb7D4 | https://8d6553ca-b9c0-4990-aa4e-5b69ffe91283.frame.claudeusercontent.com/_f/1794245102-a3fa/index.html | `686,143 B` / `10,221` | `d692d7b9606e` |
| `study/artifacts/three-games-hub/index.html` | https://claude.ai/artifact/MXxb36zKgN261ckbGhmNin | https://a64957c8-70ce-4ddb-a52b-839b6ad6122b.frame.claudeusercontent.com/_f/1794248525-a749/index.html | `45,810 B` / `50` | `816cbffd2b0a` |
| `study/artifacts/saltline-artifact/index.html` | https://claude.ai/artifact/BGY1SztrAYcJQHSsnHHGmp | https://5326a6ff-d95f-4e59-9b2e-b3f3bcb780e3.frame.claudeusercontent.com/_f/1796227771-e9bc/index.html | `3,595,525 B` / `6,452` | `fa22da23de34` |
| `study/artifacts/saltline-v0/index.html` | https://claude.ai/artifact/2UXyB49DrVHFfhTMdNDFTA | https://0bf14e33-469d-451c-8d16-652107aa9e95.frame.claudeusercontent.com/_f/1794338335-9e18/index.html | `1,466,421 B` / `6,190` | `76b2bd66c7b6` |

### 抓取机制与避坑记录（供后续抓新 Artifact 复用）

1. **跳过 `/_warmup`，只锁定 `/_f/` frame**：分享页 `https://claude.ai/artifact/<id>` 带有 Cloudflare / 登录态检查，需在用户已登录的浏览器（例如 `ego-browser`）中打开；页面会先后出现 `/_warmup` 占位 iframe 与真实 `iframe#frame-content[src*="frame.claudeusercontent.com/_f/"]`，采集时必须过滤出包含 `/_f/` 的 URL。
2. **避开浏览器内 ServiceWorker 容器壳**：`frame.claudeusercontent.com` 在浏览器内注册了 ServiceWorker；如果在页面内直接 `fetch(.../index.html)` 或读 `document.documentElement.outerHTML`，拿到的只是约 `49 KB` / `812 KB` 带 `data-frame-uchost` 属性的壳页，不含完整游戏代码。
3. **直链下载真源码并验真**：从真实 iframe URL 提取 `https://<uuid>.frame.claudeusercontent.com/_f/<ver>/index.html`，脱离浏览器 ServiceWorker 用 `curl -fsSL` 直接下载，并断言文件内容不包含 `data-frame-uchost` 且体积与源码结构匹配。

一键复现下载以上 5 份 Artifact：

```bash
mkdir -p study/artifacts/{clockmakers-heart,tidewright,three-games-hub,saltline-artifact,saltline-v0}
curl -fsSL "https://2b62ff94-a884-4408-acb0-10d703fd9703.frame.claudeusercontent.com/_f/1794245084-357f/index.html" -o study/artifacts/clockmakers-heart/index.html
curl -fsSL "https://8d6553ca-b9c0-4990-aa4e-5b69ffe91283.frame.claudeusercontent.com/_f/1794245102-a3fa/index.html" -o study/artifacts/tidewright/index.html
curl -fsSL "https://a64957c8-70ce-4ddb-a52b-839b6ad6122b.frame.claudeusercontent.com/_f/1794248525-a749/index.html" -o study/artifacts/three-games-hub/index.html
curl -fsSL "https://5326a6ff-d95f-4e59-9b2e-b3f3bcb780e3.frame.claudeusercontent.com/_f/1796227771-e9bc/index.html" -o study/artifacts/saltline-artifact/index.html
curl -fsSL "https://0bf14e33-469d-451c-8d16-652107aa9e95.frame.claudeusercontent.com/_f/1794338335-9e18/index.html" -o study/artifacts/saltline-v0/index.html
```
