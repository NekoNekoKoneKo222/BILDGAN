export type ScreenId =
  | 'TITLE'
  | 'STAGE_SELECT'
  | 'PLAYING'
  | 'MOD_MANAGER'
  | 'BUG_DATABASE'
  | 'CHEAT_CONSOLE'
  | 'SETTINGS'
  | 'CREDITS';

export type StageId =
  | 'TUTORIAL'
  | 'BROKEN_FACTORY'
  | 'LAG_SERVER'
  | 'PATCH_FACILITY'
  | 'TRAINING'
  | 'ANTICHEAT_CORE';

export type ModId =
  | 'DOUBLE_JUMP'
  | 'JETPACK'
  | 'AUTO_AIM'
  | 'CHECKPOINT_PLUS'
  | 'REWIND'
  | 'SHIELD'
  | 'BULLET_REFLECT'
  | 'SLOW_FALL';

export type BugId =
  | 'WALL_CLIP'
  | 'INFINITE_JUMP'
  | 'ITEM_DUPLICATION'
  | 'HITBOX_ERROR'
  | 'WRONG_WARP'
  | 'DAMAGE_OVERFLOW'
  | 'MOMENTUM_STORAGE'
  | 'OBJECT_STACKING';

export type BossWeaponId =
  | 'BUSTER'
  | 'HITBOX_EDITOR'
  | 'TIME_CONTROLLER'
  | 'PATCH_BLOCKER';

export type EndingId = 'NORMAL_END' | 'GLITCH_END' | 'CHEAT_END';

export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH';
export type TouchMode = 'AUTO' | 'ALWAYS' | 'OFF';

export type DetectionLevel =
  | 'NORMAL'
  | 'SUSPICIOUS'
  | 'WARNING'
  | 'CRITICAL'
  | 'SYSTEM_LOCKDOWN';

export interface ModDefinition {
  id: ModId;
  name: string;
  costCapacity: number;
  priceBytes: number;
  description: string;
  unlockCondition: string;
  isActiveAbility: boolean;
  iconKey: string;
}

export interface BugDefinition {
  id: BugId;
  name: string;
  trigger: string;
  effect: string;
  hazard: string;
  iconKey: string;
}

export interface CheatCommandDef {
  command: string;
  syntax: string;
  description: string;
  detectionIncrease: number;
  requiredDeathsOrUnlock?: string;
  tier: 'BASIC' | 'ADVANCED' | 'DEV';
  presets: string[];
}

export interface ComboDefinition {
  id: string;
  name: string;
  parts: string[];
  description: string;
  rewardBytes: number;
}

export interface TrapRecord {
  id: string;
  stageId: StageId;
  title: string;
  hint: string;
}

export interface CheatState {
  god: boolean;
  damage: number;
  speedMultiplier: number;
  noclip: boolean;
  timescale: number;
  gravityInverted: boolean;
  devMode: boolean;
}

export interface GameSettings {
  bgmVolume: number;
  sfxVolume: number;
  graphicsQuality: GraphicsQuality;
  reduceGlitch: boolean;
  touchMode: TouchMode;
}

export interface SaveData {
  version: number;
  errorBytes: number;
  deaths: number;
  modCapacity: number;
  unlockedMods: ModId[];
  equippedMods: ModId[];
  discoveredBugs: BugId[];
  unlockedCheats: string[];
  discoveredCombos: string[];
  clearedStages: StageId[];
  unlockedWeapons: BossWeaponId[];
  equippedWeapon: BossWeaponId;
  achievedEndings: EndingId[];
  discoveredTraps: string[];
  usedAnyCheat: boolean;
  cheatDetection: number;
  settings: GameSettings;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  bossSealedAbility: string | null;
  detection: number;
  detectionLevel: DetectionLevel;
  cheatLockedTimer: number;
  modSuppressed: boolean;
  progressPercent: number;
  jetpackFuel: number;
  shieldActive: boolean;
  hitboxErrorTimer: number;
  momentumStored: number;
  rewindReady: boolean;
  checkpointPlaced: boolean;
  activeWeapon: BossWeaponId;
  scoreBytesEarnedInRun: number;
  stageName: string;
  isDead: boolean;
  deathQuote: string;
  deathCause: string;
  paused: boolean;
  comboBanner: { title: string; subtitle: string; color: 'purple' | 'blue' | 'green' | 'red' } | null;
  notificationText: string | null;
  activeStageTimeScale: number;
  gravityInverted: boolean;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  shootPressed: boolean;
  specialPressed: boolean;
  dashPressed: boolean;
  dashHeld: boolean;
  modPressed: boolean;
  bugPressed: boolean;
}
