import { fuseRoms, getEligibleRandomRomIds } from './fusion';
import { GAME_ROM_MAP } from './gameRoms';
import { MAP_BY_ID } from './maps';
import { ModeEngineContext } from './modes/shared';
import {
  damageRunMonster,
  emitRunNoise,
  initRunWorld,
  stepRunMode,
  tryCloneRunMonster,
} from './modes/runMode';
import { initSportsWorld, stepSportsModes } from './modes/sportsModes';
import { initWorkWorld, stepWorkModes } from './modes/workModes';
import { initPuzzleWorld, stepPuzzleModes } from './modes/puzzleModes';
import {
  initSpecialWorld,
  paintTerritoryRadius,
  stepSpecialModes,
} from './modes/specialModes';
import { ROM_MAP } from './roms';
import {
  ARENA_H,
  ARENA_W,
  ActionId,
  BallEntity,
  BombEntity,
  BuildBlockEntity,
  BulletEntity,
  CloneEntity,
  CoinEntity,
  FIXED_DT,
  FarmPlotEntity,
  FishEntity,
  FusedRules,
  GRID_COLS,
  GRID_ROWS,
  GameRomId,
  GameSnapshot,
  MAX_BLOCKS_PER_PLAYER,
  MAX_BOMBS_PER_PLAYER,
  MAX_BULLETS_TOTAL,
  MAX_COINS_TOTAL,
  MAX_COPIES_PER_PLAYER,
  MAX_PARTICLES_TOTAL,
  MAX_TRAPS_PER_PLAYER,
  MapId,
  ModeExtraState,
  OreNodeEntity,
  ParticleEntity,
  PlayerInput,
  PlayerState,
  PortalEntity,
  ROUND_DURATION_SEC,
  RomId,
  RunMode,
  RunMonsterType,
  RunStageId,
  ShooterAimMode,
  SoundEvent,
  TILE_SIZE,
  TileType,
  TrapEntity,
  WorldObstacle,
} from './types';

export const SKI_COURSE_LEN = 960;
export const SKI_FINISH_Y = 910;
export const CLIMB_TOWER_H = 440;
export const CLIMB_SUMMIT_Y = 26;

export interface EngineOptions {
  gameRomId?: GameRomId;
  mapId: MapId;
  slot1: RomId;
  slot2: RomId;
  round?: number;
  roundsWon?: [number, number];
  roundsToWin?: number;
  matchTimeLeft?: number;
  roundDurationOverride?: number;
  gameSpeed?: number;
  p1Name?: string;
  p2Name?: string;
  p1Cpu?: boolean;
  p2Cpu?: boolean;
  seed?: number;
  overrideMaxHp?: number;
  runStageId?: RunStageId;
  runMonsterType?: RunMonsterType;
  runMode?: RunMode;
  runMonsterAiEnabled?: boolean;
  shooterAimMode?: ShooterAimMode;
}

export class GameEngine implements ModeEngineContext {
  public tick = 0;
  public gameRomId: GameRomId;
  public seed: number;
  public round: number;
  public roundsWon: [number, number];
  public roundsToWin: number;
  public roundTimeLeft: number;
  public matchTimeLeft: number;
  public mapId: MapId;
  public slot1: RomId;
  public slot2: RomId;
  public randomAddedIds: RomId[] = [];
  public rules: FusedRules;
  public players: [PlayerState, PlayerState];

  // Shared Object Pool
  public bullets: BulletEntity[] = [];
  public bombs: BombEntity[] = [];
  public blocks: BuildBlockEntity[] = [];
  public portals: PortalEntity[] = [];
  public clones: CloneEntity[] = [];
  public traps: TrapEntity[] = [];
  public coins: CoinEntity[] = [];
  public balls: BallEntity[] = [];
  public fishes: FishEntity[] = [];
  public farmPlots: FarmPlotEntity[] = [];
  public ores: OreNodeEntity[] = [];
  public obstacles: WorldObstacle[] = [];
  public mazeGrid?: number[][];
  public mazeExit?: { x: number; y: number };
  public modeData: ModeExtraState = {};
  public staticVersion = 1;
  public gameSpeed = 1;
  public shooterAimMode: ShooterAimMode = 'MOVE_DIR';
  public goalCooldown = 0;
  public serveOwner: 0 | 1 = 0;
  public particles: ParticleEntity[] = [];
  public brokenTiles = new Set<string>();

  public roundWinner: 0 | 1 | 'DRAW' | null = null;
  public roundEndReason: string | null = null;
  public randomBannerTimer = 0;
  public lastRandomRomName: string | null = null;
  public screenShake = 0;
  public screenFlash = 0;
  public events: SoundEvent[] = [];

  private nextEntityId = 1;
  private rngState: number;
  private coinSpawnTimer = 1.2;
  private nextRandomTriggerTime = ROUND_DURATION_SEC - 10;
  private nextRandomItemTime = 8.0;
  private overrideMaxHp?: number;
  private roundDurationOverride?: number;
  private runStageId?: RunStageId;
  private runMonsterType?: RunMonsterType;
  private runMode?: RunMode;
  private runMonsterAiEnabled?: boolean;

  constructor(opts: EngineOptions) {
    this.gameRomId = opts.gameRomId ?? 'GAME_001';
    const gameMod = GAME_ROM_MAP[this.gameRomId] ?? GAME_ROM_MAP.GAME_001;
    this.round = opts.round ?? 1;
    this.roundsToWin = opts.roundsToWin ?? gameMod.defaultRoundsToWin;
    this.roundsWon = opts.roundsWon ? ([...opts.roundsWon] as [number, number]) : [0, 0];
    this.roundDurationOverride = opts.roundDurationOverride;
    this.roundTimeLeft = opts.roundDurationOverride ?? gameMod.defaultDurationSec;
    this.matchTimeLeft = opts.matchTimeLeft ?? 300;
    this.gameSpeed = Math.max(0.5, Math.min(2.0, opts.gameSpeed ?? 1));
    this.shooterAimMode = opts.shooterAimMode ?? 'MOVE_DIR';
    this.mapId = opts.mapId;
    this.slot1 = opts.slot1;
    this.slot2 = opts.slot2;
    this.overrideMaxHp = opts.overrideMaxHp;
    this.runStageId = opts.runStageId;
    this.runMonsterType = opts.runMonsterType;
    this.runMode = opts.runMode;
    this.runMonsterAiEnabled = opts.runMonsterAiEnabled;
    this.seed = (opts.seed ?? 133742) >>> 0 || 1;
    this.rngState = this.seed;
    this.rules = fuseRoms(this.slot1, this.slot2, [], this.gameRomId);
    if (this.overrideMaxHp !== undefined) {
      this.rules.maxHp = this.overrideMaxHp;
    }

    this.players = [
      this.createPlayer(0, opts.p1Name ?? 'P1', Boolean(opts.p1Cpu), 24, 60, 1),
      this.createPlayer(1, opts.p2Name ?? 'P2', Boolean(opts.p2Cpu), 128, 60, -1),
    ];

    this.initGenreWorld();
  }

  public allocId(): number {
    return this.nextEntityId++;
  }

  public endRoundWithWinner(winner: 0 | 1 | 'DRAW', reason: string): void {
    if (this.roundWinner !== null) return;
    this.roundWinner = winner;
    this.roundEndReason = reason;
    if (winner === 0 || winner === 1) {
      this.roundsWon[winner]++;
    }
  }

  public applyGenreStun(
    attackerId: 0 | 1,
    targetId: 0 | 1,
    duration: number,
    pushX = 0,
    pushY = 0
  ): void {
    const target = this.players[targetId];
    if (!target.alive || target.escaped || target.invulnTimer > 0) return;
    if (target.stunImmunity <= 0) {
      target.stunTimer = Math.max(target.stunTimer, duration);
    }
    target.vx += pushX;
    target.vy += pushY;
    target.invulnTimer = 0.45;
    target.hitFlashTimer = 0.22;
    this.events.push({ type: 'hit' });

    if (this.rules.swapOnHit && attackerId !== targetId) {
      const attacker = this.players[attackerId];
      if (attacker.swapCooldown <= 0 && target.swapCooldown <= 0 && attacker.alive && !attacker.escaped) {
        const ax = attacker.x;
        const ay = attacker.y;
        attacker.x = target.x;
        attacker.y = target.y;
        target.x = ax;
        target.y = ay;
        attacker.swapCooldown = 0.65;
        target.swapCooldown = 0.65;
        this.events.push({ type: 'swap' });
      }
    }
  }

  private getGameNum(): number {
    return GAME_ROM_MAP[this.gameRomId]?.num ?? 1;
  }

  public rand(): number {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 0xffffffff;
  }

  private createPlayer(
    id: 0 | 1,
    name: string,
    isCpu: boolean,
    x: number,
    y: number,
    facing: 1 | -1
  ): PlayerState {
    return {
      id,
      name,
      isCpu,
      connected: true,
      x,
      y,
      vx: 0,
      vy: 0,
      w: 8,
      h: 10,
      facing,
      facingY: 0,
      angle: 0,
      speed: 0,
      gravityDir: 1,
      grounded: false,
      hp: this.rules.maxHp,
      maxHp: this.rules.maxHp,
      points: this.gameRomId === 'GAME_005' ? 3 : 0,
      lap: 1,
      checkpoint: 0,
      progress: 0,
      seeds: this.gameRomId === 'GAME_005' ? 3 : 0,
      carryingOreValue: 0,
      carryingOreCount: 0,
      fishCount: 0,
      fishingTimer: 0,
      biteTimer: 0,
      isFishing: false,
      stunTimer: 0,
      stunImmunity: 0,
      boostTimer: 0,
      ammo: this.rules.maxAmmo,
      maxAmmo: this.rules.maxAmmo,
      ammoTimer: 0,
      scale: 1,
      selectedActionIndex: 0,
      actionCooldown: 0,
      bCooldown: 0,
      swordTimer: 0,
      tackleTimer: 0,
      evadeTimer: 0,
      racketTimer: 0,
      invulnTimer: 0.4,
      hitFlashTimer: 0,
      lightFlashTimer: 0,
      gravityCooldown: 0,
      portalCooldown: 0,
      swapCooldown: 0,
      timeStamina: 3.0,
      timeActive: false,
      crouching: false,
      alive: true,
      escaped: false,
      stamina: 100,
      carryKind: '',
      carryData: 0,
      cursorX: 0,
      cursorY: 0,
      prevA: false,
      prevB: false,
      prevSelect: false,
      prevUp: false,
      prevDown: false,
      prevLeft: false,
      prevRight: false,
      history: [],
    };
  }

  private initGenreWorld(): void {
    this.bullets = [];
    this.bombs = [];
    this.blocks = [];
    this.portals = [];
    this.clones = [];
    this.traps = [];
    this.coins = [];
    this.balls = [];
    this.fishes = [];
    this.farmPlots = [];
    this.ores = [];
    this.obstacles = [];
    this.mazeGrid = undefined;
    this.mazeExit = undefined;
    this.modeData = {
      runStageId: this.runStageId ?? 'LABORATORY',
      runMonsterType: this.runMonsterType ?? 'CHASER',
      runMode: this.runMode ?? 'NORMAL',
      runMonsterAiEnabled: this.runMonsterAiEnabled ?? true,
    };
    this.brokenTiles.clear();
    this.goalCooldown = 0;
    this.staticVersion++;

    const num = this.getGameNum();
    if (num === 50) {
      initRunWorld(this);
      return;
    }
    if (num >= 11 && num <= 18) {
      initSportsWorld(this);
      return;
    }
    if (num >= 19 && num <= 28) {
      initWorkWorld(this);
      return;
    }
    if (num >= 29 && num <= 36) {
      initPuzzleWorld(this);
      return;
    }
    if (num >= 37 && num <= 49) {
      initSpecialWorld(this);
      return;
    }

    const p0 = this.players[0];
    const p1 = this.players[1];

    switch (this.gameRomId) {
      case 'GAME_001': {
        const map = MAP_BY_ID[this.mapId];
        p0.x = map.spawns[0].x;
        p0.y = map.spawns[0].y;
        p1.x = map.spawns[1].x;
        p1.y = map.spawns[1].y;
        break;
      }
      case 'GAME_002': {
        // SKI: vertical course 0..960
        p0.x = 56;
        p0.y = 24;
        p1.x = 96;
        p1.y = 24;
        for (let rowY = 76; rowY < SKI_FINISH_Y - 30; rowY += 34) {
          const count = 2 + Math.floor(this.rand() * 2);
          for (let i = 0; i < count; i++) {
            const ox = 14 + Math.floor(this.rand() * 124);
            const r = this.rand();
            const kind: WorldObstacle['kind'] = r < 0.5 ? 'TREE' : r < 0.8 ? 'ROCK' : 'RAMP';
            this.obstacles.push({
              id: this.nextEntityId++,
              x: ox,
              y: rowY + Math.floor(this.rand() * 16),
              w: kind === 'RAMP' ? 12 : 8,
              h: kind === 'RAMP' ? 8 : 8,
              kind,
            });
          }
        }
        break;
      }
      case 'GAME_003': {
        // RACE: top-down circuit around center island (46..114, 38..82)
        p0.x = 74;
        p0.y = 92;
        p0.angle = 0;
        p1.x = 74;
        p1.y = 102;
        p1.angle = 0;
        p0.lap = 1;
        p1.lap = 1;
        p0.checkpoint = 0;
        p1.checkpoint = 0;
        break;
      }
      case 'GAME_004': {
        // FISHING: top pier/shore (y < 46), water (y >= 50)
        p0.x = 40;
        p0.y = 28;
        p1.x = 112;
        p1.y = 28;
        for (let i = 0; i < 6; i++) {
          this.spawnFish();
        }
        break;
      }
      case 'GAME_005': {
        // FARM: 8 plots + 2 side stalls
        p0.x = 24;
        p0.y = 56;
        p1.x = 128;
        p1.y = 56;
        p0.points = 3;
        p1.points = 3;
        p0.seeds = 3;
        p1.seeds = 3;
        const coords = [
          [48, 28], [72, 28], [96, 28], [48, 52],
          [96, 52], [48, 76], [72, 76], [96, 76],
        ];
        for (const [fx, fy] of coords) {
          this.farmPlots.push({
            id: this.nextEntityId++,
            x: fx,
            y: fy,
            ownerId: null,
            stage: 0,
            growthTimer: 0,
            value: 4,
          });
        }
        break;
      }
      case 'GAME_006': {
        // TENNIS: P0 left court, P1 right court
        p0.x = 24;
        p0.y = 56;
        p1.x = 128;
        p1.y = 56;
        this.spawnTennisBall(0);
        break;
      }
      case 'GAME_007': {
        // CLIMB: 440px tall vertical tower
        p0.x = 32;
        p0.y = CLIMB_TOWER_H - 22;
        p1.x = 120;
        p1.y = CLIMB_TOWER_H - 22;
        // Build climbable tiers from bottom up
        for (let tierY = CLIMB_TOWER_H - 36; tierY >= CLIMB_SUMMIT_Y + 12; tierY -= 26) {
          const x1 = 14 + Math.floor(this.rand() * 44);
          const x2 = 82 + Math.floor(this.rand() * 44);
          const midX = 54 + Math.floor(this.rand() * 32);
          this.obstacles.push({
            id: this.nextEntityId++,
            x: x1,
            y: tierY,
            w: 32,
            h: 4,
            kind: 'PLATFORM',
          });
          this.obstacles.push({
            id: this.nextEntityId++,
            x: x2,
            y: tierY - 6,
            w: 32,
            h: 4,
            kind: 'PLATFORM',
          });
          if (this.rand() < 0.5) {
            this.obstacles.push({
              id: this.nextEntityId++,
              x: midX,
              y: tierY - 14,
              w: 24,
              h: 4,
              kind: 'PLATFORM',
            });
          }
        }
        // Summit platform
        this.obstacles.push({
          id: this.nextEntityId++,
          x: 48,
          y: CLIMB_SUMMIT_Y + 8,
          w: 64,
          h: 6,
          kind: 'PLATFORM',
        });
        break;
      }
      case 'GAME_008': {
        // MINING: underground tiles & ores
        p0.x = 24;
        p0.y = 14;
        p1.x = 128;
        p1.y = 14;
        for (let r = 3; r < GRID_ROWS - 1; r++) {
          for (let c = 1; c < GRID_COLS - 1; c++) {
            // Keep central entry shaft open
            if ((c === 9 || c === 10) && r < 6) continue;
            const roll = this.rand();
            const tier: 1 | 2 | 3 = roll < 0.12 ? 3 : roll < 0.35 ? 2 : 1;
            const val = tier === 3 ? 5 : tier === 2 ? 3 : 1;
            if (roll < 0.55) {
              this.ores.push({
                id: this.nextEntityId++,
                col: c,
                row: r,
                x: c * TILE_SIZE,
                y: r * TILE_SIZE,
                tier,
                value: val,
                mined: false,
              });
            }
          }
        }
        break;
      }
      case 'GAME_009': {
        // SOCCER: pitch 160x120
        p0.x = 32;
        p0.y = 56;
        p1.x = 120;
        p1.y = 56;
        this.balls.push({
          id: this.nextEntityId++,
          x: 80,
          y: 60,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          lastTouch: null,
          bouncesOnSide: [0, 0],
          portalCooldown: 0,
        });
        break;
      }
      case 'GAME_010': {
        // MAZE: 20x15 seeded symmetric solvable maze
        const grid = this.generateSymmetricMaze();
        this.mazeGrid = grid;
        this.mazeExit = { x: 76, y: 12 };
        p0.x = 12;
        p0.y = 104;
        p1.x = 140;
        p1.y = 104;
        break;
      }
    }
  }

