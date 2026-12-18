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
export const SERVER_TICK_MS = 20; // 50Hz / 20ms server simulation tick for low-lag multiplayer
export const SERVER_DT = 0.02;
export const ROUND_DURATION_SEC = 60;
export const MATCH_DURATION_SEC = 300;
export const ROUNDS_TO_WIN = 3;
export const ROM_CHANGE_DURATION_SEC = 10;

export const MAX_BULLETS_TOTAL = 24;
export const MAX_BOMBS_PER_PLAYER = 2;
export const MAX_BLOCKS_PER_PLAYER = 5;
export const MAX_TRAPS_PER_PLAYER = 2;
export const MAX_COPIES_PER_PLAYER = 2;
export const MAX_PARTICLES_TOTAL = 40;
export const MAX_COINS_TOTAL = 5;
export const MONEY_TARGET_POINTS = 5;
export const MAX_RUN_MONSTER_CLONES = 3;

export type GameRomId =
  | 'GAME_001' | 'GAME_002' | 'GAME_003' | 'GAME_004' | 'GAME_005'
  | 'GAME_006' | 'GAME_007' | 'GAME_008' | 'GAME_009' | 'GAME_010'
  | 'GAME_011' | 'GAME_012' | 'GAME_013' | 'GAME_014' | 'GAME_015'
  | 'GAME_016' | 'GAME_017' | 'GAME_018' | 'GAME_019' | 'GAME_020'
  | 'GAME_021' | 'GAME_022' | 'GAME_023' | 'GAME_024' | 'GAME_025'
  | 'GAME_026' | 'GAME_027' | 'GAME_028' | 'GAME_029' | 'GAME_030'
  | 'GAME_031' | 'GAME_032' | 'GAME_033' | 'GAME_034' | 'GAME_035'
  | 'GAME_036' | 'GAME_037' | 'GAME_038' | 'GAME_039' | 'GAME_040'
  | 'GAME_041' | 'GAME_042' | 'GAME_043' | 'GAME_044' | 'GAME_045'
  | 'GAME_046' | 'GAME_047' | 'GAME_048' | 'GAME_049' | 'GAME_050';

export type GameCategory =
  | 'ACTION'
  | 'SPORTS'
  | 'RACING'
  | 'WORK'
  | 'DAILY LIFE'
  | 'PUZZLE'
  | 'HORROR'
  | 'SURVIVAL'
  | 'SPECIAL';

export type GameSelectMode = 'HOST' | 'RANDOM' | 'VOTE';

export type MatchTimePreset = 'QUICK' | 'NORMAL' | 'LONG' | 'CUSTOM';

export type ShooterAimMode = 'MOVE_DIR' | 'AUTO_AIM' | 'MOUSE_AIM' | 'TOUCH_DIR';

export type RomId =
  | 'ROM_001' | 'ROM_002' | 'ROM_003' | 'ROM_004' | 'ROM_005'
  | 'ROM_006' | 'ROM_007' | 'ROM_008' | 'ROM_009' | 'ROM_010'
  | 'ROM_011' | 'ROM_012' | 'ROM_013' | 'ROM_014' | 'ROM_015'
  | 'ROM_016' | 'ROM_017' | 'ROM_018' | 'ROM_019' | 'ROM_020'
  | 'ROM_021' | 'ROM_022' | 'ROM_023' | 'ROM_024' | 'ROM_025'
  | 'ROM_026' | 'ROM_027' | 'ROM_028' | 'ROM_029' | 'ROM_030';

export type RomCategory = 'WEAPON' | 'PHYSICS' | 'FIELD' | 'RULE' | 'META' | 'SPECIAL';

export type ActionId =
  | 'TACKLE'
  | 'EVADE'
  | 'SHOOT'
  | 'SWORD'
  | 'BOMB'
  | 'BUILD'
  | 'GRAVITY_FLIP'
  | 'PORTAL'
  | 'CLONE'
  | 'BOOST'
  | 'TRAP'
  | 'REPEL'
  | 'STEAL'
  | 'FREEZE'
  | 'COPY';

export type RuleEventType =
  | 'ON_ATTACK'
  | 'ON_HIT'
  | 'ON_DAMAGE'
  | 'ON_MOVE'
  | 'ON_COLLISION'
  | 'ON_SCORE'
  | 'ON_COLLECT'
  | 'ON_DROP'
  | 'ON_BUILD'
  | 'ON_DESTROY'
  | 'ON_SELL'
  | 'ON_CRAFT'
  | 'ON_TURN_START'
  | 'ON_TURN_END'
  | 'ON_DEATH'
  | 'ON_RESPAWN'
  | 'ON_GAME_END';

