# CUTE HAUNTED CHAOS

## 見る・遊ぶ

ゲームを開き右下の ASSET STUDIO を選ぶ。直接開く場合はサーバーURL末尾に /?studio を付ける。PLAY.cmd なら http://127.0.0.1:4174/?studio 。「一覧」で全39点のサムネイルを表示する。各カードを選ぶと実際のGLBを読み込む。左右のドラッグで回転し、ホイールまたはスライダーで拡大。「試合距離」でゲームと同じ縮尺の斜め視点を確認できる。物体では「憑依中」を押すと通常の姿に切り替わる。

![39 assets](screens/catalog.jpg)

[自販機](screens/studio.jpg) ／ [MINT](screens/mint.jpg) ／ [試合距離](screens/range.jpg) ／ [実際のCPU戦](screens/match.jpg) ／ [タッチ操作](screens/tablet.jpg)

[屋敷](screens/map0.jpg) ／ [モール](screens/map1.jpg) ／ [学校](screens/map2.jpg) ／ [工場](screens/map3.jpg) ／ [異空間](screens/map4.jpg)

[幽霊](screens/play-ghost.jpg) ／ [自販機の必殺技](screens/play-ultimate.jpg) ／ [破壊](screens/play-break.jpg) ／ [リザルト](screens/play-result.jpg)

## アセットの構造

- apps/client/public/art にバイナリglTF 2.0を39ファイル収録。index.json の順に物体30、幽霊4、マップ5。計約17.54 MB。サーバーの物体IDと先頭30件が一致する。
- apps/client/public/portraits のPNG39枚は、Three.jsが同じGLBを読み込んで描画したもの。タイトルは public/logo.svg、UIのピクトグラムは src/glyph.tsx。
- tools/bake.py はBlender PythonとBMeshを使用。Y上向き、床面がY=0。パーツを支点ごとに結合してglTFのバッファに書き出す。色は正規化8ビット頂点カラーとPBRマテリアルで持つ。3D用の画像テクスチャは使用せず、KTX2変換工程は設けていない。
- Shell が本体、Motion が各物体の可動部、Spirit と Aura が憑依時に有効になる顔と光のパーツ。幽霊は常に顔が表示される。SHADEの Veil は半透明。独立した通常・憑依ファイルを二重に配置せず同じ階層で切り替える。
- 34モデルに各11クリップを収録。Idle、Move、Attack、Special、Ultimate、Hit、Possess、Release、Break、Victory、Defeat。5マップは各1クリップ Lights。合計379クリップ。共通の動作曲線と個別の支点、回転軸、変位量を組み合わせ、実行時にクロスフェード、移動傾斜、姿勢補正を重ねる。
- マップの Barricade と Crate は幅・奥行き1mの原型。実際の壁はスナップショットの中心と辺長から配置する。カメラ手前では高さだけを下げる。Vault は宝箱、Relic は魂。単体GLBを外部ソフトで開いた場合は原型も原点に見えるため、ゲームと同じ配置は付属ビューアーで確認する。
- 当たり判定、ナビゲーション、攻撃判定、通信プロトコルは既存仕様。プレイヤーの衝突半径は0.64mで、足元の内側の輪で示す。家具の脚、羽根、手などは輪の外まで広がる。外形に対するピクセル単位の判定ではない。
- src/effects.tsx は物体・幽霊別のマーク、色、技の種類、軌跡、発生量を組み合わせて描画する。90技を個別の動画として収録する方式ではない。設定の「粒子 / FX」で装飾密度を調整できる。被弾、特殊技、状態異常などは既存のサーバー状態からクライアントで推定するため、同時発生時は優先度が高いモーションを表示する。
- src/models.ts は旧版の参考用コード。現行の描画に使用していない。

## 再生成

プロジェクト直下、Node 24とBlender 5.2.2で実行。Windowsの例。

```powershell
npm ci
& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' -b --factory-startup --python-exit-code 1 --python tools/bake.py
npm run icons
npm run build
npm test
npm run art
npm run e2e
```

GLBとアイコンは同梱済み。通常プレイにBlenderは不要。アイコン生成と画面検査はWindowsのEdgeをヘッドレスで起動する。npm run icons はローカル開発サーバーを一時起動する。

## 検証範囲

- tests/assets.test.ts はマニフェスト、PNG、GLBの長さ、GLTFLoaderによるパース、頂点・法線とインデックス、色属性、寸法、障害物の配置、全クリップをAnimationMixerで進めたときの行列変化を検査。
- tests/art-browser.ts はタッチ対応のEdgeで39項目を選択し、試合距離と動作切替を検査。試合ではテスト用のWebSocket経路にサーバーのMatchから生成した状態を流して、試合クライアントの11種類の再生開始と30物体の各技を確認する。撮影用に位置、体力、ゲージなどを設定している。このテストは公開ルームや実プレイヤーの戦績に影響しない。
- tests/browser.ts は実際のローカルサーバーに接続して操作を検証。83件のVitestに加えて、上記2種類のブラウザ確認は別コマンド。
- iPad実機のSafari・Chrome、長時間の発熱・メモリ、端末ごとの色味、90技の全フレームの目視審査は未完了。図鑑の切替では端末や回線によって最初の読み込みに時間がかかる。ネットワーク対戦で全員が同時に多数の必殺技を使用する場面は実機で再確認する。
