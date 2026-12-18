import { soundEngine } from '../audio/soundEngine';
import {
  BUG_CATALOG,
  COMBO_CATALOG,
  DEATH_QUOTES,
} from '../data/catalog';
import {
  BossWeaponId,
  BugId,
  CheatState,
  DetectionLevel,
  EndingId,
  HudSnapshot,
  InputState,
  ModId,
  SaveData,
  StageId,
} from '../types/game';
import {
  BossArenaDef,
  buildStageLevel,
  CheckpointDef,
  EnemySpawnDef,
  GoalDef,
  HazardDef,
  PickupDef,
  PlatformDef,
  StageLevelData,
} from './levels';

export interface RuntimePlatform extends PlatformDef {
  currX: number;
  currY: number;
  phase: number;
  vanishTimer: number;
  vanished: boolean;
  lagTriggerTimer: number;
  lagFalling: boolean;
  lagOffsetY: number;
  brokenTimer: number;
}

export interface RuntimeHazard extends HazardDef {
  currX: number;
  currY: number;
  vy: number;
  triggered: boolean;
  timer: number;
  activeLaser: boolean;
}

export interface RuntimeEnemy extends EnemySpawnDef {
  currX: number;
  currY: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  maxHp: number;
  alive: boolean;
  dir: number;
  shootTimer: number;
  teleportTimer: number;
  teleportFlash: number;
  hitFlash: number;
  hitboxExpanded: number;
  isMiniSplitter?: boolean;
  mimicQueue: Array<{ jump: boolean; shoot: boolean; dir: number }>;
}

export interface RuntimePickup extends PickupDef {
  currX: number;
  currY: number;
  collected: boolean;
  bobPhase: number;
}

export interface RuntimeCheckpoint extends CheckpointDef {
  currX: number;
  currY: number;
  activated: boolean;
  vx: number;
}

export interface RuntimeGoal extends GoalDef {
  currX: number;
  currY: number;
  vx: number;
}

export interface RuntimeCrate {
  x: number;
  y: number;
  w: number;
  h: number;
  vy: number;
}

export interface Bullet {
  active: boolean;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  color: string;
  piercing: boolean;
  autoAim: boolean;
  reflected: boolean;
  life: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
}

export interface BossRuntime {
  def: BossArenaDef;
  active: boolean;
  defeated: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  phase: number;
  stateTimer: number;
  attackCooldown: number;
  telegraphTimer: number;
  pendingAttack: string;
  hitFlash: number;
  hitboxScale: number;
  hitboxExpandedTimer: number;
  sealedAbility: 'MOD' | 'BUG' | 'CHEAT' | 'SPECIAL' | null;
  sealTimer: number;
  introTimer: number;
}

interface RewindFrame {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: number;
}

export interface EngineCallbacks {
  onSaveUpdate: (updater: (prev: SaveData) => SaveData) => void;
  onStageClear: (stageId: StageId, ending: EndingId | null, bytesEarned: number) => void;
  onRequestAnticheatLockdown: () => void;
  onHudUpdate: (snapshot: HudSnapshot) => void;
}

const FIXED_DT = 1 / 60;
const GRAVITY = 1080;
const PLAYER_W = 24;
const PLAYER_H = 34;

export class GameEngine {
  public level: StageLevelData;
  public save: SaveData;
  public cheats: CheatState;
  private callbacks: EngineCallbacks;

  // Player state
  public px = 80;
  public py = 380;
  public pvx = 0;
  public pvy = 0;
  public pDir = 1;
  public onGround = false;
  public airJumpsLeft = 0;
  public dashTimer = 0;
  public dashCooldown = 0;
  public shootCooldown = 0;
  public specialCooldown = 0;
  public invulnTimer = 0;
  public shieldActive = false;
  public jetpackFuel = 3.0;
  public hitboxErrorTimer = 0;
  public hitboxErrorCooldown = 0;
  public momentumStored = 0;
  public lastUsedCategory: 'MOD' | 'BUG' | 'CHEAT' | 'SPECIAL' | null = null;
  public animTime = 0;
  public isDead = false;
  public deathTimer = 0;
  public deathQuote = '';
  public deathCause = '';
  public paused = false;

  // Checkpoints
  public spawnX = 80;
  public spawnY = 380;
  public customCheckpoint: { x: number; y: number } | null = null;

  // Rewind buffer (180 frames = 3 seconds)
  private rewindBuffer: RewindFrame[] = [];

  // Runtime world state
  public platforms: RuntimePlatform[] = [];
  public hazards: RuntimeHazard[] = [];
  public enemies: RuntimeEnemy[] = [];
  public pickups: RuntimePickup[] = [];
  public checkpoints: RuntimeCheckpoint[] = [];
  public goals: RuntimeGoal[] = [];
  public crates: RuntimeCrate[] = [];
  public boss: BossRuntime | null = null;
  public bossLocked = false;
  public lockWallX = 0;

  // Object pools
  public bullets: Bullet[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];

  // Camera & Juice
  public camX = 0;
  public camY = 0;
  public shakeTimer = 0;
  public shakeIntensity = 0;
  public glitchBurstTimer = 0;
  public fakeFreezeTimer = 0;
  public bossDefeatSlowmo = 0;
  public worldTime = 0;
  public activeStageTimeScale = 1;
  public enemySlowTimer = 0;
  public modSuppressed = false;
  public gravityInverted = false;
  public cheatLockedTimer = 0;
  private antiCheatDroneCooldown = 0;
  private recentlyOpenedMenuTimer = 0;
  private scoreBytesEarnedInRun = 0;
  private hudSyncCounter = 0;

  private comboBanner: HudSnapshot['comboBanner'] = null;
  private comboBannerTimer = 0;
  private notificationText: string | null = null;
  private notificationTimer = 0;