export type RuleObjectClass =
  | 'PLAYER'
  | 'ENEMY'
  | 'NPC'
  | 'ITEM'
  | 'PROJECTILE'
  | 'OBSTACLE'
  | 'GOAL'
  | 'ZONE'
  | 'VEHICLE'
  | 'BLOCK';

export type VictoryMode = 'KO' | 'POINTS' | 'GOAL' | 'SCORE_TIME' | 'SURVIVAL' | 'ESCAPE';

export type CameraMode = 'FIXED' | 'VERTICAL_SCROLL_INDEPENDENT' | 'TOP_DOWN_FOLLOW';

export interface GameRomModule {
  id: GameRomId;
  num: number;
  code: string;
  name: string;
  shortName: string;
  category: GameCategory;
  perspective: 'SIDE_2D' | 'TOP_DOWN' | 'VERTICAL_SCROLL' | 'BOARD';
  cameraMode: CameraMode;
  isTurnBased?: boolean;
  isFlagship?: boolean;
  description: string;
  victoryText: string;
  controlsText: string;
  primaryActionLabel: string;
  defaultRoundsToWin: number;
  defaultDurationSec: number;
  recommendedRules: RomId[];
  iconBitmap: number[];
}

export interface RomStatModifiers {
  maxHpOverride?: number;
  maxAmmo?: number;
  ammoRegenSec?: number;
  enableGrow?: boolean;
  maxGrowScale?: number;
  valueMultiplier?: number;
  taxCost?: number;
}

export interface RomPhysicsModifiers {
  iceFriction?: boolean;
  allowGravityFlip?: boolean;
  horizontalLoop?: boolean;
  timeSlowWhileStill?: boolean;
  attractObjects?: boolean;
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
  isSpecial?: boolean;
  description: string;
  controls: string;
  genreEffects: Partial<Record<GameRomId, string>>;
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

export interface RuleAdaptEntry {
  romId: RomId;
  compatible: boolean;
  effectText: string;
  fallbackText?: string;
}

export interface FusedRules {
  gameRomId: GameRomId;
  generatedTitle: string;
  slot1: RomId;
  slot2: RomId;
  canonicalPair: [RomId, RomId];
  activeRomIds: RomId[];
  randomAddedIds: RomId[];
  nullified: boolean;
  victoryMode: VictoryMode;
  victoryDescription: string;
  basicControlsText: string;
  specialControlsText: string;
  disruptionText: string;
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
  attractObjects: boolean;
  valueMultiplier: number;
  taxEnabled: boolean;
  enableRandomItems: boolean;
  actions: ActionId[]; // Available primary/rule actions
  specialNotes: string[];
  summaryLines: string[];
  ruleAdaptations?: RuleAdaptEntry[];
}

export type MapId = 'CLASSIC_ARENA' | 'PLATFORM_TOWER' | 'FACTORY' | 'MIRROR_ROOM' | 'EMPTY_WORLD';

export type TileType = 0 | 1 | 2 | 3;

export interface MapDefinition {
  id: MapId;
  name: string;
  shortName: string;
  description: string;
  spawns: [{ x: number; y: number }, { x: number; y: number }];
  grid: TileType[][];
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
  aimX?: number; // 0..160 optional canvas aim X
  aimY?: number; // 0..120 optional canvas aim Y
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
  facingY: -1 | 0 | 1;
  angle: number; // Used in RACE/GOLF/SHOOTER
  speed: number;
  gravityDir: 1 | -1;
  grounded: boolean;
  hp: number;
  maxHp: number;
  points: number; // Generic score/points/money/goals
  lap: number;
  checkpoint: number;
  progress: number; // 0..1000 normalized progress
  seeds: number;
  carryingOreValue: number;
  carryingOreCount: number;
  fishCount: number;
  fishingTimer: number;
  biteTimer: number;
  isFishing: boolean;
  stunTimer: number;
  stunImmunity: number;
  boostTimer: number;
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
  racketTimer: number;
  invulnTimer: number;
  hitFlashTimer: number;
  lightFlashTimer: number;
  gravityCooldown: number;
  portalCooldown: number;
  swapCooldown: number;
  timeStamina: number;
  timeActive: boolean;
  crouching: boolean;
  alive: boolean;
  escaped: boolean;
  stamina: number;
  carryKind?: string;
  carryData?: number;
  cursorX: number;
  cursorY: number;
  prevA: boolean;
  prevB: boolean;
  prevSelect: boolean;
  prevUp: boolean;
  prevDown: boolean;
  prevLeft: boolean;
  prevRight: boolean;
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
  isFreeze?: boolean;
  portalCooldown: number;
  copiedGen?: number;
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
  copiedGen?: number;
}

export interface BuildBlockEntity {
  id: number;
  ownerId: 0 | 1;
  col: number;
  row: number;
  x?: number; // World coords for scrolling modes (SKI/CLIMB)
  y?: number;
  hp: number;
}

export interface PortalEntity {
  id: number;
  ownerId: 0 | 1;
  pairIndex: 0 | 1;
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
  racketTimer: number;
}

export interface TrapEntity {
  id: number;
  ownerId: 0 | 1;
  x: number;
  y: number;
  life: number;
}

export interface CoinEntity {
  id: number;
  x: number;
  y: number;
  bobPhase: number;
}

export interface BallEntity {
  id: number;
  x: number;
  y: number;
  z: number; // Height above court in TENNIS/GOLF/BOWLING
  vx: number;
  vy: number;
  vz: number;
  lastTouch: 0 | 1 | null;
  bouncesOnSide: [number, number];
  isCopy?: boolean;
  life?: number;
  portalCooldown: number;
}

export interface FishEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  sizeClass: 1 | 2 | 3; // 1=Small(1pt), 2=Med(3pt), 3=Big(5pt)
  value: number;
  portalCooldown: number;
}

