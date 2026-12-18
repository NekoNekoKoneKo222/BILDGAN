import { GAME_ROMS, GAME_ROM_MAP } from './gameRoms';
import { ROM_MAP, ROM_MODULES, SPECIAL_INTERACTIONS, getCanonicalPairKey } from './roms';
import { buildRuleAdaptations, evaluateRuleForGame, getHeadlineFusionTitle } from './ruleTransform';
import { ActionId, FusedRules, GameRomId, MONEY_TARGET_POINTS, RomId, RomModule, VictoryMode } from './types';

const ACTION_ORDER: ActionId[] = [
  'SHOOT',
  'SWORD',
  'BOMB',
  'BUILD',
  'PORTAL',
  'CLONE',
  'GRAVITY_FLIP',
  'BOOST',
  'TRAP',
  'REPEL',
  'STEAL',
  'FREEZE',
  'COPY',
];

function getDefaultVictoryInfo(gameRomId: GameRomId): { mode: VictoryMode; targetPoints: number } {
  switch (gameRomId) {
    case 'GAME_001':
      return { mode: 'KO', targetPoints: MONEY_TARGET_POINTS };
    case 'GAME_002':
    case 'GAME_003':
    case 'GAME_007':
    case 'GAME_010':
    case 'GAME_011':
    case 'GAME_014':
    case 'GAME_016':
    case 'GAME_047':
      return { mode: 'GOAL', targetPoints: 1 };
    case 'GAME_006':
      return { mode: 'POINTS', targetPoints: 5 };
    case 'GAME_009':
      return { mode: 'POINTS', targetPoints: 3 };
    case 'GAME_037':
      return { mode: 'POINTS', targetPoints: 10 };
    case 'GAME_042':
    case 'GAME_046':
      return { mode: 'SURVIVAL', targetPoints: 1 };
    case 'GAME_050':
      return { mode: 'ESCAPE', targetPoints: 1 };
    default:
      return { mode: 'SCORE_TIME', targetPoints: 10 };
  }
}

