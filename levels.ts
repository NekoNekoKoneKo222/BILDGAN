import { StageId } from '../types/game';

export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  wallClipable?: boolean;
  vanishing?: boolean;
  lagPlatform?: boolean;
  crusher?: boolean;
  crusherRange?: number;
  crusherSpeed?: number;
  moving?: { dx: number; dy: number; speed: number };
  reflectWall?: boolean;
  autoRepair?: boolean;
  /** Visual vs hitbox desync (BROKEN FACTORY gimmick) */
  hitboxOffsetX?: number;
  hitboxOffsetY?: number;
  hitboxW?: number;
  hitboxH?: number;
  oneWay?: boolean;
}

export interface HazardDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'SPIKE' | 'FALLING_CEILING' | 'HOMING_SPIKE' | 'LASER_DELAYED' | 'VOID';
  trapId?: string;
  triggerRange?: number;
}

export interface EnemySpawnDef {
  id: string;
  x: number;
  y: number;
  kind: 'PATROL' | 'TURRET' | 'SPLITTER' | 'TELEPORTER' | 'MIMIC' | 'PATCH_DRONE' | 'DUMMY';
  hp: number;
  patrolRange?: number;
}

export interface PickupDef {
  id: string;
  x: number;
  y: number;
  kind: 'BYTE' | 'FAKE_HEAL' | 'CORE_SHIELD' | 'PURIFY';
  value: number;
  trapId?: string;
}

export interface CheckpointDef {
  id: string;
  x: number;
  y: number;
  moving?: boolean;
  trapId?: string;
}

export interface ZoneDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'MOD_SUPPRESS' | 'GRAVITY_INVERT' | 'FAKE_FREEZE' | 'HINT';
  text?: string;
}

export interface WarpDoorDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  targetX: number;
  targetY: number;
  wrongWarp?: boolean;
}

export interface GoalDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'NORMAL' | 'GLITCH_SECRET' | 'FAKE';
  runaway?: boolean;
  trapId?: string;
}

export interface BossArenaDef {
  triggerX: number;
  lockWallX: number;
  bossSpawnX: number;
  bossSpawnY: number;
  bossKind: 'DUMMY_CORE' | 'HITBOX_MAN' | 'LAG_MAN' | 'PATCH_MAN' | 'SYSTEM_GUARDIAN';
  bossName: string;
  bossMaxHp: number;
}

export interface StageLevelData {
  id: StageId;
  name: string;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  theme: {
    bgTop: string;
    bgBottom: string;
    gridColor: string;
    tileFill: string;
    tileEdge: string;
    accent: string;
  };
  platforms: PlatformDef[];
  hazards: HazardDef[];
  enemies: EnemySpawnDef[];
  pickups: PickupDef[];
  checkpoints: CheckpointDef[];
  zones: ZoneDef[];
  warpDoors: WarpDoorDef[];
  goals: GoalDef[];
  boss?: BossArenaDef;
}