export interface FarmPlotEntity {
  id: number;
  x: number;
  y: number;
  ownerId: 0 | 1 | null;
  stage: 0 | 1 | 2 | 3; // 0=untilled, 1=tilled, 2=growing, 3=ripe
  growthTimer: number;
  value: number;
}

export interface OreNodeEntity {
  id: number;
  col: number;
  row: number;
  x: number;
  y: number;
  tier: 1 | 2 | 3; // 1=Coal(1), 2=Silver(3), 3=Gold(5)
  value: number;
  mined: boolean;
  droppedItem?: boolean;
  vx?: number;
  vy?: number;
  portalCooldown?: number;
}

export interface WorldObstacle {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'TREE' | 'ROCK' | 'RAMP' | 'WALL' | 'PLATFORM' | 'BREAKABLE' | 'FIRE' | 'TRASH' | 'BED' | 'CAT' | 'FOOD';
  broken?: boolean;
  hp?: number;
  value?: number;
  ownerId?: 0 | 1 | null;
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

// === v2.1 RUN & MULTI-GENRE DATA STRUCTURES ===

export type RunStageId =
  | 'LABORATORY'
  | 'FOREST'
  | 'SCHOOL'
  | 'WAREHOUSE'
  | 'BROKEN_FACTORY'
  | 'INFINITE_CORRIDOR'
  | 'CORRUPTED_WORLD';

export type RunMonsterType = 'CHASER' | 'BREAKER' | 'FLYER' | 'GLITCH' | 'MIMIC';

export type RunMode =
  | 'NORMAL'
  | 'MUTATION'
  | 'IMMORTAL'
  | 'HUNT'
  | 'ENDLESS'
  | 'PLAYER_MONSTER';

export type MonsterAiState =
  | 'PATROL'
  | 'SEARCH'
  | 'INVESTIGATE'
  | 'CHASE'
  | 'ATTACK'
  | 'STUN'
  | 'LOST'
  | 'DEAD';

export interface RunMonsterEntity {
  id: number;
  type: RunMonsterType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  state: MonsterAiState;
  targetPlayerId: 0 | 1 | null;
  lastKnownX: number;
  lastKnownY: number;
  stunTimer: number;
  attackCooldown: number;
  teleportCooldown: number;
  teleportWindup: number;
  teleportTargetX: number;
  teleportTargetY: number;
  mimicCooldown: number;
  speedBonus: number;
  isClone: boolean;
  isHumanControlled?: boolean;
  path?: [number, number][];
}

export interface RunNoisePing {
  x: number;
  y: number;
  radius: number;
  life: number;
  sourceId: 0 | 1 | null;
}

export interface NpcEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'CUSTOMER' | 'RESCUE' | 'CAT' | 'PASSENGER' | 'JUDGE' | 'CAR';
  state: number; // e.g., 0=idle, 1=seeking/held, 2=done
  timer: number;
  targetX: number;
  targetY: number;
  value: number;
}

export interface ModeGenericItem {
  id: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  kind: string;
  value: number;
  ownerId: 0 | 1 | null;
  state: number;
  timer: number;
  label?: string;
}

export interface TurnBasedState {
  currentTurn: 0 | 1;
  turnTimer: number;
  selectedCell?: [number, number] | null;
  board?: (string | number)[][];
  cards?: { value: number; faceUp: boolean; matchedBy: 0 | 1 | null }[];
  flippedIndices?: number[];
  revealTimer?: number;
  extraLabel?: string;
  guessHistory?: { guess: string; exact: number; partial: number; ownerId: 0 | 1 }[];
  secretCode?: string;
  coolDowns?: [number, number];
}

