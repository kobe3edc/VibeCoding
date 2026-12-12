# Crypto Match · 加密消消乐

手机竖屏 H5 消消乐 Demo（里程碑 1 + 2，v2 打磨版），TypeScript + Phaser 3 + Vite。

## 运行

```bash
cd crypto-match
npm install
npm run dev        # 开发服务器，手机同一局域网访问终端里显示的地址
npm run build      # 类型检查 + 打包到 dist/（静态托管即可）
npm run simulate   # Node 下用三种机器人跑 10 关，校验消除逻辑并输出每关胜率
npm run tune       # 按目标胜率自动搜索每关步数 / 目标值 / 星级线（输出 JSON，人工确认后写回 levels.json）
```

测试：

```bash
npm run build:e2e && npm run preview:e2e   # 生产包 + 测试钩子（window.__phaser / __game），端口 4174
node scripts/smoke.mjs http://127.0.0.1:4174/ /tmp/smoke [--video]          # 完整打通第 1 关
node scripts/smoke.mjs http://127.0.0.1:4174/ /tmp/layout --layout=390x844,375x667,412x915   # 多机型铺满检查
```

正式 `npm run build` 的包不含测试钩子。

## 已完成

- 8×8 棋盘、6 种币（BTC/ETH/SOL/BNB/DOGE/USDT，颜色 + 形状双重区分）
- 触屏滑动交换（也支持先点再点相邻块）；无效交换自动换回
- 三连消除、下落补块、连锁 Combo 计分
- 特效块：四连 → 直线块（整行/整列）；L/T 形 → 炸弹（3×3）；五连 → 彩虹（消全场同色）
- 特效组合：直线+直线（十字）、炸弹+炸弹（5×5）、直线+炸弹（三行三列）、彩虹+任意
- 无可走步自动洗牌；停顿时提示一步可走位置（第 1 关 3 秒，其余 5 秒）
- 10 关 JSON 配置（`src/data/levels.json`）：步数、目标（分数 / 收集指定币）、三档星级、首通奖励
- 关卡地图（解锁状态、星级）、关卡说明弹窗、通关 / 失败弹窗
- 道具：锤子、洗牌、+5 步（失败弹窗里也可用 +5 步续关）；通关获得道具
- localStorage 存档：进度、星级、最高分、道具数量、音效/音乐/震动开关、新手引导是否完成
- WebAudio 合成音效与背景音乐，可在设置/游戏内开关；切到后台自动静音并暂停

### v2 打磨

- **适配**：逻辑宽 720，高度随屏幕比例在 1280–1720 之间变化，全面屏不再有黑边；读取 `env(safe-area-inset-*)` 避开刘海和底部横条；旋转/改变窗口大小时自动重新布局
- **手感**：交换回弹、无效交换抖动、消除闪白缩放、粒子与星光、下落按列错开并落地挤压、收集币飞向目标、大连锁震屏/闪屏、彩色 Combo 字、特效爆发提示、`navigator.vibrate` 震动反馈（可关）
- **难度曲线**：用模拟器重新调参，前期轻松、后期有挑战（见下表）
- **加载**：首屏是 HTML 加载页（带进度条），Phaser 和游戏代码按需动态加载；生产包用裁剪版 Phaser（去掉物理、瓦片地图、Phaser 音频和未使用的对象类型，见 `src/vendor/phaser-custom.js`）；图标改为 WebP（316 KB → 61 KB）
- **体验**：第 1 关手指引导、暂停菜单（继续 / 开关 / 重开 / 回地图，切后台自动暂停）、更清楚的 HUD（步数圆环、分数滚动、星级进度条、收集进度条与“还差 N”）、开局目标横幅、剩余 5 步提醒

### 模拟器机器人

- `random`：随机选一步可走的交换（新手下限）
- `casual`：一半时间像 greedy，一半时间随机（接近普通玩家，调参以它为准）
- `greedy`：每步向前看一步，选对目标最有利的交换（熟练玩家上限）

每关 300 局胜率（v2）：

| 关卡 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| random | 93% | 75% | 60% | 46% | 40% | 35% | 16% | 15% | 12% | 9% |
| casual | 100% | 97% | 95% | 88% | 83% | 73% | 63% | 55% | 53% | 46% |
| greedy | 100% | 100% | 100% | 99% | 95% | 96% | 87% | 82% | 80% | 80% |

## 目录

- `src/core/board.ts` — 纯逻辑（不依赖 Phaser）：匹配、特效、下落、可走步、洗牌
- `src/main.ts` — 极小的入口，负责加载页并动态加载 `src/game.ts`（Phaser 配置、缩放、前后台切换）
- `src/viewport.ts` — 动态画面高度与安全区
- `src/scenes/` — Boot / Menu / Map / Game 场景
- `src/data/levels.json` — 关卡配置
- `public/assets/` — AI 生成的币种与道具图标（`scripts/process-icons.mjs` 把黑底转透明并输出 WebP）
- `scripts/sim-lib.ts` / `simulate.ts` / `tune.ts` — 关卡模拟与调参
- `scripts/smoke.mjs` — Playwright 手机视口冒烟测试 / 演示录屏

## 未做（后续里程碑）

排行榜后端、钱包连接、NFT 皮肤。
