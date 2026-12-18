# ROM MIX

2つの仮想ROMカセットを合成することでゲームのルールそのものが変化する、オリジナルの2Dオンライン対戦アクションゲームです。

## 主な特徴

- **仮想携帯ゲーム機UI**: 160×144 ピクセルパーフェクト・4色モノクロ液晶 + タッチ/キーボード対応の本体UI
- **20種類のROM × 全210通りの合成**: `SHOOTER`, `SWORD`, `BOMB`, `BUILD`, `REFLECT`, `ICE`, `DARK`, `GRAVITY`, `PORTAL`, `CLONE`, `TIME`, `REVERSE`, `GROW`, `MONEY`, `BREAK`, `SWAP`, `LOOP`, `ONE HP`, `RANDOM`, `NULL`
- **4つのプレイモード**:
  - `LINK BATTLE`: 6桁ルームコードによるサーバー権威型(30Hz)オンライン対戦 + 再接続対応
  - `CPU BATTLE`: ルール理解型AIとの対戦 (EASY / NORMAL / HARD)
  - `LOCAL BATTLE`: 1台のPCで2人同時対戦 (`DARK`時は画面2分割)
  - `ROM LAB`: 2つのROMを自由に組み合わせて即座に検証できる実験室
- **敗者ROM交換システム**: ラウンド終了後、負けた側のみ10秒間で自分のROMを入れ替えて対策可能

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

## テスト実行 (全210通りのROM合成 + Socket.IO同期テスト)

```bash
npm test
```

## Render への公開

本リポジトリには `render.yaml` が含まれています。Render の Blueprint または Web Service として連携すると、以下の設定でそのまま公開できます。

- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start`
- **Health Check**: `/api/health`

## 操作方法

- **PC (標準)**: 移動 `WASD` / `矢印キー`, Aボタン `Z`, Bボタン `X`, SELECT `Left Shift`, START `Enter`
- **LOCAL BATTLE (2人対戦)**:
  - P1: `W/A/S/D` 移動 · `F` (A) · `G` (B) · `R` (SELECT)
  - P2: `矢印キー` 移動 · `K` (A) · `L` (B) · `Right Shift` (SELECT)
- **iPad / スマートフォン**: 本体上の仮想十字キー・A/B・START/SELECTがマルチタッチ対応
