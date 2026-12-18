import { GAME_ROM_MAP } from './gameRoms';
import { ROM_MAP, ROM_MODULES } from './roms';
import {
  FusedRules,
  GameCategory,
  GameRomId,
  RomId,
  RuleAdaptEntry,
  RuleEventType,
  RuleObjectClass,
} from './types';

export interface RuleEventContext {
  eventType: RuleEventType;
  actorId: 0 | 1;
  targetClass: RuleObjectClass;
  value?: number;
}

const SPECIAL_FUSION_TITLES: Record<string, string> = {
  // v2.0 Presets
  'GAME_002:ROM_001+ROM_005': 'REFLECT SHOOTING SKI',
  'GAME_009:ROM_003+ROM_006': 'BOMB ICE SOCCER',
  'GAME_004:ROM_003+ROM_009': 'PORTAL BOMB FISHING',
  'GAME_005:ROM_001+ROM_004': 'SHOOTING FARM',
  'GAME_007:ROM_001+ROM_016': 'SWAP SHOOTING CLIMB',
  'GAME_010:ROM_004+ROM_015': 'DESTRUCTION MAZE',
  'GAME_006:ROM_008+ROM_010': 'GRAVITY CLONE TENNIS',
  // v2.1 12 Special Headline Fusions (§9)
  'GAME_050:ROM_001+ROM_005': 'BULLET ESCAPE',
  'GAME_050:ROM_009+ROM_016': 'BETRAYAL RUN',
  'GAME_050:ROM_010+ROM_019': 'MONSTER PANIC',
  'GAME_037:ROM_001+ROM_008': 'BUTTON SNIPER',
  'GAME_049:ROM_004+ROM_015': 'DESTRUCTION TOWER',
  'GAME_020:ROM_001+ROM_021': 'BULLET DELIVERY',
  'GAME_038:ROM_003+ROM_004': 'EXPLOSION SLEEP',
  'GAME_012:ROM_005+ROM_006': 'REFLECT GOLF',
  'GAME_045:ROM_001+ROM_017': 'PAINT WAR',
  'GAME_024:ROM_026+ROM_030': 'FACTORY INFLATION',
  'GAME_043:ROM_023+ROM_024': 'CAT CHAOS',
  'GAME_048:ROM_009+ROM_016': 'RAILWAY REVOLUTION',
};

