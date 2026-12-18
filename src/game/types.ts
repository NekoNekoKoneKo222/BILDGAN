export const SCREEN_W = 160;
export const SCREEN_H = 144;
export const HUD_TOP_H = 16;
export const HUD_BOT_H = 8;
export const ARENA_W = 160;
export const ARENA_H = 120; // y: 16..136 in screen space; local arena coords y: 0..120
export const TILE_SIZE = 8;
export const GRID_COLS = 20;
export const GRID_ROWS = 15;

export const FIXED_DT = 1 / 30;
export const ROUND_DURATION_SEC = 60;
export const MATCH_DURATION_SEC = 300;
export const ROUNDS_TO_WIN = 3;
export const ROM_CHANGE_DURATION_SEC = 10;

export const MAX_BULLETS_TOTAL = 24;
export const MAX_BOMBS_PER_PLAYER = 2;
export const MAX_BLOCKS_PER_PLAYER = 5;
export const MAX_PARTICLES_TOTAL = 40;
export const MAX_COINS_TOTAL = 5;
export const MONEY_TARGET_POINTS = 5;

export type RomId =
  | 'ROM_001'
  | 'ROM_002'
  | 'ROM_003'
  | 'ROM_004'
  | 'ROM_005'
  | 'ROM_006'
  | 'ROM_007'
  | 'ROM_008'
  | 'ROM_009'
  | 'ROM_010'
  | 'ROM_011'
  | 'ROM_012'
  | 'ROM_013'
  | 'ROM_014'
  | 'ROM_015'
  | 'ROM_016'
  | 'ROM_017'
  | 'ROM_018'
  | 'ROM_019'
  | 'ROM_020';

export type RomCategory = 'WEAPON' | 'PHYSICS' | 'FIELD' | 'RULE' | 'META';

export type ActionId =
  | 'TACKLE'
  | 'EVADE'
  | 'SHOOT'
  | 'SWORD'
  | 'BOMB'
  | 'BUILD'
  | 'GRAVITY_FLIP'
  | 'PORTAL'
  | 'CLONE';

export type VictoryMode = 'KO' | 'POINTS';

export interface RomStatModifiers {
  maxHpOverride?: number;
  maxAmmo?: number;
  ammoRegenSec?: number;
  enableGrow?: boolean;
  maxGrowScale?: number;
}

export interface RomPhysicsModifiers {
  iceFriction?: boolean;
  allowGravityFlip?: boolean;
  horizontalLoop?: boolean;
  timeSlowWhileStill?: boolean;
}

export interface RomAttackModifiers {
  reflectCount?: number;
  reverseDamageAndHeal?: boolean;
  swapOnHit?: boolean;
  breakBlocks?: boolean;
}

export interface RomVictoryModifier {
  mode: VictoryMode;
  targetPoints?: number;
}

export interface RomInteraction {
  partnerId: RomId;
  title: string;
  summary: string;
}

export interface RomModule {
  id: RomId;
  num: number;
  code: string;
  name: string;
  shortName: string;
  category: RomCategory;
  description: string;
  controls: string;
  iconBitmap: number[]; // 8 rows of 8-bit masks
  synergyIds: RomId[];
  addedAction?: ActionId;
  statModifiers?: RomStatModifiers;
  physicsModifiers?: RomPhysicsModifiers;
  attackModifiers?: RomAttackModifiers;
  victoryModifier?: RomVictoryModifier;
  excludeFromRandom?: boolean;
  onActivate?: (rules: FusedRules) => void;
  onDeactivate?: (rules: FusedRules) => void;
  onEvent?: (eventType: string, payload: unknown) => void;
}

export interface FusedRules {
  slot1: RomId;
  slot2: RomId;
  canonicalPair: [RomId, RomId];
  activeRomIds: RomId[];
  randomAddedIds: RomId[];
  nullified: boolean;
  victoryMode: VictoryMode;
  targetPoints: number;
  maxHp: number;
  maxAmmo: number;
  ammoRegenSec: number;
  enableGrow: boolean;
  maxGrowScale: number;
  iceFriction: boolean;
  allowGravityFlip: boolean;
  horizontalLoop: boolean;
  timeSlowWhileStill: boolean;
  darkFog: boolean;
  reflectCount: number;
  reverseDamageAndHeal: boolean;
  swapOnHit: boolean;
  breakBlocks: boolean;
  enableMoneyCoins: boolean;
  enableRandomMutation: boolean;
  actions: ActionId[]; // Available primary actions (cycled with SELECT)
  specialNotes: string[];
  summaryLines: string[];
}

export type MapId = 'CLASSIC_ARENA' | 'PLATFORM_TOWER' | 'FACTORY' | 'MIRROR_ROOM' | 'EMPTY_WORLD';

export type TileType = 0 | 1 | 2 | 3;
// 0 = empty, 1 = solid indestructible, 2 = breakable block (solid when BREAK or always solid, breakable with BREAK), 3 = one-way platform

