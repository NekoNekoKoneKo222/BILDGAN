import {
  BossWeaponId,
  BugDefinition,
  CheatCommandDef,
  ComboDefinition,
  ModDefinition,
  StageId,
  TrapRecord,
} from '../types/game';

export const DEATH_QUOTES: string[] = [
  '「え？」',
  '「今の当たってないでしょ。」',
  '「これ本当にクリアできる？」',
  '「MOD入れようかな……」',
  '「もう普通に攻略するのやめよう。」',
  '「仕様ですか？ バグですか？」',
  '「チートじゃない。仕様の活用だ。」',
  '「初見殺しにもほどがある。」',
  '「判定が仕事をしていない気がする。」',
  '「ちょっと待って、今の床なに？」',
  '「開発者テストプレイした？」',
  '「バグで壊したほうが早そう。」',
];

export const MOD_CATALOG: ModDefinition[] = [
  {
    id: 'DOUBLE_JUMP',
    name: 'DOUBLE JUMP',
    costCapacity: 1,
    priceBytes: 40,
    description: '空中でさらにもう1回ジャンプできる。',
    unlockCondition: '初期解放 / ショップ購入',
    isActiveAbility: false,
    iconKey: 'arrow-up',
  },
  {
    id: 'JETPACK',
    name: 'JETPACK',
    costCapacity: 2,
    priceBytes: 90,
    description: 'Qキー長押しまたはジャンプ長押しで最大3秒間飛行する。',
    unlockCondition: 'ERROR BYTEで購入 / 死亡5回でショップ割引',
    isActiveAbility: true,
    iconKey: 'flame',
  },
  {
    id: 'AUTO_AIM',
    name: 'AUTO AIM',
    costCapacity: 1,
    priceBytes: 60,
    description: 'バスター弾が近くの敵へ自動追尾する。',
    unlockCondition: 'ERROR BYTEで購入',
    isActiveAbility: false,
    iconKey: 'crosshair',
  },
  {
    id: 'CHECKPOINT_PLUS',
    name: 'CHECKPOINT+',
    costCapacity: 2,
    priceBytes: 100,
    description: 'Qキーで現在の安全な位置に一時チェックポイントを設置する。',
    unlockCondition: 'ERROR BYTEで購入',
    isActiveAbility: true,
    iconKey: 'flag',
  },
  {
    id: 'REWIND',
    name: 'REWIND',
    costCapacity: 2,
    priceBytes: 110,
    description: 'Qキーで3秒前の位置と状態に巻き戻す。',
    unlockCondition: 'ERROR BYTEで購入',
    isActiveAbility: true,
    iconKey: 'rotate-ccw',
  },
  {
    id: 'SHIELD',
    name: 'SHIELD',
    costCapacity: 2,
    priceBytes: 80,
    description: '致死ダメージを1回だけ無効化するバリアを展開する。',
    unlockCondition: '初期所持 / チュートリアル報酬',
    isActiveAbility: false,
    iconKey: 'shield',
  },
  {
    id: 'BULLET_REFLECT',
    name: 'BULLET REFLECT',
    costCapacity: 2,
    priceBytes: 120,
    description: 'ダッシュ中または攻撃時に敵の弾を跳ね返す。',
    unlockCondition: 'ERROR BYTEで購入',
    isActiveAbility: false,
    iconKey: 'sparkles',
  },
  {
    id: 'SLOW_FALL',
    name: 'SLOW FALL',
    costCapacity: 1,
    priceBytes: 50,
    description: '落下速度を大幅に減少し、精密な着地を可能にする。',
    unlockCondition: 'ERROR BYTEで購入',
    isActiveAbility: false,
    iconKey: 'feather',
  },
];