export function fuseRoms(
  slot1: RomId,
  slot2: RomId,
  randomAddedIds: RomId[] = [],
  gameRomId: GameRomId = 'GAME_001'
): FusedRules {
  const gameMod = GAME_ROM_MAP[gameRomId] ?? GAME_ROM_MAP.GAME_001;

  // Canonicalize RULE ROM pair so slot1/slot2 order NEVER causes advantage/disadvantage
  const sortedBase: [RomId, RomId] = slot1 <= slot2 ? [slot1, slot2] : [slot2, slot1];

  // Step 1 & 2: GAME ROM base rules & victory condition (always highest priority!)
  const isBattle = gameRomId === 'GAME_001';
  const isRun = gameRomId === 'GAME_050';

  // Step 3: RULE ROM Nullification (NULL disables ONLY RULE ROMs, NEVER disables GAME ROM!)
  const hasNull = sortedBase[0] === 'ROM_020' || sortedBase[1] === 'ROM_020';

  const uniqueActiveSet = new Set<RomId>();
  if (!hasNull) {
    uniqueActiveSet.add(sortedBase[0]);
    uniqueActiveSet.add(sortedBase[1]);
    for (const extra of randomAddedIds) {
      if (extra !== 'ROM_020' && extra !== 'ROM_019' && extra !== 'ROM_014') {
        uniqueActiveSet.add(extra);
      }
    }
  }

  const activeRomIds = Array.from(uniqueActiveSet).sort();
  const activeModules: RomModule[] = activeRomIds.map((id) => ROM_MAP[id]).filter(Boolean);

  const defWin = getDefaultVictoryInfo(gameRomId);

  const rules: FusedRules = {
    gameRomId,
    generatedTitle: getHeadlineFusionTitle(gameRomId, sortedBase[0], sortedBase[1], hasNull),
    slot1,
    slot2,
    canonicalPair: sortedBase,
    activeRomIds,
    randomAddedIds: hasNull ? [] : Array.from(new Set(randomAddedIds)).sort(),
    nullified: hasNull,
    victoryMode: defWin.mode,
    victoryDescription: gameMod.victoryText,
    basicControlsText: gameMod.controlsText,
    specialControlsText: 'A:RULEアクション / SELECT:切替',
    disruptionText: isBattle
      ? '攻撃でHPダメージ'
      : isRun
      ? 'モンスター迎撃/足止め + ライバル妨害'
      : gameMod.isTurnBased
      ? '盤面特殊技で駒・石・手番に干渉'
      : '攻撃命中: 転倒/減速/作業中断',
    targetPoints: defWin.targetPoints,
    maxHp: isRun ? 3 : gameRomId === 'GAME_046' ? 3 : 3,
    maxAmmo: 0,
    ammoRegenSec: 2.0,
    enableGrow: false,
    maxGrowScale: 1.0,
    iceFriction: false,
    allowGravityFlip: false,
    horizontalLoop: false,
    timeSlowWhileStill: false,
    darkFog: false,
    reflectCount: 0,
    reverseDamageAndHeal: false,
    swapOnHit: false,
    breakBlocks: false,
    enableMoneyCoins: false,
    enableRandomMutation: false,
    attractObjects: false,
    valueMultiplier: 1,
    taxEnabled: false,
    enableRandomItems: false,
    actions: [],
    specialNotes: [],
    summaryLines: [],
    ruleAdaptations: [],
  };

  if (hasNull) {
    rules.actions = ['TACKLE'];
    rules.specialControlsText = 'RULE無効 (基本操作のみ)';
    rules.specialNotes.push(`NULL: RULE ROM無効 / ${gameMod.name}本体ルール維持`);
    rules.ruleAdaptations = [{ romId: 'ROM_020', compatible: true, effectText: 'RULE ROMを無効化し基本ルールのみで対戦' }];
    rules.summaryLines = [
      `GAME: ${gameMod.name} (${gameMod.victoryText})`,
      'RULE: NULLにより基本ルールのみ',
    ];
    return rules;
  }

  // Step 4: Physics & stat changes (Victory condition of non-BATTLE GAME ROMs is NEVER overwritten!)
  for (const mod of activeModules) {
    if (isBattle && mod.victoryModifier) {
      rules.victoryMode = mod.victoryModifier.mode;
      if (mod.victoryModifier.targetPoints) {
        rules.targetPoints = mod.victoryModifier.targetPoints;
        rules.victoryDescription = `${rules.targetPoints}PT先取または最多PT勝利`;
      }
    }
    if (mod.id === 'ROM_014') {
      rules.enableMoneyCoins = true;
    }
    if (mod.statModifiers?.maxHpOverride !== undefined && (isBattle || isRun)) {
      rules.maxHp = Math.min(rules.maxHp, mod.statModifiers.maxHpOverride);
    }
    if (mod.statModifiers?.maxAmmo !== undefined) {
      rules.maxAmmo = Math.max(rules.maxAmmo, mod.statModifiers.maxAmmo);
    }
    if (mod.statModifiers?.ammoRegenSec !== undefined) {
      rules.ammoRegenSec = mod.statModifiers.ammoRegenSec;
    }
    if (mod.statModifiers?.enableGrow) {
      rules.enableGrow = true;
      rules.maxGrowScale = mod.statModifiers.maxGrowScale ?? 2.0;
    }
    if (mod.statModifiers?.valueMultiplier) {
      rules.valueMultiplier = Math.max(rules.valueMultiplier, mod.statModifiers.valueMultiplier);
    }
    if (mod.statModifiers?.taxCost) {
      rules.taxEnabled = true;
    }
    if (mod.physicsModifiers?.iceFriction) rules.iceFriction = true;
    if (mod.physicsModifiers?.allowGravityFlip) rules.allowGravityFlip = true;
    if (mod.physicsModifiers?.horizontalLoop) rules.horizontalLoop = true;
    if (mod.physicsModifiers?.timeSlowWhileStill) rules.timeSlowWhileStill = true;
    if (mod.physicsModifiers?.attractObjects) rules.attractObjects = true;
    if (mod.id === 'ROM_007') rules.darkFog = true;
    if (mod.id === 'ROM_019') rules.enableRandomMutation = true;
    if (mod.id === 'ROM_028') rules.enableRandomItems = true;
  }

  // Step 5: Additional Actions (ordered canonically, deduplicated)
  const actionSet = new Set<ActionId>();
  for (const mod of activeModules) {
    if (mod.addedAction) {
      actionSet.add(mod.addedAction);
    }
  }
  const orderedActions = ACTION_ORDER.filter((a) => actionSet.has(a));
  if (orderedActions.length === 0) {
    orderedActions.push('TACKLE');
  }
  rules.actions = orderedActions;

  // Step 6: Object / Attack Modifiers
  for (const mod of activeModules) {
    if (mod.attackModifiers?.reflectCount) {
      rules.reflectCount = Math.max(rules.reflectCount, mod.attackModifiers.reflectCount);
    }
    if (mod.attackModifiers?.reverseDamageAndHeal && isBattle) {
      rules.reverseDamageAndHeal = true;
    } else if (mod.attackModifiers?.reverseDamageAndHeal && mod.id === 'ROM_012' && rules.enableMoneyCoins) {
      rules.reverseDamageAndHeal = true;
    }
    if (mod.attackModifiers?.swapOnHit) {
      rules.swapOnHit = true;
    }
    if (mod.attackModifiers?.breakBlocks) {
      rules.breakBlocks = true;
    }
  }

  // Step 7: Special interactions & Unified Genre-specific notes
  for (let i = 0; i < activeRomIds.length; i++) {
    for (let j = i + 1; j < activeRomIds.length; j++) {
      const key = getCanonicalPairKey(activeRomIds[i], activeRomIds[j]);
      const inter = SPECIAL_INTERACTIONS[key];
      if (inter) {
        rules.specialNotes.push(inter.title);
      }
    }
  }

  rules.ruleAdaptations = buildRuleAdaptations(gameRomId, activeRomIds);
  for (const mod of activeModules) {
    const adapt = evaluateRuleForGame(gameRomId, mod.id);
    if (adapt.effectText) {
      rules.specialNotes.push(`${mod.name}: ${adapt.effectText}`);
    }
  }

  for (const mod of activeModules) {
    mod.onActivate?.(rules);
  }

  // Step 10: Final safety checks
  rules.maxHp = Math.max(1, Math.min(10, rules.maxHp));
  rules.reflectCount = Math.max(0, Math.min(3, rules.reflectCount));
  rules.maxGrowScale = Math.max(1.0, Math.min(2.0, rules.maxGrowScale));

  rules.specialControlsText =
    rules.actions[0] !== 'TACKLE'
      ? `A:${rules.actions.join('/')} (SELECT切替)`
      : `B:${gameMod.primaryActionLabel} / A:TACKLE`;

  const traits: string[] = [];
  if (rules.reflectCount > 0) traits.push('反射x3');
  if (rules.iceFriction) traits.push('氷床');
  if (rules.darkFog) traits.push('暗闇');
  if (rules.allowGravityFlip) traits.push('重力');
  if (rules.timeSlowWhileStill) traits.push('スロー');
  if (rules.reverseDamageAndHeal) traits.push('逆転');
  if (rules.enableGrow) traits.push('巨大化');
  if (rules.breakBlocks) traits.push('破壊');
  if (rules.swapOnHit) traits.push('入替');
  if (rules.horizontalLoop) traits.push('ループ');
  if (rules.attractObjects) traits.push('吸引');
  if (rules.valueMultiplier > 1) traits.push('価値2倍');
  if (rules.taxEnabled) traits.push('課税');
  if (rules.enableRandomItems) traits.push('アイテム');
  if (rules.enableRandomMutation) traits.push('10秒変異');

  rules.summaryLines = [
    `${rules.generatedTitle}`,
    `勝利条件: ${rules.victoryDescription}`,
    rules.specialControlsText,
    traits.length > 0 ? `追加特性: ${traits.join(' + ')}` : '基本物理',
  ];

  return rules;
}