const CATEGORY_GENRE_FALLBACKS: Record<GameCategory, Partial<Record<RomId, string>>> = {
  ACTION: {
    ROM_001: '射撃で敵を妨害・目標物を遠距離起動',
    ROM_002: '近接斬撃で弾や敵を弾き飛ばす',
    ROM_003: '爆風で敵と壁を吹き飛ばす',
    ROM_004: '遮蔽ブロックを設置',
    ROM_005: '弾・飛翔体が壁で3回反射',
    ROM_006: '地面が氷結し慣性スリップ',
    ROM_007: '周囲視界のみ点灯する暗闇戦',
    ROM_008: '重力操作・引き寄せ軌道変化',
    ROM_009: 'ワープポータルで瞬間移動',
    ROM_010: '時間差で行動再現する分身召喚',
    ROM_011: '停止中に飛来物をスロー化',
    ROM_012: '獲得や一部効果が反転',
    ROM_013: '段階的巨大化で判定拡大',
    ROM_014: 'ボーナスコインが出現',
    ROM_015: '配置ブロック・軟壁を破壊',
    ROM_016: '命中時に互いの位置を入替',
    ROM_017: '画面左右端がループ接続',
    ROM_018: '被弾時の硬直ペナルティ強化',
    ROM_019: '10秒毎にランダムルール追加',
    ROM_020: 'RULE無効化・純粋ルール勝負',
    ROM_021: '2.5秒間の移動・作業ブースト',
    ROM_022: '相手を止めるトラップ設置',
    ROM_023: '周辺アイテム・対象を吸引',
    ROM_024: '周囲を弾くショックウェーブ',
    ROM_025: '相手から資源・スコアを奪取',
    ROM_026: '獲得ポイント・価値が2倍',
    ROM_027: '特殊行動ごとに1コスト課税',
    ROM_028: '8秒毎に補助・妨害アイテム発動',
    ROM_029: '氷結弾で相手を一時停止',
    ROM_030: '周囲のオブジェクトを複製',
  },
  SPORTS: {
    ROM_001: '射撃で相手やボールを干渉・妨害',
    ROM_003: '爆風でボール・相手を吹き飛ばす',
    ROM_005: 'ボールや弾が壁で3回跳ね返る',
    ROM_006: '競技フィールドが氷上になり滑走',
    ROM_008: 'ボール軌道カーブ・重力切替',
    ROM_010: '分身が競技アクションを時間差再現',
    ROM_013: '巨大化して守備範囲・重量増加',
    ROM_021: 'ダッシュ・スプリント速度強化',
    ROM_023: 'ボールやターゲットを引き寄せる',
    ROM_024: '接近物体を衝撃波で弾き返す',
    ROM_026: '獲得ポイント・トリック点2倍',
  },
  RACING: {
    ROM_001: '射撃でライバルをスピン・減速',
    ROM_003: 'コース上に地雷爆弾を配置',
    ROM_004: '進路上に妨害ブロック設置',
    ROM_006: '路面が凍りドリフト・スリップ発生',
    ROM_009: '近道ポータル(正規CP順は維持)',
    ROM_016: '命中時に順位・位置を直接入替',
    ROM_021: '直線加速ターボ発動',
    ROM_022: 'コース上に足止めトラップ設置',
    ROM_029: '相手を凍結減速させる',
  },
  WORK: {
    ROM_001: '射撃で相手の作業・運搬を中断',
    ROM_004: '作業場に防衛壁を設置',
    ROM_009: '納品所・作業場間をワープ直結',
    ROM_015: '相手の防衛ブロックを破壊',
    ROM_021: '作業と運搬スピードが大幅上昇',
    ROM_023: '周辺の資材・商品を引き寄せる',
    ROM_025: '相手の売上・持ち物を一部奪う',
    ROM_026: '納品売上・成果報酬が2倍',
    ROM_027: '特殊行動ごとに経費課税',
    ROM_030: '資材・製品を複製して大量出荷',
  },
  'DAILY LIFE': {
    ROM_001: '射撃で相手の行動・睡眠・食事を妨害',
    ROM_003: '爆音と爆風で周囲を吹き飛ばす',
    ROM_004: '防音壁・遮蔽物を設置',
    ROM_023: '食料・ゴミ・図書等を引き寄せる',
    ROM_024: '周囲の対象を散らす・弾く',
    ROM_026: '獲得スコア・好感度・睡眠点2倍',
    ROM_029: 'ターゲットや相手を一時停止',
  },
  PUZZLE: {
    ROM_001: '盤面遠距離破壊・ショット干渉',
    ROM_003: '盤面や積荷を範囲爆破リセット',
    ROM_004: '妨害ブロックや足場を追加生成',
    ROM_008: '落下方向・ブロック重力を操作',
    ROM_009: 'ピース・ブロックをワープ転送',
    ROM_012: '一部得点計算や手番効果が反転',
    ROM_015: '邪魔ブロックや盤面障害物を破壊',
    ROM_016: '相手と駒・状況・位置を入替',
    ROM_019: '10秒毎にパズル環境が変異',
    ROM_025: '相手の手番ポイント・ヒントを奪取',
    ROM_026: 'ライン消去・正解スコアが2倍',
    ROM_029: '相手の操作・カウントを凍結遅延',
    ROM_030: '有利ピースやスコア要素を複製',
  },
  HORROR: {
    ROM_001: '弾丸でモンスターを攻撃・減速/足止め(銃声で周辺警戒上昇)',
    ROM_002: '近接斬撃でモンスターを弾き返しノックバック',
    ROM_003: '爆風で壁破壊・モンスター大スタン(巨大爆音注意)',
    ROM_004: '通路にバリケード壁を設置(BREAKERは破壊可能)',
    ROM_005: '弾丸が迷路壁で3回跳弾し安全圏から狙撃',
    ROM_006: '床が凍結滑走し急カーブに注意が必要',
    ROM_007: '完全暗闇ホラー迷路・視界外モンスター非表示',
    ROM_008: '重力波動でモンスター・アイテムを牽引/押出',
    ROM_009: '迷路の壁を越えて脱出ルートを繋ぐワープ',
    ROM_010: '分身が足音と姿でモンスターの注意を惹きつける',
    ROM_011: '停止中に周囲スロー化でモンスターの突進を回避',
    ROM_015: '迷路内の脆い壁を破壊して新たな脱出路を開拓',
    ROM_016: '命中で相手プレイヤー(または分身/敵)と位置入替',
    ROM_021: '逃走スプリントブースト発動',
    ROM_022: 'モンスターも踏んで足止めできるトラップ設置',
    ROM_023: '鍵やコインを壁越し・遠距離から引き寄せる',
    ROM_024: '至近距離のモンスターを衝撃波で弾き飛ばす',
    ROM_029: 'モンスターを短時間氷結停止させる',
  },
  SURVIVAL: {
    ROM_001: '遠距離から相手を危険地帯へ押し出す',
    ROM_003: '爆風で足場や安全地帯を揺さぶる',
    ROM_004: '災害・落下を防ぐシェルター壁建設',
    ROM_006: '氷の地面で足場維持がシビアに変化',
    ROM_009: '危険ゾーンから緊急ワープ脱出',
    ROM_011: '停止中スローで災害落下を見切る',
    ROM_013: '巨大化して重心と押し出し力強化',
    ROM_024: '相手を衝撃波で足場から弾き落とす',
  },
  SPECIAL: {
    ROM_001: '遠隔射撃でギミック起動や妨害',
    ROM_003: '爆風で動物・NPC・ギミックを撹乱',
    ROM_009: 'ギミックや列車・プレイヤーをワープ',
    ROM_016: '立場や位置を入れ替えて逆転',
    ROM_023: '対象オブジェクトを引き寄せて確保',
    ROM_024: '周囲の対象を一斉に吹き飛ばす',
    ROM_025: '相手の資金・得点を直接奪う',
    ROM_026: '獲得スコア・価値が2倍化',
  },
};

