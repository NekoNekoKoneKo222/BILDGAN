# ROM MIX v2.0 ― GENRE FUSION

「ゲームの目的とゲームのルールを自由に組み合わせ、新しい対戦ゲームを生み出す。」

10種類の **GAME ROM (ジャンル・勝利条件)** と 30種類の **RULE ROM (特殊ルール・武器・物理)** を3スロットに差し込んで合成する、オンライン／オフライン対戦アクションゲームです。

## v2.0 主な新機能と特徴

- **3スロット・GENRE FUSION システム (全4,650通り)**:
  - **GAME SLOT (10種)**: `BATTLE`, `SKI`, `RACE`, `FISHING`, `FARM`, `TENNIS`, `CLIMB`, `MINING`, `SOCCER`, `MAZE`
  - **RULE SLOT 1 & 2 (全30種)**: 既存20種 (`SHOOTER`, `SWORD`, `BOMB`, `BUILD`, `REFLECT`, `ICE`, `DARK`, `GRAVITY`, `PORTAL`, `CLONE`, `TIME`, `REVERSE`, `GROW`, `MONEY`, `BREAK`, `SWAP`, `LOOP`, `ONE HP`, `RANDOM`, `NULL`) + 特殊10種 (`BOOST`, `TRAP`, `ATTRACT`, `REPEL`, `STEAL`, `DOUBLE`, `TAX`, `RANDOM ITEM`, `FREEZE`, `COPY OBJECT`)
  - **GAME ROM 優先ルール設計**: `SKI` や `FARM` などで `ONE HP` や `SHOOTER` を合成しても即死せず、転倒・スタン・作業中断など本来のゲーム目的を巡る攻防に変換されます。
- **低遅延オンライン対戦 (50Hz / 20ms)**:
  - TCP `setNoDelay`、WebSocket 優先、50Hz サーバー権威型ティック、揮発性入力・スナップショット配信により低遅延対戦を実現。
  - GAME ROM 選択は **ホスト選択 / ランダム抽選 / 2人投票** に対応。
- **仮想携帯ゲーム機UI (160×144 4色モノクロ液晶)**:
  - 本体上部に青(GAME)・緑(RULE)・紫(SPECIAL RULE)の3連カセットスロットを搭載。
- **充実のプレイモード**:
  - `LINK BATTLE` / `CPU BATTLE` / `LOCAL BATTLE` / `GENRE FUSION` / `RANDOM FUSION` / `FUSION LAB` (お気に入り保存 & 生成履歴対応) / `GAME ROM LIBRARY` / `RULE ROM LIBRARY`

## 起動手順 (ローカル開発)

```bash
npm install
npm run dev
```

ブラウザで `http://localhost:3000` を開いてください。

## ビルド & 本番起動

```bash
npm run build
npm start
```

## テスト実行 (全4,650通り組み合わせ + マルチプレイ同期テスト)

```bash
npm test
```

## Render への公開

`render.yaml` 同梱済み。Render Web Service 設定:

- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start`
- **Health Check**: `/api/health`

## 操作方法

- **PC (標準)**: 移動 `WASD` / `矢印キー`, Aボタン `Z` (RULEアクション), Bボタン `X` (ジャンル行動/体当たり), SELECT `Left Shift`, START `Enter`
- **LOCAL BATTLE (2人対戦)**:
  - P1: `W/A/S/D` 移動 · `F` (A) · `G` (B) · `R` (SELECT)
  - P2: `矢印キー` 移動 · `K` (A) · `L` (B) · `Right Shift` (SELECT)
- **iPad / スマートフォン**: 本体上の仮想十字キー・A/B・START/SELECTがマルチタッチ対応
