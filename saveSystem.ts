import { MOD_CATALOG } from '../data/catalog';
import {
  BossWeaponId,
  BugId,
  EndingId,
  GameSettings,
  ModId,
  SaveData,
  StageId,
} from '../types/game';

const STORAGE_KEY = 'bug_player_save_v1';
export const CURRENT_SAVE_VERSION = 1;

export function createDefaultSettings(): GameSettings {
  return {
    bgmVolume: 0.45,
    sfxVolume: 0.7,
    graphicsQuality: 'HIGH',
    reduceGlitch: false,
    touchMode: 'AUTO',
  };
}

export function createInitialSaveData(): SaveData {
  return {
    version: CURRENT_SAVE_VERSION,
    errorBytes: 60,
    deaths: 0,
    modCapacity: 2,
    unlockedMods: ['DOUBLE_JUMP', 'SHIELD'],
    equippedMods: ['DOUBLE_JUMP'],
    discoveredBugs: [],
    unlockedCheats: ['god', 'damage', 'speed', 'noclip', 'timescale', 'teleport'],
    discoveredCombos: [],
    clearedStages: [],
    unlockedWeapons: ['BUSTER'],
    equippedWeapon: 'BUSTER',
    achievedEndings: [],
    discoveredTraps: [],
    usedAnyCheat: false,
    cheatDetection: 0,
    settings: createDefaultSettings(),
  };
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

export function sanitizeSaveData(raw: unknown): SaveData {
  const defaults = createInitialSaveData();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Partial<SaveData>;

  const validModIds = new Set<ModId>(MOD_CATALOG.map((m) => m.id));
  const unlockedMods = Array.isArray(obj.unlockedMods)
    ? obj.unlockedMods.filter((id): id is ModId => validModIds.has(id))
    : defaults.unlockedMods;
  if (!unlockedMods.includes('DOUBLE_JUMP')) {
    unlockedMods.push('DOUBLE_JUMP');
  }

  const modCapacity = Math.round(clampNumber(obj.modCapacity, defaults.modCapacity, 2, 12));

  // Enforce capacity bounds on equippedMods so corrupted saves cannot softlock
  const equippedMods: ModId[] = [];
  let usedCap = 0;
  if (Array.isArray(obj.equippedMods)) {
    for (const id of obj.equippedMods) {
      if (unlockedMods.includes(id) && !equippedMods.includes(id)) {
        const def = MOD_CATALOG.find((m) => m.id === id);
        if (def && usedCap + def.costCapacity <= modCapacity) {
          equippedMods.push(id);
          usedCap += def.costCapacity;
        }
      }
    }
  }

  const settingsRaw = (obj.settings ?? {}) as Partial<GameSettings>;
  const settings: GameSettings = {
    bgmVolume: clampNumber(settingsRaw.bgmVolume, defaults.settings.bgmVolume, 0, 1),
    sfxVolume: clampNumber(settingsRaw.sfxVolume, defaults.settings.sfxVolume, 0, 1),
    graphicsQuality:
      settingsRaw.graphicsQuality === 'LOW' ||
      settingsRaw.graphicsQuality === 'MEDIUM' ||
      settingsRaw.graphicsQuality === 'HIGH'
        ? settingsRaw.graphicsQuality
        : defaults.settings.graphicsQuality,
    reduceGlitch: Boolean(settingsRaw.reduceGlitch),
    touchMode:
      settingsRaw.touchMode === 'AUTO' ||
      settingsRaw.touchMode === 'ALWAYS' ||
      settingsRaw.touchMode === 'OFF'
        ? settingsRaw.touchMode
        : defaults.settings.touchMode,
  };

  const unlockedWeapons: BossWeaponId[] = Array.isArray(obj.unlockedWeapons)
    ? obj.unlockedWeapons.filter(
        (w): w is BossWeaponId =>
          w === 'BUSTER' || w === 'HITBOX_EDITOR' || w === 'TIME_CONTROLLER' || w === 'PATCH_BLOCKER'
      )
    : ['BUSTER'];
  if (!unlockedWeapons.includes('BUSTER')) {
    unlockedWeapons.unshift('BUSTER');
  }

  const equippedWeapon: BossWeaponId =
    obj.equippedWeapon && unlockedWeapons.includes(obj.equippedWeapon)
      ? obj.equippedWeapon
      : 'BUSTER';

  const unlockedCheats = Array.isArray(obj.unlockedCheats)
    ? Array.from(new Set([...defaults.unlockedCheats, ...obj.unlockedCheats.filter((c) => typeof c === 'string')]))
    : defaults.unlockedCheats;

  return {
    version: CURRENT_SAVE_VERSION,
    errorBytes: Math.round(clampNumber(obj.errorBytes, defaults.errorBytes, 0, 999999)),
    deaths: Math.round(clampNumber(obj.deaths, 0, 0, 999999)),
    modCapacity,
    unlockedMods: Array.from(new Set(unlockedMods)),
    equippedMods,
    discoveredBugs: Array.isArray(obj.discoveredBugs)
      ? (Array.from(new Set(obj.discoveredBugs)) as BugId[])
      : [],
    unlockedCheats,
    discoveredCombos: Array.isArray(obj.discoveredCombos)
      ? Array.from(new Set(obj.discoveredCombos.filter((x) => typeof x === 'string')))
      : [],
    clearedStages: Array.isArray(obj.clearedStages)
      ? (Array.from(new Set(obj.clearedStages)) as StageId[])
      : [],
    unlockedWeapons,
    equippedWeapon,
    achievedEndings: Array.isArray(obj.achievedEndings)
      ? (Array.from(new Set(obj.achievedEndings)) as EndingId[])
      : [],
    discoveredTraps: Array.isArray(obj.discoveredTraps)
      ? Array.from(new Set(obj.discoveredTraps.filter((x) => typeof x === 'string')))
      : [],
    usedAnyCheat: Boolean(obj.usedAnyCheat),
    cheatDetection: clampNumber(obj.cheatDetection, 0, 0, 100),
    settings,
  };
}

export function hasExistingSave(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialSaveData();
    }
    const parsed = JSON.parse(raw);
    return sanitizeSaveData(parsed);
  } catch {
    return createInitialSaveData();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    const safe = sanitizeSaveData(data);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearSaveData(): SaveData {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  const fresh = createInitialSaveData();
  persistSaveData(fresh);
  return fresh;
}

export function getDeathMilestonesText(deaths: number): Array<{ threshold: number; label: string; unlocked: boolean }> {
  return [
    { threshold: 1, label: '死亡原因記録ログ', unlocked: deaths >= 1 },
    { threshold: 5, label: 'MOD MANAGER 拡張ボーナス (+40 BYTE)', unlocked: deaths >= 5 },
    { threshold: 10, label: 'BUG DATABASE 全機能開放', unlocked: deaths >= 10 },
    { threshold: 20, label: 'CHEAT CONSOLE クイック補完解放', unlocked: deaths >= 20 },
    { threshold: 30, label: '追加MOD装備枠 (+1 CAP)', unlocked: deaths >= 30 },
    { threshold: 50, label: '上級チート解放 (gravity / purge)', unlocked: deaths >= 50 },
    { threshold: 100, label: '開発者モード解放 (devmode)', unlocked: deaths >= 100 },
  ];
}