  private generateSymmetricMaze(): number[][] {
    // 20x15 grid; generate guaranteed path from bottom-left (1,13) & bottom-right (18,13) to top center (9..10, 1)
    const grid: number[][] = Array.from({ length: GRID_ROWS }, (_, r) =>
      Array.from({ length: GRID_COLS }, (__, c) =>
        r === 0 || r === GRID_ROWS - 1 || c === 0 || c === GRID_COLS - 1 ? 1 : 2
      )
    );

    // Randomized DFS on left half (cols 1..9, odd coordinates) then mirror to right half
    const visited = new Set<string>();
    const carve = (r: number, c: number) => {
      grid[r][c] = 0;
      grid[r][GRID_COLS - 1 - c] = 0;
      visited.add(`${r},${c}`);
    };

    const stack: [number, number][] = [[13, 1]];
    carve(13, 1);

    const dirs = [
      [-2, 0],
      [2, 0],
      [0, -2],
      [0, 2],
    ];

    while (stack.length > 0) {
      const [cr, cc] = stack[stack.length - 1];
      const neighbors: [number, number, number, number][] = [];
      for (const [dr, dc] of dirs) {
        const nr = cr + dr;
        const nc = cc + dc;
        if (nr >= 1 && nr <= 13 && nc >= 1 && nc <= 9 && !visited.has(`${nr},${nc}`)) {
          neighbors.push([nr, nc, cr + dr / 2, cc + dc / 2]);
        }
      }
      if (neighbors.length === 0) {
        stack.pop();
        continue;
      }
      const [nr, nc, mr, mc] = neighbors[Math.floor(this.rand() * neighbors.length)];
      carve(mr, mc);
      carve(nr, nc);
      stack.push([nr, nc]);
    }

    // Open center exit & connect both halves cleanly
    grid[1][9] = 3;
    grid[1][10] = 3;
    grid[2][9] = 0;
    grid[2][10] = 0;
    grid[1][8] = 0;
    grid[1][11] = 0;
    // Extra symmetric loops for fun routing
    for (let k = 0; k < 4; k++) {
      const rr = 3 + Math.floor(this.rand() * 9);
      const cc = 2 + Math.floor(this.rand() * 7);
      grid[rr][cc] = 0;
      grid[rr][GRID_COLS - 1 - cc] = 0;
    }

    return grid;
  }

  private spawnFish(): void {
    const roll = this.rand();
    const sizeClass: 1 | 2 | 3 = roll < 0.15 ? 3 : roll < 0.45 ? 2 : 1;
    const value = sizeClass === 3 ? 5 : sizeClass === 2 ? 3 : 1;
    this.fishes.push({
      id: this.nextEntityId++,
      x: 16 + this.rand() * 128,
      y: 56 + this.rand() * 52,
      vx: (this.rand() > 0.5 ? 1 : -1) * (14 + this.rand() * 16),
      vy: (this.rand() - 0.5) * 10,
      sizeClass,
      value,
      portalCooldown: 0,
    });
  }

  private spawnTennisBall(serverId: 0 | 1): void {
    this.balls = [
      {
        id: this.nextEntityId++,
        x: serverId === 0 ? 36 : 124,
        y: 60,
        z: 10,
        vx: serverId === 0 ? 82 : -82,
        vy: (this.rand() - 0.5) * 32,
        vz: 36,
        lastTouch: serverId,
        bouncesOnSide: [0, 0],
        portalCooldown: 0,
      },
    ];
  }

  public resetForNextRound(newSlot1?: RomId, newSlot2?: RomId): void {
    if (newSlot1) this.slot1 = newSlot1;
    if (newSlot2) this.slot2 = newSlot2;
    this.randomAddedIds = [];
    this.rules = fuseRoms(this.slot1, this.slot2, [], this.gameRomId);
    if (this.overrideMaxHp !== undefined) {
      this.rules.maxHp = this.overrideMaxHp;
    }

    const gameMod = GAME_ROM_MAP[this.gameRomId] ?? GAME_ROM_MAP.GAME_001;
    this.tick = 0;
    this.roundTimeLeft = this.roundDurationOverride ?? gameMod.defaultDurationSec;
    this.nextRandomTriggerTime = this.roundTimeLeft - 10;
    this.nextRandomItemTime = 8.0;
    this.particles = [];
    this.roundWinner = null;
    this.roundEndReason = null;
    this.randomBannerTimer = 0;
    this.lastRandomRomName = null;
    this.screenShake = 0;
    this.screenFlash = 0;
    this.coinSpawnTimer = 1.0;

    const p0 = this.createPlayer(0, this.players[0].name, this.players[0].isCpu, 24, 60, 1);
    const p1 = this.createPlayer(1, this.players[1].name, this.players[1].isCpu, 128, 60, -1);
    p0.connected = this.players[0].connected;
    p1.connected = this.players[1].connected;
    this.players = [p0, p1];
    this.initGenreWorld();
  }

  public step(inputs: [PlayerInput, PlayerInput], rawDt: number = FIXED_DT): void {
    const dt = rawDt * this.gameSpeed;
    this.events = [];
    this.screenShake = Math.max(0, this.screenShake - dt * 12);
    this.screenFlash = Math.max(0, this.screenFlash - dt * 4);
    this.randomBannerTimer = Math.max(0, this.randomBannerTimer - dt);
    this.goalCooldown = Math.max(0, this.goalCooldown - dt);

    if (this.roundWinner !== null) {
      return;
    }

    this.tick++;
    this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);
    this.matchTimeLeft = Math.max(0, this.matchTimeLeft - dt);

    // RANDOM ROM mutation every 10s
    if (
      this.rules.enableRandomMutation &&
      this.roundTimeLeft <= this.nextRandomTriggerTime &&
      this.nextRandomTriggerTime > 0
    ) {
      this.nextRandomTriggerTime -= 10;
      this.triggerRandomRomAddition();
    }

    // RANDOM ITEM every 8s
    if (this.rules.enableRandomItems) {
      this.nextRandomItemTime -= dt;
      if (this.nextRandomItemTime <= 0) {
        this.nextRandomItemTime = 8.0;
        for (const p of this.players) {
          if (!p.alive || p.escaped) continue;
          const roll = this.rand();
          if (roll < 0.35) {
            p.boostTimer = 2.0;
            this.events.push({ type: 'boost' });
          } else if (roll < 0.7) {
            if (this.traps.filter((t) => t.ownerId === p.id).length < MAX_TRAPS_PER_PLAYER) {
              this.traps.push({ id: this.nextEntityId++, ownerId: p.id, x: p.x, y: p.y, life: 10 });
              this.events.push({ type: 'trap' });
            }
          } else {
            if (this.bombs.filter((b) => b.ownerId === p.id).length < MAX_BOMBS_PER_PLAYER) {
              this.bombs.push({
                id: this.nextEntityId++,
                ownerId: p.id,
                x: p.x,
                y: p.y,
                vx: p.facing * 40,
                vy: 0,
                fuse: 2.0,
                gravityDir: p.gravityDir,
                portalCooldown: 0,
              });
              this.events.push({ type: 'bomb_place' });
            }
          }
        }
      }
    }

    // GROW rule progression
    if (this.rules.enableGrow) {
      for (const p of this.players) {
        const targetScale = Math.min(this.rules.maxGrowScale, p.scale + dt * (1.0 / 30));
        if (Math.abs(targetScale - p.scale) > 0.001) {
          this.applyPlayerScale(p, targetScale);
        }
      }
    }

    const num = this.getGameNum();

    if (num <= 10) {
      // Legacy GAME_001..GAME_010
      for (let i = 0; i < 2; i++) {
        const p = this.players[i];
        const inp = inputs[i];
        this.updatePlayerCommonTimers(p, inp, dt);
        if (p.stunTimer <= 0) {
          this.updatePlayerMovementByGenre(p, inp, dt);
        } else {
          p.vx *= 0.85;
          p.vy *= 0.85;
        }
        this.updatePlayerRuleInputs(p, inp, dt, false);
      }
      this.updateGenreWorld(dt);
    } else {
      // v2.1 GAME_011..GAME_050
      for (let i = 0; i < 2; i++) {
        this.updatePlayerCommonTimers(this.players[i], inputs[i], dt);
      }
      if (num === 50) {
        stepRunMode(this, inputs, dt);
      } else if (num >= 11 && num <= 18) {
        stepSportsModes(this, inputs, dt);
      } else if (num >= 19 && num <= 28) {
        stepWorkModes(this, inputs, dt);
      } else if (num >= 29 && num <= 36) {
        stepPuzzleModes(this, inputs, dt);
      } else if (num >= 37 && num <= 49) {
        stepSpecialModes(this, inputs, dt);
      }
      for (let i = 0; i < 2; i++) {
        const p = this.players[i];
        const inp = inputs[i];
        this.updatePlayerRuleInputs(p, inp, dt, true);
      }
    }

    // Common object systems
    this.updateTraps(dt);
    this.updateClones(dt);
    this.updateBullets(dt);
    this.updateBombs(dt);
    if (this.rules.enableMoneyCoins && num !== 50) {
      this.updateCoins(dt);
    }
    this.updateParticles(dt);