export function getHeadlineFusionTitle(
  gameId: GameRomId,
  r1: RomId,
  r2: RomId,
  nullified: boolean
): string {
  const game = GAME_ROM_MAP[gameId] ?? GAME_ROM_MAP.GAME_001;
  const pair = r1 <= r2 ? [r1, r2] : [r2, r1];
  const key = `${gameId}:${pair[0]}+${pair[1]}`;
  if (SPECIAL_FUSION_TITLES[key]) return SPECIAL_FUSION_TITLES[key];
  if (nullified) return `PURE ${game.name}`;
  const n1 = ROM_MAP[pair[0]]?.shortName ?? '';
  const n2 = ROM_MAP[pair[1]]?.shortName ?? '';
  if (pair[0] === pair[1]) return `${n1} ${game.name}`;
  return `${n1} ${n2} ${game.name}`;
}

export function evaluateRuleForGame(gameId: GameRomId, romId: RomId): RuleAdaptEntry {
  const game = GAME_ROM_MAP[gameId] ?? GAME_ROM_MAP.GAME_001;
  const rom = ROM_MAP[romId];
  if (!rom) {
    return { romId, compatible: false, effectText: '不明なROM' };
  }

  // Turn-based / board-game explicit conversion rules (never meaningless!)
  if (game.isTurnBased) {
    const turnMap: Partial<Record<RomId, string>> = {
      ROM_001: '手番特殊技: 遠隔スナイプで相手駒/石/カード1つを除去または妨害',
      ROM_002: '手番特殊技: 近接スラッシュで隣接マス駒・カードを強奪/反転',
      ROM_003: '手番特殊技: 選択マス周囲3x3を爆破リセット(KING保護)',
      ROM_004: '手番特殊技: 指定マスに通行不可の障害ブロック配置',
      ROM_005: '盤面特殊技使用時、反射で2マス目まで連鎖効果',
      ROM_006: '氷結盤面: 相手の持ち時間が早く進み思考を揺さぶる',
      ROM_007: '霧盤面: 一部マス・カード情報が非表示化',
      ROM_008: '重力シフト: 全駒/カード行を1段スライド',
      ROM_009: 'ワープ移動: 任意の空きマスへワープ配置',
      ROM_010: '連続行動: 1度だけ追加アクション分身手番',
      ROM_012: '逆転効果: スコア増減や一部反転ギミック発動',
      ROM_015: '盤面障害やブロックを1つ即時破壊',
      ROM_016: '入替技: 盤上の駒/石/カーソル位置を相手と入れ替え',
      ROM_018: 'サドンデスプレッシャー: 手番時間短縮',
      ROM_019: '10秒毎に盤面ルールまたは追加効果が発生',
      ROM_020: '純粋ボード戦: 特殊技なしの基本ルール',
      ROM_021: 'ターボ手番: 自分の手番時間+3秒延長',
      ROM_025: '窃盗技: 相手スコア/開示情報から1点奪取',
      ROM_026: '獲得点・捕獲点が2倍',
      ROM_029: '凍結妨害: 相手の次ターン操作を1.5秒遅延',
      ROM_030: '複製技: 自分の有利な石/カード評価を複製',
    };
    const txt = turnMap[romId];
    if (txt) {
      return { romId, compatible: true, effectText: txt };
    }
    return {
      romId,
      compatible: true,
      effectText: `${rom.name}: ボード戦向け補助効果(スコア・ターン補正)に変換適用`,
      fallbackText: 'ターン制変換モード適用',
    };
  }

  // Exact per-game effect defined on RomModule
  const explicit = rom.genreEffects[gameId];
  if (explicit) {
    return { romId, compatible: true, effectText: explicit };
  }

  // Category-level effect mapping
  const catText = CATEGORY_GENRE_FALLBACKS[game.category]?.[romId];
  if (catText) {
    return { romId, compatible: true, effectText: catText };
  }

  // Generic safe fallback so every GAME x RULE pair stays meaningful and transparent
  if (romId === 'ROM_018' && gameId !== 'GAME_001' && gameId !== 'GAME_050') {
    return {
      romId,
      compatible: true,
      effectText: '被弾・妨害時の硬直時間延長 (即死は無し)',
      fallbackText: 'スタン延長変換',
    };
  }

  if (romId === 'ROM_012' && gameId !== 'GAME_001') {
    return {
      romId,
      compatible: true,
      effectText: 'ボーナスコインや一部特殊効果が逆転',
      fallbackText: 'ボーナス反転変換',
    };
  }

  return {
    romId,
    compatible: true,
    effectText: rom.description.split('。')[0],
  };
}

