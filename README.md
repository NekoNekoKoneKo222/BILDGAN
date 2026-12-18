# BUG PLAYER v1.0 ― FIRST GLITCH

MOD・バグ・チートを駆使して理不尽な即死鬼畜アクションを攻略する2D横スクロールアクションゲームです。外部APIキーやバックエンド不要で動作します。

## ローカル実行

```bash
npm install
npm run dev
```

## GitHub + Render 公開手順

1. このプロジェクトを GitHub リポジトリへ Push します。
2. Render にログインし、以下のいずれかで公開します。
   - **Blueprint (推奨)**: `New +` -> `Blueprint` からリポジトリを選択すると `render.yaml` を使って静的サイトとして自動デプロイされます。
   - **Static Site (手動)**:
     - Build Command: `npm install && npm run build`
     - Publish Directory: `dist`
     - Rewrite Rule: `/*` -> `/index.html`
   - **Web Service (Node)**:
     - Build Command: `npm install && npm run build`
     - Start Command: `npm start`