  // Timing
  private accumulator = 0;
  private lastTime = 0;
  private rafId: number | null = null;
  private inputRef: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpPressed: false,
    jumpHeld: false,
    shootPressed: false,
    specialPressed: false,
    dashPressed: false,
    dashHeld: false,
    modPressed: false,
    bugPressed: false,
  };

  constructor(
    stageId: StageId,
    save: SaveData,
    cheats: CheatState,
    callbacks: EngineCallbacks
  ) {
    this.save = save;
    this.cheats = { ...cheats };
    this.callbacks = callbacks;
    this.level = buildStageLevel(stageId);

    // Pre-allocate pools
    for (let i = 0; i < 140; i++) {
      this.bullets.push({
        active: false,
        fromPlayer: true,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        r: 4,
        damage: 1,
        color: '#ffffff',
        piercing: false,
        autoAim: false,
        reflected: false,
        life: 0,
      });
    }
    for (let i = 0; i < 220; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: '#ffffff',
        life: 0,
        maxLife: 1,
      });
    }

    this.initStage(stageId);
  }

  public updateSaveRef(save: SaveData): void {
    this.save = save;
  }

  public notifyMenuOpened(): void {
    this.recentlyOpenedMenuTimer = 1.25;
  }

  public setInput(next: InputState): void {
    this.inputRef = next;
  }

  public initStage(stageId: StageId): void {
    this.level = buildStageLevel(stageId);
    this.spawnX = this.level.spawnX;
    this.spawnY = this.level.spawnY;
    this.customCheckpoint = null;
    this.scoreBytesEarnedInRun = 0;
    this.bossLocked = false;
    this.bossDefeatSlowmo = 0;
    this.activeStageTimeScale = 1;
    this.enemySlowTimer = 0;
    this.fakeFreezeTimer = 0;
    this.crates = [];
    this.rewindBuffer = [];
    this.floatingTexts = [];

    this.platforms = this.level.platforms.map((p) => ({
      ...p,
      currX: p.x,
      currY: p.y,
      phase: 0,
      vanishTimer: 0,
      vanished: false,
      lagTriggerTimer: 0,
      lagFalling: false,
      lagOffsetY: 0,
      brokenTimer: 0,
    }));

    this.hazards = this.level.hazards.map((h) => ({
      ...h,
      currX: h.x,
      currY: h.y,
      vy: 0,
      triggered: false,
      timer: 0,
      activeLaser: false,
    }));

    this.enemies = this.level.enemies.map((e) => ({
      ...e,
      currX: e.x,
      currY: e.y,
      vx: e.kind === 'PATROL' || e.kind === 'PATCH_DRONE' ? 75 : 0,
      vy: 0,
      w: e.kind === 'DUMMY' ? 28 : 28,
      h: e.kind === 'DUMMY' ? 36 : 30,
      maxHp: e.hp,
      alive: true,
      dir: -1,
      shootTimer: 1.2,
      teleportTimer: 2.4,
      teleportFlash: 0,
      hitFlash: 0,
      hitboxExpanded: 0,
      mimicQueue: [],
    }));

    this.pickups = this.level.pickups.map((pk, idx) => ({
      ...pk,
      currX: pk.x,
      currY: pk.y,
      collected: false,
      bobPhase: idx * 0.9,
    }));

    this.checkpoints = this.level.checkpoints.map((cp) => ({
      ...cp,
      currX: cp.x,
      currY: cp.y,
      activated: false,
      vx: 0,
    }));

    this.goals = this.level.goals.map((g) => ({
      ...g,
      currX: g.x,
      currY: g.y,
      vx: 0,
    }));

    if (this.level.boss) {
      this.lockWallX = this.level.boss.lockWallX;
      this.boss = {
        def: this.level.boss,
        active: false,
        defeated: false,
        x: this.level.boss.bossSpawnX,
        y: this.level.boss.bossSpawnY,
        w: this.level.boss.bossKind === 'SYSTEM_GUARDIAN' ? 54 : 44,
        h: this.level.boss.bossKind === 'SYSTEM_GUARDIAN' ? 54 : 52,
        vx: 0,
        vy: 0,
        hp: this.level.boss.bossMaxHp,
        maxHp: this.level.boss.bossMaxHp,
        phase: 1,
        stateTimer: 0,
        attackCooldown: 1.4,
        telegraphTimer: 0,
        pendingAttack: '',
        hitFlash: 0,
        hitboxScale: 1,
        hitboxExpandedTimer: 0,
        sealedAbility: null,
        sealTimer: 0,
        introTimer: 0,
      };
    } else {
      this.boss = null;
    }

    this.respawnPlayer(true);
  }

  public respawnPlayer(fullReset = false): void {
    const targetX = this.customCheckpoint ? this.customCheckpoint.x : this.spawnX;
    const targetY = this.customCheckpoint ? this.customCheckpoint.y : this.spawnY;

    this.px = targetX;
    this.py = targetY;
    this.pvx = 0;
    this.pvy = 0;
    this.pDir = 1;
    this.onGround = false;
    this.isDead = false;
    this.deathTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.invulnTimer = 0.6;
    this.jetpackFuel = 3.0;
    this.hitboxErrorTimer = 0;
    this.momentumStored = 0;
    this.gravityInverted = this.cheats.gravityInverted;
    this.shieldActive = this.hasMod('SHIELD');

    // Clear active bullets
    for (const b of this.bullets) b.active = false;

    // Reset falling ceilings & vanishing floors so player is never softlocked
    for (const h of this.hazards) {
      if (h.kind === 'FALLING_CEILING') {
        h.currX = h.x;
        h.currY = h.y;
        h.vy = 0;
        h.triggered = false;
      } else if (h.kind === 'HOMING_SPIKE') {
        h.currX = h.x;
        h.currY = h.y;
        h.triggered = false;
      }
    }
    for (const p of this.platforms) {
      p.vanished = false;
      p.vanishTimer = 0;
      p.lagFalling = false;
      p.lagTriggerTimer = 0;
      p.lagOffsetY = 0;
    }

    if (fullReset || (this.boss && this.boss.active && !this.boss.defeated)) {
      if (this.boss && !this.boss.defeated) {
        this.boss.active = false;
        this.bossLocked = false;
        this.boss.hp = this.boss.maxHp;
        this.boss.x = this.boss.def.bossSpawnX;
        this.boss.y = this.boss.def.bossSpawnY;
        this.boss.phase = 1;
        this.boss.sealedAbility = null;
        this.boss.sealTimer = 0;
        this.activeStageTimeScale = 1;
      }
    }
  }

  public hasMod(id: ModId): boolean {
    if (this.modSuppressed) return false;
    if (this.boss?.active && this.boss.sealedAbility === 'MOD') return false;
    return this.save.equippedMods.includes(id);
  }

  public getDetectionLevel(val: number): DetectionLevel {
    if (val >= 100) return 'SYSTEM_LOCKDOWN';
    if (val >= 80) return 'CRITICAL';
    if (val >= 50) return 'WARNING';
    if (val >= 25) return 'SUSPICIOUS';
    return 'NORMAL';
  }

  public startLoop(onRender: (engine: GameEngine) => void): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const frameTime = Math.min(0.1, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (!this.paused) {
        this.accumulator += frameTime;
        while (this.accumulator >= FIXED_DT) {
          this.step(FIXED_DT);
          this.accumulator -= FIXED_DT;
        }
      }

      onRender(this);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public executeCheatCommand(rawInput: string): { ok: boolean; output: string } {
    const trimmed = rawInput.trim();
    if (!trimmed) return { ok: false, output: '' };

    if (this.cheatLockedTimer > 0 && !trimmed.startsWith('help')) {
      soundEngine.playSfx('warning');
      return {
        ok: false,
        output: `ERR: SYSTEM LOCKDOWNによりチート実行が一時停止中 (${this.cheatLockedTimer.toFixed(1)}s)`,
      };
    }

    if (this.boss?.active && this.boss.sealedAbility === 'CHEAT') {
      soundEngine.playSfx('warning');
      return { ok: false, output: 'ERR: PATCH MANによりCHEAT能力が封印中' };
    }

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg1 = parts[1]?.toLowerCase();
    const arg2 = parts[2]?.toLowerCase();

    const bumpDetection = (amount: number, label: string) => {
      const reduction = this.save.equippedWeapon === 'PATCH_BLOCKER' ? 0.65 : 1;
      const next = Math.min(100, this.save.cheatDetection + amount * reduction);
      this.callbacks.onSaveUpdate((prev) => ({
        ...prev,
        usedAnyCheat: true,
        cheatDetection: Math.min(100, prev.cheatDetection + amount * reduction),
      }));
      this.lastUsedCategory = 'CHEAT';
      soundEngine.playSfx('cheat');
      this.showToast(`CHEAT: ${label}`, 'green');
      if (next >= 100) {
        this.triggerLockdown();
      }
      this.checkCombos();
    };

    switch (cmd) {
      case 'help':
        return {
          ok: true,
          output: 'COMMANDS: god on|off, damage <1-999>, speed <0.5-5>, noclip on|off, timescale <0.25-2>, teleport <x> <y>, gravity normal|invert, purge, devmode on|off',
        };
      case 'god': {
        if (arg1 !== 'on' && arg1 !== 'off') {
          return { ok: false, output: '構文エラー: god on | off' };
        }
        this.cheats.god = arg1 === 'on';
        bumpDetection(arg1 === 'on' ? 18 : 2, `GOD MODE ${arg1.toUpperCase()}`);
        return { ok: true, output: `OK: god = ${arg1}` };
      }
      case 'damage': {
        const val = Number(arg1);
        if (!Number.isFinite(val) || val < 1 || val > 999) {
          return { ok: false, output: '範囲エラー: damage <1〜999>' };
        }
        this.cheats.damage = Math.round(val);
        bumpDetection(12, `ATTACK = ${this.cheats.damage}`);
        if (this.cheats.damage === 99 || this.cheats.damage === 777) {
          this.discoverBug('DAMAGE_OVERFLOW');
        }
        return { ok: true, output: `OK: damage = ${this.cheats.damage}` };
      }
      case 'speed': {
        const val = Number(arg1);
        if (!Number.isFinite(val) || val < 0.5 || val > 5) {
          return { ok: false, output: '範囲エラー: speed <0.5〜5>' };
        }
        this.cheats.speedMultiplier = val;
        bumpDetection(10, `SPEED x${val}`);
        return { ok: true, output: `OK: speedMultiplier = ${val}` };
      }
      case 'noclip': {
        if (arg1 !== 'on' && arg1 !== 'off') {
          return { ok: false, output: '構文エラー: noclip on | off' };
        }
        this.cheats.noclip = arg1 === 'on';
        bumpDetection(arg1 === 'on' ? 22 : 2, `NOCLIP ${arg1.toUpperCase()}`);
        return { ok: true, output: `OK: noclip = ${arg1}` };
      }
      case 'timescale': {
        const val = Number(arg1);
        if (!Number.isFinite(val) || val < 0.25 || val > 2) {
          return { ok: false, output: '範囲エラー: timescale <0.25〜2>' };
        }
        this.cheats.timescale = val;
        bumpDetection(10, `TIMESCALE x${val}`);
        return { ok: true, output: `OK: timescale = ${val}` };
      }
      case 'teleport': {
        const tx = Number(arg1);
        const ty = Number(arg2);
        if (!Number.isFinite(tx) || !Number.isFinite(ty)) {
          return { ok: false, output: '構文エラー: teleport <x> <y>' };
        }
        this.px = Math.max(20, Math.min(this.level.width - 40, tx));
        this.py = Math.max(20, Math.min(this.level.height - 60, ty));
        this.pvx = 0;
        this.pvy = 0;
        bumpDetection(16, `TELEPORT (${Math.round(this.px)}, ${Math.round(this.py)})`);
        return { ok: true, output: `OK: teleported to (${Math.round(this.px)}, ${Math.round(this.py)})` };
      }
      case 'gravity': {
        if (!this.save.unlockedCheats.includes('gravity') && this.save.deaths < 50) {
          return { ok: false, output: '未解放コマンド（死亡50回またはショップで解放）' };
        }
        if (arg1 !== 'normal' && arg1 !== 'invert') {
          return { ok: false, output: '構文エラー: gravity normal | invert' };
        }
        this.cheats.gravityInverted = arg1 === 'invert';
        this.gravityInverted = this.cheats.gravityInverted;
        bumpDetection(14, `GRAVITY ${arg1.toUpperCase()}`);
        return { ok: true, output: `OK: gravity = ${arg1}` };
      }
      case 'purge': {
        if (!this.save.unlockedCheats.includes('purge') && this.save.deaths < 50) {
          return { ok: false, output: '未解放コマンド（死亡50回またはショップで解放）' };
        }
        for (const b of this.bullets) {
          if (!b.fromPlayer) b.active = false;
        }
        for (const e of this.enemies) {
          if (e.kind !== 'DUMMY') {
            e.alive = false;
          }
        }
        bumpDetection(20, 'ENTITY PURGE');
        return { ok: true, output: 'OK: 敵・弾幕を消去しました' };
      }
      case 'devmode': {
        if (!this.save.unlockedCheats.includes('devmode') && this.save.deaths < 100) {
          return { ok: false, output: '未解放コマンド（死亡100回または全ステージクリアで解放）' };
        }
        if (arg1 !== 'on' && arg1 !== 'off') {
          return { ok: false, output: '構文エラー: devmode on | off' };
        }
        this.cheats.devMode = arg1 === 'on';
        bumpDetection(25, `DEVMODE ${arg1.toUpperCase()}`);
        return { ok: true, output: `OK: devmode = ${arg1}` };
      }
      default:
        soundEngine.playSfx('warning');
        return { ok: false, output: `不明なコマンド: "${cmd}" (help で一覧表示)` };
    }
  }

  private triggerLockdown(): void {
    this.cheatLockedTimer = 5.5;
    this.glitchBurstTimer = 0.8;
    soundEngine.playSfx('warning');
    this.showBanner('SYSTEM LOCKDOWN', 'アンチチート発動：チート一時停止 & 監視核起動', 'red');
    if (this.level.id !== 'ANTICHEAT_CORE' && this.level.id !== 'TRAINING') {
      this.callbacks.onRequestAnticheatLockdown();
    }
  }

  private step(baseDt: number): void {
    const dt =
      this.bossDefeatSlowmo > 0
        ? baseDt * 0.25
        : baseDt * this.cheats.timescale * this.activeStageTimeScale;

    this.worldTime += baseDt;
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - baseDt);
    if (this.glitchBurstTimer > 0) this.glitchBurstTimer = Math.max(0, this.glitchBurstTimer - baseDt);
    if (this.fakeFreezeTimer > 0) this.fakeFreezeTimer = Math.max(0, this.fakeFreezeTimer - baseDt);
    if (this.bossDefeatSlowmo > 0) this.bossDefeatSlowmo = Math.max(0, this.bossDefeatSlowmo - baseDt);
    if (this.enemySlowTimer > 0) this.enemySlowTimer = Math.max(0, this.enemySlowTimer - baseDt);
    if (this.cheatLockedTimer > 0) {
      this.cheatLockedTimer = Math.max(0, this.cheatLockedTimer - baseDt);
      if (this.cheatLockedTimer === 0) {
        // Cool down slightly after lockdown
        this.callbacks.onSaveUpdate((prev) => ({
          ...prev,
          cheatDetection: Math.min(prev.cheatDetection, 75),
        }));
      }
    }
    if (this.recentlyOpenedMenuTimer > 0) {
      this.recentlyOpenedMenuTimer = Math.max(0, this.recentlyOpenedMenuTimer - baseDt);
    }
    if (this.comboBannerTimer > 0) {
      this.comboBannerTimer -= baseDt;
      if (this.comboBannerTimer <= 0) this.comboBanner = null;
    }
    if (this.notificationTimer > 0) {
      this.notificationTimer -= baseDt;
      if (this.notificationTimer <= 0) this.notificationText = null;
    }

    // Handle death sequence
    if (this.isDead) {
      this.deathTimer -= baseDt;
      this.updateParticles(baseDt);
      if (this.deathTimer <= 0) {
        this.respawnPlayer(false);
      }
      this.syncHud();
      return;
    }

    // Anti-cheat surveillance drone spawning at WARNING / CRITICAL
    if (this.save.cheatDetection >= 50 && this.level.id !== 'TRAINING') {
      this.antiCheatDroneCooldown -= baseDt;
      if (this.antiCheatDroneCooldown <= 0) {
        this.antiCheatDroneCooldown = this.save.cheatDetection >= 80 ? 6.5 : 11;
        this.spawnAntiCheatDrone();
      }
    }

    // Check zones (MOD_SUPPRESS, GRAVITY_INVERT, FAKE_FREEZE)
    this.modSuppressed = false;
    let zoneGravityInvert = false;
    for (const z of this.level.zones) {
      if (
        this.px + PLAYER_W > z.x &&
        this.px < z.x + z.w &&
        this.py + PLAYER_H > z.y &&
        this.py < z.y + z.h
      ) {
        if (z.kind === 'MOD_SUPPRESS') this.modSuppressed = true;
        if (z.kind === 'GRAVITY_INVERT') zoneGravityInvert = true;
        if (z.kind === 'FAKE_FREEZE' && this.fakeFreezeTimer <= 0) {
          this.fakeFreezeTimer = 0.9;
        }
      }
    }
    this.gravityInverted = this.cheats.gravityInverted || zoneGravityInvert;

    this.updatePlatforms(dt);
    this.updateCrates(dt);
    this.updatePlayer(baseDt, dt);
    this.updateHazards(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateBullets(dt);
    this.updatePickups(baseDt);
    this.updateCheckpoints(dt);
    this.updateGoals(dt);
    this.updateParticles(baseDt);
    this.updateFloatingTexts(baseDt);
    this.updateCamera();

    // Passive detection decay very slowly when not cheating
    if (!this.cheats.god && !this.cheats.noclip && this.save.cheatDetection > 0) {
      this.callbacks.onSaveUpdate((prev) => ({
        ...prev,
        cheatDetection: Math.max(0, prev.cheatDetection - 0.35 * baseDt),
      }));
    }

    this.syncHud();
  }

  private updatePlatforms(dt: number): void {
    for (const p of this.platforms) {
      if (p.moving) {
        p.phase += dt * p.moving.speed;
        p.currX = p.x + Math.sin(p.phase) * p.moving.dx;
        p.currY = p.y + Math.sin(p.phase) * p.moving.dy;
      }
      if (p.crusher) {
        p.phase += dt * (p.crusherSpeed ?? 2);
        const s = (Math.sin(p.phase) + 1) * 0.5;
        // Fast slam down, slower rise
        const curve = Math.pow(s, 3);
        p.currY = p.y + curve * (p.crusherRange ?? 180);
      }
      if (p.vanishing && p.vanishTimer > 0) {
        p.vanishTimer -= dt;
        if (p.vanishTimer <= 0) {
          p.vanished = !p.vanished;
          if (p.vanished) {
            p.vanishTimer = 2.4;
          }
        }
      }
      if (p.lagPlatform) {
        if (p.lagTriggerTimer > 0) {
          p.lagTriggerTimer -= dt;
          if (p.lagTriggerTimer <= 0) {
            p.lagFalling = true;
          }
        }
        if (p.lagFalling) {
          p.lagOffsetY += 260 * dt;
          p.currY = p.y + p.lagOffsetY;
          if (p.lagOffsetY > 240) {
            p.lagFalling = false;
            p.lagOffsetY = 0;
            p.currY = p.y;
          }
        }
      }
      if (p.autoRepair && p.brokenTimer > 0) {
        p.brokenTimer -= dt;
      }
    }
  }

  private updateCrates(dt: number): void {
    for (const c of this.crates) {
      c.vy = Math.min(600, c.vy + GRAVITY * dt);
      c.y += c.vy * dt;
      for (const p of this.platforms) {
        if (p.vanished) continue;
        if (c.x + c.w > p.currX && c.x < p.currX + p.w && c.y + c.h >= p.currY && c.y + c.h <= p.currY + 26 && c.vy >= 0) {
          c.y = p.currY - c.h;
          c.vy = 0;
        }
      }
    }
  }

  private updatePlayer(baseDt: number, dt: number): void {
    const inp = this.inputRef;
    this.animTime += baseDt;

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - baseDt);
    if (this.shootCooldown > 0) this.shootCooldown = Math.max(0, this.shootCooldown - baseDt);
    if (this.specialCooldown > 0) this.specialCooldown = Math.max(0, this.specialCooldown - baseDt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - baseDt);
    if (this.hitboxErrorTimer > 0) this.hitboxErrorTimer = Math.max(0, this.hitboxErrorTimer - baseDt);
    if (this.hitboxErrorCooldown > 0) this.hitboxErrorCooldown = Math.max(0, this.hitboxErrorCooldown - baseDt);

    // Record rewind buffer
    if (this.hasMod('REWIND')) {
      this.rewindBuffer.push({ x: this.px, y: this.py, vx: this.pvx, vy: this.pvy, dir: this.pDir });
      if (this.rewindBuffer.length > 180) {
        this.rewindBuffer.shift();
      }
    }

    // NOCLIP free flight mode
    if (this.cheats.noclip) {
      const flySpeed = 340 * this.cheats.speedMultiplier;
      this.pvx = (inp.right ? 1 : inp.left ? -1 : 0) * flySpeed;
      this.pvy = (inp.down ? 1 : inp.up || inp.jumpHeld ? -1 : 0) * flySpeed;
      if (this.pvx !== 0) this.pDir = this.pvx > 0 ? 1 : -1;
      this.px = Math.max(0, Math.min(this.level.width - PLAYER_W, this.px + this.pvx * baseDt));
      this.py = Math.max(0, Math.min(this.level.height - PLAYER_H, this.py + this.pvy * baseDt));
      this.handleCombatAndAbilities(inp);
      return;
    }

    // Horizontal movement
    const moveAxis = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (moveAxis !== 0) this.pDir = moveAxis;

    // Dash trigger
    if (inp.dashPressed && this.dashCooldown <= 0) {
      this.dashTimer = 0.2;
      this.dashCooldown = 0.42;
      soundEngine.playSfx('dash');
      this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H / 2, '#94a3b8', 6);
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= baseDt;
      this.pvx = this.pDir * 440 * this.cheats.speedMultiplier;
    } else {
      this.pvx = moveAxis * 240 * this.cheats.speedMultiplier;
    }

    // Jump & INFINITE JUMP bug & DOUBLE JUMP mod
    const gravDir = this.gravityInverted ? -1 : 1;
    if (inp.jumpPressed) {
      const apexBugWindow = !this.onGround && Math.abs(this.pvy) < 42 && (inp.dashHeld || this.dashTimer > 0 || this.pDir !== 0);
      if (this.onGround) {
        const boost = this.momentumStored > 0 ? this.momentumStored : 0;
        this.pvy = -420 * gravDir - boost * 0.45 * gravDir;
        if (boost > 0) {
          this.pvx += this.pDir * boost * 0.65;
          this.momentumStored = 0;
          this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H, '#c084fc', 12);
        }
        this.onGround = false;
        soundEngine.playSfx('jump');
      } else if (apexBugWindow && Math.abs(this.pvy) < 28 && inp.dashHeld) {
        // INFINITE JUMP glitch at exact apex + dash!
        this.pvy = -410 * gravDir;
        this.airJumpsLeft = 1;
        this.discoverBug('INFINITE_JUMP');
        soundEngine.playSfx('bug');
        this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H, '#c084fc', 10);
      } else if (this.airJumpsLeft > 0) {
        this.airJumpsLeft--;
        this.pvy = -395 * gravDir;
        soundEngine.playSfx('jump');
        this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H, '#60a5fa', 7);
      }
    }

    // JETPACK MOD
    if (this.hasMod('JETPACK') && (inp.jumpHeld || (inp.modPressed && !this.hasMod('REWIND'))) && !this.onGround && this.jetpackFuel > 0) {
      if (inp.jumpHeld && this.pvy * gravDir > -160) {
        this.pvy -= 1480 * gravDir * baseDt;
        this.jetpackFuel = Math.max(0, this.jetpackFuel - baseDt);
        this.lastUsedCategory = 'MOD';
        if (Math.random() < 0.4) {
          this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H, '#60a5fa', 1);
        }
      }
    }

    // Gravity & SLOW FALL MOD
    this.pvy += GRAVITY * gravDir * baseDt;
    if (this.hasMod('SLOW_FALL') && this.pvy * gravDir > 155) {
      this.pvy = 155 * gravDir;
    } else {
      this.pvy = Math.max(-750, Math.min(750, this.pvy));
    }

    // Horizontal collision with WALL CLIP bug
    const nextX = this.px + this.pvx * baseDt;
    const isWallClipping = this.dashTimer > 0 || inp.dashHeld;
    this.px = nextX;
    if (this.px < 0) this.px = 0;
    if (this.px + PLAYER_W > this.level.width) this.px = this.level.width - PLAYER_W;
    if (this.bossLocked && this.px < this.lockWallX) {
      this.px = this.lockWallX;
    }

    let touchingSolidWall = false;
    for (const p of this.platforms) {
      if (p.vanished || p.oneWay || p.brokenTimer > 0) continue;
      const hx = p.currX + (p.hitboxOffsetX ?? 0);
      const hy = p.currY + (p.hitboxOffsetY ?? 0);
      const hw = p.hitboxW ?? p.w;
      const hh = p.hitboxH ?? p.h;

      if (this.aabb(this.px, this.py + 4, PLAYER_W, PLAYER_H - 8, hx, hy, hw, hh)) {
        if (p.wallClipable && isWallClipping) {
          this.discoverBug('WALL_CLIP');
          this.glitchBurstTimer = Math.max(this.glitchBurstTimer, 0.12);
          continue;
        }
        touchingSolidWall = true;
        if (this.pvx > 0) {
          this.px = hx - PLAYER_W;
        } else if (this.pvx < 0) {
          this.px = hx + hw;
        }
      }
    }

    // Vertical collision
    const prevY = this.py;
    this.py += this.pvy * baseDt;
    this.onGround = false;

    // Collide with platforms + stacked crates
    const allSolids: Array<{ x: number; y: number; w: number; h: number; oneWay?: boolean; platform?: RuntimePlatform }> =
      this.platforms
        .filter((p) => !p.vanished && p.brokenTimer <= 0)
        .map((p) => ({
          x: p.currX + (p.hitboxOffsetX ?? 0),
          y: p.currY + (p.hitboxOffsetY ?? 0),
          w: p.hitboxW ?? p.w,
          h: p.hitboxH ?? p.h,
          oneWay: p.oneWay,
          platform: p,
        }));

    for (const c of this.crates) {
      allSolids.push({ x: c.x, y: c.y, w: c.w, h: c.h });
    }

    for (const s of allSolids) {
      if (!this.aabb(this.px + 2, this.py, PLAYER_W - 4, PLAYER_H, s.x, s.y, s.w, s.h)) {
        continue;
      }
      if (s.oneWay) {
        if (!this.gravityInverted && this.pvy >= 0 && prevY + PLAYER_H <= s.y + 10) {
          this.py = s.y - PLAYER_H;
          this.pvy = 0;
          this.onGround = true;
        }
        continue;
      }

      if (this.pvy * gravDir >= 0) {
        if (!this.gravityInverted && prevY + PLAYER_H <= s.y + 16) {
          this.py = s.y - PLAYER_H;
          this.pvy = 0;
          this.onGround = true;
        } else if (this.gravityInverted && prevY >= s.y + s.h - 16) {
          this.py = s.y + s.h;
          this.pvy = 0;
          this.onGround = true;
        }
        if (this.onGround && s.platform) {
          if (s.platform.vanishing && s.platform.vanishTimer <= 0) {
            s.platform.vanishTimer = 0.35;
          }
          if (s.platform.lagPlatform && s.platform.lagTriggerTimer <= 0 && !s.platform.lagFalling) {
            s.platform.lagTriggerTimer = 0.45;
          }
        }
      } else {
        if (!this.gravityInverted && prevY >= s.y + s.h - 14) {
          this.py = s.y + s.h;
          this.pvy = 0;
        } else if (this.gravityInverted && prevY + PLAYER_H <= s.y + 14) {
          this.py = s.y - PLAYER_H;
          this.pvy = 0;
        }
      }
    }

    if (this.onGround) {
      this.airJumpsLeft = this.hasMod('DOUBLE_JUMP') ? 1 : 0;
      this.jetpackFuel = 3.0;
    }

    // Pit death
    if (this.py > this.level.height + 30 || this.py < -90) {
      this.killPlayer('奈落への落下', true);
      return;
    }

    this.handleCombatAndAbilities(inp, touchingSolidWall);
  }

  private handleCombatAndAbilities(inp: InputState, touchingSolidWall = false): void {
    // Normal Attack (Buster)
    if (inp.shootPressed && this.shootCooldown <= 0) {
      this.shootCooldown = this.cheats.devMode ? 0.08 : 0.17;
      soundEngine.playSfx('shoot');
      const autoAim = this.hasMod('AUTO_AIM');
      const isOverflow =
        this.cheats.damage === 99 ||
        this.cheats.damage === 777 ||
        this.cheats.damage >= 500;
      const dmg = isOverflow ? 9999 : this.cheats.damage;
      if (isOverflow) this.discoverBug('DAMAGE_OVERFLOW');

      this.spawnBullet(
        true,
        this.px + (this.pDir > 0 ? PLAYER_W : 0),
        this.py + 14,
        this.pDir * 560,
        0,
        isOverflow ? 7 : 4,
        dmg,
        isOverflow ? '#c084fc' : '#ffffff',
        this.cheats.devMode,
        autoAim
      );
    }

    // Special Weapon (K)
    if (inp.specialPressed && this.specialCooldown <= 0) {
      const weapon = this.save.equippedWeapon;
      if (this.boss?.active && this.boss.sealedAbility === 'SPECIAL') {
        soundEngine.playSfx('warning');
        this.showToast('PATCH MANにより特殊攻撃が封印中', 'red');
      } else if (weapon !== 'BUSTER') {
        this.specialCooldown = 0.7;
        this.lastUsedCategory = 'SPECIAL';
        soundEngine.playSfx('special');
        this.activateBossWeapon(weapon);
      } else {
        // Charged buster fallback
        this.specialCooldown = 0.45;
        soundEngine.playSfx('special');
        this.spawnBullet(
          true,
          this.px + PLAYER_W / 2,
          this.py + 14,
          this.pDir * 620,
          0,
          7,
          this.cheats.damage * 2,
          '#60a5fa',
          false,
          this.hasMod('AUTO_AIM')
        );
      }
    }

    // Q: MOD Ability (REWIND or CHECKPOINT+ or JETPACK burst)
    if (inp.modPressed) {
      if (this.modSuppressed || (this.boss?.active && this.boss.sealedAbility === 'MOD')) {
        soundEngine.playSfx('warning');
        this.showToast('MOD能力が無効化されています', 'red');
      } else if (this.hasMod('REWIND') && this.rewindBuffer.length > 20) {
        const frame = this.rewindBuffer[0];
        this.px = frame.x;
        this.py = frame.y;
        this.pvx = frame.vx;
        this.pvy = frame.vy;
        this.pDir = frame.dir;
        this.rewindBuffer = [];
        this.lastUsedCategory = 'MOD';
        soundEngine.playSfx('mod');
        this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H / 2, '#60a5fa', 16);
        this.showToast('REWIND: 3秒前へ巻き戻し', 'blue');
        this.checkCombos();
      } else if (this.hasMod('CHECKPOINT_PLUS')) {
        this.customCheckpoint = { x: this.px, y: this.py };
        this.lastUsedCategory = 'MOD';
        soundEngine.playSfx('mod');
        this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H / 2, '#60a5fa', 14);
        this.showToast('CHECKPOINT+ 設置完了', 'blue');
        this.checkCombos();
      } else if (this.hasMod('JETPACK') && this.jetpackFuel > 0) {
        this.pvy = this.gravityInverted ? 240 : -240;
        this.jetpackFuel = Math.max(0, this.jetpackFuel - 0.35);
        this.lastUsedCategory = 'MOD';
        soundEngine.playSfx('mod');
        this.checkCombos();
      }
    }

    // E: BUG Ability (WRONG WARP / MOMENTUM STORAGE / HITBOX ERROR / OBJECT STACKING)
    if (inp.bugPressed) {
      if (this.boss?.active && this.boss.sealedAbility === 'BUG') {
        soundEngine.playSfx('warning');
        this.showToast('PATCH MANによりBUG能力が封印中', 'red');
        return;
      }
      this.lastUsedCategory = 'BUG';

      // Check Wrong Warp near warp door while holding Up
      let warped = false;
      if (inp.up) {
        for (const wd of this.level.warpDoors) {
          if (this.aabb(this.px - 16, this.py - 16, PLAYER_W + 32, PLAYER_H + 32, wd.x, wd.y, wd.w, wd.h)) {
            this.px = wd.targetX;
            this.py = wd.targetY;
            this.pvx = 0;
            this.pvy = 0;
            this.discoverBug('WRONG_WARP');
            this.glitchBurstTimer = 0.45;
            soundEngine.playSfx('bug');
            this.showToast('WRONG WARP: 座標空間を飛躍', 'purple');
            warped = true;
            break;
          }
        }
      }

      if (!warped) {
        if (touchingSolidWall && inp.dashHeld) {
          // MOMENTUM STORAGE
          this.momentumStored = 680;
          this.discoverBug('MOMENTUM_STORAGE');
          soundEngine.playSfx('bug');
          this.showToast('MOMENTUM STORAGE: 運動量保存完了', 'purple');
        } else if (inp.down) {
          // OBJECT STACKING crate spawn
          if (this.crates.length >= 3) this.crates.shift();
          this.crates.push({
            x: this.px + this.pDir * 28,
            y: this.py + 4,
            w: 28,
            h: 28,
            vy: 0,
          });
          this.discoverBug('OBJECT_STACKING');
          soundEngine.playSfx('bug');
          this.showToast('OBJECT STACKING: 足場を生成', 'purple');
          this.checkCombos();
        } else if (this.hitboxErrorCooldown <= 0) {
          // HITBOX ERROR
          this.hitboxErrorTimer = 1.6;
          this.hitboxErrorCooldown = 4.5;
          this.discoverBug('HITBOX_ERROR');
          soundEngine.playSfx('bug');
          this.showToast('HITBOX ERROR: 当たり判定乖離 (1.6s)', 'purple');
          this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H / 2, '#c084fc', 14);
        }
      }
      this.checkCombos();
    }
  }

  private activateBossWeapon(weapon: BossWeaponId): void {
    if (weapon === 'HITBOX_EDITOR') {
      this.showToast('HITBOX EDITOR: 敵判定拡大・可視化', 'blue');
      this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H / 2, '#60a5fa', 14);
      for (const e of this.enemies) {
        if (e.alive) e.hitboxExpanded = 6.0;
      }
      if (this.boss?.active) {
        this.boss.hitboxExpandedTimer = 5.0;
      }
    } else if (weapon === 'TIME_CONTROLLER') {
      this.enemySlowTimer = 2.8;
      this.showToast('TIME CONTROLLER: 敵時間を遅延', 'purple');
      this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H / 2, '#c084fc', 16);
    } else if (weapon === 'PATCH_BLOCKER') {
      for (const angle of [-0.24, 0, 0.24]) {
        this.spawnBullet(
          true,
          this.px + PLAYER_W / 2,
          this.py + 14,
          Math.cos(angle) * this.pDir * 560,
          Math.sin(angle) * 560,
          5,
          this.cheats.damage + 1,
          '#4ade80',
          true,
          false
        );
      }
    }
  }

  private updateHazards(dt: number): void {
    const eDt = this.enemySlowTimer > 0 ? dt * 0.25 : dt;
    for (const h of this.hazards) {
      if (h.kind === 'FALLING_CEILING') {
        if (!h.triggered) {
          const under = this.px + PLAYER_W > h.x - 24 && this.px < h.x + h.w + 24;
          if (under && (this.inputRef.jumpPressed || this.pvy < -100)) {
            h.triggered = true;
            h.vy = 480;
          }
        } else {
          h.currY += h.vy * eDt;
          if (h.currY + h.h > 450) {
            h.currY = 450 - h.h;
            h.vy = 0;
          }
        }
      } else if (h.kind === 'HOMING_SPIKE') {
        const dist = Math.hypot(this.px - h.currX, this.py - h.currY);
        if (dist < (h.triggerRange ?? 190)) {
          h.triggered = true;
        }
        if (h.triggered) {
          const dir = this.px > h.currX ? 1 : -1;
          h.currX += dir * 135 * eDt;
        }
      } else if (h.kind === 'LASER_DELAYED') {
        h.timer += eDt;
        const cycle = h.timer % 3.0;
        h.activeLaser = cycle > 2.1;
      }

      // Check collision with player
      if (h.kind === 'LASER_DELAYED' && !h.activeLaser) continue;
      if (this.aabb(this.px + 3, this.py + 3, PLAYER_W - 6, PLAYER_H - 6, h.currX + 2, h.currY + 2, h.w - 4, h.h - 4)) {
        if (h.trapId) this.recordTrap(h.trapId);
        this.killPlayer(
          h.kind === 'FALLING_CEILING'
            ? '落下天井に圧死'
            : h.kind === 'HOMING_SPIKE'
            ? '追跡トゲに接触'
            : h.kind === 'LASER_DELAYED'
            ? '時間差レーザー被弾'
            : 'トゲトラップに接触'
        );
      }
    }

    // Crusher platform collision
    for (const p of this.platforms) {
      if (!p.crusher) continue;
      if (this.aabb(this.px + 3, this.py + 4, PLAYER_W - 6, PLAYER_H - 6, p.currX, p.currY, p.w, p.h)) {
        this.recordTrap('TRAP_PRESS_CRUSHER');
        this.killPlayer('巨大プレス機に圧死');
      }
    }
  }

  private updateEnemies(dt: number): void {
    const eDt = this.enemySlowTimer > 0 ? dt * 0.25 : dt;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.hitboxExpanded > 0) e.hitboxExpanded = Math.max(0, e.hitboxExpanded - dt);
      if (e.teleportFlash > 0) e.teleportFlash = Math.max(0, e.teleportFlash - dt);

      if (e.kind === 'PATROL' || e.kind === 'PATCH_DRONE') {
        e.currX += e.vx * eDt;
        const range = e.patrolRange ?? 120;
        if (e.currX > e.x + range) {
          e.currX = e.x + range;
          e.vx = -Math.abs(e.vx);
        } else if (e.currX < e.x - range) {
          e.currX = e.x - range;
          e.vx = Math.abs(e.vx);
        }
        if (e.kind === 'PATCH_DRONE') {
          e.shootTimer -= eDt;
          if (e.shootTimer <= 0 && Math.abs(this.px - e.currX) < 380) {
            e.shootTimer = 1.9;
            const ang = Math.atan2(this.py - e.currY, this.px - e.currX);
            this.spawnBullet(false, e.currX + 14, e.currY + 14, Math.cos(ang) * 230, Math.sin(ang) * 230, 5, 1, '#4ade80');
          }
        }
      } else if (e.kind === 'TURRET') {
        e.shootTimer -= eDt;
        if (e.shootTimer <= 0 && Math.abs(this.px - e.currX) < 420) {
          e.shootTimer = 1.75;
          const dir = this.px < e.currX ? -1 : 1;
          this.spawnBullet(false, e.currX + 14, e.currY + 12, dir * 260, 0, 5, 1, '#f87171');
        }
      } else if (e.kind === 'TELEPORTER') {
        e.teleportTimer -= eDt;
        if (e.teleportTimer <= 0.4 && e.teleportFlash <= 0) {
          e.teleportFlash = 0.4;
        }
        if (e.teleportTimer <= 0) {
          e.teleportTimer = 2.6;
          if (Math.abs(this.px - e.currX) < 480) {
            const offset = this.px > e.currX ? 140 : -140;
            e.currX = Math.max(80, Math.min(this.level.width - 80, this.px + offset));
            this.spawnParticles(e.currX + 14, e.currY + 14, '#c084fc', 10);
            const dir = this.px < e.currX ? -1 : 1;
            this.spawnBullet(false, e.currX + 14, e.currY + 14, dir * 250, 0, 5, 1, '#c084fc');
          }
        }
      } else if (e.kind === 'MIMIC') {
        e.mimicQueue.push({
          jump: this.inputRef.jumpPressed,
          shoot: this.inputRef.shootPressed,
          dir: this.pDir,
        });
        if (e.mimicQueue.length > 18) {
          const delayed = e.mimicQueue.shift()!;
          if (delayed.jump && e.vy === 0) e.vy = -380;
          if (delayed.shoot && Math.abs(this.px - e.currX) < 460) {
            this.spawnBullet(false, e.currX + 14, e.currY + 14, -delayed.dir * 270, 0, 5, 1, '#f43f5e');
          }
        }
        e.vy += GRAVITY * eDt;
        e.currY += e.vy * eDt;
        if (e.currY > 420) {
          e.currY = 420;
          e.vy = 0;
        }
      }

      // Contact with player
      if (e.kind !== 'DUMMY') {
        if (this.aabb(this.px + 2, this.py + 2, PLAYER_W - 4, PLAYER_H - 4, e.currX, e.currY, e.w, e.h)) {
          this.killPlayer(`${e.kind} に接触`);
        }
      }
    }
  }

  private updateBoss(dt: number): void {
    const boss = this.boss;
    if (!boss || boss.defeated) return;

    if (!boss.active) {
      if (this.px >= boss.def.triggerX) {
        boss.active = true;
        boss.introTimer = 1.1;
        this.bossLocked = true;
        soundEngine.startBgm(boss.def.bossKind === 'SYSTEM_GUARDIAN' ? 'ANTICHEAT' : 'BOSS');
        this.showToast(`BOSS出現: ${boss.def.bossName}`, 'red');
      }
      return;
    }

    if (boss.introTimer > 0) {
      boss.introTimer -= dt;
      return;
    }

    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    if (boss.hitboxExpandedTimer > 0) boss.hitboxExpandedTimer = Math.max(0, boss.hitboxExpandedTimer - dt);
    if (boss.sealTimer > 0) {
      boss.sealTimer -= dt;
      if (boss.sealTimer <= 0) boss.sealedAbility = null;
    }

    const bDt = this.enemySlowTimer > 0 ? dt * 0.25 : dt;
    boss.phase = boss.hp <= boss.maxHp * 0.5 ? 2 : 1;
    boss.stateTimer += bDt;

    const kind = boss.def.bossKind;

    // Boss specific behaviors
    if (kind === 'HITBOX_MAN') {
      boss.hitboxScale = 0.75 + Math.sin(boss.stateTimer * 3.5) * 0.45;
    } else if (kind === 'LAG_MAN') {
      this.activeStageTimeScale = Math.sin(boss.stateTimer * 1.4) > 0.4 ? 0.55 : boss.phase === 2 ? 1.35 : 1.0;
    } else if (kind === 'PATCH_MAN') {
      if (!boss.sealedAbility && this.lastUsedCategory && boss.stateTimer % 7 < 0.1) {
        boss.sealedAbility = this.lastUsedCategory;
        boss.sealTimer = 5.5;
        this.showToast(`PATCH MAN: ${boss.sealedAbility} を一時封印！`, 'green');
        soundEngine.playSfx('warning');
      }
    }

    // Attack Telegraph & Execution
    if (boss.telegraphTimer > 0) {
      boss.telegraphTimer -= bDt;
      if (boss.telegraphTimer <= 0) {
        this.executeBossAttack(boss);
      }
    } else {
      boss.attackCooldown -= bDt;
      if (boss.attackCooldown <= 0) {
        boss.telegraphTimer = boss.phase === 2 ? 0.45 : 0.65;
        boss.attackCooldown = boss.phase === 2 ? 1.35 : 1.85;
        boss.pendingAttack = Math.random() < 0.5 ? 'BARRAGE' : 'DASH_SLAM';
      }
    }

    // Gravity & arena bounds
    boss.vy += GRAVITY * 0.85 * bDt;
    boss.x += boss.vx * bDt;
    boss.y += boss.vy * bDt;
    const minX = this.lockWallX + 30;
    const maxX = this.level.width - boss.w - 30;
    if (boss.x < minX) {
      boss.x = minX;
      boss.vx = Math.abs(boss.vx);
    } else if (boss.x > maxX) {
      boss.x = maxX;
      boss.vx = -Math.abs(boss.vx);
    }
    if (boss.y + boss.h >= 450) {
      boss.y = 450 - boss.h;
      boss.vy = 0;
      boss.vx *= 0.86;
    }

    // Player contact with boss
    const scale = boss.hitboxExpandedTimer > 0 ? 1.45 : boss.hitboxScale;
    const bw = boss.w * scale;
    const bh = boss.h * scale;
    const bx = boss.x - (bw - boss.w) / 2;
    const by = boss.y - (bh - boss.h) / 2;
    if (this.aabb(this.px + 2, this.py + 2, PLAYER_W - 4, PLAYER_H - 4, bx, by, bw, bh)) {
      this.killPlayer(`${boss.def.bossName} に接触`);
    }
  }

  private executeBossAttack(boss: BossRuntime): void {
    const dir = this.px < boss.x ? -1 : 1;
    const kind = boss.def.bossKind;

    if (boss.pendingAttack === 'DASH_SLAM') {
      boss.vx = dir * (boss.phase === 2 ? 320 : 240);
      boss.vy = -340;
      return;
    }

    if (kind === 'DUMMY_CORE') {
      this.spawnBullet(false, boss.x, boss.y + 20, dir * 240, 0, 6, 1, '#e2e8f0');
    } else if (kind === 'HITBOX_MAN') {
      const count = boss.phase === 2 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const vy = (i - 1) * 70;
        this.spawnBullet(false, boss.x + 12, boss.y + 22, dir * 290, vy, 7, 1, '#60a5fa');
      }
    } else if (kind === 'LAG_MAN') {
      const ang = Math.atan2(this.py - boss.y, this.px - boss.x);
      for (const offset of [-0.25, 0, 0.25]) {
        this.spawnBullet(false, boss.x + 20, boss.y + 20, Math.cos(ang + offset) * 260, Math.sin(ang + offset) * 260, 6, 1, '#c084fc');
      }
    } else if (kind === 'PATCH_MAN') {
      for (let i = 0; i < (boss.phase === 2 ? 5 : 3); i++) {
        const ang = Math.atan2(this.py - boss.y, this.px - boss.x) + (i - 1.5) * 0.2;
        this.spawnBullet(false, boss.x + 20, boss.y + 20, Math.cos(ang) * 300, Math.sin(ang) * 300, 6, 1, '#4ade80');
      }
    } else if (kind === 'SYSTEM_GUARDIAN') {
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6 + boss.stateTimer;
        this.spawnBullet(false, boss.x + 27, boss.y + 27, Math.cos(ang) * 260, Math.sin(ang) * 260, 6, 1, '#f87171');
      }
    }
  }

  private damageBoss(boss: BossRuntime, dmg: number): void {
    boss.hp = Math.max(0, boss.hp - dmg);
    boss.hitFlash = 0.1;
    soundEngine.playSfx('hit');
    this.floatingTexts.push({
      x: boss.x + boss.w / 2,
      y: boss.y - 8,
      vy: -45,
      text: dmg >= 999 ? `${dmg} OVERFLOW!` : `${dmg}`,
      color: dmg >= 999 ? '#c084fc' : '#ffffff',
      life: 0.7,
    });

    if (boss.hp <= 0 && !boss.defeated) {
      boss.defeated = true;
      this.bossLocked = false;
      this.activeStageTimeScale = 1;
      this.bossDefeatSlowmo = 1.25;
      this.shakeTimer = 0.6;
      this.shakeIntensity = 9;
      soundEngine.playSfx('bossDefeat');
      this.spawnParticles(boss.x + boss.w / 2, boss.y + boss.h / 2, '#f87171', 35);

      const rewardBytes =
        boss.def.bossKind === 'DUMMY_CORE'
          ? 50
          : boss.def.bossKind === 'HITBOX_MAN'
          ? 120
          : boss.def.bossKind === 'LAG_MAN'
          ? 160
          : boss.def.bossKind === 'PATCH_MAN'
          ? 220
          : 300;
      this.scoreBytesEarnedInRun += rewardBytes;

      this.callbacks.onSaveUpdate((prev) => {
        const nextWeapons = [...prev.unlockedWeapons];
        if (boss.def.bossKind === 'HITBOX_MAN' && !nextWeapons.includes('HITBOX_EDITOR')) {
          nextWeapons.push('HITBOX_EDITOR');
        }
        if (boss.def.bossKind === 'LAG_MAN' && !nextWeapons.includes('TIME_CONTROLLER')) {
          nextWeapons.push('TIME_CONTROLLER');
        }
        if (boss.def.bossKind === 'PATCH_MAN' && !nextWeapons.includes('PATCH_BLOCKER')) {
          nextWeapons.push('PATCH_BLOCKER');
        }
        return {
          ...prev,
          errorBytes: prev.errorBytes + rewardBytes,
          unlockedWeapons: nextWeapons,
        };
      });

      this.showBanner('BOSS DEFEATED', `${boss.def.bossName} を撃破！ +${rewardBytes} ERROR BYTE`, 'blue');

      if (boss.def.bossKind === 'SYSTEM_GUARDIAN') {
        this.completeStage('CHEAT_END');
      }
    }
  }

  private updateBullets(dt: number): void {
    const eDt = this.enemySlowTimer > 0 ? dt * 0.25 : dt;
    for (const b of this.bullets) {
      if (!b.active) continue;
      const stepDt = b.fromPlayer ? dt : eDt;
      b.life -= stepDt;
      if (b.life <= 0) {
        b.active = false;
        continue;
      }

      // AUTO AIM homing
      if (b.fromPlayer && b.autoAim) {
        let targetX = 0;
        let targetY = 0;
        let bestDist = 420;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.currX - b.x, e.currY - b.y);
          if (d < bestDist) {
            bestDist = d;
            targetX = e.currX + e.w / 2;
            targetY = e.currY + e.h / 2;
          }
        }
        if (this.boss?.active && !this.boss.defeated) {
          const d = Math.hypot(this.boss.x - b.x, this.boss.y - b.y);
          if (d < bestDist) {
            targetX = this.boss.x + this.boss.w / 2;
            targetY = this.boss.y + this.boss.h / 2;
          }
        }
        if (bestDist < 420) {
          const ang = Math.atan2(targetY - b.y, targetX - b.x);
          const speed = Math.hypot(b.vx, b.vy);
          b.vx = b.vx * 0.85 + Math.cos(ang) * speed * 0.15;
          b.vy = b.vy * 0.85 + Math.sin(ang) * speed * 0.15;
        }
      }

      b.x += b.vx * stepDt;
      b.y += b.vy * stepDt;

      // Reflecting walls
      for (const p of this.platforms) {
        if (p.vanished || p.oneWay) continue;
        if (this.aabb(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2, p.currX, p.currY, p.w, p.h)) {
          if (p.reflectWall) {
            b.vx = -b.vx;
            soundEngine.playSfx('reflect');
          } else if (!b.piercing) {
            b.active = false;
          }
        }
      }
      if (!b.active) continue;

      if (b.fromPlayer) {
        // Hit pickups (Fake heal detonation!)
        for (const pk of this.pickups) {
          if (!pk.collected && pk.kind === 'FAKE_HEAL' && this.aabb(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2, pk.currX, pk.currY, 22, 22)) {
            pk.collected = true;
            b.active = false;
            this.scoreBytesEarnedInRun += pk.value;
            this.callbacks.onSaveUpdate((prev) => ({ ...prev, errorBytes: prev.errorBytes + pk.value }));
            this.spawnParticles(pk.currX + 11, pk.currY + 11, '#4ade80', 12);
            this.floatingTexts.push({ x: pk.currX, y: pk.currY, vy: -40, text: `偽回復破壊 +${pk.value}`, color: '#4ade80', life: 0.9 });
            break;
          }
        }

        // Hit enemies
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const pad = e.hitboxExpanded > 0 ? 18 : 0;
          if (this.aabb(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2, e.currX - pad, e.currY - pad, e.w + pad * 2, e.h + pad * 2)) {
            e.hp -= b.damage;
            e.hitFlash = 0.08;
            if (!b.piercing) b.active = false;
            soundEngine.playSfx('hit');
            this.floatingTexts.push({
              x: e.currX + e.w / 2,
              y: e.currY - 6,
              vy: -45,
              text: b.damage >= 999 ? `${b.damage}!` : `${b.damage}`,
              color: b.damage >= 999 ? '#c084fc' : '#ffffff',
              life: 0.65,
            });
            if (e.kind === 'DUMMY') {
              if (e.hp <= 0) e.hp = e.maxHp;
            } else if (e.hp <= 0) {
              e.alive = false;
              this.spawnParticles(e.currX + e.w / 2, e.currY + e.h / 2, '#f87171', 12);
              const gain = 12;
              this.scoreBytesEarnedInRun += gain;
              this.callbacks.onSaveUpdate((prev) => ({ ...prev, errorBytes: prev.errorBytes + gain }));
              // Splitter spawns 2 mini enemies unless overkill!
              if (e.kind === 'SPLITTER' && !e.isMiniSplitter && b.damage < 50) {
                for (const dir of [-1, 1]) {
                  this.enemies.push({
                    id: `${e.id}_mini_${dir}`,
                    x: e.currX,
                    y: e.currY,
                    currX: e.currX + dir * 18,
                    currY: e.currY,
                    kind: 'PATROL',
                    hp: 2,
                    maxHp: 2,
                    vx: dir * 115,
                    vy: 0,
                    w: 18,
                    h: 20,
                    alive: true,
                    dir,
                    shootTimer: 99,
                    teleportTimer: 99,
                    teleportFlash: 0,
                    hitFlash: 0,
                    hitboxExpanded: 0,
                    patrolRange: 100,
                    isMiniSplitter: true,
                    mimicQueue: [],
                  });
                }
              }
            }
            break;
          }
        }

        // Hit boss
        if (b.active && this.boss?.active && !this.boss.defeated) {
          const boss = this.boss;
          const scale = boss.hitboxExpandedTimer > 0 ? 1.45 : boss.hitboxScale;
          const bw = boss.w * scale;
          const bh = boss.h * scale;
          const bx = boss.x - (bw - boss.w) / 2;
          const by = boss.y - (bh - boss.h) / 2;
          if (this.aabb(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2, bx, by, bw, bh)) {
            if (!b.piercing) b.active = false;
            this.damageBoss(boss, b.damage);
          }
        }
      } else {
        // Enemy bullet hitting player
        if (this.aabb(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2, this.px + 2, this.py + 2, PLAYER_W - 4, PLAYER_H - 4)) {
          if (this.hasMod('BULLET_REFLECT') && (this.dashTimer > 0 || this.shootCooldown > 0.05)) {
            b.fromPlayer = true;
            b.vx = -b.vx * 1.45;
            b.vy = -b.vy * 1.45;
            b.damage = Math.max(3, this.cheats.damage * 2);
            b.color = '#60a5fa';
            b.reflected = true;
            soundEngine.playSfx('reflect');
            this.checkCombos();
          } else {
            b.active = false;
            this.killPlayer('敵の弾幕に被弾');
          }
        }
      }
    }
  }

  private updatePickups(dt: number): void {
    for (const pk of this.pickups) {
      if (pk.collected) continue;
      pk.bobPhase += dt * 4;
      if (this.aabb(this.px, this.py, PLAYER_W, PLAYER_H, pk.currX, pk.currY, 22, 22)) {
        if (pk.kind === 'FAKE_HEAL') {
          if (pk.trapId) this.recordTrap(pk.trapId);
          pk.collected = true;
          this.spawnParticles(pk.currX + 11, pk.currY + 11, '#f87171', 20);
          this.killPlayer('爆発する偽回復コア');
          continue;
        }

        pk.collected = true;
        soundEngine.playSfx('pickup');

        const duplicated = this.recentlyOpenedMenuTimer > 0;
        const mult = duplicated ? 2 : 1;
        if (duplicated) {
          this.discoverBug('ITEM_DUPLICATION');
          this.showToast('ITEM DUPLICATION: アイテム複製成功！', 'purple');
        }

        if (pk.kind === 'BYTE') {
          const val = pk.value * mult;
          this.scoreBytesEarnedInRun += val;
          this.callbacks.onSaveUpdate((prev) => ({ ...prev, errorBytes: prev.errorBytes + val }));
          this.floatingTexts.push({ x: pk.currX, y: pk.currY, vy: -40, text: `+${val} BYTE`, color: '#60a5fa', life: 0.9 });
        } else if (pk.kind === 'CORE_SHIELD') {
          this.shieldActive = true;
          this.floatingTexts.push({ x: pk.currX, y: pk.currY, vy: -40, text: 'SHIELD RESTORED', color: '#60a5fa', life: 0.9 });
        } else if (pk.kind === 'PURIFY') {
          this.callbacks.onSaveUpdate((prev) => ({
            ...prev,
            cheatDetection: Math.max(0, prev.cheatDetection - pk.value * mult),
          }));
          this.floatingTexts.push({ x: pk.currX, y: pk.currY, vy: -40, text: `検知率 -${pk.value * mult}%`, color: '#4ade80', life: 1.0 });
        }
        this.checkCombos();
      }
    }
  }

  private updateCheckpoints(dt: number): void {
    for (const cp of this.checkpoints) {
      if (cp.activated) continue;
      if (cp.moving) {
        const dist = Math.abs(this.px - cp.currX);
        if (dist < 130 && dist > 18) {
          cp.vx = this.px < cp.currX ? 165 : -165;
          cp.currX = Math.max(cp.x - 160, Math.min(cp.x + 160, cp.currX + cp.vx * dt));
        }
      }
      if (this.aabb(this.px, this.py, PLAYER_W, PLAYER_H, cp.currX, cp.currY, 26, 48)) {
        cp.activated = true;
        this.spawnX = cp.currX;
        this.spawnY = cp.currY;
        soundEngine.playSfx('pickup');
        this.showToast('CHECKPOINT 更新', 'blue');
        if (cp.trapId) this.recordTrap(cp.trapId);
      }
    }
  }

  private updateGoals(dt: number): void {
    for (const g of this.goals) {
      if (g.runaway && (!this.boss || this.boss.defeated)) {
        const dist = Math.abs(this.px - g.currX);
        if (dist < 150 && g.currX < this.level.width - 70) {
          g.currX += 190 * dt;
        }
      }

      if (this.aabb(this.px, this.py, PLAYER_W, PLAYER_H, g.currX, g.currY, g.w, g.h)) {
        if (g.kind === 'FAKE') {
          if (g.trapId) this.recordTrap(g.trapId);
          this.killPlayer('偽ゴールトラップ');
          return;
        }
        if (g.kind === 'NORMAL' && this.boss && !this.boss.defeated) {
          return; // Must defeat boss or reach GLITCH_SECRET goal!
        }

        if (g.kind === 'GLITCH_SECRET') {
          this.completeStage('GLITCH_END');
        } else {
          this.completeStage(null);
        }
        return;
      }
    }
  }

  private completeStage(forcedEnding: EndingId | null): void {
    this.paused = true;
    soundEngine.playSfx('bossDefeat');
    const stageClearBonus = this.level.id === 'TRAINING' ? 20 : 80;
    this.scoreBytesEarnedInRun += stageClearBonus;

    let ending: EndingId | null = forcedEnding;

    this.callbacks.onSaveUpdate((prev) => {
      const nextCleared = prev.clearedStages.includes(this.level.id)
        ? prev.clearedStages
        : [...prev.clearedStages, this.level.id];

      const nextMods = [...prev.unlockedMods];
      if (this.level.id === 'TUTORIAL' && !nextMods.includes('SHIELD')) {
        nextMods.push('SHIELD');
      }

      const mainCleared =
        nextCleared.includes('BROKEN_FACTORY') &&
        nextCleared.includes('LAG_SERVER') &&
        nextCleared.includes('PATCH_FACILITY');

      if (!ending && mainCleared && !prev.usedAnyCheat) {
        ending = 'NORMAL_END';
      }

      const nextEndings =
        ending && !prev.achievedEndings.includes(ending)
          ? [...prev.achievedEndings, ending]
          : prev.achievedEndings;

      const nextCheats = [...prev.unlockedCheats];
      if (mainCleared && !nextCheats.includes('devmode')) {
        nextCheats.push('devmode');
      }

      return {
        ...prev,
        errorBytes: prev.errorBytes + stageClearBonus,
        clearedStages: nextCleared,
        unlockedMods: nextMods,
        achievedEndings: nextEndings,
        unlockedCheats: nextCheats,
      };
    });

    this.callbacks.onStageClear(this.level.id, ending, this.scoreBytesEarnedInRun);
  }

  public killPlayer(cause: string, bypassInvuln = false): void {
    if (this.isDead) return;
    if (!bypassInvuln) {
      if (this.cheats.god || this.invulnTimer > 0 || this.hitboxErrorTimer > 0) {
        return;
      }
      if (this.shieldActive) {
        this.shieldActive = false;
        this.invulnTimer = 1.1;
        soundEngine.playSfx('reflect');
        this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H / 2, '#60a5fa', 16);
        this.showToast('SHIELD が致死攻撃を防いだ！', 'blue');
        return;
      }
    }

    this.isDead = true;
    this.deathTimer = 1.05;
    this.deathCause = cause;
    this.deathQuote = DEATH_QUOTES[Math.floor(Math.random() * DEATH_QUOTES.length)];
    this.shakeTimer = 0.28;
    this.shakeIntensity = 7;
    this.glitchBurstTimer = 0.3;
    soundEngine.playSfx('death');
    this.spawnParticles(this.px + PLAYER_W / 2, this.py + PLAYER_H / 2, '#ffffff', 24);

    this.callbacks.onSaveUpdate((prev) => {
      const nextDeaths = prev.deaths + 1;
      let nextCap = prev.modCapacity;
      let bonusBytes = 0;
      const nextCheats = [...prev.unlockedCheats];

      if (nextDeaths === 5) bonusBytes += 40;
      if (nextDeaths === 30) nextCap = Math.max(nextCap, 3);
      if (nextDeaths >= 50) {
        if (!nextCheats.includes('gravity')) nextCheats.push('gravity');
        if (!nextCheats.includes('purge')) nextCheats.push('purge');
      }
      if (nextDeaths >= 100 && !nextCheats.includes('devmode')) {
        nextCheats.push('devmode');
      }

      return {
        ...prev,
        deaths: nextDeaths,
        modCapacity: nextCap,
        errorBytes: prev.errorBytes + bonusBytes,
        unlockedCheats: nextCheats,
      };
    });
  }

  private spawnAntiCheatDrone(): void {
    const spawnX = Math.min(this.level.width - 50, this.px + 280);
    this.enemies.push({
      id: `ac_drone_${Date.now()}`,
      x: spawnX,
      y: 190,
      currX: spawnX,
      currY: 190,
      kind: 'PATCH_DRONE',
      hp: 4,
      maxHp: 4,
      vx: -95,
      vy: 0,
      w: 28,
      h: 28,
      alive: true,
      dir: -1,
      shootTimer: 0.9,
      teleportTimer: 99,
      teleportFlash: 0,
      hitFlash: 0,
      hitboxExpanded: 0,
      patrolRange: 200,
      mimicQueue: [],
    });
    soundEngine.playSfx('warning');
    this.showToast('ANTI-CHEAT監視ドローンが出現！', 'red');
  }

  private discoverBug(bugId: BugId): void {
    if (this.save.discoveredBugs.includes(bugId)) return;
    const def = BUG_CATALOG.find((b) => b.id === bugId);
    this.callbacks.onSaveUpdate((prev) => ({
      ...prev,
      discoveredBugs: prev.discoveredBugs.includes(bugId)
        ? prev.discoveredBugs
        : [...prev.discoveredBugs, bugId],
      errorBytes: prev.errorBytes + 25,
    }));
    this.scoreBytesEarnedInRun += 25;
    if (def) {
      this.showBanner('BUG DISCOVERED', `${def.name} をデータベースに登録 (+25 BYTE)`, 'purple');
    }
  }

  private recordTrap(trapId: string): void {
    if (this.save.discoveredTraps.includes(trapId)) return;
    this.callbacks.onSaveUpdate((prev) => ({
      ...prev,
      discoveredTraps: prev.discoveredTraps.includes(trapId)
        ? prev.discoveredTraps
        : [...prev.discoveredTraps, trapId],
    }));
  }

  private checkCombos(): void {
    const activeFlags = new Set<string>([
      ...this.save.equippedMods,
      ...this.save.discoveredBugs,
      ...(this.cheats.god ? ['god'] : []),
      ...(this.cheats.noclip ? ['noclip'] : []),
      ...(this.cheats.timescale !== 1 ? ['timescale'] : []),
      ...(this.cheats.damage !== 1 ? ['damage'] : []),
    ]);

    for (const combo of COMBO_CATALOG) {
      if (this.save.discoveredCombos.includes(combo.id)) continue;
      if (combo.parts.every((p) => activeFlags.has(p))) {
        this.callbacks.onSaveUpdate((prev) => ({
          ...prev,
          discoveredCombos: prev.discoveredCombos.includes(combo.id)
            ? prev.discoveredCombos
            : [...prev.discoveredCombos, combo.id],
          errorBytes: prev.errorBytes + combo.rewardBytes,
        }));
        this.scoreBytesEarnedInRun += combo.rewardBytes;
        soundEngine.playSfx('bug');
        this.showBanner('GLITCH DISCOVERED', `${combo.name} (+${combo.rewardBytes} BYTE)`, 'purple');
      }
    }
  }

  private showBanner(title: string, subtitle: string, color: 'purple' | 'blue' | 'green' | 'red'): void {
    this.comboBanner = { title, subtitle, color };
    this.comboBannerTimer = 3.2;
  }

  private showToast(text: string, _color: string): void {
    this.notificationText = text;
    this.notificationTimer = 2.4;
  }

  private spawnBullet(
    fromPlayer: boolean,
    x: number,
    y: number,
    vx: number,
    vy: number,
    r: number,
    damage: number,
    color: string,
    piercing = false,
    autoAim = false
  ): void {
    for (const b of this.bullets) {
      if (!b.active) {
        b.active = true;
        b.fromPlayer = fromPlayer;
        b.x = x;
        b.y = y;
        b.vx = vx;
        b.vy = vy;
        b.r = r;
        b.damage = damage;
        b.color = color;
        b.piercing = piercing;
        b.autoAim = autoAim;
        b.reflected = false;
        b.life = 2.0;
        return;
      }
    }
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    const cap =
      this.save.settings.graphicsQuality === 'LOW'
        ? Math.ceil(count * 0.35)
        : this.save.settings.graphicsQuality === 'MEDIUM'
        ? Math.ceil(count * 0.65)
        : count;

    let spawned = 0;
    for (const p of this.particles) {
      if (!p.active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 190;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd;
        p.size = 2 + Math.random() * 4;
        p.color = color;
        p.life = 0.25 + Math.random() * 0.35;
        p.maxLife = p.life;
        spawned++;
        if (spawned >= cap) return;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.life -= dt;
      f.y += f.vy * dt;
      if (f.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private updateCamera(): void {
    const targetX = this.px - 960 * 0.38;
    const clampedX = Math.max(0, Math.min(this.level.width - 960, targetX));
    this.camX += (clampedX - this.camX) * 0.16;
    this.camY = 0;
  }

  private aabb(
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

  private syncHud(): void {
    this.hudSyncCounter++;
    if (this.hudSyncCounter % 3 !== 0 && !this.isDead) return;

    const progress = Math.min(100, Math.max(0, Math.round((this.px / (this.level.width - 140)) * 100)));
    this.callbacks.onHudUpdate({
      hp: this.isDead ? 0 : 1,
      maxHp: 1,
      bossName: this.boss?.active && !this.boss.defeated ? this.boss.def.bossName : null,
      bossHp: this.boss?.hp ?? 0,
      bossMaxHp: this.boss?.maxHp ?? 1,
      bossPhase: this.boss?.phase ?? 1,
      bossSealedAbility: this.boss?.sealedAbility ?? null,
      detection: Math.round(this.save.cheatDetection),
      detectionLevel: this.getDetectionLevel(this.save.cheatDetection),
      cheatLockedTimer: this.cheatLockedTimer,
      modSuppressed: this.modSuppressed,
      progressPercent: progress,
      jetpackFuel: this.jetpackFuel,
      shieldActive: this.shieldActive,
      hitboxErrorTimer: this.hitboxErrorTimer,
      momentumStored: this.momentumStored,
      rewindReady: this.hasMod('REWIND') && this.rewindBuffer.length > 20,
      checkpointPlaced: this.customCheckpoint !== null,
      activeWeapon: this.save.equippedWeapon,
      scoreBytesEarnedInRun: this.scoreBytesEarnedInRun,
      stageName: this.level.name,
      isDead: this.isDead,
      deathQuote: this.deathQuote,
      deathCause: this.deathCause,
      paused: this.paused,
      comboBanner: this.comboBanner,
      notificationText: this.notificationText,
      activeStageTimeScale: this.activeStageTimeScale,
      gravityInverted: this.gravityInverted,
    });
  }
}