export const BUG_CATALOG: BugDefinition[] = [
  {
    id: 'WALL_CLIP',
    name: 'WALL CLIP',
    trigger: '壁に密着した状態でダッシュ（Shift）を入力し続ける',
    effect: '薄い壁やグリッチ壁の判定をすり抜け、隠しルートへ侵入できる。',
    hazard: '壁内部で停止すると押し出されるか圧死する場合がある。',
    iconKey: 'move-horizontal',
  },
  {
    id: 'INFINITE_JUMP',
    name: 'INFINITE JUMP',
    trigger: '落下頂点または壁際・ダッシュ直後のフレームでジャンプを繰り返す',
    effect: '空中ジャンプ残数が異常リセットされ、無限に上昇できる。',
    hazard: '天井の即死トラップに激突しやすい。',
    iconKey: 'chevrons-up',
  },
  {
    id: 'ITEM_DUPLICATION',
    name: 'ITEM DUPLICATION',
    trigger: 'ERROR BYTEや回復・強化コアを取得する瞬間にTabで装備画面を開く',
    effect: '取得フラグの更新が遅延し、同一アイテムが複製・二重獲得される。',
    hazard: 'PATCH MANのステージでは修正ドローンに狙われやすい。',
    iconKey: 'copy',
  },
  {
    id: 'HITBOX_ERROR',
    name: 'HITBOX ERROR',
    trigger: 'Eキー（BUG能力）または高速連打中にしゃがみ/ダッシュを組み合わせる',
    effect: '短時間（1.6秒）プレイヤーの被弾判定が座標からズレて無敵化する。',
    hazard: 'クールダウン中は通常通り即死する。',
    iconKey: 'ghost',
  },
  {
    id: 'WRONG_WARP',
    name: 'WRONG WARP',
    trigger: '特定位置のエラー扉またはゴール付近でEキー＋上入力を行う',
    effect: '本来の接続先ではない隠し座標や裏ゴールへ強制ワープする。',
    hazard: '一度飛ぶと元のルートに戻れないことがある。',
    iconKey: 'portal',
  },
  {
    id: 'DAMAGE_OVERFLOW',
    name: 'DAMAGE OVERFLOW',
    trigger: '攻撃力が特定の条件（チート調整値や99、あるいはバフ重複）で敵へ命中する',
    effect: 'ダメージ計算がオーバーフローし、一撃で極大ダメージ（9999）を与える。',
    hazard: 'アンチチートの監視対象になりやすい。',
    iconKey: 'zap',
  },
  {
    id: 'MOMENTUM_STORAGE',
    name: 'MOMENTUM STORAGE',
    trigger: '壁に向かってダッシュ（Shift）しながらEキーで運動量を保存し、ジャンプで解放',
    effect: '保存した横・上方向の加速度を一気に解放し、超高速大跳躍を行う。',
    hazard: '制御を誤るとステージ端のトゲまで一直線に飛ぶ。',
    iconKey: 'fast-forward',
  },
  {
    id: 'OBJECT_STACKING',
    name: 'OBJECT STACKING',
    trigger: 'Eキーでグリッチクレートを生成・重ね置きする（ステージ内オブジェクトを積む）',
    effect: 'オブジェクトを重ねて即席の足場を作り、通常届かない高所へ到達できる。',
    hazard: '最大3個まで。古い足場から消滅する。',
    iconKey: 'layers',
  },
];

export const CHEAT_COMMANDS: CheatCommandDef[] = [
  {
    command: 'god',
    syntax: 'god on | off',
    description: '無敵状態を切り替える（トゲ・敵弾・通常即死を無効化）。',
    detectionIncrease: 18,
    tier: 'BASIC',
    presets: ['god on', 'god off'],
  },
  {
    command: 'damage',
    syntax: 'damage <1-999>',
    description: '攻撃力を1〜999の範囲で書き換える。99や777で異常現象が起きることも。',
    detectionIncrease: 12,
    tier: 'BASIC',
    presets: ['damage 1', 'damage 15', 'damage 99', 'damage 999'],
  },
  {
    command: 'speed',
    syntax: 'speed <0.5-5>',
    description: '移動速度倍率を変更する。',
    detectionIncrease: 10,
    tier: 'BASIC',
    presets: ['speed 1', 'speed 2', 'speed 3.5'],
  },
  {
    command: 'noclip',
    syntax: 'noclip on | off',
    description: '壁と床の当たり判定を無効化し、空中を自由に移動できる。',
    detectionIncrease: 22,
    tier: 'BASIC',
    presets: ['noclip on', 'noclip off'],
  },
  {
    command: 'timescale',
    syntax: 'timescale <0.25-2>',
    description: 'ゲーム内時間速度を変更する（敵や罠の動きも遅く/速くなる）。',
    detectionIncrease: 10,
    tier: 'BASIC',
    presets: ['timescale 0.35', 'timescale 1', 'timescale 1.5'],
  },
  {
    command: 'teleport',
    syntax: 'teleport <x> <y>',
    description: 'ステージ内の有効座標へ瞬間移動する（例: teleport 1200 260）。',
    detectionIncrease: 16,
    tier: 'BASIC',
    presets: ['teleport 200 340', 'teleport 1600 260', 'teleport 2900 260'],
  },
  {
    command: 'gravity',
    syntax: 'gravity normal | invert',
    description: '上級チート：重力の向きを反転させる。',
    detectionIncrease: 14,
    requiredDeathsOrUnlock: '死亡50回またはERROR BYTE解放',
    tier: 'ADVANCED',
    presets: ['gravity normal', 'gravity invert'],
  },
  {
    command: 'purge',
    syntax: 'purge',
    description: '上級チート：現在の画面内の敵弾と雑魚敵を強制消去する。',
    detectionIncrease: 20,
    requiredDeathsOrUnlock: '死亡50回またはERROR BYTE解放',
    tier: 'ADVANCED',
    presets: ['purge'],
  },
  {
    command: 'devmode',
    syntax: 'devmode on | off',
    description: '開発者モード：全当たり判定可視化＋無制限バスター＋能力強化。',
    detectionIncrease: 25,
    requiredDeathsOrUnlock: '死亡100回または全ステージクリア',
    tier: 'DEV',
    presets: ['devmode on', 'devmode off'],
  },
];

