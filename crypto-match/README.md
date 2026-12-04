# Crypto Match · 加密消消乐

手机竖屏 H5 消消乐 Demo（里程碑 1 + 2），TypeScript + Phaser 3 + Vite。

## 运行

```bash
cd crypto-match
npm install
npm run dev        # 开发服务器，手机同一局域网访问终端里显示的地址
npm run build      # 类型检查 + 打包到 dist/（静态托管即可）
npm run simulate   # Node 下用机器人跑 10 关，校验消除逻辑与关卡难度
```

## 已完成

- 8×8 棋盘、6 种币（BTC/ETH/SOL/BNB/DOGE/USDT，颜色 + 形状双重区分）
- 触屏滑动交换（也支持先点再点相邻块）；无效交换自动换回
- 三连消除、下落补块、连锁 Combo 计分
- 特效块：四连 → 直线块（整行/整列）；L/T 形 → 炸弹（3×3）；五连 → 彩虹（消全场同色）
- 特效组合：直线+直线（十字）、炸弹+炸弹（5×5）、直线+炸弹（三行三列）、彩虹+任意
- 无可走步自动洗牌；停顿 5 秒提示一步可走位置
- 10 关 JSON 配置（`src/data/levels.json`）：步数、目标（分数 / 收集指定币）、三档星级、首通奖励
- 关卡地图（解锁状态、星级）、关卡说明弹窗、通关 / 失败弹窗
- 道具：锤子、洗牌、+5 步（失败弹窗里也可用 +5 步续关）；通关获得道具
- localStorage 存档：进度、星级、最高分、道具数量、音效/音乐开关
- WebAudio 合成音效（交换、消除、连锁、特效、通关、失败）与背景音乐，可在设置/游戏内开关

## 目录

- `src/core/board.ts` — 纯逻辑（不依赖 Phaser）：匹配、特效、下落、可走步、洗牌
- `src/scenes/` — Boot / Menu / Map / Game 场景
- `src/data/levels.json` — 关卡配置
- `public/assets/` — AI 生成的币种与道具图标（`scripts/process-icons.mjs` 把黑底转透明）
- `scripts/smoke.mjs` — Playwright 手机视口冒烟测试 / 演示录屏（需先 `npm run dev`）

## 未做（后续里程碑）

排行榜后端、钱包连接、NFT 皮肤。