export function getEligibleRandomRomIds(excludeIds: RomId[]): RomId[] {
  const excluded = new Set<RomId>(excludeIds);
  return ROM_MODULES.filter(
    (rom) => !rom.excludeFromRandom && !rom.victoryModifier && !excluded.has(rom.id)
  ).map((r) => r.id);
}

export function getTotalCombinationCount(): number {
  const n = ROM_MODULES.length;
  const g = GAME_ROMS.length;
  return g * ((n * (n + 1)) / 2);
}

export function formatActionShort(action: ActionId): string {
  switch (action) {
    case 'SHOOT':
      return 'GUN';
    case 'SWORD':
      return 'SWD';
    case 'BOMB':
      return 'BMB';
    case 'BUILD':
      return 'BLD';
    case 'GRAVITY_FLIP':
      return 'GRV';
    case 'PORTAL':
      return 'PRT';
    case 'CLONE':
      return 'CLN';
    case 'BOOST':
      return 'BST';
    case 'TRAP':
      return 'TRP';
    case 'REPEL':
      return 'RPL';
    case 'STEAL':
      return 'STL';
    case 'FREEZE':
      return 'FRZ';
    case 'COPY':
      return 'CPY';
    case 'TACKLE':
      return 'TCK';
    case 'EVADE':
      return 'EVD';
  }
}