export const COMBO_CATALOG: ComboDefinition[] = [
  {
    id: 'COMBO_SKY_BREAKER',
    name: 'SKY BREAKER',
    parts: ['JETPACK', 'INFINITE_JUMP'],
    description: 'JETPACKとINFINITE JUMPを併用し、空間を制限なく飛び回る空中制覇コンボ。',
    rewardBytes: 80,
  },
  {
    id: 'COMBO_IMMORTAL_COUNTER',
    name: 'IMMORTAL COUNTER',
    parts: ['BULLET_REFLECT', 'god'],
    description: '無敵化状態で敵の弾幕に突っ込み、全弾を反射して反撃する。',
    rewardBytes: 90,
  },
  {
    id: 'COMBO_CHRONO_PARADOX',
    name: 'CHRONO PARADOX',
    parts: ['timescale', 'REWIND'],
    description: 'スロー時間操作中にREWINDを発動し、敵の攻撃を完全に無力化する。',
    rewardBytes: 85,
  },
  {
    id: 'COMBO_PHANTOM_SAVE',
    name: 'PHANTOM SAVE',
    parts: ['noclip', 'CHECKPOINT_PLUS'],
    description: '壁抜け中に任意チェックポイントを設置し、正規ルート外を拠点化する。',
    rewardBytes: 100,
  },
  {
    id: 'COMBO_OVERFLOW_DUPE',
    name: 'OVERFLOW DUPE',
    parts: ['ITEM_DUPLICATION', 'damage'],
    description: '攻撃力改変とアイテム複製を同時に成立させ、異常火力と大量バイトを稼ぐ。',
    rewardBytes: 110,
  },
  {
    id: 'COMBO_TOWER_ASCENT',
    name: 'TOWER ASCENT',
    parts: ['OBJECT_STACKING', 'DOUBLE_JUMP'],
    description: 'グリッチ足場を積み上げ、二段ジャンプで天井上のショートカットへ到達する。',
    rewardBytes: 75,
  },
];

export interface StageMeta {
  id: StageId;
  code: string;
  name: string;
  subtitle: string;
  bossName: string;
  bossTitle: string;
  rewardWeapon: BossWeaponId;
  rewardName: string;
  difficulty: string;
  accentColor: string;
  description: string;
  routes: {
    normal: string;
    mod: string;
    bug: string;
    cheat: string;
  };
}

