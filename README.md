# 斩击双游 · Zangeki Duo

致敬 [zangeki-tofu.kumao.app](https://zangeki-tofu.kumao.app/)（《斩击豆腐》）的两款纯前端、零依赖**真实几何切片躲避**小游戏，内置 4 档可选难度与「一命无伤」开关，最高难度全面超越原作。

## 在线试玩

- **双游大厅**：https://zangeki-duo.pages.dev/
- **和风居合 · 纸人突围**：https://zangeki-duo.pages.dev/games/paper-iaido/
- **霓虹核心 · 赛博激光切片**：https://zangeki-duo.pages.dev/games/neon-core/

## 游戏简介

### 1. 和风居合 · 纸人突围 (`games/paper-iaido/`)
- 浮世绘红月 + 神社鸟居透视长桥 + 暗影居合武士
- 实时凸多边形裁剪（纸身越薄，移速越快），支持瞬步纸闪（空格 / Shift）与擦刃判定
- 6 段递增：单刀 → 斜斩 → 二刀流 → 虚晃假刀 / 隐形居合 → 网格阵斩 → 修罗狂斩
- 4 档难度：见习 / 师范 / 鬼斧（≥25%）/ **修罗（≥40% · 幻惑左右反转 + 动态变速 + 无喘息终段）**
- Web Audio 合成太鼓心跳、拔刀清响与撕纸音效

### 2. 霓虹核心 · 赛博激光切片 (`games/neon-core/`)
- 透视霓虹数据隧道 + 失控 AI 核心，完整 2D 平面走位（`WASD` / 方向键 / 鼠标或触控拖拽）
- 内置电子乐节拍器（114～158 BPM），激光严格卡点出招；节拍内按空格触发 **PERFECT SYNC**
- 实时熔切八角棱晶 + Glitch 故障特效 + 旋转切割扇叶
- 4 档难度：EASY / NORMAL / HARD（≥25%）/ **OVERCLOCK（158 BPM · ≥40% · 信号反转 + 视角滚转微倾）**

## 本地运行

直接双击 `index.html`，或运行：

```bash
node serve.js
# 打开 http://127.0.0.1:4173/
```

## 目录结构

- `index.html` — 双游启动大厅与本地记录展示
- `shared/geometry.js` — Sutherland–Hodgman 实时凸多边形切割引擎
- `shared/storage.js` — `localStorage` 成绩存档
- `games/paper-iaido/` — 和风居合·纸人突围
- `games/neon-core/` — 霓虹核心·赛博激光切片
- `serve.js` — 可选的轻量本地静态服务器
