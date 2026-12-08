# Blind A/B Experiment Scorecard — "The Alpenglow Cableway & Aeolian Harp Ridge"

## 1. Locked Double-Blind Verdict (Recorded Prior to Unblinding)

- **Candidate X**: **58.1 / 100** (`[5.5, 6.0, 6.2, 5.8, 4.8, 7.0]`)
- **Candidate Y**: **88.2 / 100** (`[8.6, 8.8, 8.9, 8.7, 9.1, 8.8]`)
- **Blind Winner**: **Candidate Y (+30.1 pts)**

| Axis | Weight | Candidate X | Candidate Y | Delta (Y - X) |
|---|---:|---:|---:|---:|
| 1. Architectural & Natural Silhouette Craft | 20% | 5.5 | 8.6 | +3.1 |
| 2. Atmosphere, Lighting & Color Grading | 15% | 6.0 | 8.8 | +2.8 |
| 3. Kinetic Focal Subject & Motion | 15% | 6.2 | 8.9 | +2.7 |
| 4. Cinematic Direction & Pacing | 15% | 5.8 | 8.7 | +2.9 |
| 5. Interactive Craft & Game Feel | 20% | 4.8 | 9.1 | +4.3 |
| 6. Procedural 48kHz Stereo Audio & A/V Sync | 15% | 7.0 | 8.8 | +1.8 |
| **Weighted Total** | **100%** | **58.1** | **88.2** | **+30.1** |

## 2. Objective Automated Hard Gates (`metrics-blind.json`)

| Gate / Telemetry | Candidate X | Candidate Y |
|---|---|---|
| Contamination Audit | PASS | PASS |
| `vite build` | PASS (5138 ms; 18 files / 5550 LOC) | PASS (5714 ms; 14 files / 6040 LOC) |
| Runtime Cleanliness (20s playable bench) | PASS (0 page/console/shader errors) | PASS (0 page/console/shader errors) |
| Video Integrity (`1920x1080`, `30 fps`, non-black, non-frozen) | PASS (18s; MAE 10.398 / 3.933 / 16.428) | PASS (32s; MAE 8.225 / 4.677 / 18.736) |
| Audio Integrity (`48000 Hz` stereo, >-45 dBFS, <=-0.3 dBFS, L!=R) | PASS (-17.8 dB mean, -3.3 dB max, -19.3 dB L-R) | PASS (-16.3 dB mean, -3.1 dB max, -15.0 dB L-R) |
| Playable Perf (headless 1280x720, 20s) | **FAIL** (12.0 FPS median, 83.3 ms median, 200 ms p95) | **PASS** (59.9 FPS median, 16.7 ms median, 33.4 ms p95) |
| Input Visual Delta (`WASD`+mouse probe MAE) | PASS (46.113) | PASS (69.623) |

## 3. Unblinding & Promotion Decision (Opened After Section 1 Locked)

- **`candidate-x` -> `arm-a` (Frozen Skill v3.3)**: **58.1 / 100** (`[5.5, 6.0, 6.2, 5.8, 4.8, 7.0]`)
- **`candidate-y` -> `arm-b` (Candidate Skill v4.0)**: **88.2 / 100** (`[8.6, 8.8, 8.9, 8.7, 9.1, 8.8]`)

### Promotion Threshold Check (§4C of Protocol #6)
1. **Zero Contamination**: **PASS** (`arm-a` `a08b73e9`: 0 hits; `arm-b` `9131afb2`: 0 hits).
2. **100% Hard-Gate Pass (Arm B)**: **PASS** (Runtime Cleanliness `0/0/0`, Video `1920x1080 @ 30fps`, Audio `48kHz stereo -16.3/-3.1 dBFS`, Playable `59.9 FPS` / `p95 33.4 ms`, `vite build` exit `0`). Note: `arm-a` failed Playable Perf at `12.0 FPS` (`83.3 ms` median, `200 ms` p95).
3. **Superiority Margin (`>= +5.0 pts`)**: **PASS** (`88.2 - 58.1 = +30.1 pts`).
4. **Breadth & No-Regression Floor (`>= 4/6` axes, every axis `>= -0.5`)**: **PASS** (`6/6` axes improved; deltas `+3.1, +2.8, +2.7, +2.9, +4.3, +1.8`).
5. **Absolute Quality Floor (`Axis 5 >= 7.5`, `Total >= 70`)**: **PASS** (`Axis 5 = 9.1`, `Total = 88.2`).

**VERDICT: PROMOTE v4.0** to `.agents/skills/procedural-threejs-cinema-game/` and `~/.gemini/config/skills/procedural-threejs-cinema-game/`.