export const STAGES_META: StageMeta[] = [
  {
    id: 'TUTORIAL',
    code: 'STAGE 00',
    name: 'DEBUG ZONE',
    subtitle: '理不尽のチュートリアル',
    bossName: 'DUMMY CORE',
    bossTitle: '試作型訓練機',
    rewardWeapon: 'BUSTER',
    rewardName: 'SHIELD MOD + 基礎データ',
    difficulty: '入門（即死あり）',
    accentColor: '#e2e8f0',
    description: '基本操作と「初見殺し」「バグの悪用」を学ぶ導入ステージ。',
    routes: {
      normal: '落ちる天井や爆発する偽回復を見極めて慎重に進む。',
      mod: 'DOUBLE JUMPやSHIELDで安全マージンを確保。',
      bug: 'WALL CLIPで右側の隠しショートカットへ抜ける。',
      cheat: 'god on で罠をすべて無視して突破。',
    },
  },
  {
    id: 'BROKEN_FACTORY',
    code: 'STAGE 01',
    name: 'BROKEN FACTORY',
    subtitle: '判定崩壊工場',
    bossName: 'HITBOX MAN',
    bossTitle: '当たり判定逸脱体',
    rewardWeapon: 'HITBOX_EDITOR',
    rewardName: 'HITBOX EDITOR',
    difficulty: '鬼畜 ★☆☆',
    accentColor: '#60a5fa',
    description: '見た目と判定がズレた足場、追跡トゲ、巨大プレス機が待ち受ける廃工場。',
    routes: {
      normal: 'プレス機の周期と消える床のパターンを暗記して突破。',
      mod: 'SLOW FALLとCHECKPOINT+で難所を細切れに攻略。',
      bug: 'WALL CLIPで中央シャッターを抜け、追跡トゲ地帯を丸ごとスキップ。',
      cheat: 'noclip on または damage 99 でボスごと粉砕。',
    },
  },
  {
    id: 'LAG_SERVER',
    code: 'STAGE 02',
    name: 'LAG SERVER',
    subtitle: '遅延同期サーバー',
    bossName: 'LAG MAN',
    bossTitle: '非同期時間干渉体',
    rewardWeapon: 'TIME_CONTROLLER',
    rewardName: 'TIME CONTROLLER',
    difficulty: '鬼畜 ★★☆',
    accentColor: '#c084fc',
    description: '反応が遅れる足場、時間差爆撃、瞬間移動敵、偽フリーズ演出が襲う中枢サーバー。',
    routes: {
      normal: '遅延足場の挙動を先読みし、模倣敵を誘導して撃破。',
      mod: 'JETPACKとREWINDで時間差攻撃と落下を完全リカバリ。',
      bug: 'MOMENTUM STORAGEとWRONG WARPで時間歪曲の裏ルートへ飛ぶ。',
      cheat: 'timescale 0.35 でボスの高速弾をスローモーション化。',
    },
  },
  {
    id: 'PATCH_FACILITY',
    code: 'STAGE 03',
    name: 'PATCH FACILITY',
    subtitle: 'バグ修正防衛施設',
    bossName: 'PATCH MAN',
    bossTitle: '能力封印執行者',
    rewardWeapon: 'PATCH_BLOCKER',
    rewardName: 'PATCH BLOCKER',
    difficulty: '極限 ★★★',
    accentColor: '#4ade80',
    description: 'MOD無効化エリア、修復壁、分裂敵、チート監視装置が張り巡らされた最終要塞。',
    routes: {
      normal: '封印能力が切り替わる隙を突き、基本バスターと回避で撃破。',
      mod: 'BULLET REFLECTとAUTO AIMで弾幕と追跡ドローンを逆利用。',
      bug: 'HITBOX ERRORでMOD禁止地帯をすり抜け、OBJECT STACKINGで高台を突破。',
      cheat: '複数のチートを併用し、アンチチートごと正面からねじ伏せる。',
    },
  },
  {
    id: 'TRAINING',
    code: 'SANDBOX',
    name: 'TRAINING ROOM',
    subtitle: '挙動検証・バグ実験室',
    bossName: 'NONE',
    bossTitle: '実験用ダミー群',
    rewardWeapon: 'BUSTER',
    rewardName: 'ERROR BYTE 実験報酬',
    difficulty: '自由検証',
    accentColor: '#94a3b8',
    description: 'MOD・バグ・チートの動作やコンビネーションを安全にテストできる検証空間。',
    routes: {
      normal: 'サンドバッグや各種ギミックを自由に検証可能。',
      mod: '全MODの飛行・巻戻し・自動照準テスト。',
      bug: '壁抜け・足場積み・アイテム複製・運動量保存を練習。',
      cheat: 'コンソール入力とアンチチート浄化端末の実験。',
    },
  },
  {
    id: 'ANTICHEAT_CORE',
    code: 'ALERT 100%',
    name: 'ANTI-CHEAT CORE',
    subtitle: '強制排除プロトコル',
    bossName: 'SYSTEM GUARDIAN',
    bossTitle: 'アンチチート中枢核',
    rewardWeapon: 'BUSTER',
    rewardName: 'CHEAT END 到達',
    difficulty: '異常 ★★★★',
    accentColor: '#f87171',
    description: '検知率100%「SYSTEM LOCKDOWN」または特殊アクセスで突入する監視中枢との決戦。',
    routes: {
      normal: '極めて高難度。赤色のレーザーと追跡ドローンを回避し続ける。',
      mod: 'SHIELD・BULLET REFLECT・DOUBLE JUMPの防御構成が有効。',
      bug: 'DAMAGE OVERFLOWとHITBOX ERRORで監視核を一気に破壊。',
      cheat: '封印を乗り越えてチートを再展開し、システム自体を撃破する。',
    },
  },
];