export function buildStageLevel(stageId: StageId): StageLevelData {
  switch (stageId) {
    case 'TUTORIAL':
      return {
        id: 'TUTORIAL',
        name: 'STAGE 00: DEBUG ZONE',
        width: 2800,
        height: 540,
        spawnX: 80,
        spawnY: 380,
        theme: {
          bgTop: '#08090f',
          bgBottom: '#131320',
          gridColor: 'rgba(148,163,184,0.08)',
          tileFill: '#1a1d2b',
          tileEdge: '#64748b',
          accent: '#e2e8f0',
        },
        platforms: [
          { id: 't_g1', x: 0, y: 450, w: 620, h: 90 },
          { id: 't_p1', x: 250, y: 360, w: 120, h: 24 },
          { id: 't_g2', x: 700, y: 450, w: 580, h: 90 },
          { id: 't_p2', x: 880, y: 350, w: 130, h: 24 },
          { id: 't_g3', x: 1360, y: 450, w: 640, h: 90 },
          // Wall-clippable shortcut wall!
          { id: 't_clip', x: 1580, y: 270, w: 28, h: 180, wallClipable: true },
          { id: 't_roof', x: 1460, y: 240, w: 320, h: 30 },
          { id: 't_high', x: 1630, y: 170, w: 180, h: 22 },
          // Boss arena floor
          { id: 't_boss', x: 2060, y: 450, w: 740, h: 90 },
          { id: 't_bp1', x: 2220, y: 340, w: 120, h: 22, oneWay: true },
        ],
        hazards: [
          { id: 't_h1', x: 430, y: 140, w: 70, h: 48, kind: 'FALLING_CEILING', trapId: 'TRAP_FALLING_CEILING' },
          { id: 't_s1', x: 780, y: 430, w: 48, h: 20, kind: 'SPIKE' },
          { id: 't_s2', x: 1510, y: 430, w: 56, h: 20, kind: 'SPIKE' },
        ],
        enemies: [
          { id: 't_e1', x: 1020, y: 410, kind: 'PATROL', hp: 3, patrolRange: 140 },
          { id: 't_e2', x: 1750, y: 410, kind: 'TURRET', hp: 4 },
        ],
        pickups: [
          { id: 't_b1', x: 290, y: 320, kind: 'BYTE', value: 15 },
          { id: 't_fh1', x: 930, y: 310, kind: 'FAKE_HEAL', value: 10, trapId: 'TRAP_FAKE_HEAL' },
          { id: 't_b2', x: 1680, y: 390, kind: 'BYTE', value: 25 },
          { id: 't_b3', x: 1700, y: 130, kind: 'BYTE', value: 30 },
          { id: 't_pur', x: 1920, y: 410, kind: 'PURIFY', value: 25 },
        ],
        checkpoints: [
          { id: 't_cp1', x: 1180, y: 402, moving: true, trapId: 'TRAP_MOVING_CHECKPOINT' },
          { id: 't_cp2', x: 1980, y: 402 },
        ],
        zones: [
          { id: 't_z1', x: 60, y: 260, w: 240, h: 80, kind: 'HINT', text: 'A/D:移動 SPACE:ジャンプ J:攻撃 SHIFT:ダッシュ' },
          { id: 't_z2', x: 400, y: 240, w: 220, h: 80, kind: 'HINT', text: '頭上注意：ジャンプに反応する天井がある' },
          { id: 't_z3', x: 1430, y: 300, w: 200, h: 80, kind: 'HINT', text: '紫の薄い壁に密着+SHIFTで壁抜け(WALL CLIP)' },
        ],
        warpDoors: [
          { id: 't_wd1', x: 1720, y: 114, w: 36, h: 56, targetX: 2080, targetY: 380, wrongWarp: true },
        ],
        goals: [
          { id: 't_goal', x: 2680, y: 386, w: 40, h: 64, kind: 'NORMAL' },
        ],
        boss: {
          triggerX: 2120,
          lockWallX: 2060,
          bossSpawnX: 2520,
          bossSpawnY: 380,
          bossKind: 'DUMMY_CORE',
          bossName: 'DUMMY CORE',
          bossMaxHp: 20,
        },
      };

    case 'BROKEN_FACTORY':
      return {
        id: 'BROKEN_FACTORY',
        name: 'STAGE 01: BROKEN FACTORY',
        width: 3900,
        height: 540,
        spawnX: 70,
        spawnY: 380,
        theme: {
          bgTop: '#070b14',
          bgBottom: '#121c2e',
          gridColor: 'rgba(96,165,250,0.09)',
          tileFill: '#182438',
          tileEdge: '#60a5fa',
          accent: '#60a5fa',
        },
        platforms: [
          { id: 'bf_g1', x: 0, y: 450, w: 540, h: 90 },
          // Desynced visual/hitbox platform!
          { id: 'bf_desync1', x: 610, y: 390, w: 140, h: 24, hitboxOffsetX: 35, hitboxOffsetY: -6 },
          { id: 'bf_van1', x: 840, y: 350, w: 110, h: 22, vanishing: true },
          { id: 'bf_g2', x: 1020, y: 450, w: 660, h: 90 },
          // Crusher ceiling & pillars
          { id: 'bf_cr1', x: 1180, y: 120, w: 80, h: 120, crusher: true, crusherRange: 210, crusherSpeed: 2.3 },
          { id: 'bf_cr2', x: 1380, y: 120, w: 80, h: 120, crusher: true, crusherRange: 210, crusherSpeed: 2.9 },
          // Clippable maintenance shutter for BUG shortcut!
          { id: 'bf_clip', x: 1650, y: 260, w: 28, h: 190, wallClipable: true },
          { id: 'bf_top_bridge', x: 1580, y: 230, w: 420, h: 30 },
          // Upper secret route & reflecting wall section
          { id: 'bf_up1', x: 1730, y: 160, w: 180, h: 22 },
          { id: 'bf_g3', x: 1720, y: 450, w: 720, h: 90 },
          { id: 'bf_ref', x: 2260, y: 320, w: 24, h: 130, reflectWall: true },
          { id: 'bf_p_mid', x: 2520, y: 380, w: 130, h: 24, moving: { dx: 90, dy: 0, speed: 1.5 } },
          { id: 'bf_g4', x: 2740, y: 450, w: 360, h: 90 },
          // Boss arena
          { id: 'bf_boss_floor', x: 3160, y: 450, w: 740, h: 90 },
          { id: 'bf_bp1', x: 3290, y: 335, w: 120, h: 22, oneWay: true },
          { id: 'bf_bp2', x: 3560, y: 335, w: 120, h: 22, oneWay: true },
          // High secret shelf above boss arena
          { id: 'bf_secret_ledge', x: 3180, y: 140, w: 160, h: 22 },
        ],
        hazards: [
          { id: 'bf_s1', x: 430, y: 430, w: 56, h: 20, kind: 'SPIKE' },
          { id: 'bf_hs1', x: 1920, y: 430, w: 44, h: 20, kind: 'HOMING_SPIKE', trapId: 'TRAP_HOMING_SPIKE', triggerRange: 200 },
          { id: 'bf_s2', x: 2320, y: 430, w: 70, h: 20, kind: 'SPIKE' },
          { id: 'bf_fc1', x: 2820, y: 110, w: 80, h: 48, kind: 'FALLING_CEILING', trapId: 'TRAP_FALLING_CEILING' },
        ],
        enemies: [
          { id: 'bf_e1', x: 310, y: 410, kind: 'PATROL', hp: 4, patrolRange: 110 },
          { id: 'bf_e2', x: 1100, y: 410, kind: 'TURRET', hp: 5 },
          { id: 'bf_e3', x: 2150, y: 410, kind: 'SPLITTER', hp: 6 },
          { id: 'bf_e4', x: 2920, y: 410, kind: 'PATROL', hp: 5, patrolRange: 100 },
        ],
        pickups: [
          { id: 'bf_b1', x: 670, y: 345, kind: 'BYTE', value: 25 },
          { id: 'bf_fh1', x: 1520, y: 405, kind: 'FAKE_HEAL', value: 15, trapId: 'TRAP_FAKE_HEAL' },
          { id: 'bf_b2', x: 1800, y: 120, kind: 'BYTE', value: 45 },
          { id: 'bf_sh1', x: 2000, y: 185, kind: 'CORE_SHIELD', value: 1 },
          { id: 'bf_pur', x: 2980, y: 410, kind: 'PURIFY', value: 30 },
        ],
        checkpoints: [
          { id: 'bf_cp1', x: 1040, y: 402 },
          { id: 'bf_cp2', x: 2050, y: 402, moving: true, trapId: 'TRAP_MOVING_CHECKPOINT' },
          { id: 'bf_cp3', x: 3060, y: 402 },
        ],
        zones: [
          { id: 'bf_z1', x: 560, y: 270, w: 220, h: 70, kind: 'HINT', text: '注意：見た目と当たり判定がズレた足場が存在' },
          { id: 'bf_z2', x: 1550, y: 310, w: 190, h: 70, kind: 'HINT', text: 'シャッターはWALL CLIPで通り抜け可能' },
        ],
        warpDoors: [
          { id: 'bf_wd1', x: 1840, y: 104, w: 36, h: 56, targetX: 3220, targetY: 90, wrongWarp: true },
        ],
        goals: [
          { id: 'bf_goal', x: 3800, y: 386, w: 40, h: 64, kind: 'NORMAL' },
          { id: 'bf_secret_goal', x: 3260, y: 76, w: 40, h: 64, kind: 'GLITCH_SECRET' },
        ],
        boss: {
          triggerX: 3220,
          lockWallX: 3160,
          bossSpawnX: 3640,
          bossSpawnY: 360,
          bossKind: 'HITBOX_MAN',
          bossName: 'HITBOX MAN',
          bossMaxHp: 45,
        },
      };

    case 'LAG_SERVER':
      return {
        id: 'LAG_SERVER',
        name: 'STAGE 02: LAG SERVER',
        width: 4100,
        height: 540,
        spawnX: 70,
        spawnY: 380,
        theme: {
          bgTop: '#0b0714',
          bgBottom: '#1a102b',
          gridColor: 'rgba(192,132,252,0.09)',
          tileFill: '#1e1633',
          tileEdge: '#c084fc',
          accent: '#c084fc',
        },
        platforms: [
          { id: 'ls_g1', x: 0, y: 450, w: 480, h: 90 },
          { id: 'ls_lag1', x: 560, y: 400, w: 120, h: 22, lagPlatform: true },
          { id: 'ls_lag2', x: 750, y: 350, w: 120, h: 22, lagPlatform: true },
          { id: 'ls_lag3', x: 940, y: 310, w: 120, h: 22, lagPlatform: true },
          { id: 'ls_g2', x: 1120, y: 450, w: 720, h: 90 },
          { id: 'ls_p_up', x: 1440, y: 340, w: 140, h: 22 },
          { id: 'ls_p_up2', x: 1620, y: 240, w: 160, h: 22 },
          { id: 'ls_clip', x: 1780, y: 270, w: 28, h: 180, wallClipable: true },
          { id: 'ls_g3', x: 1920, y: 450, w: 660, h: 90 },
          { id: 'ls_mov1', x: 2660, y: 380, w: 130, h: 22, moving: { dx: 0, dy: -100, speed: 1.7 } },
          { id: 'ls_g4', x: 2860, y: 450, w: 420, h: 90 },
          // Boss arena
          { id: 'ls_boss', x: 3360, y: 450, w: 740, h: 90 },
          { id: 'ls_bp1', x: 3510, y: 330, w: 130, h: 22, oneWay: true },
          { id: 'ls_bp2', x: 3770, y: 330, w: 130, h: 22, oneWay: true },
          { id: 'ls_secret', x: 3420, y: 140, w: 150, h: 22 },
        ],
        hazards: [
          { id: 'ls_ld1', x: 1300, y: 120, w: 32, h: 330, kind: 'LASER_DELAYED', triggerRange: 260 },
          { id: 'ls_s1', x: 1550, y: 430, w: 64, h: 20, kind: 'SPIKE' },
          { id: 'ls_ld2', x: 2200, y: 120, w: 32, h: 330, kind: 'LASER_DELAYED', triggerRange: 260 },
          { id: 'ls_hs1', x: 2980, y: 430, w: 44, h: 20, kind: 'HOMING_SPIKE', trapId: 'TRAP_HOMING_SPIKE', triggerRange: 190 },
        ],
        enemies: [
          { id: 'ls_e1', x: 320, y: 410, kind: 'TELEPORTER', hp: 5 },
          { id: 'ls_e2', x: 1380, y: 410, kind: 'MIMIC', hp: 7 },
          { id: 'ls_e3', x: 2080, y: 410, kind: 'TELEPORTER', hp: 6 },
          { id: 'ls_e4', x: 2420, y: 410, kind: 'MIMIC', hp: 7 },
          { id: 'ls_e5', x: 3120, y: 410, kind: 'TURRET', hp: 6 },
        ],
        pickups: [
          { id: 'ls_b1', x: 980, y: 270, kind: 'BYTE', value: 30 },
          { id: 'ls_b2', x: 1680, y: 195, kind: 'BYTE', value: 45 },
          { id: 'ls_fh1', x: 2300, y: 405, kind: 'FAKE_HEAL', value: 15, trapId: 'TRAP_FAKE_HEAL' },
          { id: 'ls_pur', x: 3210, y: 410, kind: 'PURIFY', value: 35 },
        ],
        checkpoints: [
          { id: 'ls_cp1', x: 1150, y: 402 },
          { id: 'ls_cp2', x: 2000, y: 402 },
          { id: 'ls_cp3', x: 3250, y: 402 },
        ],
        zones: [
          { id: 'ls_ff1', x: 1960, y: 180, w: 280, h: 270, kind: 'FAKE_FREEZE' },
          { id: 'ls_z1', x: 520, y: 240, w: 260, h: 70, kind: 'HINT', text: '遅延足場：乗ってからワンテンポ遅れて落下' },
        ],
        warpDoors: [
          { id: 'ls_wd1', x: 1700, y: 184, w: 36, h: 56, targetX: 3450, targetY: 90, wrongWarp: true },
        ],
        goals: [
          { id: 'ls_goal', x: 4000, y: 386, w: 40, h: 64, kind: 'NORMAL' },
          { id: 'ls_secret_goal', x: 3500, y: 76, w: 40, h: 64, kind: 'GLITCH_SECRET' },
        ],
        boss: {
          triggerX: 3420,
          lockWallX: 3360,
          bossSpawnX: 3840,
          bossSpawnY: 360,
          bossKind: 'LAG_MAN',
          bossName: 'LAG MAN',
          bossMaxHp: 60,
        },
      };

    case 'PATCH_FACILITY':
      return {
        id: 'PATCH_FACILITY',
        name: 'STAGE 03: PATCH FACILITY',
        width: 4300,
        height: 540,
        spawnX: 70,
        spawnY: 380,
        theme: {
          bgTop: '#06110c',
          bgBottom: '#0d2219',
          gridColor: 'rgba(74,222,128,0.08)',
          tileFill: '#12291f',
          tileEdge: '#4ade80',
          accent: '#4ade80',
        },
        platforms: [
          { id: 'pf_g1', x: 0, y: 450, w: 560, h: 90 },
          { id: 'pf_van1', x: 630, y: 390, w: 120, h: 22, vanishing: true },
          { id: 'pf_g2', x: 830, y: 450, w: 740, h: 90 },
          { id: 'pf_ceil', x: 860, y: 90, w: 700, h: 40 }, // Gravity inversion ceiling!
          { id: 'pf_rep', x: 1460, y: 270, w: 28, h: 180, autoRepair: true, wallClipable: true },
          { id: 'pf_g3', x: 1650, y: 450, w: 780, h: 90 },
          { id: 'pf_up1', x: 1800, y: 330, w: 140, h: 22 },
          { id: 'pf_up2', x: 2020, y: 230, w: 150, h: 22 },
          { id: 'pf_g4', x: 2520, y: 450, w: 880, h: 90 },
          { id: 'pf_cr1', x: 2740, y: 120, w: 76, h: 120, crusher: true, crusherRange: 210, crusherSpeed: 3.1 },
          { id: 'pf_ref', x: 3060, y: 320, w: 24, h: 130, reflectWall: true },
          // Boss Arena
          { id: 'pf_boss', x: 3500, y: 450, w: 800, h: 90 },
          { id: 'pf_bp1', x: 3650, y: 330, w: 120, h: 22, oneWay: true },
          { id: 'pf_bp2', x: 3940, y: 330, w: 120, h: 22, oneWay: true },
          { id: 'pf_secret', x: 3550, y: 135, w: 150, h: 22 },
        ],
        hazards: [
          { id: 'pf_s1', x: 420, y: 430, w: 60, h: 20, kind: 'SPIKE' },
          { id: 'pf_s2', x: 1120, y: 430, w: 140, h: 20, kind: 'SPIKE' },
          { id: 'pf_hs1', x: 2920, y: 430, w: 48, h: 20, kind: 'HOMING_SPIKE', trapId: 'TRAP_HOMING_SPIKE', triggerRange: 210 },
          { id: 'pf_ld1', x: 3220, y: 120, w: 32, h: 330, kind: 'LASER_DELAYED', triggerRange: 240 },
        ],
        enemies: [
          { id: 'pf_e1', x: 310, y: 410, kind: 'PATCH_DRONE', hp: 6, patrolRange: 120 },
          { id: 'pf_e2', x: 1350, y: 410, kind: 'SPLITTER', hp: 7 },
          { id: 'pf_e3', x: 1900, y: 410, kind: 'PATCH_DRONE', hp: 6, patrolRange: 180 },
          { id: 'pf_e4', x: 2240, y: 410, kind: 'MIMIC', hp: 8 },
          { id: 'pf_e5', x: 2640, y: 410, kind: 'TELEPORTER', hp: 7 },
        ],
        pickups: [
          { id: 'pf_b1', x: 1180, y: 160, kind: 'BYTE', value: 45 },
          { id: 'pf_sh1', x: 2080, y: 185, kind: 'CORE_SHIELD', value: 1 },
          { id: 'pf_fh1', x: 2840, y: 405, kind: 'FAKE_HEAL', value: 20, trapId: 'TRAP_FAKE_HEAL' },
          { id: 'pf_pur', x: 3340, y: 410, kind: 'PURIFY', value: 40 },
        ],
        checkpoints: [
          { id: 'pf_cp1', x: 850, y: 402 },
          { id: 'pf_cp2', x: 1700, y: 402 },
          { id: 'pf_cp3', x: 3390, y: 402 },
        ],
        zones: [
          { id: 'pf_gz1', x: 940, y: 130, w: 460, h: 320, kind: 'GRAVITY_INVERT' },
          { id: 'pf_ms1', x: 1740, y: 150, w: 540, h: 300, kind: 'MOD_SUPPRESS' },
          { id: 'pf_z1', x: 940, y: 270, w: 260, h: 70, kind: 'HINT', text: '重力反転ゾーン / 紫エリアはMOD封印' },
        ],
        warpDoors: [
          { id: 'pf_wd1', x: 2110, y: 174, w: 36, h: 56, targetX: 3580, targetY: 85, wrongWarp: true },
        ],
        goals: [
          { id: 'pf_fake_goal', x: 3360, y: 386, w: 40, h: 64, kind: 'FAKE', trapId: 'TRAP_RUNAWAY_GOAL' },
          { id: 'pf_goal', x: 4170, y: 386, w: 40, h: 64, kind: 'NORMAL', runaway: true, trapId: 'TRAP_RUNAWAY_GOAL' },
          { id: 'pf_secret_goal', x: 3620, y: 71, w: 40, h: 64, kind: 'GLITCH_SECRET' },
        ],
        boss: {
          triggerX: 3560,
          lockWallX: 3500,
          bossSpawnX: 4020,
          bossSpawnY: 360,
          bossKind: 'PATCH_MAN',
          bossName: 'PATCH MAN',
          bossMaxHp: 80,
        },
      };

    case 'TRAINING':
      return {
        id: 'TRAINING',
        name: 'SANDBOX: TRAINING ROOM',
        width: 1800,
        height: 540,
        spawnX: 100,
        spawnY: 380,
        theme: {
          bgTop: '#090b10',
          bgBottom: '#141822',
          gridColor: 'rgba(148,163,184,0.1)',
          tileFill: '#1b202c',
          tileEdge: '#94a3b8',
          accent: '#e2e8f0',
        },
        platforms: [
          { id: 'tr_g1', x: 0, y: 450, w: 1800, h: 90 },
          { id: 'tr_p1', x: 320, y: 340, w: 140, h: 22, oneWay: true },
          { id: 'tr_p2', x: 520, y: 240, w: 160, h: 22, oneWay: true },
          { id: 'tr_clip', x: 1040, y: 260, w: 28, h: 190, wallClipable: true },
          { id: 'tr_top', x: 960, y: 230, w: 300, h: 30 },
          { id: 'tr_ref', x: 1420, y: 310, w: 24, h: 140, reflectWall: true },
        ],
        hazards: [
          { id: 'tr_s1', x: 740, y: 430, w: 72, h: 20, kind: 'SPIKE' },
        ],
        enemies: [
          { id: 'tr_d1', x: 460, y: 410, kind: 'DUMMY', hp: 999 },
          { id: 'tr_d2', x: 1240, y: 410, kind: 'DUMMY', hp: 999 },
          { id: 'tr_d3', x: 1520, y: 410, kind: 'TURRET', hp: 10 },
        ],
        pickups: [
          { id: 'tr_b1', x: 580, y: 195, kind: 'BYTE', value: 10 },
          { id: 'tr_sh1', x: 370, y: 295, kind: 'CORE_SHIELD', value: 1 },
          { id: 'tr_pur', x: 1150, y: 410, kind: 'PURIFY', value: 100 },
        ],
        checkpoints: [{ id: 'tr_cp1', x: 200, y: 402 }],
        zones: [
          { id: 'tr_z1', x: 120, y: 260, w: 360, h: 80, kind: 'HINT', text: 'トレーニング空間：QでMOD / EでBUG / CでCHEATを自由に実験' },
          { id: 'tr_z2', x: 920, y: 290, w: 200, h: 70, kind: 'HINT', text: '壁抜け練習壁 & 浄化端末' },
        ],
        warpDoors: [
          { id: 'tr_wd1', x: 1180, y: 174, w: 36, h: 56, targetX: 160, targetY: 360, wrongWarp: true },
        ],
        goals: [
          { id: 'tr_goal', x: 1680, y: 386, w: 40, h: 64, kind: 'NORMAL' },
        ],
      };

    case 'ANTICHEAT_CORE':
      return {
        id: 'ANTICHEAT_CORE',
        name: 'ALERT 100%: ANTI-CHEAT CORE',
        width: 1500,
        height: 540,
        spawnX: 90,
        spawnY: 380,
        theme: {
          bgTop: '#140507',
          bgBottom: '#26080d',
          gridColor: 'rgba(248,113,113,0.1)',
          tileFill: '#290d12',
          tileEdge: '#f87171',
          accent: '#f87171',
        },
        platforms: [
          { id: 'ac_g1', x: 0, y: 450, w: 1500, h: 90 },
          { id: 'ac_p1', x: 340, y: 335, w: 140, h: 22, oneWay: true },
          { id: 'ac_p2', x: 660, y: 270, w: 160, h: 22, oneWay: true },
          { id: 'ac_p3', x: 1000, y: 335, w: 140, h: 22, oneWay: true },
        ],
        hazards: [],
        enemies: [],
        pickups: [
          { id: 'ac_sh1', x: 160, y: 410, kind: 'CORE_SHIELD', value: 1 },
        ],
        checkpoints: [{ id: 'ac_cp1', x: 110, y: 402 }],
        zones: [
          { id: 'ac_z1', x: 120, y: 260, w: 300, h: 70, kind: 'HINT', text: '警告：SYSTEM GUARDIANを撃破し監視を破壊せよ' },
        ],
        warpDoors: [],
        goals: [
          { id: 'ac_goal', x: 1400, y: 386, w: 40, h: 64, kind: 'NORMAL' },
        ],
        boss: {
          triggerX: 280,
          lockWallX: 40,
          bossSpawnX: 1180,
          bossSpawnY: 320,
          bossKind: 'SYSTEM_GUARDIAN',
          bossName: 'SYSTEM GUARDIAN',
          bossMaxHp: 100,
        },
      };
  }
}