    if (num <= 10) {
      this.evaluateRoundEnd();
    } else if (this.roundWinner === null && (this.roundTimeLeft <= 0 || this.matchTimeLeft <= 0)) {
      const p0 = this.players[0];
      const p1 = this.players[1];
      const w: 0 | 1 | 'DRAW' = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
      this.endRoundWithWinner(w, w === 'DRAW' ? 'TIME UP DRAW' : 'TIME UP SCORE');
    }
  }

  private triggerRandomRomAddition(): void {
    const exclude: RomId[] = [...this.rules.activeRomIds, 'ROM_019', 'ROM_020', 'ROM_014'];
    const pool = getEligibleRandomRomIds(exclude);
    if (pool.length === 0) return;
    const picked = pool[Math.floor(this.rand() * pool.length)];
    this.randomAddedIds.push(picked);
    this.rules = fuseRoms(this.slot1, this.slot2, this.randomAddedIds, this.gameRomId);
    if (this.overrideMaxHp !== undefined && this.gameRomId === 'GAME_001') {
      this.rules.maxHp = this.overrideMaxHp;
    }

    for (const p of this.players) {
      p.maxHp = this.rules.maxHp;
      p.hp = Math.min(p.hp, p.maxHp);
      p.maxAmmo = this.rules.maxAmmo;
      if (picked === 'ROM_001' && p.ammo === 0) {
        p.ammo = this.rules.maxAmmo;
      }
      if (p.selectedActionIndex >= this.rules.actions.length) {
        p.selectedActionIndex = 0;
      }
    }

    this.lastRandomRomName = ROM_MAP[picked].name;
    this.randomBannerTimer = 2.6;
    this.events.push({ type: 'random_rom' });
  }

  private updatePlayerCommonTimers(p: PlayerState, inp: PlayerInput, dt: number): void {
    p.actionCooldown = Math.max(0, p.actionCooldown - dt);
    p.bCooldown = Math.max(0, p.bCooldown - dt);
    p.swordTimer = Math.max(0, p.swordTimer - dt);
    p.tackleTimer = Math.max(0, p.tackleTimer - dt);
    p.evadeTimer = Math.max(0, p.evadeTimer - dt);
    p.racketTimer = Math.max(0, p.racketTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.lightFlashTimer = Math.max(0, p.lightFlashTimer - dt);
    p.gravityCooldown = Math.max(0, p.gravityCooldown - dt);
    p.portalCooldown = Math.max(0, p.portalCooldown - dt);
    p.swapCooldown = Math.max(0, p.swapCooldown - dt);
    p.boostTimer = Math.max(0, p.boostTimer - dt);
    p.stunImmunity = Math.max(0, p.stunImmunity - dt);

    if (p.stunTimer > 0) {
      p.stunTimer = Math.max(0, p.stunTimer - dt);
      if (p.stunTimer === 0) {
        p.stunImmunity = 1.2; // Prevent permanent stun/freeze locking
      }
    }

    if (p.maxAmmo > 0 && p.ammo < p.maxAmmo) {
      p.ammoTimer += dt;
      if (p.ammoTimer >= this.rules.ammoRegenSec) {
        p.ammoTimer = 0;
        p.ammo++;
      }
    } else {
      p.ammoTimer = 0;
    }

    if (inp.left && !inp.right) p.facing = -1;
    else if (inp.right && !inp.left) p.facing = 1;
    if (inp.up && !inp.down) p.facingY = -1;
    else if (inp.down && !inp.up) p.facingY = 1;
    else if (inp.left || inp.right) p.facingY = 0;
  }

  private updatePlayerMovementByGenre(p: PlayerState, inp: PlayerInput, dt: number): void {
    const boostMult = p.boostTimer > 0 ? 1.45 : 1.0;

    if (this.gameRomId === 'GAME_001' || this.gameRomId === 'GAME_007') {
      // Side-view platforming (BATTLE & CLIMB)
      p.crouching = inp.down && p.grounded;
      const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const maxSpeed = 72 * boostMult;

      if (p.tackleTimer <= 0 && p.evadeTimer <= 0) {
        if (this.rules.iceFriction && p.grounded) {
          const accel = 155;
          const friction = 36;
          if (moveDir !== 0) {
            p.vx += moveDir * accel * dt;
            p.vx = Math.max(-maxSpeed * 1.15, Math.min(maxSpeed * 1.15, p.vx));
          } else {
            if (Math.abs(p.vx) <= friction * dt) p.vx = 0;
            else p.vx -= Math.sign(p.vx) * friction * dt;
          }
        } else {
          const accel = p.grounded ? 620 : 440;
          const decel = p.grounded ? 680 : 120;
          if (moveDir !== 0) {
            p.vx += moveDir * accel * dt;
            p.vx = Math.max(-maxSpeed, Math.min(maxSpeed, p.vx));
          } else {
            if (Math.abs(p.vx) <= decel * dt) p.vx = 0;
            else p.vx -= Math.sign(p.vx) * decel * dt;
          }
        }
      }

      const upPressed = inp.up && !p.prevUp;
      if (upPressed && p.grounded) {
        p.vy = -148 * p.gravityDir;
        p.grounded = false;
        this.events.push({ type: 'jump' });
      }

      p.vy += 340 * p.gravityDir * dt;
      p.vy = Math.max(-175, Math.min(175, p.vy));

      if (this.gameRomId === 'GAME_001') {
        this.movePlayerX(p, p.vx * dt);
        this.movePlayerY(p, p.vy * dt, inp.down);
      } else {
        this.moveClimbPlayer(p, dt, inp.down);
      }
      if (p.portalCooldown <= 0) this.tryTeleportPlayer(p);
      return;
    }

    if (this.gameRomId === 'GAME_002') {
      // SKI: vertical auto-slide downhill
      const latDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const latMax = 76 * boostMult;
      if (this.rules.iceFriction) {
        p.vx += latDir * 190 * dt;
        if (latDir === 0) p.vx *= 0.96;
        p.vx = Math.max(-latMax * 1.2, Math.min(latMax * 1.2, p.vx));
      } else {
        p.vx = latDir * latMax;
      }

      let targetVy = 52 * boostMult;
      if (inp.down) targetVy = 82 * boostMult;
      else if (inp.up || inp.b) targetVy = 22;
      p.vy += (targetVy - p.vy) * Math.min(1, dt * 6);

      p.x += p.vx * dt;
      if (this.rules.horizontalLoop) {
        if (p.x < 0) p.x += ARENA_W;
        else if (p.x >= ARENA_W) p.x -= ARENA_W;
      } else {
        p.x = Math.max(8, Math.min(ARENA_W - 8 - p.w, p.x));
      }
      p.y = Math.max(8, Math.min(SKI_COURSE_LEN - 12, p.y + p.vy * dt));
      p.progress = Math.round((p.y / SKI_FINISH_Y) * 1000);

      // Obstacle collisions
      for (const obs of this.obstacles) {
        if (this.rectsOverlap(p.x, p.y, p.w, p.h, obs.x, obs.y, obs.w, obs.h)) {
          if (obs.kind === 'RAMP') {
            p.boostTimer = Math.max(p.boostTimer, 0.9);
          } else if (p.stunImmunity <= 0 && p.invulnTimer <= 0) {
            p.stunTimer = 0.65;
            p.vy = 10;
            this.events.push({ type: 'hit' });
          }
        }
      }
      if (p.portalCooldown <= 0) this.tryTeleportPlayer(p);
      return;
    }

    if (this.gameRomId === 'GAME_003') {
      // RACE: top-down car steering
      const steer = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      p.angle += steer * 3.4 * dt;
      const accelInput = inp.up ? 1 : inp.down ? -0.6 : 0;
      const maxSpd = 82 * boostMult;
      if (accelInput !== 0) {
        p.speed += accelInput * 135 * dt;
      } else {
        p.speed *= this.rules.iceFriction ? 0.985 : 0.94;
      }
      p.speed = Math.max(-28, Math.min(maxSpd, p.speed));
      p.vx = Math.cos(p.angle) * p.speed;
      p.vy = Math.sin(p.angle) * p.speed;

      const nx = Math.max(8, Math.min(ARENA_W - 8 - p.w, p.x + p.vx * dt));
      const ny = Math.max(8, Math.min(ARENA_H - 8 - p.h, p.y + p.vy * dt));
      // Center island collision (x: 44..116, y: 36..84)
      if (!this.rectsOverlap(nx, ny, p.w, p.h, 44, 36, 72, 48)) {
        p.x = nx;
        p.y = ny;
      } else {
        p.speed *= 0.4;
      }
      this.updateRaceCheckpoints(p);
      if (p.portalCooldown <= 0) this.tryTeleportPlayer(p);
      return;
    }

    // Top-down / 4-way movement genres: FISHING, FARM, TENNIS, MINING, SOCCER, MAZE
    const mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    const topSpeed = 66 * boostMult;

    if (p.isFishing && this.gameRomId === 'GAME_004') {
      // Stationary while fishing unless cancelled with movement or B
      if (Math.abs(mx) > 0 || Math.abs(my) > 0) {
        p.isFishing = false;
        p.fishingTimer = 0;
        p.biteTimer = 0;
      } else {
        p.vx = 0;
        p.vy = 0;
        return;
      }
    }

    if (this.rules.iceFriction) {
      p.vx += mx * 180 * dt;
      p.vy += my * 180 * dt;
      if (mx === 0) p.vx *= 0.94;
      if (my === 0) p.vy *= 0.94;
      p.vx = Math.max(-topSpeed * 1.15, Math.min(topSpeed * 1.15, p.vx));
      p.vy = Math.max(-topSpeed * 1.15, Math.min(topSpeed * 1.15, p.vy));
    } else {
      p.vx = mx * topSpeed;
      p.vy = my * topSpeed;
    }

    this.moveTopDownByGenre(p, p.vx * dt, p.vy * dt);
    if (p.portalCooldown <= 0) this.tryTeleportPlayer(p);
  }

  private moveTopDownByGenre(p: PlayerState, dx: number, dy: number): void {
    const prevX = p.x;
    const prevY = p.y;
    p.x += dx;

    if (this.rules.horizontalLoop && this.gameRomId !== 'GAME_006') {
      if (p.x + p.w / 2 < 0) p.x += ARENA_W;
      else if (p.x + p.w / 2 >= ARENA_W) p.x -= ARENA_W;
    } else {
      if (this.gameRomId === 'GAME_006') {
        // TENNIS side confinement
        const minX = p.id === 0 ? 10 : 82;
        const maxX = p.id === 0 ? 78 - p.w : 150 - p.w;
        p.x = Math.max(minX, Math.min(maxX, p.x));
      } else {
        p.x = Math.max(8, Math.min(ARENA_W - 8 - p.w, p.x));
      }
    }

    if (this.collidesTopDownBlocked(p.x, p.y, p.w, p.h)) {
      p.x = prevX;
      p.vx = 0;
    }

    p.y += dy;
    if (this.gameRomId === 'GAME_004') {
      // Pier/shore area above water
      p.y = Math.max(10, Math.min(40, p.y));
    } else {
      p.y = Math.max(8, Math.min(ARENA_H - 8 - p.h, p.y));
    }

    if (this.collidesTopDownBlocked(p.x, p.y, p.w, p.h)) {
      p.y = prevY;
      p.vy = 0;
    }
  }

  private collidesTopDownBlocked(x: number, y: number, w: number, h: number): boolean {
    // Check BUILD blocks
    for (const blk of this.blocks) {
      if (this.rectsOverlap(x, y, w, h, blk.col * TILE_SIZE, blk.row * TILE_SIZE, TILE_SIZE, TILE_SIZE)) {
        return true;
      }
    }
    if (this.gameRomId === 'GAME_010' && this.mazeGrid) {
      const c0 = Math.floor(x / TILE_SIZE);
      const c1 = Math.floor((x + w - 0.01) / TILE_SIZE);
      const r0 = Math.floor(y / TILE_SIZE);
      const r1 = Math.floor((y + h - 0.01) / TILE_SIZE);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const cell = this.mazeGrid[r]?.[c] ?? 1;
          if (cell === 1 || cell === 2) return true;
        }
      }
    }
    if (this.gameRomId === 'GAME_008') {
      for (const ore of this.ores) {
        if (!ore.mined && this.rectsOverlap(x, y, w, h, ore.x, ore.y, TILE_SIZE, TILE_SIZE)) {
          return true;
        }
      }
    }
    return false;
  }

  private moveClimbPlayer(p: PlayerState, dt: number, dropDown: boolean): void {
    const prevY = p.y;
    p.x += p.vx * dt;
    if (this.rules.horizontalLoop) {
      if (p.x + p.w / 2 < 0) p.x += ARENA_W;
      else if (p.x + p.w / 2 >= ARENA_W) p.x -= ARENA_W;
    } else {
      p.x = Math.max(8, Math.min(ARENA_W - 8 - p.w, p.x));
    }

    p.y += p.vy * dt;
    p.grounded = false;

    // Bottom floor
    if (p.y >= CLIMB_TOWER_H - 16 - p.h && p.gravityDir === 1) {
      p.y = CLIMB_TOWER_H - 16 - p.h;
      p.vy = 0;
      p.grounded = true;
    }
    if (p.y <= 8 && p.gravityDir === -1) {
      p.y = 8;
      p.vy = 0;
      p.grounded = true;
    }

    // One-way tower platforms
    if (!dropDown) {
      for (const plat of this.obstacles) {
        if (plat.broken) continue;
        if (p.x + p.w > plat.x && p.x < plat.x + plat.w) {
          if (p.gravityDir === 1 && p.vy >= 0 && prevY + p.h <= plat.y + 2 && p.y + p.h >= plat.y) {
            p.y = plat.y - p.h;
            p.vy = 0;
            p.grounded = true;
          } else if (
            p.gravityDir === -1 &&
            p.vy <= 0 &&
            prevY >= plat.y + plat.h - 2 &&
            p.y <= plat.y + plat.h
          ) {
            p.y = plat.y + plat.h;
            p.vy = 0;
            p.grounded = true;
          }
        }
      }
    }

    // BUILD blocks in CLIMB
    for (const blk of this.blocks) {
      const bx = blk.x ?? blk.col * TILE_SIZE;
      const by = blk.y ?? blk.row * TILE_SIZE;
      if (p.x + p.w > bx && p.x < bx + TILE_SIZE) {
        if (p.gravityDir === 1 && p.vy >= 0 && prevY + p.h <= by + 2 && p.y + p.h >= by) {
          p.y = by - p.h;
          p.vy = 0;
          p.grounded = true;
        }
      }
    }

    p.progress = Math.max(0, Math.min(1000, Math.round(((CLIMB_TOWER_H - p.y) / (CLIMB_TOWER_H - CLIMB_SUMMIT_Y)) * 1000)));
  }

  private updateRaceCheckpoints(p: PlayerState): void {
    // 4 ordered checkpoints around track center (80, 60):
    // CP0: bottom (y > 84, x > 80) -> CP1: right (x > 116) -> CP2: top (y < 36) -> CP3: left (x < 44) -> Finish line crossing x >= 80 at bottom!
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    if (p.checkpoint === 0 && cx > 116) {
      p.checkpoint = 1;
    } else if (p.checkpoint === 1 && cy < 36) {
      p.checkpoint = 2;
    } else if (p.checkpoint === 2 && cx < 44) {
      p.checkpoint = 3;
    } else if (p.checkpoint === 3 && cy > 84 && cx >= 76) {
      p.checkpoint = 0;
      p.lap++;
      this.events.push({ type: 'score' });
    }
    p.progress = (p.lap - 1) * 400 + p.checkpoint * 100;
  }

  private updatePlayerRuleInputs(
    p: PlayerState,
    inp: PlayerInput,
    dt: number,
    handledPrimaryBInMode = false
  ): void {
    // TIME slow check
    if (this.rules.timeSlowWhileStill) {
      const isStill = Math.abs(p.vx) < 8 && Math.abs(p.vy) < 8;
      if (isStill && p.timeStamina > 0.05) {
        p.timeActive = true;
        p.timeStamina = Math.max(0, p.timeStamina - dt);
      } else {
        p.timeActive = false;
        if (!isStill) p.timeStamina = Math.min(3.0, p.timeStamina + dt * 0.55);
      }
    } else {
      p.timeActive = false;
    }

    // SELECT cycles RULE actions
    if (inp.select && !p.prevSelect && this.rules.actions.length > 1) {
      p.selectedActionIndex = (p.selectedActionIndex + 1) % this.rules.actions.length;
      this.events.push({ type: 'select' });
    }

    let triggeredAction: ActionId | null = null;
    const isAliveActive = p.alive && !p.escaped;

    // A button = selected RULE action (for BOARD/turn-based, A acts as RULE trigger when not blocked, or RULE actions convert to board effects)
    if (isAliveActive && inp.a && !p.prevA && p.actionCooldown <= 0 && p.stunTimer <= 0) {
      const action = this.rules.actions[p.selectedActionIndex] ?? 'TACKLE';
      if (this.executeRuleAction(p, action, inp, false)) {
        triggeredAction = action;
        if (this.rules.taxEnabled && p.points > 0) {
          p.points = Math.max(0, p.points - 1);
        } else if (this.rules.taxEnabled) {
          p.actionCooldown += 0.25;
        }
      }
    }

    // B button = Genre Primary Action (handled internally for GAME_011..GAME_050)
    if (!handledPrimaryBInMode && isAliveActive && inp.b && !p.prevB && p.bCooldown <= 0 && p.stunTimer <= 0) {
      this.executeGenrePrimaryB(p);
    }

    if (p.swordTimer > 0) {
      this.checkSwordHits(p.id, p.x, p.y, p.w, p.h, p.facing);
    }
    if (p.tackleTimer > 0) {
      this.checkTackleHits(p);
    }

    // History for CLONE
    p.history.push({
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      facing: p.facing,
      gravityDir: p.gravityDir,
      scale: p.scale,
      actionTriggered: triggeredAction,
    });
    if (p.history.length > 45) p.history.shift();

    p.prevA = inp.a;
    p.prevB = inp.b;
    p.prevSelect = inp.select;
    p.prevUp = inp.up;
    p.prevDown = inp.down;
    p.prevLeft = inp.left;
    p.prevRight = inp.right;
  }

  private executeGenrePrimaryB(p: PlayerState): void {
    switch (this.gameRomId) {
      case 'GAME_001': {
        const bAction: ActionId = this.rules.actions[0] === 'TACKLE' ? 'EVADE' : 'TACKLE';
        this.executeRuleAction(p, bAction, createEmptyInput(), true);
        break;
      }
      case 'GAME_004': {
        // FISHING: cast or pull hook
        p.bCooldown = 0.25;
        if (!p.isFishing) {
          if (p.y >= 26) {
            p.isFishing = true;
            p.fishingTimer = 0;
            p.biteTimer = 0;
            this.events.push({ type: 'select' });
          }
        } else {
          if (p.biteTimer > 0) {
            // Catch nearest fish near hook!
            const hx = p.x + p.w / 2;
            const hy = p.y + 24;
            let bestIdx = -1;
            let bestDist = 28;
            for (let i = 0; i < this.fishes.length; i++) {
              const d = Math.hypot(this.fishes[i].x - hx, this.fishes[i].y - hy);
              if (d < bestDist) {
                bestDist = d;
                bestIdx = i;
              }
            }
            if (bestIdx >= 0) {
              const fish = this.fishes[bestIdx];
              p.fishCount++;
              p.points += fish.value * this.rules.valueMultiplier;
              this.fishes.splice(bestIdx, 1);
              this.spawnFish();
              this.events.push({ type: 'coin' });
            }
          }
          p.isFishing = false;
          p.fishingTimer = 0;
          p.biteTimer = 0;
        }
        break;
      }
      case 'GAME_005': {
        // FARM: interact with stall or plot
        p.bCooldown = 0.25;
        const stallX = p.id === 0 ? 16 : 144;
        if (Math.hypot(p.x - stallX, p.y - 56) < 22) {
          if (p.carryingOreCount > 0) {
            p.points += p.carryingOreValue * this.rules.valueMultiplier;
            p.carryingOreCount = 0;
            p.carryingOreValue = 0;
            this.events.push({ type: 'coin' });
          } else if (p.points >= 1 && p.seeds < 6) {
            p.points -= 1;
            p.seeds += 2;
            this.events.push({ type: 'select' });
          }
          return;
        }
        for (const plot of this.farmPlots) {
          if (Math.hypot(p.x + 4 - (plot.x + 6), p.y + 5 - (plot.y + 6)) < 16) {
            if (plot.stage === 0) {
              plot.stage = 1;
              plot.ownerId = p.id;
              this.events.push({ type: 'build' });
            } else if (plot.stage === 1 && p.seeds > 0) {
              p.seeds--;
              plot.stage = 2;
              plot.ownerId = p.id;
              plot.growthTimer = p.boostTimer > 0 ? 2.2 : 4.2;
              this.events.push({ type: 'select' });
            } else if (plot.stage === 3) {
              p.carryingOreCount++;
              p.carryingOreValue += plot.value;
              plot.stage = 1;
              this.events.push({ type: 'coin' });
            }
            break;
          }
        }
        break;
      }
      case 'GAME_006': {
        // TENNIS: swing racket
        p.racketTimer = 0.2;
        p.bCooldown = 0.3;
        this.events.push({ type: 'sword' });
        this.tryHitTennisBall(p.id, p.x + p.w / 2, p.y + p.h / 2, p.facingY);
        break;
      }
      case 'GAME_008': {
        // MINING: pickaxe adjacent ore
        p.bCooldown = 0.24;
        const px = p.x + p.w / 2 + p.facing * 8;
        const py = p.y + p.h / 2 + p.facingY * 8;
        for (const ore of this.ores) {
          if (!ore.mined && Math.hypot(ore.x + 4 - px, ore.y + 4 - py) < 12) {
            ore.mined = true;
            p.carryingOreCount++;
            p.carryingOreValue += ore.value;
            this.events.push({ type: 'break' });
            this.spawnParticles(ore.x + 4, ore.y + 4, 4, 3);
            break;
          }
        }
        break;
      }
      case 'GAME_009': {
        // SOCCER: kick ball
        p.bCooldown = 0.28;
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        for (const ball of this.balls) {
          if (Math.hypot(ball.x - cx, ball.y - cy) < 16) {
            const dx = ball.x - cx;
            const dy = ball.y - cy;
            const len = Math.hypot(dx, dy) || 1;
            ball.vx = (dx / len) * 140;
            ball.vy = (dy / len) * 140;
            ball.lastTouch = p.id;
            this.events.push({ type: 'tackle' });
          }
        }
        break;
      }
      default: {
        // SKI / RACE / CLIMB / MAZE: Tackle / Dash
        this.executeRuleAction(p, 'TACKLE', createEmptyInput(), true);
        break;
      }
    }
  }

  private tryHitTennisBall(playerId: 0 | 1, px: number, py: number, aimY: number): void {
    for (const ball of this.balls) {
      if (Math.hypot(ball.x - px, ball.y - py) < 18) {
        ball.vx = playerId === 0 ? 92 : -92;
        ball.vy = aimY !== 0 ? aimY * 56 : (ball.y - py) * 4;
        ball.vz = 42;
        ball.lastTouch = playerId;
        ball.bouncesOnSide = [0, 0];
        this.events.push({ type: 'deflect' });
      }
    }
  }

  private executeRuleAction(
    p: PlayerState,
    action: ActionId,
    inp: PlayerInput,
    isBButton: boolean
  ): boolean {
    switch (action) {
      case 'TACKLE': {
        p.vx = p.facing * 130;
        p.tackleTimer = 0.2;
        p.lightFlashTimer = 0.22;
        if (isBButton) p.bCooldown = 0.55;
        else p.actionCooldown = 0.45;
        this.events.push({ type: 'tackle' });
        this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, 4, 2);
        return true;
      }
      case 'EVADE': {
        p.vx = p.facing * 140;
        p.evadeTimer = 0.16;
        p.invulnTimer = Math.max(p.invulnTimer, 0.18);
        p.bCooldown = 0.62;
        this.events.push({ type: 'jump' });
        return true;
      }
      case 'SHOOT': {
        if (p.ammo <= 0 || this.bullets.length >= MAX_BULLETS_TOTAL) return false;
        p.ammo--;
        p.actionCooldown = 0.28;
        p.lightFlashTimer = 0.25;
        const pxCenter = p.x + p.w / 2;
        const pyCenter = p.y + p.h / 2;
        let bvx = p.facing * 155;
        let bvy = 0;

        if (inp.aimX !== undefined && inp.aimY !== undefined) {
          const adx = inp.aimX - pxCenter;
          const ady = inp.aimY - pyCenter;
          const alen = Math.hypot(adx, ady) || 1;
          bvx = (adx / alen) * 160;
          bvy = (ady / alen) * 160;
        } else if (this.shooterAimMode === 'AUTO_AIM' || (this.gameRomId === 'GAME_050' && !inp.left && !inp.right && !inp.up && !inp.down)) {
          // Auto-aim nearest RUN monster, active BUTTON target, or opponent
          let tx = this.players[p.id === 0 ? 1 : 0].x + 4;
          let ty = this.players[p.id === 0 ? 1 : 0].y + 4;
          if (this.gameRomId === 'GAME_050' && this.modeData.monsters?.length) {
            const liveM = this.modeData.monsters.find((m) => m.state !== 'DEAD');
            if (liveM) {
              tx = liveM.x + 4;
              ty = liveM.y + 4;
            }
          } else if (this.gameRomId === 'GAME_037' && this.modeData.items?.length) {
            const btn = this.modeData.items.find((it) => it.kind === 'BTN');
            if (btn) {
              tx = btn.x;
              ty = btn.y;
            }
          }
          const adx = tx - pxCenter;
          const ady = ty - pyCenter;
          const alen = Math.hypot(adx, ady) || 1;
          bvx = (adx / alen) * 160;
          bvy = (ady / alen) * 160;
        } else if (this.gameRomId === 'GAME_003' || this.gameRomId === 'GAME_012') {
          bvx = Math.cos(p.angle) * 155;
          bvy = Math.sin(p.angle) * 155;
        } else if (this.gameRomId === 'GAME_002' || this.gameRomId === 'GAME_017') {
          bvx = p.facing * 90;
          bvy = 135;
        } else if (this.getGameNum() !== 1 && this.getGameNum() !== 7) {
          // Top-down directional shooting across genres
          const dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
          const dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
          if (dx !== 0 || dy !== 0) {
            const len = Math.hypot(dx, dy);
            bvx = (dx / len) * 155;
            bvy = (dy / len) * 155;
          } else if (p.facingY !== 0) {
            bvx = 0;
            bvy = p.facingY * 155;
          }
        }

        const bx = pxCenter + Math.sign(bvx) * 5;
        const by = pyCenter + Math.sign(bvy) * 5;
        this.bullets.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          x: bx,
          y: by,
          vx: bvx,
          vy: bvy,
          bouncesLeft: this.rules.reflectCount,
          canHitOwner: false,
          life: 2.4,
          portalCooldown: 0,
        });
        emitRunNoise(this, pxCenter, pyCenter, 48, p.id);
        this.events.push({ type: 'shoot' });
        return true;
      }
      case 'SWORD': {
        p.swordTimer = 0.18;
        p.actionCooldown = 0.36;
        p.lightFlashTimer = 0.22;
        if (this.gameRomId === 'GAME_006') {
          this.tryHitTennisBall(p.id, p.x + p.w / 2, p.y + p.h / 2, p.facingY);
        }
        this.events.push({ type: 'sword' });
        return true;
      }
      case 'BOMB': {
        if (this.bombs.filter((b) => b.ownerId === p.id).length >= MAX_BOMBS_PER_PLAYER) return false;
        p.actionCooldown = 0.42;
        this.bombs.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          x: p.x + p.w / 2 - 3,
          y: p.y + p.h / 2 - 3,
          vx: p.facing * 48,
          vy: this.gameRomId === 'GAME_004' ? 42 : -22 * p.gravityDir,
          fuse: 2.0,
          gravityDir: p.gravityDir,
          portalCooldown: 0,
        });
        this.events.push({ type: 'bomb_place' });
        return true;
      }
      case 'BUILD': {
        const owned = this.blocks.filter((b) => b.ownerId === p.id);
        const col = this.wrapCol(Math.floor((p.x + p.w / 2) / TILE_SIZE) + p.facing);
        const row = Math.max(1, Math.min(GRID_ROWS - 2, Math.floor((p.y + p.h / 2) / TILE_SIZE)));
        if (this.gameRomId === 'GAME_001' && !this.canPlaceBuildBlock(row, col)) return false;
        if (owned.length >= MAX_BLOCKS_PER_PLAYER) {
          const oldest = owned[0];
          this.blocks = this.blocks.filter((b) => b.id !== oldest.id);
        }
        this.blocks.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          col,
          row,
          x: p.x + p.facing * 12,
          y: p.y + 4,
          hp: 1,
        });
        p.actionCooldown = 0.28;
        this.events.push({ type: 'build' });
        return true;
      }
      case 'GRAVITY_FLIP': {
        if (p.gravityCooldown > 0) return false;
        p.gravityDir = p.gravityDir === 1 ? -1 : 1;
        p.grounded = false;
        p.vy = 20 * p.gravityDir;
        p.gravityCooldown = 0.5;
        p.actionCooldown = 0.25;
        for (const b of this.bombs) {
          if (b.ownerId === p.id) b.gravityDir = p.gravityDir;
        }
        this.events.push({ type: 'gravity' });
        return true;
      }
      case 'PORTAL': {
        const owned = this.portals.filter((pt) => pt.ownerId === p.id);
        let pairIndex: 0 | 1 = 0;
        if (owned.length === 1) pairIndex = owned[0].pairIndex === 0 ? 1 : 0;
        else if (owned.length >= 2) {
          const oldest = owned[0];
          pairIndex = oldest.pairIndex;
          this.portals = this.portals.filter((pt) => pt.id !== oldest.id);
        }
        const px = Math.max(10, Math.min(ARENA_W - 10, p.x + p.w / 2 + p.facing * 10));
        const py =
          this.gameRomId === 'GAME_002' || this.gameRomId === 'GAME_007'
            ? p.y + p.h / 2
            : Math.max(12, Math.min(ARENA_H - 12, p.y + p.h / 2));
        this.portals.push({ id: this.nextEntityId++, ownerId: p.id, pairIndex, x: px, y: py });
        p.actionCooldown = 0.35;
        this.events.push({ type: 'portal' });
        return true;
      }
      case 'CLONE': {
        this.clones = this.clones.filter((c) => c.ownerId !== p.id);
        this.clones.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          x: p.x,
          y: p.y,
          w: p.w,
          h: p.h,
          facing: p.facing,
          gravityDir: p.gravityDir,
          life: 6.0,
          delayFrames: 16,
          swordTimer: 0,
          racketTimer: 0,
        });
        p.actionCooldown = 0.6;
        this.events.push({ type: 'clone' });
        return true;
      }
      case 'BOOST': {
        p.boostTimer = 2.5;
        p.actionCooldown = 4.5;
        this.events.push({ type: 'boost' });
        this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, 5, 2);
        return true;
      }
      case 'TRAP': {
        const owned = this.traps.filter((t) => t.ownerId === p.id);
        if (owned.length >= MAX_TRAPS_PER_PLAYER) {
          this.traps = this.traps.filter((t) => t.id !== owned[0].id);
        }
        this.traps.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          x: p.x + p.w / 2,
          y: p.y + p.h / 2,
          life: 14,
        });
        p.actionCooldown = 0.8;
        this.events.push({ type: 'trap' });
        return true;
      }
      case 'REPEL': {
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        p.actionCooldown = 1.2;
        const enemy = this.players[p.id === 0 ? 1 : 0];
        const edx = enemy.x + enemy.w / 2 - cx;
        const edy = enemy.y + enemy.h / 2 - cy;
        const edist = Math.hypot(edx, edy);
        if (edist < 36 && edist > 0.1) {
          enemy.vx = (edx / edist) * 140;
          enemy.vy = (edy / edist) * 140;
        }
        for (const ball of this.balls) {
          const bdx = ball.x - cx;
          const bdy = ball.y - cy;
          const bd = Math.hypot(bdx, bdy);
          if (bd < 40 && bd > 0.1) {
            ball.vx = (bdx / bd) * 150;
            ball.vy = (bdy / bd) * 150;
            ball.lastTouch = p.id;
          }
        }
        for (const bul of this.bullets) {
          if (Math.hypot(bul.x - cx, bul.y - cy) < 34) {
            bul.vx = -bul.vx;
            bul.vy = -bul.vy;
            bul.ownerId = p.id;
          }
        }
        if (this.gameRomId === 'GAME_050') {
          for (const m of this.modeData.monsters ?? []) {
            if (m.state === 'DEAD') continue;
            const mdx = m.x + 4 - cx;
            const mdy = m.y + 4 - cy;
            const md = Math.hypot(mdx, mdy);
            if (md < 38 && md > 0.1) {
              damageRunMonster(this, m, 2, p.id, (mdx / md) * 120, (mdy / md) * 120, 0.7);
            }
          }
        }
        if (this.gameRomId === 'GAME_043') {
          for (const npc of this.modeData.npcs ?? []) {
            const dx = npc.x - cx;
            const dy = npc.y - cy;
            const d = Math.hypot(dx, dy);
            if (d < 48 && d > 0.1) {
              npc.vx = (dx / d) * 85;
              npc.vy = (dy / d) * 85;
            }
          }
        }
        this.events.push({ type: 'deflect' });
        this.spawnParticles(cx, cy, 8, 2);
        return true;
      }
      case 'STEAL': {
        p.actionCooldown = 1.6;
        const enemy = this.players[p.id === 0 ? 1 : 0];
        if (Math.hypot(enemy.x - p.x, enemy.y - p.y) < 32) {
          if (enemy.ammo > 0) {
            enemy.ammo--;
            p.ammo = Math.min(p.maxAmmo || 3, p.ammo + 1);
          }
          if (enemy.points > 0) {
            const amt = Math.min(2, enemy.points);
            enemy.points -= amt;
            p.points += amt;
          }
          if (enemy.carryingOreValue > 0) {
            p.carryingOreValue += enemy.carryingOreValue;
            p.carryingOreCount += enemy.carryingOreCount;
            enemy.carryingOreValue = 0;
            enemy.carryingOreCount = 0;
          }
          this.events.push({ type: 'coin' });
        }
        return true;
      }
      case 'FREEZE': {
        if (this.bullets.length >= MAX_BULLETS_TOTAL) return false;
        p.actionCooldown = 1.5;
        this.bullets.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          x: p.x + p.w / 2 + p.facing * 6,
          y: p.y + p.h / 2,
          vx: p.facing * 130,
          vy: p.facingY * 130,
          bouncesLeft: this.rules.reflectCount,
          canHitOwner: false,
          life: 1.4,
          isFreeze: true,
          portalCooldown: 0,
        });
        this.events.push({ type: 'freeze' });
        return true;
      }
      case 'COPY': {
        p.actionCooldown = 1.8;
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        if (this.gameRomId === 'GAME_050' && this.modeData.monsters?.length) {
          const nearM = this.modeData.monsters.find(
            (m) => m.state !== 'DEAD' && !m.isClone && Math.hypot(m.x - cx, m.y - cy) < 54
          );
          if (nearM && tryCloneRunMonster(this, nearM)) {
            return true;
          }
        }
        if (this.gameRomId === 'GAME_024' && this.modeData.items && this.modeData.items.length < 10) {
          const prod = this.modeData.items.find(
            (it) => it.kind === 'PRODUCT' && it.state === 0 && Math.hypot(it.x - cx, it.y - cy) < 36
          );
          if (prod) {
            this.modeData.items.push({
              ...prod,
              id: this.allocId(),
              x: prod.x - 10,
              state: 1, // Mark copiedGen = 1 to prevent infinite loops
            });
            this.events.push({ type: 'clone' });
            return true;
          }
        }
        // Copy nearby ball (max 2 copies), ripe crop, or projectile (max generation 1)
        const copyBalls = this.balls.filter((b) => b.isCopy).length;
        if (this.balls.length > 0 && copyBalls < MAX_COPIES_PER_PLAYER) {
          const src = this.balls[0];
          if (Math.hypot(src.x - cx, src.y - cy) < 42) {
            this.balls.push({
              ...src,
              id: this.nextEntityId++,
              vy: src.vy + (this.rand() > 0.5 ? 25 : -25),
              isCopy: true,
              life: 5.5,
            });
            this.events.push({ type: 'clone' });
            return true;
          }
        }
        if (this.gameRomId === 'GAME_005') {
          for (const plot of this.farmPlots) {
            if (plot.stage === 3 && Math.hypot(plot.x - cx, plot.y - cy) < 28) {
              p.carryingOreCount++;
              p.carryingOreValue += plot.value;
              this.events.push({ type: 'coin' });
              return true;
            }
          }
        }
        if (this.gameRomId === 'GAME_008' && p.carryingOreCount > 0 && p.carryingOreCount < 6) {
          p.carryingOreCount++;
          p.carryingOreValue += 2;
          this.events.push({ type: 'coin' });
          return true;
        }
        const srcBul = this.bullets.find(
          (b) => (b.copiedGen ?? 0) < 1 && Math.hypot(b.x - cx, b.y - cy) < 45
        );
        if (srcBul && this.bullets.length < MAX_BULLETS_TOTAL) {
          this.bullets.push({
            ...srcBul,
            id: this.nextEntityId++,
            ownerId: p.id,
            vy: srcBul.vy + 18,
            copiedGen: 1,
            life: 1.5,
          });
          this.events.push({ type: 'clone' });
          return true;
        }
        return false;
      }
    }
  }

  private updateGenreWorld(dt: number): void {
    // ATTRACT effect pulls fish/ores/coins/balls toward player with ATTRACT
    if (this.rules.attractObjects) {
      for (const p of this.players) {
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        for (const f of this.fishes) {
          const d = Math.hypot(cx - f.x, cy + 16 - f.y);
          if (d < 56 && d > 1) {
            f.x += ((cx - f.x) / d) * 28 * dt;
            f.y += ((cy + 16 - f.y) / d) * 28 * dt;
          }
        }
        for (const c of this.coins) {
          const d = Math.hypot(cx - c.x, cy - c.y);
          if (d < 50 && d > 1) {
            c.x += ((cx - c.x) / d) * 35 * dt;
            c.y += ((cy - c.y) / d) * 35 * dt;
          }
        }
        for (const ball of this.balls) {
          const d = Math.hypot(cx - ball.x, cy - ball.y);
          if (d < 44 && d > 1) {
            ball.vx += ((cx - ball.x) / d) * 45 * dt;
            ball.vy += ((cy - ball.y) / d) * 45 * dt;
          }
        }
      }
    }

    // FISHING
    if (this.gameRomId === 'GAME_004') {
      for (const p of this.players) {
        if (p.isFishing) {
          p.fishingTimer += dt;
          if (p.biteTimer > 0) {
            p.biteTimer = Math.max(0, p.biteTimer - dt);
          } else {
            const hx = p.x + p.w / 2;
            const hy = p.y + 24;
            const nearFish = this.fishes.some((f) => Math.hypot(f.x - hx, f.y - hy) < 18);
            if (nearFish && p.fishingTimer > 0.6) {
              p.biteTimer = 1.1;
              this.events.push({ type: 'select' });
            }
          }
        }
      }
      for (const f of this.fishes) {
        f.portalCooldown = Math.max(0, f.portalCooldown - dt);
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.x < 12 || f.x > 148) f.vx = -f.vx;
        if (f.y < 52 || f.y > 110) f.vy = -f.vy;
        f.x = Math.max(12, Math.min(148, f.x));
        f.y = Math.max(52, Math.min(110, f.y));
        if (f.portalCooldown <= 0) {
          const dest = this.findPortalDestination(f.x, f.y);
          if (dest && dest.y >= 46) {
            f.x = dest.x;
            f.y = dest.y;
            f.portalCooldown = 0.6;
          }
        }
      }
    }

    // FARM plots growth & auto-sell check at stall
    if (this.gameRomId === 'GAME_005') {
      for (const plot of this.farmPlots) {
        if (plot.stage === 2) {
          plot.growthTimer -= dt;
          if (plot.growthTimer <= 0) {
            plot.stage = 3;
            this.events.push({ type: 'heal' });
          }
        }
      }
    }

    // MINING auto-sell when reaching surface
    if (this.gameRomId === 'GAME_008') {
      for (const p of this.players) {
        if (p.y <= 22 && p.carryingOreCount > 0) {
          p.points += p.carryingOreValue * this.rules.valueMultiplier;
          p.carryingOreCount = 0;
          p.carryingOreValue = 0;
          this.events.push({ type: 'coin' });
        }
      }
    }

    // TENNIS & SOCCER Balls
    if (this.gameRomId === 'GAME_006' || this.gameRomId === 'GAME_009') {
      for (let i = this.balls.length - 1; i >= 0; i--) {
        const ball = this.balls[i];
        ball.portalCooldown = Math.max(0, ball.portalCooldown - dt);
        if (ball.isCopy && ball.life !== undefined) {
          ball.life -= dt;
          if (ball.life <= 0) {
            this.balls.splice(i, 1);
            continue;
          }
        }

        // GRAVITY curve in top-down sports
        if (this.rules.allowGravityFlip) {
          const gDir = this.players[0].gravityDir;
          ball.vy += 45 * gDir * dt;
        }

        const timeScale = this.getEntityTimeScale(ball.x, ball.y, ball.vx, ball.vy, ball.lastTouch ?? 0);
        const bdt = dt * timeScale;

        ball.x += ball.vx * bdt;
        ball.y += ball.vy * bdt;

        if (ball.portalCooldown <= 0) {
          const dest = this.findPortalDestination(ball.x, ball.y);
          if (dest) {
            ball.x = dest.x;
            ball.y = dest.y;
            ball.portalCooldown = 0.45;
            this.events.push({ type: 'portal' });
          }
        }

        if (this.gameRomId === 'GAME_006') {
          // TENNIS physics
          ball.vz -= 120 * bdt;
          ball.z += ball.vz * bdt;
          if (ball.z <= 0) {
            ball.z = 0;
            ball.vz = Math.max(24, Math.abs(ball.vz) * 0.78);
            const side: 0 | 1 = ball.x < 80 ? 0 : 1;
            ball.bouncesOnSide[side]++;
            if (ball.bouncesOnSide[side] >= 2) {
              const scorer: 0 | 1 = side === 0 ? 1 : 0;
              this.players[scorer].points++;
              this.serveOwner = scorer;
              this.events.push({ type: 'score' });
              this.spawnTennisBall(this.serveOwner);
              break;
            }
          }
          if (ball.y < 10 || ball.y > 110) {
            ball.vy = -ball.vy;
            ball.y = Math.max(10, Math.min(110, ball.y));
          }
          if (ball.x < 6 || ball.x > 154) {
            if (this.rules.reflectCount > 0) {
              ball.vx = -ball.vx;
              ball.x = Math.max(8, Math.min(152, ball.x));
            } else {
              const scorer: 0 | 1 = ball.x < 6 ? 1 : 0;
              this.players[scorer].points++;
              this.serveOwner = scorer;
              this.events.push({ type: 'score' });
              this.spawnTennisBall(this.serveOwner);
              break;
            }
          }
        } else {
          // SOCCER physics
          const friction = this.rules.iceFriction ? 0.992 : 0.97;
          ball.vx *= friction;
          ball.vy *= friction;

          // Goal check (y: 42..78)
          if (this.goalCooldown <= 0 && ball.y >= 40 && ball.y <= 80) {
            if (ball.x <= 8) {
              this.players[1].points++;
              this.resetSoccerAfterGoal();
              break;
            } else if (ball.x >= 152) {
              this.players[0].points++;
              this.resetSoccerAfterGoal();
              break;
            }
          }

          if (ball.y < 12 || ball.y > 108) {
            ball.vy = -ball.vy * (this.rules.reflectCount > 0 ? 1.05 : 0.85);
            ball.y = Math.max(12, Math.min(108, ball.y));
          }
          if (ball.x < 10 || ball.x > 150) {
            ball.vx = -ball.vx * (this.rules.reflectCount > 0 ? 1.05 : 0.85);
            ball.x = Math.max(10, Math.min(150, ball.x));
          }

          // Dribble push on player touch
          for (const p of this.players) {
            const cx = p.x + p.w / 2;
            const cy = p.y + p.h / 2;
            const d = Math.hypot(ball.x - cx, ball.y - cy);
            if (d < 8 && d > 0.01) {
              ball.vx = ((ball.x - cx) / d) * 70 + p.vx * 0.6;
              ball.vy = ((ball.y - cy) / d) * 70 + p.vy * 0.6;
              ball.lastTouch = p.id;
            }
          }
        }
      }
    }
  }

  private resetSoccerAfterGoal(): void {
    this.goalCooldown = 1.2;
    this.events.push({ type: 'score' });
    this.players[0].x = 32;
    this.players[0].y = 56;
    this.players[1].x = 120;
    this.players[1].y = 56;
    this.balls = [
      {
        id: this.nextEntityId++,
        x: 80,
        y: 60,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        lastTouch: null,
        bouncesOnSide: [0, 0],
        portalCooldown: 0,
      },
    ];
  }

  private updateTraps(dt: number): void {
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const tr = this.traps[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.traps.splice(i, 1);
        continue;
      }
      const target = this.players[tr.ownerId === 0 ? 1 : 0];
      if (target.stunImmunity <= 0 && Math.hypot(target.x + target.w / 2 - tr.x, target.y + target.h / 2 - tr.y) < 9) {
        target.stunTimer = 1.1;
        this.traps.splice(i, 1);
        this.events.push({ type: 'freeze' });
      }
    }
  }

  private applyPlayerScale(p: PlayerState, newScale: number): void {
    const oldW = p.w;
    const oldH = p.h;
    const newW = Math.max(8, Math.round(8 * newScale));
    const newH = Math.max(10, Math.round(10 * newScale));
    if (newW === oldW && newH === oldH) {
      p.scale = newScale;
      return;
    }

    const oldBottom = p.y + oldH;
    const oldCenterX = p.x + oldW / 2;
    const candidateX = Math.round(oldCenterX - newW / 2);
    const candidateY = p.gravityDir === 1 ? oldBottom - newH : p.y;

    if (this.gameRomId === 'GAME_001') {
      const resolved = this.resolvePenetration(candidateX, candidateY, newW, newH);
      if (resolved) {
        p.scale = newScale;
        p.w = newW;
        p.h = newH;
        p.x = resolved.x;
        p.y = resolved.y;
      }
    } else {
      p.scale = newScale;
      p.w = newW;
      p.h = newH;
    }
  }

  private resolvePenetration(x: number, y: number, w: number, h: number): { x: number; y: number } | null {
    if (!this.collidesSolid(x, y, w, h, true)) return { x, y };
    const offsets = [
      [0, -2], [0, 2], [-2, 0], [2, 0],
      [0, -4], [0, 4], [-4, 0], [4, 0],
      [-4, -4], [4, -4], [-4, 4], [4, 4],
      [0, -8], [0, 8], [-8, 0], [8, 0],
    ];
    for (const [ox, oy] of offsets) {
      const nx = x + ox;
      const ny = y + oy;
      if (!this.collidesSolid(nx, ny, w, h, true)) return { x: nx, y: ny };
    }
    return null;
  }

  private wrapCol(col: number): number {
    if (this.rules.horizontalLoop) {
      return ((col % GRID_COLS) + GRID_COLS) % GRID_COLS;
    }
    return Math.max(1, Math.min(GRID_COLS - 2, col));
  }

  private canPlaceBuildBlock(row: number, col: number): boolean {
    if (row <= 0 || row >= GRID_ROWS - 1) return false;
    if (!this.rules.horizontalLoop && (col <= 0 || col >= GRID_COLS - 1)) return false;
    if (col < 0 || col >= GRID_COLS) return false;
    if (this.getTileAt(row, col) !== 0) return false;

    const rx = col * TILE_SIZE;
    const ry = row * TILE_SIZE;
    for (const p of this.players) {
      if (this.rectsOverlap(p.x, p.y, p.w, p.h, rx, ry, TILE_SIZE, TILE_SIZE)) return false;
    }
    for (const p of this.players) {
      const pCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((p.x + p.w / 2) / TILE_SIZE)));
      const pRow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((p.y + p.h / 2) / TILE_SIZE)));
      if (this.countReachableEmptyCells(pRow, pCol, row, col, 6) < 4) return false;
    }
    return true;
  }

  private countReachableEmptyCells(
    startRow: number,
    startCol: number,
    blockedRow: number,
    blockedCol: number,
    limit: number
  ): number {
    const visited = new Set<string>();
    const queue: [number, number][] = [[startRow, startCol]];
    visited.add(`${startRow},${startCol}`);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    while (queue.length > 0 && visited.size < limit) {
      const [r, c] = queue.shift()!;
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        let nc = c + dc;
        if (this.rules.horizontalLoop) nc = ((nc % GRID_COLS) + GRID_COLS) % GRID_COLS;
        if (nr <= 0 || nr >= GRID_ROWS - 1 || nc < 0 || nc >= GRID_COLS) continue;
        if (nr === blockedRow && nc === blockedCol) continue;
        const key = `${nr},${nc}`;
        if (visited.has(key)) continue;
        const tile = this.getTileAt(nr, nc);
        if (tile === 1 || tile === 2) continue;
        visited.add(key);
        queue.push([nr, nc]);
      }
    }
    return visited.size;
  }

  private movePlayerX(p: PlayerState, dx: number): void {
    const prevX = p.x;
    p.x += dx;
    if (this.rules.horizontalLoop) {
      if (p.x + p.w / 2 < 0) p.x += ARENA_W;
      else if (p.x + p.w / 2 >= ARENA_W) p.x -= ARENA_W;
    } else {
      p.x = Math.max(TILE_SIZE, Math.min(ARENA_W - TILE_SIZE - p.w, p.x));
    }

    if (this.collidesSolid(p.x, p.y, p.w, p.h, false)) {
      if (dx !== 0) {
        const step = dx > 0 ? -0.5 : 0.5;
        for (let guard = 0; guard < 24; guard++) {
          p.x += step;
          if (!this.collidesSolid(p.x, p.y, p.w, p.h, false)) break;
        }
      }
      if (this.collidesSolid(p.x, p.y, p.w, p.h, false)) {
        if (!this.collidesSolid(prevX, p.y, p.w, p.h, false)) {
          p.x = prevX;
        } else {
          const safe = this.resolvePenetration(p.x, p.y, p.w, p.h);
          if (safe) {
            p.x = safe.x;
            p.y = safe.y;
          }
        }
      }
      if (!this.rules.horizontalLoop) {
        p.x = Math.max(TILE_SIZE, Math.min(ARENA_W - TILE_SIZE - p.w, p.x));
      }
      p.vx = 0;
    }
  }

  private movePlayerY(p: PlayerState, dy: number, dropDown: boolean): void {
    const prevY = p.y;
    p.y += dy;
    p.grounded = false;

    const hitSolid = this.collidesSolid(p.x, p.y, p.w, p.h, false);
    const hitOneWay = !dropDown && this.collidesOneWay(p, prevY);

    if (hitSolid || hitOneWay) {
      const movingIntoSupport = (p.gravityDir === 1 && dy >= 0) || (p.gravityDir === -1 && dy <= 0);
      if (dy !== 0) {
        const step = dy > 0 ? -0.5 : 0.5;
        for (let guard = 0; guard < 24; guard++) {
          p.y += step;
          if (!this.collidesSolid(p.x, p.y, p.w, p.h, false) && (dropDown || !this.collidesOneWay(p, prevY))) {
            break;
          }
        }
      }
      if (this.collidesSolid(p.x, p.y, p.w, p.h, false)) {
        if (!this.collidesSolid(p.x, prevY, p.w, p.h, false)) {
          p.y = prevY;
        } else {
          const safe = this.resolvePenetration(p.x, p.y, p.w, p.h);
          if (safe) {
            p.x = safe.x;
            p.y = safe.y;
          }
        }
      }
      if (movingIntoSupport) p.grounded = true;
      p.vy = 0;
    }

    p.y = Math.max(TILE_SIZE, Math.min(ARENA_H - TILE_SIZE - p.h, p.y));
  }

  private collidesOneWay(p: PlayerState, prevY: number): boolean {
    const map = MAP_BY_ID[this.mapId];
    const startCol = Math.floor(p.x / TILE_SIZE);
    const endCol = Math.floor((p.x + p.w - 0.01) / TILE_SIZE);
    const startRow = Math.floor(p.y / TILE_SIZE);
    const endRow = Math.floor((p.y + p.h - 0.01) / TILE_SIZE);

    for (let r = startRow; r <= endRow; r++) {
      if (r < 0 || r >= GRID_ROWS) continue;
      for (let c = startCol; c <= endCol; c++) {
        const wc = this.rules.horizontalLoop ? ((c % GRID_COLS) + GRID_COLS) % GRID_COLS : c;
        if (wc < 0 || wc >= GRID_COLS) continue;
        if (map.grid[r][wc] === 3) {
          const tileTop = r * TILE_SIZE;
          const tileBottom = tileTop + TILE_SIZE;
          if (p.gravityDir === 1 && p.vy >= 0 && prevY + p.h <= tileTop + 1.5) return true;
          if (p.gravityDir === -1 && p.vy <= 0 && prevY >= tileBottom - 1.5) return true;
        }
      }
    }
    return false;
  }

  public getTileAt(row: number, col: number): TileType {
    if (this.gameRomId !== 'GAME_001') {
      if ((this.gameRomId === 'GAME_010' || this.gameRomId === 'GAME_050') && this.mazeGrid) {
        const c = this.mazeGrid[row]?.[col];
        if (c === 1) return 1;
        if (c === 2) return 2;
        return 0;
      }
      if (row <= 0 || row >= GRID_ROWS - 1 || col <= 0 || col >= GRID_COLS - 1) return 1;
      const hasBuild = this.blocks.some((b) => b.row === row && b.col === col);
      return hasBuild ? 2 : 0;
    }

    if (row < 0 || row >= GRID_ROWS) return 1;
    let wc = col;
    if (this.rules.horizontalLoop) {
      wc = ((col % GRID_COLS) + GRID_COLS) % GRID_COLS;
      if ((wc === 0 || wc === GRID_COLS - 1) && row > 0 && row < GRID_ROWS - 1) return 0;
    } else if (col < 0 || col >= GRID_COLS) {
      return 1;
    }

    const map = MAP_BY_ID[this.mapId];
    const baseTile = map.grid[row][wc];
    if (baseTile === 2 && this.brokenTiles.has(`${row},${wc}`)) return 0;
    if (baseTile === 0 && this.blocks.some((b) => b.row === row && b.col === wc)) return 2;
    return baseTile;
  }

  public collidesSolid(x: number, y: number, w: number, h: number, includeOneWay: boolean): boolean {
    if (this.gameRomId !== 'GAME_001') {
      if (this.gameRomId === 'GAME_002' || this.gameRomId === 'GAME_007') {
        return x < 8 || x + w > ARENA_W - 8;
      }
      if (this.gameRomId === 'GAME_010' || this.gameRomId === 'GAME_050') {
        return this.collidesTopDownBlocked(x, y, w, h);
      }
      for (const blk of this.blocks) {
        const bx = blk.x ?? blk.col * TILE_SIZE;
        const by = blk.y ?? blk.row * TILE_SIZE;
        if (this.rectsOverlap(x, y, w, h, bx, by, TILE_SIZE, TILE_SIZE)) return true;
      }
      return x < 4 || x + w > ARENA_W - 4 || y < 4 || y + h > ARENA_H - 4;
    }

    const startCol = Math.floor(x / TILE_SIZE);
    const endCol = Math.floor((x + w - 0.01) / TILE_SIZE);
    const startRow = Math.floor(y / TILE_SIZE);
    const endRow = Math.floor((y + h - 0.01) / TILE_SIZE);

    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const tile = this.getTileAt(r, c);
        if (tile === 1 || tile === 2) return true;
        if (includeOneWay && tile === 3) return true;
      }
    }
    return false;
  }

  private tryDestroyTileAtPoint(px: number, py: number): boolean {
    if (!this.rules.breakBlocks) return false;
    const col = this.wrapCol(Math.floor(px / TILE_SIZE));
    const row = Math.floor(py / TILE_SIZE);

    // Check BUILD block
    const bIdx = this.blocks.findIndex(
      (b) => (b.row === row && b.col === col) || (b.x !== undefined && b.y !== undefined && Math.hypot(b.x - px, b.y - py) < 10)
    );
    if (bIdx !== -1) {
      this.blocks.splice(bIdx, 1);
      this.events.push({ type: 'break' });
      this.spawnParticles(px, py, 6, 3);
      return true;
    }

    // MAZE / RUN breakable walls (cell === 2)
    if ((this.gameRomId === 'GAME_010' || this.gameRomId === 'GAME_050') && this.mazeGrid) {
      if (row > 0 && row < GRID_ROWS - 1 && col > 0 && col < GRID_COLS - 1 && this.mazeGrid[row]?.[col] === 2) {
        this.mazeGrid[row][col] = 0;
        this.staticVersion++;
        this.events.push({ type: 'break' });
        this.spawnParticles(col * TILE_SIZE + 4, row * TILE_SIZE + 4, 5, 3);
        return true;
      }
      return false;
    }

    // MINING ore break
    if (this.gameRomId === 'GAME_008') {
      for (const ore of this.ores) {
        if (!ore.mined && Math.hypot(ore.x + 4 - px, ore.y + 4 - py) < 10) {
          ore.mined = true;
          this.events.push({ type: 'break' });
          return true;
        }
      }
      return false;
    }

    if (row <= 0 || row >= GRID_ROWS - 1) return false;
    if (!this.rules.horizontalLoop && (col <= 0 || col >= GRID_COLS - 1)) return false;

    const map = MAP_BY_ID[this.mapId];
    if (map.grid[row]?.[col] === 2 && !this.brokenTiles.has(`${row},${col}`)) {
      this.brokenTiles.add(`${row},${col}`);
      this.events.push({ type: 'break' });
      this.spawnParticles(col * TILE_SIZE + 4, row * TILE_SIZE + 4, 6, 3);
      return true;
    }
    return false;
  }

  private checkSwordHits(
    attackerId: 0 | 1,
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    facing: 1 | -1
  ): void {
    const sx = facing === 1 ? ax + aw : ax - 11;
    const sy = ay;
    const sw = 11;
    const sh = ah;

    if (this.rules.breakBlocks) {
      this.tryDestroyTileAtPoint(sx + sw / 2, sy + sh / 2);
    }

    for (const b of this.bullets) {
      if (b.ownerId !== attackerId && this.rectsOverlap(sx, sy, sw, sh, b.x - 1, b.y - 1, 4, 4)) {
        b.vx = -b.vx * 1.1;
        b.ownerId = attackerId;
        b.canHitOwner = false;
        b.life = Math.max(b.life, 1.5);
        this.events.push({ type: 'deflect' });
      }
    }

    // TENNIS / SOCCER / GOLF / BOWLING ball smash
    for (const ball of this.balls) {
      if (this.rectsOverlap(sx, sy, sw, sh, ball.x - 3, ball.y - 3, 6, 6)) {
        ball.vx = facing * 135;
        ball.lastTouch = attackerId;
        this.events.push({ type: 'deflect' });
      }
    }

    // RUN monsters slash
    if (this.gameRomId === 'GAME_050') {
      for (const m of this.modeData.monsters ?? []) {
        if (m.state !== 'DEAD' && this.rectsOverlap(sx, sy, sw, sh, m.x, m.y, 9, 9)) {
          damageRunMonster(this, m, 3, attackerId, facing * 90, 0, 0.45);
        }
      }
    }

    const target = this.players[attackerId === 0 ? 1 : 0];
    if (this.rectsOverlap(sx, sy, sw, sh, target.x, target.y, target.w, target.h)) {
      this.applyHit(attackerId, target.id, 'SWORD', 1);
    }
  }

  private checkTackleHits(p: PlayerState): void {
    if (this.rules.breakBlocks) {
      this.tryDestroyTileAtPoint(p.x + (p.facing === 1 ? p.w + 1 : -1), p.y + p.h / 2);
    }
    if (this.gameRomId === 'GAME_050') {
      for (const m of this.modeData.monsters ?? []) {
        if (m.state !== 'DEAD' && this.rectsOverlap(p.x, p.y, p.w, p.h, m.x, m.y, 9, 9)) {
          damageRunMonster(this, m, 2, p.id, p.facing * 80, 0, 0.35);
        }
      }
    }
    const target = this.players[p.id === 0 ? 1 : 0];
    if (this.rectsOverlap(p.x, p.y, p.w, p.h, target.x, target.y, target.w, target.h)) {
      this.applyHit(p.id, target.id, 'TACKLE', 1);
    }
  }

  private updateClones(dt: number): void {
    for (let i = this.clones.length - 1; i >= 0; i--) {
      const c = this.clones[i];
      c.life -= dt;
      c.swordTimer = Math.max(0, c.swordTimer - dt);
      c.racketTimer = Math.max(0, c.racketTimer - dt);
      if (c.life <= 0) {
        this.clones.splice(i, 1);
        continue;
      }

      const owner = this.players[c.ownerId];
      const idx = Math.max(0, owner.history.length - 1 - c.delayFrames);
      const frame = owner.history[idx];
      if (frame) {
        c.x = frame.x;
        c.y = frame.y;
        c.facing = frame.facing;
        c.gravityDir = frame.gravityDir;
        c.w = Math.max(8, Math.round(8 * frame.scale));
        c.h = Math.max(10, Math.round(10 * frame.scale));

        if (frame.actionTriggered === 'SHOOT' && this.bullets.length < MAX_BULLETS_TOTAL) {
          frame.actionTriggered = null;
          this.bullets.push({
            id: this.nextEntityId++,
            ownerId: c.ownerId,
            x: c.facing === 1 ? c.x + c.w + 1 : c.x - 3,
            y: c.y + c.h * 0.45,
            vx: c.facing * 155,
            vy: 0,
            bouncesLeft: this.rules.reflectCount,
            canHitOwner: false,
            life: 2.2,
            portalCooldown: 0,
          });
          this.events.push({ type: 'shoot' });
        } else if (frame.actionTriggered === 'SWORD') {
          frame.actionTriggered = null;
          c.swordTimer = 0.16;
          this.events.push({ type: 'sword' });
        }
      }

      if (this.gameRomId === 'GAME_006') {
        // Clone also swings racket in TENNIS!
        this.tryHitTennisBall(c.ownerId, c.x + c.w / 2, c.y + c.h / 2, 0);
      }

      if (c.swordTimer > 0) {
        this.checkSwordHits(c.ownerId, c.x, c.y, c.w, c.h, c.facing);
      }
    }
  }

  private getEntityTimeScale(x: number, y: number, vx: number, vy: number, ownerId: 0 | 1): number {
    if (!this.rules.timeSlowWhileStill) return 1.0;
    for (const p of this.players) {
      if (!p.timeActive) continue;
      const dx = p.x + p.w / 2 - x;
      const dy = p.y + p.h / 2 - y;
      const dist = Math.hypot(dx, dy);
      const headingToward = dx * vx + dy * vy > 0;
      if (dist < 56 && (p.id !== ownerId || headingToward)) {
        return 0.35;
      }
    }
    return 1.0;
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const timeScale = this.getEntityTimeScale(b.x, b.y, b.vx, b.vy, b.ownerId);
      const bdt = dt * timeScale;
      b.life -= bdt;
      b.portalCooldown = Math.max(0, b.portalCooldown - bdt);
      if (b.life <= 0) {
        this.bullets.splice(i, 1);
        continue;
      }

      const nextX = b.x + b.vx * bdt;
      if (this.rules.horizontalLoop && this.gameRomId !== 'GAME_006') {
        b.x = ((nextX % ARENA_W) + ARENA_W) % ARENA_W;
      } else {
        b.x = nextX;
      }

      if (this.collidesSolid(b.x, b.y, 2, 2, false)) {
        this.tryDestroyTileAtPoint(b.x + 1, b.y + 1);
        if (b.bouncesLeft > 0) {
          b.vx = -b.vx;
          b.x += Math.sign(b.vx) * 2;
          b.bouncesLeft--;
          b.canHitOwner = true;
          this.events.push({ type: 'deflect' });
        } else {
          this.spawnParticles(b.x, b.y, 3, 2);
          this.bullets.splice(i, 1);
          continue;
        }
      }

      b.y += b.vy * bdt;
      if (this.gameRomId !== 'GAME_002' && this.gameRomId !== 'GAME_007' && this.collidesSolid(b.x, b.y, 2, 2, false)) {
        this.tryDestroyTileAtPoint(b.x + 1, b.y + 1);
        if (b.bouncesLeft > 0) {
          b.vy = -b.vy;
          b.y += Math.sign(b.vy) * 2;
          b.bouncesLeft--;
          b.canHitOwner = true;
          this.events.push({ type: 'deflect' });
        } else {
          this.spawnParticles(b.x, b.y, 3, 2);
          this.bullets.splice(i, 1);
          continue;
        }
      }

      if (b.portalCooldown <= 0) {
        const dest = this.findPortalDestination(b.x, b.y);
        if (dest) {
          b.x = dest.x;
          b.y = dest.y;
          b.portalCooldown = 0.35;
          this.events.push({ type: 'portal' });
        }
      }

      // TERRITORY paint on bullet travel
      if (this.gameRomId === 'GAME_045') {
        paintTerritoryRadius(this, b.x, b.y, b.ownerId, 0);
      }

      // BUTTON SNIPER (GAME_037): shoot active buttons!
      if (this.gameRomId === 'GAME_037' && this.modeData.items) {
        let hitBtn = false;
        for (const it of this.modeData.items) {
          if (it.kind === 'BTN' && Math.hypot(it.x - b.x, it.y - b.y) < 10) {
            this.players[b.ownerId].points += it.value * this.rules.valueMultiplier;
            this.events.push({ type: 'score' });
            it.x = 20 + Math.floor(this.rand() * 120);
            it.y = 20 + Math.floor(this.rand() * 76);
            this.bullets.splice(i, 1);
            hitBtn = true;
            break;
          }
        }
        if (hitBtn) continue;
      }

      // RUN MONSTER hit check (GAME_050)
      if (this.gameRomId === 'GAME_050' && this.modeData.monsters?.length) {
        let hitM = false;
        for (const m of this.modeData.monsters) {
          if (m.state !== 'DEAD' && this.rectsOverlap(b.x, b.y, 4, 4, m.x, m.y, 9, 9)) {
            damageRunMonster(
              this,
              m,
              b.isFreeze ? 1 : 3,
              b.ownerId,
              Math.sign(b.vx) * 65,
              Math.sign(b.vy) * 65,
              b.isFreeze ? 1.8 : 0.35
            );
            this.bullets.splice(i, 1);
            hitM = true;
            break;
          }
        }
        if (hitM) continue;
      }

      // TOWER collapse check (GAME_049)
      if (this.gameRomId === 'GAME_049' && this.modeData.towerBlocks?.length) {
        const oppId: 0 | 1 = b.ownerId === 0 ? 1 : 0;
        let topIdx = -1;
        for (let ti = this.modeData.towerBlocks.length - 1; ti >= 0; ti--) {
          if (this.modeData.towerBlocks[ti].ownerId === oppId) {
            topIdx = ti;
            break;
          }
        }
        if (topIdx >= 0) {
          const tb = this.modeData.towerBlocks[topIdx];
          if (this.rectsOverlap(b.x, b.y, 3, 3, tb.x, tb.y, tb.w, tb.h)) {
            this.modeData.towerBlocks.splice(topIdx, 1);
            this.events.push({ type: 'break' });
            this.spawnParticles(b.x, b.y, 5, 3);
            this.bullets.splice(i, 1);
            continue;
          }
        }
      }

      // TENNIS / SOCCER / GOLF / BOWLING: bullets alter ball velocity!
      for (const ball of this.balls) {
        if (Math.hypot(ball.x - b.x, ball.y - b.y) < 7) {
          ball.vx += b.vx * 0.65;
          ball.vy += b.vy * 0.65;
          ball.lastTouch = b.ownerId;
          this.bullets.splice(i, 1);
          this.events.push({ type: 'deflect' });
          break;
        }
      }
      if (!this.bullets[i]) continue;

      // Hit players
      let consumed = false;
      for (const p of this.players) {
        if (p.id === b.ownerId && !b.canHitOwner) continue;
        if (this.rectsOverlap(b.x, b.y, 3, 3, p.x, p.y, p.w, p.h)) {
          this.applyHit(b.ownerId, p.id, b.isFreeze ? 'FREEZE' : 'BULLET', 1);
          consumed = true;
          break;
        }
      }
      if (consumed) this.bullets.splice(i, 1);
    }
  }

  private updateBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      const timeScale = this.getEntityTimeScale(b.x, b.y, b.vx, b.vy, b.ownerId);
      const bdt = dt * timeScale;
      b.fuse -= bdt;
      b.portalCooldown = Math.max(0, b.portalCooldown - bdt);

      if (this.gameRomId === 'GAME_001' || this.gameRomId === 'GAME_007') {
        b.vy += 300 * b.gravityDir * bdt;
        b.vy = Math.max(-160, Math.min(160, b.vy));
      } else {
        b.vx *= 0.92;
        b.vy *= 0.92;
      }

      const nx = b.x + b.vx * bdt;
      if (this.rules.horizontalLoop) {
        b.x = ((nx % ARENA_W) + ARENA_W) % ARENA_W;
      } else {
        b.x = Math.max(8, Math.min(ARENA_W - 14, nx));
      }
      if (this.collidesSolid(b.x, b.y, 6, 6, false)) {
        b.x -= b.vx * bdt;
        b.vx = -b.vx * 0.4;
      }

      b.y += b.vy * bdt;
      if (this.gameRomId === 'GAME_001' && this.collidesSolid(b.x, b.y, 6, 6, true)) {
        b.y -= b.vy * bdt;
        b.vy = 0;
        b.vx *= 0.72;
      }

      if (b.portalCooldown <= 0) {
        const dest = this.findPortalDestination(b.x + 3, b.y + 3);
        if (dest) {
          b.x = dest.x - 3;
          b.y = dest.y - 3;
          b.portalCooldown = 0.4;
          this.events.push({ type: 'portal' });
        }
      }

      if (b.fuse <= 0) {
        this.bombs.splice(i, 1);
        this.explodeBomb(b);
      }
    }
  }

  private explodeBomb(b: BombEntity): void {
    const cx = b.x + 3;
    const cy = b.y + 3;
    this.events.push({ type: 'explode' });
    this.screenShake = Math.max(this.screenShake, 2.5);
    this.spawnParticles(cx, cy, 10, 3);
    emitRunNoise(this, cx, cy, 72, b.ownerId);

    for (const p of this.players) {
      if (Math.hypot(p.x + p.w / 2 - cx, p.y + p.h / 2 - cy) <= 23) {
        this.applyHit(b.ownerId, p.id, 'BOMB', 1);
      }
    }

    // EXPLOSION SLEEP wake check (blocked by BUILD blocks)
    if (this.gameRomId === 'GAME_038') {
      for (const p of this.players) {
        const dist = Math.hypot(p.x + 4 - cx, p.y + 4 - cy);
        if (dist <= 36) {
          const shielded = this.blocks.some(
            (blk) => Math.hypot((blk.x ?? blk.col * TILE_SIZE) - p.x, (blk.y ?? blk.row * TILE_SIZE) - p.y) < 16
          );
          if (!shielded) {
            p.carryData = Math.max(0, (p.carryData ?? 0) - 25);
            p.stunTimer = 0.8;
            this.events.push({ type: 'hit' });
          }
        }
      }
    }

    // TERRITORY paint blast
    if (this.gameRomId === 'GAME_045') {
      paintTerritoryRadius(this, cx, cy, b.ownerId, 1);
    }

    // RUN MONSTER blast
    if (this.gameRomId === 'GAME_050' && this.modeData.monsters?.length) {
      for (const m of this.modeData.monsters) {
        if (m.state === 'DEAD') continue;
        const d = Math.hypot(m.x + 4 - cx, m.y + 4 - cy);
        if (d <= 28) {
          const len = d || 1;
          damageRunMonster(this, m, 6, b.ownerId, ((m.x - cx) / len) * 110, ((m.y - cy) / len) * 110, 0.85);
        }
      }
    }

    // DESTRUCTION TOWER blast
    if (this.gameRomId === 'GAME_049' && this.modeData.towerBlocks?.length) {
      const oppId: 0 | 1 = b.ownerId === 0 ? 1 : 0;
      for (let k = this.modeData.towerBlocks.length - 1; k >= 0; k--) {
        const tb = this.modeData.towerBlocks[k];
        if (tb.ownerId === oppId && Math.hypot(tb.x + tb.w / 2 - cx, tb.y + tb.h / 2 - cy) < 34) {
          this.modeData.towerBlocks.splice(k, 1);
          break;
        }
      }
    }

    // CAT scatter blast
    if (this.gameRomId === 'GAME_043') {
      for (const npc of this.modeData.npcs ?? []) {
        const dx = npc.x - cx;
        const dy = npc.y - cy;
        const d = Math.hypot(dx, dy);
        if (d < 44 && d > 0.1) {
          npc.vx = (dx / d) * 90;
          npc.vy = (dy / d) * 90;
        }
      }
    }

    // Blast balls (SOCCER / TENNIS / GOLF / BOWLING)
    for (const ball of this.balls) {
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      const d = Math.hypot(dx, dy);
      if (d < 36 && d > 0.1) {
        ball.vx = (dx / d) * 165;
        ball.vy = (dy / d) * 165;
        ball.lastTouch = b.ownerId;
      }
    }

    // Scatter fish (BOMB x FISHING)
    for (const f of this.fishes) {
      const dx = f.x - cx;
      const dy = f.y - cy;
      const d = Math.hypot(dx, dy);
      if (d < 38 && d > 0.1) {
        f.vx = (dx / d) * 65;
        f.vy = (dy / d) * 65;
      }
    }

    // Blast ores in MINING even without BREAK!
    if (this.gameRomId === 'GAME_008') {
      const owner = this.players[b.ownerId];
      for (const ore of this.ores) {
        if (!ore.mined && Math.hypot(ore.x + 4 - cx, ore.y + 4 - cy) < 22) {
          ore.mined = true;
          owner.carryingOreCount++;
          owner.carryingOreValue += ore.value;
        }
      }
    }

    // Chain-detonate nearby bombs
    for (const other of this.bombs) {
      if (Math.hypot(other.x + 3 - cx, other.y + 3 - cy) <= 24) {
        other.fuse = Math.min(other.fuse, 0.08);
      }
    }

    if (this.rules.breakBlocks) {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const tx = cx + dc * TILE_SIZE;
          const ty = cy + dr * TILE_SIZE;
          if (Math.hypot(tx - cx, ty - cy) <= 20) {
            this.tryDestroyTileAtPoint(tx, ty);
          }
        }
      }
    }

    if (this.rules.reflectCount > 0 && this.bullets.length < MAX_BULLETS_TOTAL - 4) {
      for (const [vx, vy] of [
        [110, -110],
        [-110, -110],
        [110, 110],
        [-110, 110],
      ]) {
        this.bullets.push({
          id: this.nextEntityId++,
          ownerId: b.ownerId,
          x: cx,
          y: cy,
          vx,
          vy,
          bouncesLeft: this.rules.reflectCount,
          canHitOwner: true,
          life: 1.1,
          isShockwave: true,
          portalCooldown: 0.1,
        });
      }
    }
  }

  private tryTeleportPlayer(p: PlayerState): void {
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const dest = this.findPortalDestination(cx, cy);
    if (!dest) return;

    if (this.gameRomId === 'GAME_002' || this.gameRomId === 'GAME_007') {
      p.x = Math.max(8, Math.min(ARENA_W - 8 - p.w, dest.x - p.w / 2));
      p.y = dest.y - p.h / 2;
      p.portalCooldown = 0.55;
      this.events.push({ type: 'portal' });
      return;
    }

    const candidateX = Math.max(TILE_SIZE, Math.min(ARENA_W - TILE_SIZE - p.w, dest.x - p.w / 2));
    const candidateY = Math.max(TILE_SIZE, Math.min(ARENA_H - TILE_SIZE - p.h, dest.y - p.h / 2));
    const safe = this.resolvePenetration(candidateX, candidateY, p.w, p.h);
    if (safe) {
      p.x = safe.x;
      p.y = safe.y;
      p.portalCooldown = 0.48;
      this.events.push({ type: 'portal' });
      this.spawnParticles(dest.x, dest.y, 5, 2);
    }
  }

  private findPortalDestination(x: number, y: number): { x: number; y: number } | null {
    for (const pt of this.portals) {
      if (Math.hypot(pt.x - x, pt.y - y) <= 7.5) {
        const partner = this.portals.find(
          (other) => other.ownerId === pt.ownerId && other.pairIndex !== pt.pairIndex
        );
        if (partner) return { x: partner.x, y: partner.y };
      }
    }
    return null;
  }

  private applyHit(
    attackerId: 0 | 1,
    targetId: 0 | 1,
    source: 'BULLET' | 'SWORD' | 'BOMB' | 'TACKLE' | 'FREEZE',
    amount: number
  ): void {
    const target = this.players[targetId];
    if (target.invulnTimer > 0) return;

    // Genre-specific damage/disruption conversion for non-BATTLE games
    if (this.gameRomId !== 'GAME_001') {
      target.invulnTimer = 0.55;
      target.hitFlashTimer = 0.22;
      target.lightFlashTimer = 0.3;
      this.screenFlash = 0.1;
      this.screenShake = Math.max(this.screenShake, 1.8);

      const attacker = this.players[attackerId];
      const pushDir = target.x >= attacker.x ? 1 : -1;

      if (this.gameRomId === 'GAME_002') {
        if (target.stunImmunity <= 0) target.stunTimer = source === 'FREEZE' ? 1.1 : 0.75;
        target.vy = 10;
      } else if (this.gameRomId === 'GAME_003') {
        if (target.stunImmunity <= 0) target.stunTimer = source === 'FREEZE' ? 1.0 : 0.7;
        target.speed *= 0.2;
        target.angle += 1.6;
      } else if (this.gameRomId === 'GAME_004') {
        target.isFishing = false;
        target.fishingTimer = 0;
        target.biteTimer = 0;
        if (target.points > 0) target.points = Math.max(0, target.points - 1);
      } else if (this.gameRomId === 'GAME_005' || this.gameRomId === 'GAME_008') {
        if (target.stunImmunity <= 0) target.stunTimer = source === 'FREEZE' ? 1.0 : 0.7;
        target.vx = pushDir * 70;
        if (target.carryingOreCount > 0) {
          target.carryingOreCount--;
          target.carryingOreValue = Math.max(0, target.carryingOreValue - 2);
        }
      } else if (this.gameRomId === 'GAME_007') {
        target.vx = pushDir * 95;
        target.vy = -50;
      } else if (this.gameRomId === 'GAME_038') {
        // SLEEP: explosion/gunshot/tackle wakes rival sleeper!
        target.carryData = Math.max(0, (target.carryData ?? 0) - 20);
        if (target.stunImmunity <= 0) target.stunTimer = 0.75;
      } else if (this.gameRomId === 'GAME_050') {
        // RUN BETRAYAL: stun rival survivor or heal on HEAL!
        if (this.rules.reverseDamageAndHeal && source !== 'TACKLE') {
          target.hp = Math.min(target.maxHp, target.hp + 1);
          this.events.push({ type: 'heal' });
        } else {
          if (target.stunImmunity <= 0) target.stunTimer = source === 'FREEZE' ? 1.25 : 0.85;
          target.vx = pushDir * 60;
        }
      } else if (this.getGameNum() >= 29 && this.getGameNum() <= 36) {
        // PUZZLE / BOARD games: disrupt opponent cursor/time slightly
        if (this.modeData.turnState && this.modeData.turnState.currentTurn === targetId) {
          this.modeData.turnState.turnTimer = Math.max(1.5, this.modeData.turnState.turnTimer - 2.0);
        } else if (target.stunImmunity <= 0) {
          target.stunTimer = 0.6;
        }
      } else {
        if (target.stunImmunity <= 0) target.stunTimer = source === 'FREEZE' ? 1.0 : 0.65;
        target.vx = pushDir * 75;
      }

      this.events.push({ type: source === 'FREEZE' ? 'freeze' : 'hit' });

      if (this.rules.swapOnHit && attackerId !== targetId && attacker.swapCooldown <= 0 && target.swapCooldown <= 0 && this.getGameNum() !== 50) {
        const ax = attacker.x;
        const ay = attacker.y;
        const aLap = attacker.lap;
        const aCp = attacker.checkpoint;
        attacker.x = target.x;
        attacker.y = target.y;
        attacker.lap = target.lap;
        attacker.checkpoint = target.checkpoint;
        target.x = ax;
        target.y = ay;
        target.lap = aLap;
        target.checkpoint = aCp;
        if (this.gameRomId === 'GAME_002') {
          attacker.progress = Math.round((attacker.y / SKI_FINISH_Y) * 1000);
          target.progress = Math.round((target.y / SKI_FINISH_Y) * 1000);
        } else if (this.gameRomId === 'GAME_007') {
          attacker.progress = Math.max(0, Math.min(1000, Math.round(((CLIMB_TOWER_H - attacker.y) / (CLIMB_TOWER_H - CLIMB_SUMMIT_Y)) * 1000)));
          target.progress = Math.max(0, Math.min(1000, Math.round(((CLIMB_TOWER_H - target.y) / (CLIMB_TOWER_H - CLIMB_SUMMIT_Y)) * 1000)));
        }
        attacker.swapCooldown = 0.65;
        target.swapCooldown = 0.65;
        this.events.push({ type: 'swap' });
      }
      return;
    }

    // Standard BATTLE damage
    if (source === 'FREEZE') {
      if (target.stunImmunity <= 0) target.stunTimer = 1.0;
      target.invulnTimer = 0.5;
      this.events.push({ type: 'freeze' });
      return;
    }

    const isReversed = this.rules.reverseDamageAndHeal && source !== 'TACKLE';
    if (isReversed) {
      if (target.hp < target.maxHp) target.hp = Math.min(target.maxHp, target.hp + amount);
      target.invulnTimer = 0.35;
      target.lightFlashTimer = 0.25;
      this.events.push({ type: 'heal' });
    } else {
      target.hp = Math.max(0, target.hp - amount);
      target.invulnTimer = 0.45;
      target.hitFlashTimer = 0.22;
      target.lightFlashTimer = 0.3;
      this.screenFlash = 0.14;
      this.screenShake = Math.max(this.screenShake, 2.0);
      const attacker = this.players[attackerId];
      const pushDir = target.x >= attacker.x ? 1 : -1;
      target.vx = pushDir * 80;
      target.vy = -55 * target.gravityDir;
      this.events.push({ type: 'hit' });
      this.spawnParticles(target.x + target.w / 2, target.y + target.h / 2, 6, 3);
    }

    if (this.rules.swapOnHit && attackerId !== targetId) {
      const attacker = this.players[attackerId];
      if (attacker.swapCooldown <= 0 && target.swapCooldown <= 0) {
        const safeA = this.resolvePenetration(target.x, target.y, attacker.w, attacker.h);
        const safeB = this.resolvePenetration(attacker.x, attacker.y, target.w, target.h);
        if (safeA && safeB) {
          attacker.x = safeA.x;
          attacker.y = safeA.y;
          target.x = safeB.x;
          target.y = safeB.y;
          attacker.swapCooldown = 0.65;
          target.swapCooldown = 0.65;
          this.events.push({ type: 'swap' });
        }
      }
    }

    if (this.rules.victoryMode === 'POINTS' && target.hp <= 0) {
      const scorer = this.players[attackerId === targetId ? (targetId === 0 ? 1 : 0) : attackerId];
      scorer.points += 2;
      const map = MAP_BY_ID[this.mapId];
      const spawn = map.spawns[target.id];
      target.x = spawn.x;
      target.y = spawn.y;
      target.vx = 0;
      target.vy = 0;
      target.hp = target.maxHp;
      target.invulnTimer = 1.0;
      this.events.push({ type: 'coin' });
    }
  }

  private updateCoins(dt: number): void {
    this.coinSpawnTimer -= dt;
    if (this.coinSpawnTimer <= 0 && this.coins.length < MAX_COINS_TOTAL) {
      this.coinSpawnTimer = 3.2;
      for (let tries = 0; tries < 20; tries++) {
        const col = 1 + Math.floor(this.rand() * (GRID_COLS - 2));
        const row = 2 + Math.floor(this.rand() * (GRID_ROWS - 3));
        if (this.getTileAt(row, col) === 0) {
          const cx = col * TILE_SIZE + 4;
          const cy =
            this.gameRomId === 'GAME_002'
              ? 60 + this.rand() * (SKI_FINISH_Y - 120)
              : row * TILE_SIZE + 4;
          if (!this.coins.some((c) => Math.hypot(c.x - cx, c.y - cy) < 12)) {
            this.coins.push({ id: this.nextEntityId++, x: cx, y: cy, bobPhase: this.rand() * 6.28 });
            break;
          }
        }
      }
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.bobPhase += dt * 4;
      for (const p of this.players) {
        if (this.rectsOverlap(p.x, p.y, p.w, p.h, c.x - 3, c.y - 3, 6, 6)) {
          const delta = (this.rules.reverseDamageAndHeal ? -1 : 1) * this.rules.valueMultiplier;
          p.points += delta;
          this.coins.splice(i, 1);
          this.events.push({ type: 'coin' });
          this.spawnParticles(c.x, c.y, 4, 2);
          break;
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  public spawnParticles(x: number, y: number, count: number, tone: 1 | 2 | 3): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES_TOTAL) this.particles.shift();
      const angle = this.rand() * Math.PI * 2;
      const speed = 18 + this.rand() * 44;
      this.particles.push({
        id: this.nextEntityId++,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.28 + this.rand() * 0.2,
        maxLife: 0.48,
        tone,
        size: this.rand() > 0.5 ? 2 : 1,
      });
    }
  }

  private evaluateRoundEnd(): void {
    const p0 = this.players[0];
    const p1 = this.players[1];

    switch (this.gameRomId) {
      case 'GAME_002': {
        if (p0.y >= SKI_FINISH_Y && p1.y >= SKI_FINISH_Y) {
          this.roundWinner = 'DRAW';
          this.roundEndReason = 'PHOTO FINISH';
        } else if (p0.y >= SKI_FINISH_Y) {
          this.roundWinner = 0;
          this.roundsWon[0]++;
          this.roundEndReason = 'GOAL REACHED';
        } else if (p1.y >= SKI_FINISH_Y) {
          this.roundWinner = 1;
          this.roundsWon[1]++;
          this.roundEndReason = 'GOAL REACHED';
        } else if (this.roundTimeLeft <= 0) {
          this.roundWinner = p0.y > p1.y ? 0 : p1.y > p0.y ? 1 : 'DRAW';
          if (this.roundWinner !== 'DRAW') this.roundsWon[this.roundWinner]++;
          this.roundEndReason = 'DISTANCE LEAD';
        }
        return;
      }
      case 'GAME_003': {
        if (p0.lap > 3 && p1.lap > 3) {
          this.roundWinner = 'DRAW';
          this.roundEndReason = 'PHOTO FINISH';
        } else if (p0.lap > 3) {
          this.roundWinner = 0;
          this.roundsWon[0]++;
          this.roundEndReason = '3 LAPS FINISH';
        } else if (p1.lap > 3) {
          this.roundWinner = 1;
          this.roundsWon[1]++;
          this.roundEndReason = '3 LAPS FINISH';
        } else if (this.roundTimeLeft <= 0) {
          this.roundWinner = p0.progress > p1.progress ? 0 : p1.progress > p0.progress ? 1 : 'DRAW';
          if (this.roundWinner !== 'DRAW') this.roundsWon[this.roundWinner]++;
          this.roundEndReason = 'LAP LEAD';
        }
        return;
      }
      case 'GAME_004':
      case 'GAME_005':
      case 'GAME_008': {
        if (this.roundTimeLeft <= 0 || this.matchTimeLeft <= 0) {
          this.roundWinner = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
          if (this.roundWinner !== 'DRAW') this.roundsWon[this.roundWinner]++;
          this.roundEndReason = this.roundWinner === 'DRAW' ? 'TIME UP DRAW' : 'SCORE LEAD';
        }
        return;
      }
      case 'GAME_006':
      case 'GAME_009': {
        const target = this.rules.targetPoints;
        if (p0.points >= target) {
          this.roundWinner = 0;
          this.roundsWon[0]++;
          this.roundEndReason = `${target}PT WIN`;
        } else if (p1.points >= target) {
          this.roundWinner = 1;
          this.roundsWon[1]++;
          this.roundEndReason = `${target}PT WIN`;
        } else if (this.roundTimeLeft <= 0) {
          this.roundWinner = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
          if (this.roundWinner !== 'DRAW') this.roundsWon[this.roundWinner]++;
          this.roundEndReason = 'SCORE LEAD';
        }
        return;
      }
      case 'GAME_007': {
        if (p0.y <= CLIMB_SUMMIT_Y && p1.y <= CLIMB_SUMMIT_Y) {
          this.roundWinner = 'DRAW';
          this.roundEndReason = 'TIE SUMMIT';
        } else if (p0.y <= CLIMB_SUMMIT_Y) {
          this.roundWinner = 0;
          this.roundsWon[0]++;
          this.roundEndReason = 'SUMMIT REACHED';
        } else if (p1.y <= CLIMB_SUMMIT_Y) {
          this.roundWinner = 1;
          this.roundsWon[1]++;
          this.roundEndReason = 'SUMMIT REACHED';
        } else if (this.roundTimeLeft <= 0) {
          this.roundWinner = p0.y < p1.y ? 0 : p1.y < p0.y ? 1 : 'DRAW';
          if (this.roundWinner !== 'DRAW') this.roundsWon[this.roundWinner]++;
          this.roundEndReason = 'ALTITUDE LEAD';
        }
        return;
      }
      case 'GAME_010': {
        const exit = this.mazeExit ?? { x: 76, y: 12 };
        const p0Exit = Math.hypot(p0.x + 4 - (exit.x + 4), p0.y + 4 - exit.y) < 10;
        const p1Exit = Math.hypot(p1.x + 4 - (exit.x + 4), p1.y + 4 - exit.y) < 10;
        if (p0Exit && p1Exit) {
          this.roundWinner = 'DRAW';
          this.roundEndReason = 'SIMULTANEOUS EXIT';
        } else if (p0Exit) {
          this.roundWinner = 0;
          this.roundsWon[0]++;
          this.roundEndReason = 'MAZE ESCAPED';
        } else if (p1Exit) {
          this.roundWinner = 1;
          this.roundsWon[1]++;
          this.roundEndReason = 'MAZE ESCAPED';
        } else if (this.roundTimeLeft <= 0) {
          const d0 = Math.hypot(p0.x - exit.x, p0.y - exit.y);
          const d1 = Math.hypot(p1.x - exit.x, p1.y - exit.y);
          this.roundWinner = d0 < d1 ? 0 : d1 < d0 ? 1 : 'DRAW';
          if (this.roundWinner !== 'DRAW') this.roundsWon[this.roundWinner]++;
          this.roundEndReason = 'CLOSER TO EXIT';
        }
        return;
      }
    }

    // GAME_001 BATTLE
    if (this.rules.victoryMode === 'POINTS') {
      if (p0.points >= this.rules.targetPoints && p1.points >= this.rules.targetPoints) {
        this.roundWinner = 'DRAW';
        this.roundEndReason = 'SIMULTANEOUS TARGET';
      } else if (p0.points >= this.rules.targetPoints) {
        this.roundWinner = 0;
        this.roundsWon[0]++;
        this.roundEndReason = `${this.rules.targetPoints}PT REACHED`;
      } else if (p1.points >= this.rules.targetPoints) {
        this.roundWinner = 1;
        this.roundsWon[1]++;
        this.roundEndReason = `${this.rules.targetPoints}PT REACHED`;
      } else if (this.roundTimeLeft <= 0 || this.matchTimeLeft <= 0) {
        this.roundWinner = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        if (this.roundWinner !== 'DRAW') this.roundsWon[this.roundWinner]++;
        this.roundEndReason = this.roundWinner === 'DRAW' ? 'TIME UP DRAW' : 'POINTS LEAD';
      }
      return;
    }

    if (p0.hp <= 0 && p1.hp <= 0) {
      this.roundWinner = 'DRAW';
      this.roundEndReason = 'DOUBLE KO';
    } else if (p1.hp <= 0) {
      this.roundWinner = 0;
      this.roundsWon[0]++;
      this.roundEndReason = 'KO';
    } else if (p0.hp <= 0) {
      this.roundWinner = 1;
      this.roundsWon[1]++;
      this.roundEndReason = 'KO';
    } else if (this.roundTimeLeft <= 0 || this.matchTimeLeft <= 0) {
      this.roundWinner = p0.hp > p1.hp ? 0 : p1.hp > p0.hp ? 1 : 'DRAW';
      if (this.roundWinner !== 'DRAW') this.roundsWon[this.roundWinner]++;
      this.roundEndReason = this.roundWinner === 'DRAW' ? 'TIME UP DRAW' : 'TIME UP HP';
    }
  }

  private rectsOverlap(
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ): boolean {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  public getSnapshot(): GameSnapshot {
    return {
      tick: this.tick,
      gameRomId: this.gameRomId,
      seed: this.seed,
      round: this.round,
      roundsWon: [...this.roundsWon] as [number, number],
      roundsToWin: this.roundsToWin,
      roundTimeLeft: Number(this.roundTimeLeft.toFixed(2)),
      matchTimeLeft: Number(this.matchTimeLeft.toFixed(2)),
      mapId: this.mapId,
      staticVersion: this.staticVersion,
      rules: this.rules,
      players: [
        { ...this.players[0], history: [] },
        { ...this.players[1], history: [] },
      ],
      bullets: this.bullets.map((b) => ({ ...b })),
      bombs: this.bombs.map((b) => ({ ...b })),
      blocks: this.blocks.map((b) => ({ ...b })),
      portals: this.portals.map((p) => ({ ...p })),
      clones: this.clones.map((c) => ({ ...c })),
      traps: this.traps.map((t) => ({ ...t })),
      coins: this.coins.map((c) => ({ ...c })),
      balls: this.balls.map((b) => ({ ...b })),
      fishes: this.fishes.map((f) => ({ ...f })),
      farmPlots: this.farmPlots.map((fp) => ({ ...fp })),
      ores: this.ores.map((o) => ({ ...o })),
      obstacles: this.obstacles.map((o) => ({ ...o })),
      mazeGrid: this.mazeGrid,
      mazeExit: this.mazeExit,
      modeData: this.modeData,
      goalCooldown: this.goalCooldown,
      serveOwner: this.serveOwner,
      particles: this.particles.map((p) => ({ ...p })),
      brokenTiles: Array.from(this.brokenTiles),
      randomBannerTimer: this.randomBannerTimer,
      lastRandomRomName: this.lastRandomRomName,
      screenShake: this.screenShake,
      screenFlash: this.screenFlash,
      roundWinner: this.roundWinner,
      roundEndReason: this.roundEndReason,
      events: [...this.events],
    };
  }
}

export function createEmptyInput(seq = 0): PlayerInput {
  return {
    seq,
    left: false,
    right: false,
    up: false,
    down: false,
    a: false,
    b: false,
    select: false,
  };
}