export const WEAPON_INFO: Record<
  BossWeaponId,
  { name: string; desc: string; color: string }
> = {
  BUSTER: {
    name: '初心者用バスター',
    desc: '標準の単発ショット。連射可能で消費なし。',
    color: '#e2e8f0',
  },
  HITBOX_EDITOR: {
    name: 'HITBOX EDITOR',
    desc: 'Kキー：敵の当たり判定を拡大・可視化する電磁波を放つ。',
    color: '#60a5fa',
  },
  TIME_CONTROLLER: {
    name: 'TIME CONTROLLER',
    desc: 'Kキー：周囲の敵と敵弾を2.5秒間スロー停止させる時空波。',
    color: '#c084fc',
  },
  PATCH_BLOCKER: {
    name: 'PATCH BLOCKER',
    desc: 'Kキー：アンチチート検知を軽減しつつ貫通する3WAYバスター。',
    color: '#4ade80',
  },
};

export const TRAP_CATALOG: TrapRecord[] = [
  {
    id: 'TRAP_FALLING_CEILING',
    stageId: 'TUTORIAL',
    title: 'ジャンプ反応型落下天井',
    hint: '下でジャンプすると即座に落下する。少し手前で誘発させてから進むか、ダッシュで抜ける。',
  },
  {
    id: 'TRAP_FAKE_HEAL',
    stageId: 'TUTORIAL',
    title: '爆発する偽回復アイテム',
    hint: '緑の回復コアに見せかけた爆弾。触れると即死する。遠距離から撃つと破壊可能。',
  },
  {
    id: 'TRAP_MOVING_CHECKPOINT',
    stageId: 'TUTORIAL',
    title: '逃走するチェックポイント',
    hint: '近づくと左右に逃げるチェックポイント。ダッシュで追い詰めて触れる。',
  },
  {
    id: 'TRAP_DESYNC_PLATFORM',
    stageId: 'BROKEN_FACTORY',
    title: '判定ズレ足場・消滅床',
    hint: '見た目と実際の乗れる範囲が異なる床。HITBOX EDITORや慎重な小ジャンプで確認。',
  },
  {
    id: 'TRAP_HOMING_SPIKE',
    stageId: 'BROKEN_FACTORY',
    title: 'プレイヤー追跡トゲ',
    hint: '近づくと動き出して追ってくるトゲ。壁抜けで迂回するか、誘導して通り抜ける。',
  },
  {
    id: 'TRAP_PRESS_CRUSHER',
    stageId: 'BROKEN_FACTORY',
    title: '高速巨大プレス機',
    hint: '上がりきった直後にダッシュで駆け抜ける。',
  },
  {
    id: 'TRAP_LAG_PLATFORM',
    stageId: 'LAG_SERVER',
    title: '遅延移動・時間差崩壊床',
    hint: '乗ってからワンテンポ遅れて落ちる。止まらず連続ジャンプで渡る。',
  },
  {
    id: 'TRAP_MIMIC_ENEMY',
    stageId: 'LAG_SERVER',
    title: '操作模倣エネミー',
    hint: 'プレイヤーのジャンプと射撃を遅れてコピーする敵。下に落とすか反射で処理。',
  },
  {
    id: 'TRAP_GRAVITY_ROOM',
    stageId: 'PATCH_FACILITY',
    title: '重力反転セクター',
    hint: '天井が床になる反転エリア。トゲの位置に注意。',
  },
  {
    id: 'TRAP_RUNAWAY_GOAL',
    stageId: 'PATCH_FACILITY',
    title: '逃げるゴール / 偽ゴール',
    hint: '本物のゴールは逃げることがある。壁際へ追い詰めるか、偽ゴールを撃って見破る。',
  },
];
