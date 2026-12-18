# ROM MIX v2.1 ― GAME COLLECTION UPDATE

「GAME ROMが目的を決め、RULE ROMが目的を達成する方法を変える。」

50種類の **GAME ROM (ジャンル・勝利条件)** と 30種類の **RULE ROM (武器・物理・特殊ルール)** を3スロットに合成して遊ぶ、全 **23,250通り** のオンライン／オフライン対戦アクションゲームです。

## v2.1 主な新機能とアップデート

- **50 GAME ROM × 30 RULE ROM (全23,250通り)**:
  - **ACTION / CORE (001-010)**: `BATTLE`, `SKI`, `RACE`, `FISHING`, `FARM`, `TENNIS`, `CLIMB`, `MINING`, `SOCCER`, `MAZE`
  - **SPORTS (011-018)**: `SWIMMING`, `GOLF`, `BASKETBALL`, `HURDLES`, `ARCHERY`, `SKATING`, `BOXING`, `BOWLING`
  - **WORK & DAILY LIFE (019-028)**: `COOKING`, `DELIVERY`, `CAFE`, `RESCUE`, `CLEANING`, `FACTORY`, `FIREFIGHTER`, `AUCTION`, `LIBRARY`, `PET`
  - **PUZZLE & BOARD (029-036)**: `BLOCK PUZZLE`, `TETRIS BATTLE`, `CHESS BLITZ`, `REVERSI`, `MEMORY`, `NUMBER GUESS`, `SLIDE PUZZLE`, `CIRCUIT`
  - **SPECIAL, SURVIVAL & HORROR (037-050)**: `BUTTON`, `SLEEP`, `HIDE AND SEEK`, `PASSWORD`, `BALANCE`, `METEOR`, `CAT`, `TUG OF WAR`, `TERRITORY`, `INFECTION`, `ELEVATOR`, `TRAIN`, `TOWER`, `RUN`
- **大型ホラー脱出 GAME_050: `RUN ― MONSTER ESCAPE`**:
  - 見下ろし2D探索迷路。鍵を探し、出口から生還せよ（または全滅前に出口へ近づけ）。
  - **7ステージ**: `LABORATORY`, `FOREST`, `SCHOOL`, `WAREHOUSE`, `BROKEN_FACTORY`, `INFINITE_CORRIDOR`, `CORRUPTED_WORLD`
  - **5種モンスター (8状態A*追跡AI)**: `CHASER`, `BREAKER`, `FLYER`, `GLITCH`, `MIMIC`
  - **6モード**: `NORMAL`, `MUTATION`, `IMMORTAL`, `HUNT`, `ENDLESS`, `PLAYER_MONSTER`
  - **RULE ROM連携**: 銃撃・近接・爆弾・氷結・ポータル・罠・複製（クローン上限3体）などでモンスターを迎撃／撹乱可能。
- **GAME ROM LIBRARY & FUSION LAB**:
  - 検索・9カテゴリフィルタ・お気に入り/最近/未プレイ抽出・160×144ライブプレビュー・対応RULE一覧を搭載。
  - FUSION LABは速度変更・HP変更・判定表示・モンスターA*経路可視化に対応（オフライン専用）。
- **対戦カスタム強化**:
  - CPU難易度 **EXPERT** 追加、試合時間プリセット（`QUICK 35s` / `NORMAL 60s` / `LONG 120s` / `CUSTOM`）、SHOOTER照準方式4種（移動方向／自動照準／画面クリック／タッチ方向）に対応。

## 起動手順 (ローカル開発)

```bash
npm install
npm run dev
```

ブラウザで `http://localhost:3000` を開いてください。

## ビルド・本番起動・テスト

```bash
npm run build
npm start
npm test
```

## Render への公開

`render.yaml` 同梱済み。Render Web Service 設定:

- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start`
- **Health Check**: `/api/health`
