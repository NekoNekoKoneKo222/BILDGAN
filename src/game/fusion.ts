import { ROM_MAP, ROM_MODULES, SPECIAL_INTERACTIONS, getCanonicalPairKey } from './roms';
import { ActionId, FusedRules, MONEY_TARGET_POINTS, RomId, RomModule } from './types';

const ACTION_ORDER: ActionId[] = [
  'SHOOT',
  'SWORD',
  'BOMB',
  'BUILD',
  'PORTAL',
  'CLONE',
  'GRAVITY_FLIP',
];

export function fuseRoms(slot1: RomId, slot2: RomId, randomAddedIds: RomId[] = []): FusedRules {
  // Canonicalize order so slot1/slot2 order NEVER causes advantage/disadvantage
  const sortedBase: [RomId, RomId] = slot1 <= slot2 ? [slot1, slot2] : [slot2, slot1];

  // Step 1: ROM Nullification (NULL neutralizes both slots)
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

  // Deterministic sorted list of active ROM modules (deduplicated)
  const activeRomIds = Array.from(uniqueActiveSet).sort();
  const activeModules: RomModule[] = activeRomIds.map((id) => ROM_MAP[id]).filter(Boolean);

  // Initialize base rules
  const rules: FusedRules = {
    slot1,
    slot2,
    canonicalPair: sortedBase,
    activeRomIds,
    randomAddedIds: hasNull ? [] : Array.from(new Set(randomAddedIds)).sort(),
    nullified: hasNull,
    victoryMode: 'KO',
    targetPoints: MONEY_TARGET_POINTS,
    maxHp: 3,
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
    actions: [],
    specialNotes: [],
    summaryLines: [],
  };

  if (hasNull) {
    rules.actions = ['TACKLE'];
    rules.specialNotes.push('NULL: 全ROM効果無効化(体当たりのみ)');
    rules.summaryLines = ['NULL無効化: 体当たりバトル'];
    return rules;
  }

  // Step 2: Victory condition changes
  for (const mod of activeModules) {
    if (mod.victoryModifier) {
      rules.victoryMode = mod.victoryModifier.mode;
      if (mod.victoryModifier.targetPoints) {
        rules.targetPoints = mod.victoryModifier.targetPoints;
      }
    }
    if (mod.id === 'ROM_014') {
      rules.enableMoneyCoins = true;
    }
  }

  // Step 3: Stat changes
  for (const mod of activeModules) {
    if (mod.statModifiers?.maxHpOverride !== undefined) {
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
  }

  // Step 4: Physics rule changes
  for (const mod of activeModules) {
    if (mod.physicsModifiers?.iceFriction) rules.iceFriction = true;
    if (mod.physicsModifiers?.allowGravityFlip) rules.allowGravityFlip = true;
    if (mod.physicsModifiers?.horizontalLoop) rules.horizontalLoop = true;
    if (mod.physicsModifiers?.timeSlowWhileStill) rules.timeSlowWhileStill = true;
    if (mod.id === 'ROM_007') rules.darkFog = true;
    if (mod.id === 'ROM_019') rules.enableRandomMutation = true;
  }

  // Step 5: Action additions (ordered canonically, deduplicated)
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

  // Step 6: Attack modifiers
  for (const mod of activeModules) {
    if (mod.attackModifiers?.reflectCount) {
      rules.reflectCount = Math.max(rules.reflectCount, mod.attackModifiers.reflectCount);
    }
    if (mod.attackModifiers?.reverseDamageAndHeal) {
      rules.reverseDamageAndHeal = true;
    }
    if (mod.attackModifiers?.swapOnHit) {
      rules.swapOnHit = true;
    }
    if (mod.attackModifiers?.breakBlocks) {
      rules.breakBlocks = true;
    }
  }

  // Step 7: Special interactions & emergent notes
  for (let i = 0; i < activeRomIds.length; i++) {
    for (let j = i + 1; j < activeRomIds.length; j++) {
      const key = getCanonicalPairKey(activeRomIds[i], activeRomIds[j]);
      const inter = SPECIAL_INTERACTIONS[key];
      if (inter) {
        rules.specialNotes.push(inter.title);
      }
    }
  }

  // Hook execution
  for (const mod of activeModules) {
    mod.onActivate?.(rules);
  }

  // Step 8: Final safety check
  rules.maxHp = Math.max(1, Math.min(10, rules.maxHp));
  rules.reflectCount = Math.max(0, Math.min(3, rules.reflectCount));
  rules.maxGrowScale = Math.max(1.0, Math.min(2.0, rules.maxGrowScale));

  // Build concise human-readable summary lines
  const lines: string[] = [];
  if (rules.victoryMode === 'POINTS') {
    lines.push(`勝利条件: ${rules.targetPoints}PT先取`);
  } else {
    lines.push(`HP:${rules.maxHp} / KO勝負`);
  }
  if (rules.actions.length > 0 && rules.actions[0] !== 'TACKLE') {
    lines.push(`A:${rules.actions.join('/')} B:TACKLE`);
  } else {
    lines.push('A:TACKLE B:EVADE');
  }
  const traits: string[] = [];
  if (rules.reflectCount > 0) traits.push('反射x3');
  if (rules.iceFriction) traits.push('氷床');
  if (rules.darkFog) traits.push('暗闇');
  if (rules.allowGravityFlip) traits.push('重力反転');
  if (rules.timeSlowWhileStill) traits.push('停止スロー');
  if (rules.reverseDamageAndHeal) traits.push('効果逆転');
  if (rules.enableGrow) traits.push('巨大化');
  if (rules.breakBlocks) traits.push('破壊');
  if (rules.swapOnHit) traits.push('位置入替');
  if (rules.horizontalLoop) traits.push('端ループ');
  if (rules.enableRandomMutation) traits.push('10秒変異');
  if (traits.length > 0) {
    lines.push(traits.join(' + '));
  }
  rules.summaryLines = lines;

  return rules;
}

export function getEligibleRandomRomIds(excludeIds: RomId[]): RomId[] {
  const excluded = new Set<RomId>(excludeIds);
  return ROM_MODULES.filter(
    (rom) =>
      !rom.excludeFromRandom &&
      !rom.victoryModifier &&
      !excluded.has(rom.id)
  ).map((r) => r.id);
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
    case 'TACKLE':
      return 'TCK';
    case 'EVADE':
      return 'EVD';
  }
}