export interface MapDefinition {
  id: MapId;
  name: string;
  shortName: string;
  description: string;
  spawns: [{ x: number; y: number }, { x: number; y: number }];
  grid: TileType[][]; // 15 rows x 20 cols
}

export interface PlayerInput {
  seq: number;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  a: boolean;
  b: boolean;
  select: boolean;
}

export interface CloneHistoryFrame {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  gravityDir: 1 | -1;
  scale: number;
  actionTriggered?: ActionId | null;
}

export interface PlayerState {
  id: 0 | 1;
  name: string;
  isCpu: boolean;
  connected: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  gravityDir: 1 | -1;
  grounded: boolean;
  hp: number;
  maxHp: number;
  points: number;
  ammo: number;
  maxAmmo: number;
  ammoTimer: number;
  scale: number;
  selectedActionIndex: number;
  actionCooldown: number;
  bCooldown: number;
  swordTimer: number;
  tackleTimer: number;
  evadeTimer: number;
  invulnTimer: number;
  hitFlashTimer: number;
  lightFlashTimer: number;
  gravityCooldown: number;
  portalCooldown: number;
  swapCooldown: number;
  timeStamina: number;
  timeActive: boolean;
  crouching: boolean;
  prevA: boolean;
  prevB: boolean;
  prevSelect: boolean;
  prevUp: boolean;
  history: CloneHistoryFrame[];
}

export interface BulletEntity {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bouncesLeft: number;
  canHitOwner: boolean;
  life: number;
  isShockwave?: boolean;
  portalCooldown: number;
}

export interface BombEntity {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuse: number;
  gravityDir: 1 | -1;
  portalCooldown: number;
}

export interface BuildBlockEntity {
  id: number;
  ownerId: 0 | 1;
  col: number;
  row: number;
  hp: number;
}

export interface PortalEntity {
  id: number;
  ownerId: 0 | 1;
  pairIndex: 0 | 1; // 0 = A, 1 = B
  x: number;
  y: number;
}

export interface CloneEntity {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  w: number;
  h: number;
  facing: 1 | -1;
  gravityDir: 1 | -1;
  life: number;
  delayFrames: number;
  swordTimer: number;
}

export interface CoinEntity {
  id: number;
  x: number;
  y: number;
  bobPhase: number;
}

export interface ParticleEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  tone: 1 | 2 | 3;
  size: 1 | 2;
}

export interface SoundEvent {
  type:
    | 'jump'
    | 'shoot'
    | 'sword'
    | 'deflect'
    | 'bomb_place'
    | 'explode'
    | 'build'
    | 'break'
    | 'portal'
    | 'gravity'
    | 'clone'
    | 'tackle'
    | 'hit'
    | 'heal'
    | 'coin'
    | 'swap'
    | 'select'
    | 'random_rom';
}

export interface GameSnapshot {
  tick: number;
  round: number;
  roundsWon: [number, number];
  roundTimeLeft: number;
  matchTimeLeft: number;
  mapId: MapId;
  rules: FusedRules;
  players: [PlayerState, PlayerState];
  bullets: BulletEntity[];
  bombs: BombEntity[];
  blocks: BuildBlockEntity[];
  portals: PortalEntity[];
  clones: CloneEntity[];
  coins: CoinEntity[];
  particles: ParticleEntity[];
  brokenTiles: string[]; // "row,col"
  randomBannerTimer: number;
  lastRandomRomName: string | null;
  screenShake: number;
  screenFlash: number;
  roundWinner: 0 | 1 | 'DRAW' | null;
  roundEndReason: string | null;
  events: SoundEvent[];
}

export type RoomPhase =
  | 'LOBBY'
  | 'ROM_SELECT'
  | 'FUSION'
  | 'COUNTDOWN'
  | 'BATTLE'
  | 'ROUND_RESULT'
  | 'ROM_CHANGE'
  | 'MATCH_RESULT';

export type CpuDifficulty = 'EASY' | 'NORMAL' | 'HARD';

export type PaletteId = 'DMG_GREEN' | 'POCKET_OLIVE' | 'LIGHT_CYAN' | 'HIGH_CONTRAST';
export type ShellColorId = 'CLASSIC_GRAY' | 'ATOMIC_PURPLE' | 'MIDNIGHT_BLACK' | 'FOREST_GREEN' | 'SUNSET_YELLOW';
export type TouchSizeId = 'SMALL' | 'MEDIUM' | 'LARGE';
export type RenderQuality = 'HIGH' | 'ECO';

export interface KeyBindings {
  left: string;
  right: string;
  up: string;
  down: string;
  a: string;
  b: string;
  select: string;
  start: string;
}

export interface GameSettings {
  bgmVolume: number; // 0..100
  seVolume: number; // 0..100
  screenShake: boolean;
  screenFlash: boolean;
  lcdGhosting: boolean;
  palette: PaletteId;
  shellColor: ShellColorId;
  touchSize: TouchSizeId;
  renderQuality: RenderQuality;
  showNetworkInfo: boolean;
  keyBindings: KeyBindings;
}
