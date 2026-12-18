import { fuseRoms, getEligibleRandomRomIds } from './fusion';
import { MAP_BY_ID } from './maps';
import { ROM_MAP } from './roms';
import {
  ARENA_H,
  ARENA_W,
  ActionId,
  BombEntity,
  BuildBlockEntity,
  BulletEntity,
  CloneEntity,
  CoinEntity,
  FIXED_DT,
  FusedRules,
  GRID_COLS,
  GRID_ROWS,
  GameSnapshot,
  MAX_BLOCKS_PER_PLAYER,
  MAX_BOMBS_PER_PLAYER,
  MAX_BULLETS_TOTAL,
  MAX_COINS_TOTAL,
  MAX_PARTICLES_TOTAL,
  MapId,
  ParticleEntity,
  PlayerInput,
  PlayerState,
  PortalEntity,
  ROUND_DURATION_SEC,
  RomId,
  SoundEvent,
  TILE_SIZE,
  TileType,
} from './types';

export interface EngineOptions {
  mapId: MapId;
  slot1: RomId;
  slot2: RomId;
  round?: number;
  roundsWon?: [number, number];
  matchTimeLeft?: number;
  p1Name?: string;
  p2Name?: string;
  p1Cpu?: boolean;
  p2Cpu?: boolean;
  seed?: number;
  overrideMaxHp?: number;
}

export class GameEngine {
  public tick = 0;
  public round: number;
  public roundsWon: [number, number];
  public roundTimeLeft = ROUND_DURATION_SEC;
  public matchTimeLeft: number;
  public mapId: MapId;
  public slot1: RomId;
  public slot2: RomId;
  public randomAddedIds: RomId[] = [];
  public rules: FusedRules;
  public players: [PlayerState, PlayerState];
  public bullets: BulletEntity[] = [];
  public bombs: BombEntity[] = [];
  public blocks: BuildBlockEntity[] = [];
  public portals: PortalEntity[] = [];
  public clones: CloneEntity[] = [];
  public coins: CoinEntity[] = [];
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
  private overrideMaxHp?: number;

  constructor(opts: EngineOptions) {
    this.round = opts.round ?? 1;
    this.roundsWon = opts.roundsWon ? [...opts.roundsWon] as [number, number] : [0, 0];
    this.matchTimeLeft = opts.matchTimeLeft ?? 300;
    this.mapId = opts.mapId;
    this.slot1 = opts.slot1;
    this.slot2 = opts.slot2;
    this.overrideMaxHp = opts.overrideMaxHp;
    this.rngState = (opts.seed ?? 133742) >>> 0 || 1;
    this.rules = fuseRoms(this.slot1, this.slot2, []);
    if (this.overrideMaxHp !== undefined) {
      this.rules.maxHp = this.overrideMaxHp;
    }

    const map = MAP_BY_ID[this.mapId];
    this.players = [
      this.createPlayer(0, opts.p1Name ?? 'P1', Boolean(opts.p1Cpu), map.spawns[0].x, map.spawns[0].y, 1),
      this.createPlayer(1, opts.p2Name ?? 'P2', Boolean(opts.p2Cpu), map.spawns[1].x, map.spawns[1].y, -1),
    ];
  }