export function buildRuleAdaptations(gameId: GameRomId, activeRomIds: RomId[]): RuleAdaptEntry[] {
  return activeRomIds.map((id) => evaluateRuleForGame(gameId, id));
}

export function getCompatibleRuleSummary(gameId: GameRomId): { id: RomId; name: string; effect: string }[] {
  return ROM_MODULES.filter((r) => r.id !== 'ROM_020').map((r) => {
    const res = evaluateRuleForGame(gameId, r.id);
    return { id: r.id, name: r.name, effect: res.effectText };
  });
}

export function applyRuleEventTransform(
  rules: FusedRules,
  ctx: RuleEventContext
): { valueDelta: number; triggeredNotes: string[] } {
  let valueDelta = ctx.value ?? 1;
  const triggeredNotes: string[] = [];

  if (rules.nullified) {
    return { valueDelta, triggeredNotes };
  }

  if (
    (ctx.eventType === 'ON_SCORE' || ctx.eventType === 'ON_SELL' || ctx.eventType === 'ON_COLLECT') &&
    rules.valueMultiplier > 1
  ) {
    valueDelta *= rules.valueMultiplier;
    triggeredNotes.push(`DOUBLE x${rules.valueMultiplier}`);
  }

  if (ctx.eventType === 'ON_ATTACK' && rules.taxEnabled) {
    triggeredNotes.push('TAX -1');
  }

  if (ctx.eventType === 'ON_HIT' && rules.swapOnHit) {
    triggeredNotes.push('SWAP');
  }

  return { valueDelta, triggeredNotes };
}