export interface TetrisBoardState {
  grids: [number[][], number[][]]; // 10 cols x 14 rows each
  active: [
    { kind: number; x: number; y: number; rot: number } | null,
    { kind: number; x: number; y: number; rot: number } | null
  ];
  dropTimers: [number, number];
  lines: [number, number];
}

export interface TerritoryState {
  cols: number;
  rows: number;
  cells: number[]; // -1 = neutral, 0 = p1, 1 = p2
}

export interface ModeExtraState {
  runStageId?: RunStageId;
  runMode?: RunMode;
  runMonsterType?: RunMonsterType;
  runMonsterAiEnabled?: boolean;
  runExitOpen?: boolean;
  runKeyPos?: { x: number; y: number; collected: boolean };
  runNoisePings?: RunNoisePing[];
  runSlowMoTimer?: number;
  runKillCount?: [number, number];
  runBuffTimers?: [number, number];
  heartbeatRate?: number; // 0..1
  monsters?: RunMonsterEntity[];
  npcs?: NpcEntity[];
  items?: ModeGenericItem[];
  turnState?: TurnBasedState;
  tetris?: TetrisBoardState;
  territory?: TerritoryState;
  weatherKind?: 'NONE' | 'METEOR' | 'WIND' | 'FLOOD' | 'LIGHTNING';
  weatherTimer?: number;
  weatherDir?: number;
  balanceTilt?: number; // -1..1
  balanceStays?: [number, number];
  towerBlocks?: { ownerId: 0 | 1; x: number; y: number; w: number; h: number }[];
  towerHoldTimers?: [number, number];
  golfHole?: [number, number];
  golfStrokes?: [number, number];
  golfFinished?: [boolean, boolean];
  bowlingFrame?: number;
  bowlingPins?: boolean[][]; // 10 pins per player
  tugRopePos?: number; // -50..50
  tugMeter?: [number, number];
  hideSeeker?: 0 | 1;
  hidePrepTimer?: number;
  auctionItemValue?: number;
  auctionBids?: [number, number];
  auctionPhaseTimer?: number;
  trainSwitches?: number[];
  elevatorFloors?: [number, number];
  hudNote?: string;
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
    | 'random_rom'
    | 'boost'
    | 'trap'
    | 'freeze'
    | 'score'
    | 'heartbeat'
    | 'monster_spot'
    | 'turn_move'
    | 'escape';
}

export interface GameSnapshot {
  tick: number;
  gameRomId: GameRomId;
  seed: number;
  round: number;
  roundsWon: [number, number];
  roundsToWin: number;
  roundTimeLeft: number;
  matchTimeLeft: number;
  mapId: MapId;
  staticVersion?: number;
  rules: FusedRules;
  players: [PlayerState, PlayerState];
  bullets: BulletEntity[];
  bombs: BombEntity[];
  blocks: BuildBlockEntity[];
  portals: PortalEntity[];
  clones: CloneEntity[];
  traps: TrapEntity[];
  coins: CoinEntity[];
  balls: BallEntity[];
  fishes: FishEntity[];
  farmPlots: FarmPlotEntity[];
  ores: OreNodeEntity[];
  obstacles: WorldObstacle[];
  mazeGrid?: number[][]; // 0=path, 1=wall, 2=breakable, 3=exit, 4=safezone
  mazeExit?: { x: number; y: number };
  modeData?: ModeExtraState;
  goalCooldown: number;
  serveOwner: 0 | 1;
  particles: ParticleEntity[];
  brokenTiles: string[];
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
  | 'GAME_SELECT'
  | 'ROM_SELECT'
  | 'FUSION'
  | 'COUNTDOWN'
  | 'BATTLE'
  | 'ROUND_RESULT'
  | 'ROM_CHANGE'
  | 'MATCH_RESULT';

export type CpuDifficulty = 'EASY' | 'NORMAL' | 'HARD' | 'EXPERT';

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
  bgmVolume: number;
  seVolume: number;
  screenShake: boolean;
  screenFlash: boolean;
  lcdGhosting: boolean;
  palette: PaletteId;
  shellColor: ShellColorId;
  touchSize: TouchSizeId;
  renderQuality: RenderQuality;
  showNetworkInfo: boolean;
  shooterAimMode: ShooterAimMode;
  keyBindings: KeyBindings;
}

export interface FusionCombinationRecord {
  gameRomId: GameRomId;
  rule1: RomId;
  rule2: RomId;
  title: string;
  timestamp: number;
}