  public rand(): number {
    // Deterministic xorshift32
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
      gravityDir: 1,
      grounded: false,
      hp: this.rules.maxHp,
      maxHp: this.rules.maxHp,
      points: 0,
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
      invulnTimer: 0.4,
      hitFlashTimer: 0,
      lightFlashTimer: 0,
      gravityCooldown: 0,
      portalCooldown: 0,
      swapCooldown: 0,
      timeStamina: 3.0,
      timeActive: false,
      crouching: false,
      prevA: false,
      prevB: false,
      prevSelect: false,
      prevUp: false,
      history: [],
    };
  }

  public resetForNextRound(newSlot1?: RomId, newSlot2?: RomId): void {
    if (newSlot1) this.slot1 = newSlot1;
    if (newSlot2) this.slot2 = newSlot2;
    this.randomAddedIds = [];
    this.rules = fuseRoms(this.slot1, this.slot2, []);
    if (this.overrideMaxHp !== undefined) {
      this.rules.maxHp = this.overrideMaxHp;
    }

    this.tick = 0;
    this.roundTimeLeft = ROUND_DURATION_SEC;
    this.nextRandomTriggerTime = ROUND_DURATION_SEC - 10;
    this.bullets = [];
    this.bombs = [];
    this.blocks = [];
    this.portals = [];
    this.clones = [];
    this.coins = [];
    this.particles = [];
    this.brokenTiles.clear();
    this.roundWinner = null;
    this.roundEndReason = null;
    this.randomBannerTimer = 0;
    this.lastRandomRomName = null;
    this.screenShake = 0;
    this.screenFlash = 0;
    this.coinSpawnTimer = 1.0;

    const map = MAP_BY_ID[this.mapId];
    const p0 = this.createPlayer(0, this.players[0].name, this.players[0].isCpu, map.spawns[0].x, map.spawns[0].y, 1);
    const p1 = this.createPlayer(1, this.players[1].name, this.players[1].isCpu, map.spawns[1].x, map.spawns[1].y, -1);
    p0.connected = this.players[0].connected;
    p1.connected = this.players[1].connected;
    this.players = [p0, p1];
  }

  public step(inputs: [PlayerInput, PlayerInput], dt: number = FIXED_DT): void {
    this.events = [];
    this.screenShake = Math.max(0, this.screenShake - dt * 12);
    this.screenFlash = Math.max(0, this.screenFlash - dt * 4);
    this.randomBannerTimer = Math.max(0, this.randomBannerTimer - dt);

    if (this.roundWinner !== null) {
      return;
    }

    this.tick++;
    this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);
    this.matchTimeLeft = Math.max(0, this.matchTimeLeft - dt);

    // RANDOM ROM mutation every 10s
    if (this.rules.enableRandomMutation && this.roundTimeLeft <= this.nextRandomTriggerTime && this.nextRandomTriggerTime > 0) {
      this.nextRandomTriggerTime -= 10;
      this.triggerRandomRomAddition();
    }

    // GROW rule progression (1.0 -> 2.0 over 30s)
    if (this.rules.enableGrow) {
      for (const p of this.players) {
        const targetScale = Math.min(this.rules.maxGrowScale, p.scale + dt * (1.0 / 30));
        if (Math.abs(targetScale - p.scale) > 0.001) {
          this.applyPlayerScale(p, targetScale);
        }
      }
    }

    // Process players
    for (let i = 0; i < 2; i++) {
      const p = this.players[i];
      const inp = inputs[i];
      this.updatePlayer(p, inp, dt);
    }

    // Update clones
    this.updateClones(dt);

    // Update bullets
    this.updateBullets(dt);

    // Update bombs
    this.updateBombs(dt);

    // Update coins (MONEY mode)
    if (this.rules.enableMoneyCoins) {
      this.updateCoins(dt);
    }

    // Update particles
    this.updateParticles(dt);

    // Check victory conditions
    this.evaluateRoundEnd();
  }

  private triggerRandomRomAddition(): void {
    const exclude: RomId[] = [...this.rules.activeRomIds, 'ROM_019', 'ROM_020', 'ROM_014'];
    const pool = getEligibleRandomRomIds(exclude);
    if (pool.length === 0) return;
    const picked = pool[Math.floor(this.rand() * pool.length)];
    this.randomAddedIds.push(picked);
    this.rules = fuseRoms(this.slot1, this.slot2, this.randomAddedIds);
    if (this.overrideMaxHp !== undefined) {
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
    let candidateX = Math.round(oldCenterX - newW / 2);
    let candidateY = p.gravityDir === 1 ? oldBottom - newH : p.y;

    // Test penetration & nudge away from walls/floor/ceiling
    const resolved = this.resolvePenetration(candidateX, candidateY, newW, newH);
    if (resolved) {
      p.scale = newScale;
      p.w = newW;
      p.h = newH;
      p.x = resolved.x;
      p.y = resolved.y;
    }
  }

  private resolvePenetration(x: number, y: number, w: number, h: number): { x: number; y: number } | null {
    if (!this.collidesSolid(x, y, w, h, true)) {
      return { x, y };
    }
    // Search small offsets outward so GROW never gets stuck inside walls
    const offsets = [
      [0, -2], [0, 2], [-2, 0], [2, 0],
      [0, -4], [0, 4], [-4, 0], [4, 0],
      [-4, -4], [4, -4], [-4, 4], [4, 4],
      [0, -8], [0, 8], [-8, 0], [8, 0],
    ];
    for (const [ox, oy] of offsets) {
      const nx = x + ox;
      const ny = y + oy;
      if (!this.collidesSolid(nx, ny, w, h, true)) {
        return { x: nx, y: ny };
      }
    }
    return null;
  }

  private updatePlayer(p: PlayerState, inp: PlayerInput, dt: number): void {
    // Timers
    p.actionCooldown = Math.max(0, p.actionCooldown - dt);
    p.bCooldown = Math.max(0, p.bCooldown - dt);
    p.swordTimer = Math.max(0, p.swordTimer - dt);
    p.tackleTimer = Math.max(0, p.tackleTimer - dt);
    p.evadeTimer = Math.max(0, p.evadeTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.lightFlashTimer = Math.max(0, p.lightFlashTimer - dt);
    p.gravityCooldown = Math.max(0, p.gravityCooldown - dt);
    p.portalCooldown = Math.max(0, p.portalCooldown - dt);
    p.swapCooldown = Math.max(0, p.swapCooldown - dt);

    // Ammo regeneration for SHOOTER
    if (p.maxAmmo > 0 && p.ammo < p.maxAmmo) {
      p.ammoTimer += dt;
      if (p.ammoTimer >= this.rules.ammoRegenSec) {
        p.ammoTimer = 0;
        p.ammo++;
      }
    } else {
      p.ammoTimer = 0;
    }

    // Crouch / drop-through
    p.crouching = inp.down && p.grounded;

    // Facing
    if (inp.left && !inp.right) p.facing = -1;
    else if (inp.right && !inp.left) p.facing = 1;

    // Horizontal movement
    const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const maxSpeed = 72;

    if (p.tackleTimer <= 0 && p.evadeTimer <= 0) {
      if (this.rules.iceFriction && p.grounded) {
        // Low ground friction (ICE)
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
        // Snappy ground or preserved air control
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

    // Jump (rising edge of UP)
    const upPressed = inp.up && !p.prevUp;
    if (upPressed && p.grounded) {
      p.vy = -142 * p.gravityDir;
      p.grounded = false;
      this.events.push({ type: 'jump' });
    }

    // Gravity
    p.vy += 340 * p.gravityDir * dt;
    p.vy = Math.max(-175, Math.min(175, p.vy));

    // Move & Collide X
    this.movePlayerX(p, p.vx * dt);

    // Move & Collide Y
    this.movePlayerY(p, p.vy * dt, inp.down);

    // Portal check
    if (p.portalCooldown <= 0) {
      this.tryTeleportPlayer(p);
    }

    // TIME slow check (only active when standing still and stamina > 0)
    if (this.rules.timeSlowWhileStill) {
      const isStill = Math.abs(p.vx) < 8 && Math.abs(p.vy) < 8;
      if (isStill && p.timeStamina > 0.05) {
        p.timeActive = true;
        p.timeStamina = Math.max(0, p.timeStamina - dt * 1.0);
      } else {
        p.timeActive = false;
        if (!isStill) {
          p.timeStamina = Math.min(3.0, p.timeStamina + dt * 0.55);
        }
      }
    } else {
      p.timeActive = false;
    }

    // SELECT cycles primary action
    if (inp.select && !p.prevSelect && this.rules.actions.length > 1) {
      p.selectedActionIndex = (p.selectedActionIndex + 1) % this.rules.actions.length;
      this.events.push({ type: 'select' });
    }

    let triggeredAction: ActionId | null = null;

    // A button = currently selected primary action
    if (inp.a && !p.prevA && p.actionCooldown <= 0) {
      const action = this.rules.actions[p.selectedActionIndex] ?? 'TACKLE';
      if (this.executeAction(p, action, inp, false)) {
        triggeredAction = action;
      }
    }

    // B button = EVADE (when no ROM actions) or TACKLE (basic attack always available)
    if (inp.b && !p.prevB && p.bCooldown <= 0) {
      const bAction: ActionId = this.rules.actions[0] === 'TACKLE' ? 'EVADE' : 'TACKLE';
      if (this.executeAction(p, bAction, inp, true)) {
        triggeredAction = bAction;
      }
    }

    // Active Sword hitbox check
    if (p.swordTimer > 0) {
      this.checkSwordHits(p.id, p.x, p.y, p.w, p.h, p.facing);
    }

    // Active Tackle hitbox check
    if (p.tackleTimer > 0) {
      this.checkTackleHits(p);
    }

    // Record history for CLONE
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
    if (p.history.length > 45) {
      p.history.shift();
    }

    p.prevA = inp.a;
    p.prevB = inp.b;
    p.prevSelect = inp.select;
    p.prevUp = inp.up;
  }

  private executeAction(
    p: PlayerState,
    action: ActionId,
    inp: PlayerInput,
    isBButton: boolean
  ): boolean {
    switch (action) {
      case 'TACKLE': {
        p.vx = p.facing * 132;
        p.tackleTimer = 0.2;
        p.lightFlashTimer = 0.22;
        if (isBButton) p.bCooldown = 0.55;
        else p.actionCooldown = 0.45;
        this.events.push({ type: 'tackle' });
        this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, 4, 2);
        return true;
      }
      case 'EVADE': {
        p.vx = p.facing * 145;
        p.evadeTimer = 0.16;
        p.invulnTimer = Math.max(p.invulnTimer, 0.18);
        p.bCooldown = 0.62;
        this.events.push({ type: 'jump' });
        this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, 3, 1);
        return true;
      }
      case 'SHOOT': {
        if (p.ammo <= 0) return false;
        if (this.bullets.length >= MAX_BULLETS_TOTAL) return false;
        p.ammo--;
        p.actionCooldown = 0.28;
        p.lightFlashTimer = 0.25;
        const bx = p.facing === 1 ? p.x + p.w + 1 : p.x - 3;
        const by = p.y + p.h * 0.45;
        this.bullets.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          x: bx,
          y: by,
          vx: p.facing * 155,
          vy: 0,
          bouncesLeft: this.rules.reflectCount,
          canHitOwner: false,
          life: 2.5,
          portalCooldown: 0,
        });
        this.events.push({ type: 'shoot' });
        this.spawnParticles(bx, by, 3, 3);
        return true;
      }
      case 'SWORD': {
        p.swordTimer = 0.18;
        p.actionCooldown = 0.36; // Includes short post-swing vulnerability
        p.lightFlashTimer = 0.22;
        this.events.push({ type: 'sword' });
        return true;
      }
      case 'BOMB': {
        const ownedBombs = this.bombs.filter((b) => b.ownerId === p.id).length;
        if (ownedBombs >= MAX_BOMBS_PER_PLAYER) return false;
        p.actionCooldown = 0.42;
        p.lightFlashTimer = 0.2;
        const moving = inp.left || inp.right;
        this.bombs.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          x: p.x + p.w / 2 - 3,
          y: p.y + p.h / 2 - 3,
          vx: moving ? p.facing * 58 : p.facing * 14,
          vy: -28 * p.gravityDir,
          fuse: 2.0,
          gravityDir: p.gravityDir,
          portalCooldown: 0,
        });
        this.events.push({ type: 'bomb_place' });
        return true;
      }
      case 'BUILD': {
        const ownedBlocks = this.blocks.filter((b) => b.ownerId === p.id);
        // Place ahead of player (or slightly lower if crouching/down)
        const centerCol = Math.floor((p.x + p.w / 2) / TILE_SIZE);
        const centerRow = Math.floor((p.y + p.h / 2) / TILE_SIZE);
        const targetCol = this.wrapCol(centerCol + p.facing);
        const targetRow = inp.down ? Math.min(GRID_ROWS - 2, centerRow + p.gravityDir) : centerRow;

        if (!this.canPlaceBuildBlock(targetRow, targetCol)) {
          return false;
        }
        // If at limit, remove oldest block of this player
        if (ownedBlocks.length >= MAX_BLOCKS_PER_PLAYER) {
          const oldest = ownedBlocks[0];
          this.blocks = this.blocks.filter((b) => b.id !== oldest.id);
        }
        this.blocks.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          col: targetCol,
          row: targetRow,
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
        // BOMB x GRAVITY: owner's bombs also flip gravity!
        for (const b of this.bombs) {
          if (b.ownerId === p.id) {
            b.gravityDir = p.gravityDir;
          }
        }
        this.events.push({ type: 'gravity' });
        this.spawnParticles(p.x + p.w / 2, p.y + p.h / 2, 5, 2);
        return true;
      }
      case 'PORTAL': {
        const ownedPortals = this.portals.filter((pt) => pt.ownerId === p.id);
        let pairIndex: 0 | 1 = 0;
        if (ownedPortals.length === 1) {
          pairIndex = ownedPortals[0].pairIndex === 0 ? 1 : 0;
        } else if (ownedPortals.length >= 2) {
          // Replace pair 0 or cycle
          const oldest = ownedPortals[0];
          pairIndex = oldest.pairIndex;
          this.portals = this.portals.filter((pt) => pt.id !== oldest.id);
        }
        const px = Math.max(10, Math.min(ARENA_W - 10, p.x + p.w / 2 + p.facing * 8));
        const py = Math.max(12, Math.min(ARENA_H - 12, p.y + p.h / 2));
        this.portals.push({
          id: this.nextEntityId++,
          ownerId: p.id,
          pairIndex,
          x: px,
          y: py,
        });
        p.actionCooldown = 0.35;
        this.events.push({ type: 'portal' });
        return true;
      }
      case 'CLONE': {
        // Max 1 clone per player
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
        });
        p.actionCooldown = 0.6;
        this.events.push({ type: 'clone' });
        return true;
      }
    }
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

    // Cannot overlap map tiles or existing build blocks
    if (this.getTileAt(row, col) !== 0) return false;

    const rx = col * TILE_SIZE;
    const ry = row * TILE_SIZE;
    // Cannot overlap either player
    for (const p of this.players) {
      if (this.rectsOverlap(p.x, p.y, p.w, p.h, rx, ry, TILE_SIZE, TILE_SIZE)) {
        return false;
      }
    }

    // Anti-trap check: ensure placing here doesn't completely enclose either player in <= 2 tiles
    for (const p of this.players) {
      const pCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((p.x + p.w / 2) / TILE_SIZE)));
      const pRow = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((p.y + p.h / 2) / TILE_SIZE)));
      if (this.countReachableEmptyCells(pRow, pCol, row, col, 6) < 4) {
        return false;
      }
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
        if (this.rules.horizontalLoop) {
          nc = ((nc % GRID_COLS) + GRID_COLS) % GRID_COLS;
        }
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
      if (movingIntoSupport) {
        p.grounded = true;
      }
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
          if (p.gravityDir === 1 && p.vy >= 0 && prevY + p.h <= tileTop + 1.5) {
            return true;
          }
          if (p.gravityDir === -1 && p.vy <= 0 && prevY >= tileBottom - 1.5) {
            return true;
          }
        }
      }
    }
    return false;
  }

  public getTileAt(row: number, col: number): TileType {
    if (row < 0 || row >= GRID_ROWS) return 1;
    let wc = col;
    if (this.rules.horizontalLoop) {
      wc = ((col % GRID_COLS) + GRID_COLS) % GRID_COLS;
      if ((wc === 0 || wc === GRID_COLS - 1) && row > 0 && row < GRID_ROWS - 1) {
        return 0; // Open loop passage on side walls
      }
    } else if (col < 0 || col >= GRID_COLS) {
      return 1;
    }

    const map = MAP_BY_ID[this.mapId];
    const baseTile = map.grid[row][wc];
    if (baseTile === 2 && this.brokenTiles.has(`${row},${wc}`)) {
      return 0;
    }
    if (baseTile === 0) {
      const hasBuild = this.blocks.some((b) => b.row === row && b.col === wc);
      if (hasBuild) return 2;
    }
    return baseTile;
  }

  public collidesSolid(x: number, y: number, w: number, h: number, includeOneWay: boolean): boolean {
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
    if (row <= 0 || row >= GRID_ROWS - 1) return false;
    if (!this.rules.horizontalLoop && (col <= 0 || col >= GRID_COLS - 1)) return false;

    // Check BUILD block
    const bIdx = this.blocks.findIndex((b) => b.row === row && b.col === col);
    if (bIdx !== -1) {
      this.blocks.splice(bIdx, 1);
      this.events.push({ type: 'break' });
      this.spawnParticles(col * TILE_SIZE + 4, row * TILE_SIZE + 4, 6, 3);
      return true;
    }

    // Check map breakable block (TileType === 2)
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

    // Break blocks in swing arc
    if (this.rules.breakBlocks) {
      this.tryDestroyTileAtPoint(sx + sw / 2, sy + sh / 2);
      this.tryDestroyTileAtPoint(sx + (facing === 1 ? sw - 1 : 1), sy + sh / 2);
    }

    // Deflect bullets
    for (const b of this.bullets) {
      if (b.ownerId !== attackerId && this.rectsOverlap(sx, sy, sw, sh, b.x - 1, b.y - 1, 4, 4)) {
        b.vx = -b.vx * 1.1;
        b.ownerId = attackerId;
        b.canHitOwner = false;
        b.life = Math.max(b.life, 1.5);
        this.events.push({ type: 'deflect' });
        this.spawnParticles(b.x, b.y, 4, 3);
      }
    }

    // Hit opponent
    const target = this.players[attackerId === 0 ? 1 : 0];
    if (this.rectsOverlap(sx, sy, sw, sh, target.x, target.y, target.w, target.h)) {
      this.applyHit(attackerId, target.id, 'SWORD', 1);
    }
  }

  private checkTackleHits(p: PlayerState): void {
    if (this.rules.breakBlocks) {
      this.tryDestroyTileAtPoint(p.x + (p.facing === 1 ? p.w + 1 : -1), p.y + p.h / 2);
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
          // Consume once by clearing on that frame
          frame.actionTriggered = null;
          const bx = c.facing === 1 ? c.x + c.w + 1 : c.x - 3;
          const by = c.y + c.h * 0.45;
          this.bullets.push({
            id: this.nextEntityId++,
            ownerId: c.ownerId,
            x: bx,
            y: by,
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

      if (c.swordTimer > 0) {
        this.checkSwordHits(c.ownerId, c.x, c.y, c.w, c.h, c.facing);
      }
    }
  }

  private getEntityTimeScale(x: number, y: number, vx: number, vy: number, ownerId: 0 | 1): number {
    if (!this.rules.timeSlowWhileStill) return 1.0;
    for (const p of this.players) {
      if (!p.timeActive) continue;
      // Slows enemy projectiles or reflected projectiles heading near/toward player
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

      // Move X
      const nextX = b.x + b.vx * bdt;
      if (this.rules.horizontalLoop) {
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

      // Move Y
      b.y += b.vy * bdt;
      if (this.collidesSolid(b.x, b.y, 2, 2, false)) {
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

      // Portal warp
      if (b.portalCooldown <= 0) {
        const dest = this.findPortalDestination(b.x, b.y);
        if (dest) {
          b.x = dest.x;
          b.y = dest.y;
          b.portalCooldown = 0.35;
          this.events.push({ type: 'portal' });
        }
      }

      // Hit players
      let consumed = false;
      for (const p of this.players) {
        if (p.id === b.ownerId && !b.canHitOwner) continue;
        if (this.rectsOverlap(b.x, b.y, 3, 3, p.x, p.y, p.w, p.h)) {
          this.applyHit(b.ownerId, p.id, 'BULLET', 1);
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.bullets.splice(i, 1);
      }
    }
  }

  private updateBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      const timeScale = this.getEntityTimeScale(b.x, b.y, b.vx, b.vy, b.ownerId);
      const bdt = dt * timeScale;
      b.fuse -= bdt;
      b.portalCooldown = Math.max(0, b.portalCooldown - bdt);

      b.vy += 300 * b.gravityDir * bdt;
      b.vy = Math.max(-160, Math.min(160, b.vy));

      // X move
      const nx = b.x + b.vx * bdt;
      if (this.rules.horizontalLoop) {
        b.x = ((nx % ARENA_W) + ARENA_W) % ARENA_W;
      } else {
        b.x = nx;
      }
      if (this.collidesSolid(b.x, b.y, 6, 6, false)) {
        b.x -= b.vx * bdt;
        b.vx = -b.vx * 0.4;
      }

      // Y move
      b.y += b.vy * bdt;
      if (this.collidesSolid(b.x, b.y, 6, 6, true)) {
        b.y -= b.vy * bdt;
        b.vy = 0;
        b.vx *= 0.72;
      }

      // Portal warp (BOMB x PORTAL)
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

    // Damage both players in blast radius
    for (const p of this.players) {
      const px = p.x + p.w / 2;
      const py = p.y + p.h / 2;
      if (Math.hypot(px - cx, py - cy) <= 23) {
        this.applyHit(b.ownerId, p.id, 'BOMB', 1);
      }
    }

    // Chain-detonate nearby bombs
    for (const other of this.bombs) {
      const ox = other.x + 3;
      const oy = other.y + 3;
      if (Math.hypot(ox - cx, oy - cy) <= 24) {
        other.fuse = Math.min(other.fuse, 0.08);
      }
    }

    // BREAK nearby blocks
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

    // BOMB x REFLECT: spawn 4 bouncing blast wave projectiles
    if (this.rules.reflectCount > 0 && this.bullets.length < MAX_BULLETS_TOTAL - 4) {
      const dirs = [
        [110, -110],
        [-110, -110],
        [110, 110],
        [-110, 110],
      ];
      for (const [vx, vy] of dirs) {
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
        if (partner) {
          return { x: partner.x, y: partner.y };
        }
      }
    }
    return null;
  }

  private applyHit(
    attackerId: 0 | 1,
    targetId: 0 | 1,
    source: 'BULLET' | 'SWORD' | 'BOMB' | 'TACKLE',
    amount: number
  ): void {
    const target = this.players[targetId];
    if (target.invulnTimer > 0) return;

    // REVERSE applies to weapon/bomb/sword attacks, NOT basic TACKLE (prevents softlock)
    const isReversed = this.rules.reverseDamageAndHeal && source !== 'TACKLE';

    if (isReversed) {
      if (target.hp < target.maxHp) {
        target.hp = Math.min(target.maxHp, target.hp + amount);
      }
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

    // SWAP rule: swap positions on hit if safe & off cooldown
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

    // MONEY mode KO handling: award +2 points & respawn KO'd player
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
      // Find a valid empty tile
      for (let tries = 0; tries < 20; tries++) {
        const col = 1 + Math.floor(this.rand() * (GRID_COLS - 2));
        const row = 2 + Math.floor(this.rand() * (GRID_ROWS - 3));
        if (this.getTileAt(row, col) === 0) {
          const cx = col * TILE_SIZE + 4;
          const cy = row * TILE_SIZE + 4;
          const nearExisting = this.coins.some((c) => Math.hypot(c.x - cx, c.y - cy) < 12);
          if (!nearExisting) {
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
          // MONEY x REVERSE: picking coin reduces points (negative allowed!)
          p.points += this.rules.reverseDamageAndHeal ? -1 : 1;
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

  private spawnParticles(x: number, y: number, count: number, tone: 1 | 2 | 3): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES_TOTAL) {
        this.particles.shift();
      }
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
        if (p0.points > p1.points) {
          this.roundWinner = 0;
          this.roundsWon[0]++;
          this.roundEndReason = 'POINTS LEAD';
        } else if (p1.points > p0.points) {
          this.roundWinner = 1;
          this.roundsWon[1]++;
          this.roundEndReason = 'POINTS LEAD';
        } else {
          this.roundWinner = 'DRAW';
          this.roundEndReason = 'TIME UP DRAW';
        }
      }
      return;
    }

    // Standard KO mode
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
      if (p0.hp > p1.hp) {
        this.roundWinner = 0;
        this.roundsWon[0]++;
        this.roundEndReason = 'TIME UP HP';
      } else if (p1.hp > p0.hp) {
        this.roundWinner = 1;
        this.roundsWon[1]++;
        this.roundEndReason = 'TIME UP HP';
      } else {
        this.roundWinner = 'DRAW';
        this.roundEndReason = 'TIME UP DRAW';
      }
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
      round: this.round,
      roundsWon: [...this.roundsWon] as [number, number],
      roundTimeLeft: Number(this.roundTimeLeft.toFixed(2)),
      matchTimeLeft: Number(this.matchTimeLeft.toFixed(2)),
      mapId: this.mapId,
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
      coins: this.coins.map((c) => ({ ...c })),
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
