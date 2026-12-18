import {
  ARENA_H,
  ARENA_W,
  GRID_COLS,
  GRID_ROWS,
  MonsterAiState,
  PlayerInput,
  RunMode,
  RunMonsterEntity,
  RunMonsterType,
  RunStageId,
  TILE_SIZE,
} from '../types';
import {
  ModeEngineContext,
  bfsDistanceCells,
  clamp,
  collidesGridCell,
  findAStarPath,
  hasLineOfSight,
  justPressedB,
  movePlayerTopDown,
  rectsOverlap,
} from './shared';

export const RUN_STAGES: RunStageId[] = [
  'LABORATORY',
  'FOREST',
  'SCHOOL',
  'WAREHOUSE',
  'BROKEN_FACTORY',
  'INFINITE_CORRIDOR',
  'CORRUPTED_WORLD',
];

export const RUN_MONSTER_TYPES: RunMonsterType[] = [
  'CHASER',
  'BREAKER',
  'FLYER',
  'GLITCH',
  'MIMIC',
];

export const RUN_MODES: RunMode[] = [
  'NORMAL',
  'MUTATION',
  'IMMORTAL',
  'HUNT',
  'ENDLESS',
  'PLAYER_MONSTER',
];

function monsterStats(type: RunMonsterType): { hp: number; speed: number; dmg: number } {
  switch (type) {
    case 'BREAKER':
      return { hp: 40, speed: 41, dmg: 1 };
    case 'FLYER':
      return { hp: 12, speed: 55, dmg: 1 };
    case 'GLITCH':
      return { hp: 15, speed: 47, dmg: 1 };
    case 'MIMIC':
      return { hp: 25, speed: 46, dmg: 1 };
    case 'CHASER':
    default:
      return { hp: 20, speed: 50, dmg: 1 };
  }
}

function buildRunMazeGrid(
  ctx: ModeEngineContext,
  stageId: RunStageId
): { grid: number[][]; exitCell: [number, number]; keyCell: [number, number] } {
  // 20 cols x 15 rows top-down labyrinth
  for (let attempt = 0; attempt < 24; attempt++) {
    const grid: number[][] = Array.from({ length: GRID_ROWS }, (_, r) =>
      Array.from({ length: GRID_COLS }, (__, c) =>
        r === 0 || r === GRID_ROWS - 1 || c === 0 || c === GRID_COLS - 1 ? 1 : 0
      )
    );

    // Stage-specific architectural DNA (purely 2D top-down!)
    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < GRID_COLS - 1; c++) {
        // Keep corner spawns clear
        if ((r <= 3 && c <= 3) || (r >= GRID_ROWS - 4 && c <= 3)) continue;
        if (r >= GRID_ROWS - 4 && c >= GRID_COLS - 4) continue;

        const roll = ctx.rand();
        if (stageId === 'LABORATORY') {
          if ((r % 3 === 0 && c % 4 !== 0 && roll < 0.72) || (c % 5 === 0 && r % 3 !== 1 && roll < 0.6)) {
            grid[r][c] = roll < 0.18 ? 2 : 1;
          }
        } else if (stageId === 'FOREST') {
          if (roll < 0.24) grid[r][c] = roll < 0.1 ? 2 : 1;
        } else if (stageId === 'SCHOOL') {
          if ((r === 4 || r === 10) && c % 4 !== 2) grid[r][c] = 1;
          else if ((c === 6 || c === 13) && r !== 2 && r !== 7 && r !== 12) grid[r][c] = roll < 0.25 ? 2 : 1;
        } else if (stageId === 'WAREHOUSE') {
          if (r % 2 === 0 && c % 3 !== 0 && roll < 0.68) grid[r][c] = roll < 0.28 ? 2 : 1;
        } else if (stageId === 'BROKEN_FACTORY') {
          if ((r + c) % 3 === 0 && roll < 0.55) grid[r][c] = roll < 0.35 ? 2 : 1;
        } else if (stageId === 'INFINITE_CORRIDOR') {
          if (c % 3 === 0 && r !== 2 && r !== 7 && r !== 12) grid[r][c] = 1;
          if (r % 4 === 0 && c % 3 === 1 && roll < 0.5) grid[r][c] = 2;
        } else {
          // CORRUPTED_WORLD
          if (roll < 0.27) grid[r][c] = roll < 0.14 ? 2 : 1;
        }
      }
    }

    // Safezones in corners for tactical breathing room
    grid[1][1] = 4;
    grid[GRID_ROWS - 2][1] = 4;

    const exitCell: [number, number] = [GRID_COLS - 2, 2];
    grid[exitCell[1]][exitCell[0]] = 3;
    grid[exitCell[1]][exitCell[0] - 1] = 0;

    const keyCell: [number, number] = [Math.floor(GRID_COLS / 2), GRID_ROWS - 3];
    grid[keyCell[1]][keyCell[0]] = 0;
    grid[keyCell[1] - 1][keyCell[0]] = 0;

    // Verify full BFS reachability from both player spawns to Key & Exit (never unsolvable!)
    const d0Key = bfsDistanceCells(grid, 1, 1, keyCell[0], keyCell[1], false);
    const d1Key = bfsDistanceCells(grid, 1, GRID_ROWS - 2, keyCell[0], keyCell[1], false);
    const d0Exit = bfsDistanceCells(grid, 1, 1, exitCell[0], exitCell[1], false);
    if (d0Key < 9999 && d1Key < 9999 && d0Exit < 9999) {
      return { grid, exitCell, keyCell };
    }
  }

  // Fallback guaranteed open corridor grid if random rolls were dense
  const safeGrid: number[][] = Array.from({ length: GRID_ROWS }, (_, r) =>
    Array.from({ length: GRID_COLS }, (__, c) =>
      r === 0 || r === GRID_ROWS - 1 || c === 0 || c === GRID_COLS - 1
        ? 1
        : r % 4 === 0 && c > 2 && c < GRID_COLS - 3 && c % 5 !== 0
        ? 2
        : 0
    )
  );
  safeGrid[1][1] = 4;
  safeGrid[GRID_ROWS - 2][1] = 4;
  safeGrid[2][GRID_COLS - 2] = 3;
  return {
    grid: safeGrid,
    exitCell: [GRID_COLS - 2, 2],
    keyCell: [10, GRID_ROWS - 3],
  };
}

export function spawnRunMonster(
  ctx: ModeEngineContext,
  type: RunMonsterType,
  x: number,
  y: number,
  isClone = false,
  isHumanControlled = false
): RunMonsterEntity {
  const st = monsterStats(type);
  const hpScale = isClone ? 0.5 : 1;
  const maxHp = Math.max(4, Math.round(st.hp * hpScale));
  return {
    id: ctx.allocId(),
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    w: 9,
    h: 9,
    hp: maxHp,
    maxHp,
    state: 'PATROL',
    targetPlayerId: null,
    lastKnownX: x,
    lastKnownY: y,
    stunTimer: 0,
    attackCooldown: 0,
    teleportCooldown: 3.5,
    teleportWindup: 0,
    teleportTargetX: x,
    teleportTargetY: y,
    mimicCooldown: 3.2,
    speedBonus: 0,
    isClone,
    isHumanControlled,
    path: [],
  };
}

export function initRunWorld(ctx: ModeEngineContext): void {
  const stageId = ctx.modeData.runStageId ?? 'LABORATORY';
  const monsterType = ctx.modeData.runMonsterType ?? 'CHASER';
  const runMode = ctx.modeData.runMode ?? 'NORMAL';
  const aiEnabled = ctx.modeData.runMonsterAiEnabled ?? true;

  const { grid, exitCell, keyCell } = buildRunMazeGrid(ctx, stageId);
  ctx.mazeGrid = grid;
  ctx.mazeExit = { x: exitCell[0] * TILE_SIZE, y: exitCell[1] * TILE_SIZE };
  ctx.staticVersion++;

  const p0 = ctx.players[0];
  const p1 = ctx.players[1];
  p0.x = 1 * TILE_SIZE;
  p0.y = 1 * TILE_SIZE;
  p0.w = 7;
  p0.h = 7;
  p0.alive = true;
  p0.escaped = false;
  p0.stamina = 100;
  p0.hp = ctx.rules.maxHp;
  p0.maxHp = ctx.rules.maxHp;

  p1.x = 1 * TILE_SIZE;
  p1.y = (GRID_ROWS - 2) * TILE_SIZE;
  p1.w = 7;
  p1.h = 7;
  p1.alive = runMode !== 'PLAYER_MONSTER';
  p1.escaped = false;
  p1.stamina = 100;
  p1.hp = ctx.rules.maxHp;
  p1.maxHp = ctx.rules.maxHp;

  const monsterSpawnX = (GRID_COLS - 3) * TILE_SIZE;
  const monsterSpawnY = Math.floor(GRID_ROWS / 2) * TILE_SIZE;

  const monster = spawnRunMonster(
    ctx,
    monsterType,
    monsterSpawnX,
    monsterSpawnY,
    false,
    runMode === 'PLAYER_MONSTER'
  );
  if (!aiEnabled && runMode !== 'PLAYER_MONSTER') {
    monster.state = 'STUN';
    monster.stunTimer = 999;
  }

  ctx.modeData = {
    ...ctx.modeData,
    runStageId: stageId,
    runMonsterType: monsterType,
    runMode,
    runMonsterAiEnabled: aiEnabled,
    runExitOpen: runMode === 'HUNT',
    runKeyPos: {
      x: keyCell[0] * TILE_SIZE,
      y: keyCell[1] * TILE_SIZE,
      collected: runMode === 'HUNT' || runMode === 'ENDLESS',
    },
    runNoisePings: [],
    runSlowMoTimer: 0,
    runKillCount: [0, 0],
    runBuffTimers: [0, 0],
    heartbeatRate: 0,
    monsters: [monster],
  };
}

export function emitRunNoise(
  ctx: ModeEngineContext,
  x: number,
  y: number,
  radius: number,
  sourceId: 0 | 1 | null
): void {
  if (ctx.gameRomId !== 'GAME_050') return;
  const pings = ctx.modeData.runNoisePings ?? [];
  if (pings.length > 10) pings.shift();
  pings.push({ x, y, radius, life: 0.45, sourceId });
  ctx.modeData.runNoisePings = pings;
}

export function damageRunMonster(
  ctx: ModeEngineContext,
  monster: RunMonsterEntity,
  amount: number,
  attackerId: 0 | 1,
  knockVx = 0,
  knockVy = 0,
  stunDuration = 0.35
): void {
  if (monster.state === 'DEAD') return;
  const runMode = ctx.modeData.runMode ?? 'NORMAL';

  if (runMode === 'IMMORTAL') {
    monster.hp = Math.max(1, monster.hp - amount);
    monster.state = 'STUN';
    monster.stunTimer = Math.max(monster.stunTimer, stunDuration + 1.8);
    monster.vx = knockVx;
    monster.vy = knockVy;
    ctx.events.push({ type: 'hit' });
    ctx.spawnParticles(monster.x + 4, monster.y + 4, 6, 3);
    return;
  }

  monster.hp = Math.max(0, monster.hp - amount);
  monster.vx = knockVx;
  monster.vy = knockVy;
  if (stunDuration > 0 && monster.hp > 0) {
    monster.state = 'STUN';
    monster.stunTimer = Math.max(monster.stunTimer, stunDuration);
  }
  ctx.events.push({ type: 'hit' });
  ctx.spawnParticles(monster.x + 4, monster.y + 4, 6, 3);

  if (monster.hp <= 0) {
    monster.state = 'DEAD';
    const killer = ctx.players[attackerId];
    killer.hp = killer.maxHp; // Full HP recovery
    killer.points += 5;
    if (!ctx.modeData.runKillCount) ctx.modeData.runKillCount = [0, 0];
    ctx.modeData.runKillCount[attackerId]++;
    if (!ctx.modeData.runBuffTimers) ctx.modeData.runBuffTimers = [0, 0];
    ctx.modeData.runBuffTimers[attackerId] = 5.0; // +25% speed for 5s
    ctx.modeData.runSlowMoTimer = 0.45; // Brief slow-mo FX on client
    ctx.events.push({ type: 'score' });
    ctx.spawnParticles(monster.x + 4, monster.y + 4, 14, 3);

    if (runMode === 'HUNT') {
      ctx.endRoundWithWinner(attackerId, 'MONSTER HUNTED');
      return;
    }

    if (runMode === 'ENDLESS' && !monster.isClone) {
      // Spawn escalated replacement monster away from players
      const sx = killer.x < ARENA_W / 2 ? (GRID_COLS - 3) * TILE_SIZE : 2 * TILE_SIZE;
      const sy = killer.y < ARENA_H / 2 ? (GRID_ROWS - 3) * TILE_SIZE : 2 * TILE_SIZE;
      const nextType = RUN_MONSTER_TYPES[(ctx.tick + killer.points) % RUN_MONSTER_TYPES.length];
      const nextM = spawnRunMonster(ctx, nextType, sx, sy, false, false);
      nextM.speedBonus = Math.min(0.28, monster.speedBonus + 0.04);
      ctx.modeData.monsters?.push(nextM);
    }
  }
}

export function tryCloneRunMonster(ctx: ModeEngineContext, sourceMonster: RunMonsterEntity): boolean {
  const monsters = ctx.modeData.monsters ?? [];
  if (sourceMonster.isClone || sourceMonster.state === 'DEAD') return false;
  const cloneCount = monsters.filter((m) => m.isClone && m.state !== 'DEAD').length;
  if (cloneCount >= 3) return false;
  const clone = spawnRunMonster(
    ctx,
    sourceMonster.type,
    clamp(sourceMonster.x + 8, 8, ARENA_W - 18),
    clamp(sourceMonster.y + 8, 8, ARENA_H - 18),
    true,
    false
  );
  monsters.push(clone);
  ctx.modeData.monsters = monsters;
  ctx.events.push({ type: 'clone' });
  return true;
}

export function stepRunMode(
  ctx: ModeEngineContext,
  inputs: [PlayerInput, PlayerInput],
  dt: number
): void {
  const runMode = ctx.modeData.runMode ?? 'NORMAL';
  const grid = ctx.mazeGrid;
  if (!grid) return;

  // Decay slow-mo FX timer & buffs
  if (ctx.modeData.runSlowMoTimer && ctx.modeData.runSlowMoTimer > 0) {
    ctx.modeData.runSlowMoTimer = Math.max(0, ctx.modeData.runSlowMoTimer - dt);
  }
  const buffs = ctx.modeData.runBuffTimers ?? [0, 0];
  for (const id of [0, 1] as const) {
    if (buffs[id] > 0) buffs[id] = Math.max(0, buffs[id] - dt);
  }

  // Decay noise pings
  const pings = ctx.modeData.runNoisePings ?? [];
  for (let i = pings.length - 1; i >= 0; i--) {
    pings[i].life -= dt;
    if (pings[i].life <= 0) pings.splice(i, 1);
  }

  // 1. Update survivor players
  for (const id of [0, 1] as const) {
    const p = ctx.players[id];
    const inp = inputs[id];
    if (runMode === 'PLAYER_MONSTER' && id === 1) {
      continue; // P2 controls monster below
    }
    if (!p.alive || p.escaped) continue;

    const speedMul = (buffs[id] > 0 ? 1.25 : 1.0) * (p.boostTimer > 0 ? 1.35 : 1.0);
    movePlayerTopDown(ctx, p, inp, dt, 58 * speedMul, true);

    // Running emits faint footsteps noise
    if (Math.hypot(p.vx, p.vy) > 45 && ctx.tick % 12 === 0) {
      emitRunNoise(ctx, p.x + 3.5, p.y + 3.5, 42, id);
    }

    // Basic weak attack (B button works even with non-attack RULE ROMs!)
    if (justPressedB(p, inp) && p.bCooldown <= 0) {
      p.bCooldown = 0.55;
      p.tackleTimer = 0.16;
      emitRunNoise(ctx, p.x + 3.5, p.y + 3.5, 56, id);
      ctx.events.push({ type: 'tackle' });
      const hitCx = p.x + 3.5 + p.facing * 9;
      const hitCy = p.y + 3.5 + p.facingY * 9;
      for (const m of ctx.modeData.monsters ?? []) {
        if (m.state === 'DEAD') continue;
        if (Math.hypot(m.x + 4 - hitCx, m.y + 4 - hitCy) < 14) {
          damageRunMonster(
            ctx,
            m,
            2,
            id,
            p.facing * 55,
            p.facingY * 55,
            0.4
          );
        }
      }
    }

    // Key pickup
    const kp = ctx.modeData.runKeyPos;
    if (kp && !kp.collected && rectsOverlap(p.x, p.y, p.w, p.h, kp.x, kp.y, 8, 8)) {
      kp.collected = true;
      ctx.modeData.runExitOpen = true;
      p.points += 3;
      ctx.events.push({ type: 'coin' });
      ctx.spawnParticles(kp.x + 4, kp.y + 4, 8, 2);
    }

    // Exit check (not available in ENDLESS)
    if (runMode !== 'ENDLESS' && ctx.modeData.runExitOpen && ctx.mazeExit) {
      if (rectsOverlap(p.x, p.y, p.w, p.h, ctx.mazeExit.x, ctx.mazeExit.y, 8, 8)) {
        p.escaped = true;
        p.points += 10;
        ctx.events.push({ type: 'escape' });
        ctx.endRoundWithWinner(id, 'ESCAPED');
        return;
      }
    }
  }

  // 2. Update Monsters (AI or PLAYER_MONSTER P2)
  const monsters = ctx.modeData.monsters ?? [];
  const aliveSurvivors = ctx.players.filter(
    (p, idx) => p.alive && !(runMode === 'PLAYER_MONSTER' && idx === 1)
  );

  let minPlayerMonsterDist = 999;

  for (const m of monsters) {
    if (m.state === 'DEAD') continue;

    m.attackCooldown = Math.max(0, m.attackCooldown - dt);
    m.teleportCooldown = Math.max(0, m.teleportCooldown - dt);
    m.mimicCooldown = Math.max(0, m.mimicCooldown - dt);
    m.speedBonus = Math.min(0.28, m.speedBonus + dt * 0.003);

    // Distance for heartbeat calculation
    for (const surv of aliveSurvivors) {
      const d = Math.hypot(surv.x - m.x, surv.y - m.y);
      if (d < minPlayerMonsterDist) minPlayerMonsterDist = d;
    }

    if (m.stunTimer > 0) {
      m.stunTimer = Math.max(0, m.stunTimer - dt);
      m.state = m.stunTimer > 0 ? 'STUN' : 'SEARCH';
      m.x = clamp(m.x + m.vx * dt, 2, ARENA_W - m.w - 2);
      m.y = clamp(m.y + m.vy * dt, 2, ARENA_H - m.h - 2);
      m.vx *= 0.85;
      m.vy *= 0.85;
      continue;
    }

    const stats = monsterStats(m.type);
    const isMutated = runMode === 'MUTATION';
    const baseSpd = stats.speed * (1 + m.speedBonus + (isMutated ? 0.08 : 0));

    // PLAYER_MONSTER manual control by P2
    if (m.isHumanControlled && runMode === 'PLAYER_MONSTER') {
      const inp = inputs[1];
      let dx = 0;
      let dy = 0;
      if (inp.left) dx -= 1;
      if (inp.right) dx += 1;
      if (inp.up) dy -= 1;
      if (inp.down) dy += 1;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        dx /= len;
        dy /= len;
      }
      const rushBoost = inp.b && m.attackCooldown <= 0 ? 1.55 : 1.0;
      if (inp.b && m.attackCooldown <= 0) m.attackCooldown = 1.2;
      moveMonsterWithPhysics(ctx, m, dx * baseSpd * rushBoost, dy * baseSpd * rushBoost, dt);
      m.state = Math.hypot(dx, dy) > 0 ? 'CHASE' : 'PATROL';
    } else if (ctx.modeData.runMonsterAiEnabled !== false) {
      // Autonomous 8-State AI
      stepMonsterAi(ctx, m, baseSpd, aliveSurvivors, pings, dt);
    }

    // Contact attack on survivors (respecting invuln & safezones cell=4)
    for (const surv of aliveSurvivors) {
      const sc = clamp(Math.floor((surv.x + 3) / TILE_SIZE), 0, GRID_COLS - 1);
      const sr = clamp(Math.floor((surv.y + 3) / TILE_SIZE), 0, GRID_ROWS - 1);
      const inSafe = grid[sr]?.[sc] === 4;
      if (inSafe) continue;

      if (
        surv.invulnTimer <= 0 &&
        m.attackCooldown <= 0 &&
        rectsOverlap(m.x, m.y, m.w, m.h, surv.x, surv.y, surv.w, surv.h)
      ) {
        m.state = 'ATTACK';
        m.attackCooldown = 1.1;
        surv.hp = Math.max(0, surv.hp - stats.dmg);
        surv.invulnTimer = 1.1;
        surv.hitFlashTimer = 0.25;
        ctx.screenShake = Math.max(ctx.screenShake, 2.5);
        ctx.screenFlash = 0.16;
        ctx.events.push({ type: 'hit' });
        ctx.spawnParticles(surv.x + 3, surv.y + 3, 7, 3);

        if (surv.hp <= 0) {
          surv.alive = false;
          surv.points = Math.max(0, surv.points - 2);
        }
      }
    }
  }

  // Heartbeat tension indicator + audio pulse
  const hb = minPlayerMonsterDist < 68 ? clamp(1 - minPlayerMonsterDist / 68, 0, 1) : 0;
  ctx.modeData.heartbeatRate = Number(hb.toFixed(2));
  const hbInterval = hb > 0.65 ? 14 : hb > 0.3 ? 24 : 0;
  if (hbInterval > 0 && ctx.tick % hbInterval === 0) {
    ctx.events.push({ type: 'heartbeat' });
  }

  // Check if all survivors died -> MONSTER WINS
  const remainingSurvivors = ctx.players.filter(
    (p, idx) => p.alive && !(runMode === 'PLAYER_MONSTER' && idx === 1)
  );
  if (remainingSurvivors.length === 0) {
    if (runMode === 'PLAYER_MONSTER') {
      ctx.endRoundWithWinner(1, 'MONSTER WINS');
    } else {
      ctx.endRoundWithWinner('DRAW', 'MONSTER WINS');
    }
    return;
  }

  // Endless survival scoring
  if (runMode === 'ENDLESS' && ctx.tick % 30 === 0) {
    for (const surv of remainingSurvivors) {
      surv.points += 1;
    }
  }

  // Time-up resolution: among survivors, shortest A* distance to exit wins!
  if (ctx.roundTimeLeft <= 0) {
    if (runMode === 'ENDLESS') {
      const p0 = ctx.players[0];
      const p1 = ctx.players[1];
      const w =
        p0.alive && !p1.alive
          ? 0
          : p1.alive && !p0.alive
          ? 1
          : p0.points > p1.points
          ? 0
          : p1.points > p0.points
          ? 1
          : 'DRAW';
      ctx.endRoundWithWinner(w, 'ENDLESS TIME UP');
      return;
    }

    if (runMode === 'PLAYER_MONSTER') {
      // If P1 survived until time up, evaluate exit proximity or P2 defense
      const exit = ctx.mazeExit ?? { x: (GRID_COLS - 2) * TILE_SIZE, y: 2 * TILE_SIZE };
      const dist = Math.hypot(ctx.players[0].x - exit.x, ctx.players[0].y - exit.y);
      ctx.endRoundWithWinner(dist < 40 ? 0 : 1, dist < 40 ? 'NEAR ESCAPE' : 'MONSTER WINS');
      return;
    }

    if (remainingSurvivors.length === 1) {
      ctx.endRoundWithWinner(remainingSurvivors[0].id, 'SOLE SURVIVOR');
      return;
    }

    const exit = ctx.mazeExit ?? { x: (GRID_COLS - 2) * TILE_SIZE, y: 2 * TILE_SIZE };
    const ec = Math.floor(exit.x / TILE_SIZE);
    const er = Math.floor(exit.y / TILE_SIZE);
    const d0 = bfsDistanceCells(
      grid,
      Math.floor(ctx.players[0].x / TILE_SIZE),
      Math.floor(ctx.players[0].y / TILE_SIZE),
      ec,
      er,
      false
    );
    const d1 = bfsDistanceCells(
      grid,
      Math.floor(ctx.players[1].x / TILE_SIZE),
      Math.floor(ctx.players[1].y / TILE_SIZE),
      ec,
      er,
      false
    );
    const w = d0 < d1 ? 0 : d1 < d0 ? 1 : 'DRAW';
    ctx.endRoundWithWinner(w, 'CLOSER TO EXIT');
  }
}

function stepMonsterAi(
  ctx: ModeEngineContext,
  m: RunMonsterEntity,
  baseSpd: number,
  survivors: typeof ctx.players[number][],
  pings: { x: number; y: number; radius: number; sourceId: 0 | 1 | null }[],
  dt: number
): void {
  const grid = ctx.mazeGrid!;
  const prevState: MonsterAiState = m.state;

  // GLITCH windup execution
  if (m.type === 'GLITCH' && m.teleportWindup > 0) {
    m.teleportWindup -= dt;
    if (m.teleportWindup <= 0) {
      // Safe margin check so GLITCH never teleports directly onto a survivor
      const tooClose = survivors.some(
        (s) => Math.hypot(s.x - m.teleportTargetX, s.y - m.teleportTargetY) < 22
      );
      if (!tooClose && !collidesGridCell(ctx, m.teleportTargetX, m.teleportTargetY, m.w, m.h, false)) {
        m.x = m.teleportTargetX;
        m.y = m.teleportTargetY;
        ctx.spawnParticles(m.x + 4, m.y + 4, 8, 3);
        ctx.events.push({ type: 'portal' });
      }
      m.teleportCooldown = 5.5;
    }
    return;
  }

  // 1. Perception: LOS to survivors or clones
  let spottedTarget: { x: number; y: number; id: 0 | 1 | null; dist: number } | null = null;
  for (const s of survivors) {
    const d = Math.hypot(s.x - m.x, s.y - m.y);
    const sightRange = ctx.rules.darkFog ? 56 : 82;
    if (d <= sightRange && hasLineOfSight(grid, m.x + 4, m.y + 4, s.x + 3.5, s.y + 3.5)) {
      if (!spottedTarget || d < spottedTarget.dist) {
        spottedTarget = { x: s.x, y: s.y, id: s.id, dist: d };
      }
    }
  }

  if (spottedTarget) {
    m.state = 'CHASE';
    m.targetPlayerId = spottedTarget.id;
    m.lastKnownX = spottedTarget.x;
    m.lastKnownY = spottedTarget.y;
    if (prevState !== 'CHASE' && prevState !== 'ATTACK') {
      ctx.events.push({ type: 'monster_spot' });
    }
  } else {
    // Sound investigation
    const heard = pings.find(
      (ping) => Math.hypot(ping.x - m.x, ping.y - m.y) <= ping.radius + 28
    );
    if (heard) {
      m.state = 'INVESTIGATE';
      m.lastKnownX = heard.x;
      m.lastKnownY = heard.y;
    } else if (m.state === 'CHASE' || m.state === 'ATTACK') {
      m.state = 'SEARCH';
    }
  }

  // Special GLITCH teleport trigger while chasing
  if (
    m.type === 'GLITCH' &&
    m.state === 'CHASE' &&
    m.teleportCooldown <= 0 &&
    Math.hypot(m.lastKnownX - m.x, m.lastKnownY - m.y) > 40
  ) {
    // Pick candidate cell near target with >= 24px buffer
    const angle = ctx.rand() * Math.PI * 2;
    const tx = clamp(m.lastKnownX + Math.cos(angle) * 28, 10, ARENA_W - 18);
    const ty = clamp(m.lastKnownY + Math.sin(angle) * 28, 10, ARENA_H - 18);
    if (!collidesGridCell(ctx, tx, ty, m.w, m.h, false)) {
      m.teleportTargetX = tx;
      m.teleportTargetY = ty;
      m.teleportWindup = 0.55;
      return;
    }
  }

  // Special MIMIC slower copy of active RULE ROM hazard
  if (
    m.type === 'MIMIC' &&
    m.state === 'CHASE' &&
    m.mimicCooldown <= 0 &&
    ctx.rules.actions.some((a) => a === 'SHOOT' || a === 'FREEZE')
  ) {
    m.mimicCooldown = 3.6;
    const ang = Math.atan2(m.lastKnownY - m.y, m.lastKnownX - m.x);
    ctx.spawnParticles(m.x + 4, m.y + 4, 4, 2);
    // Slow monster projectile represented via nudge toward target
    m.vx = Math.cos(ang) * baseSpd * 1.4;
    m.vy = Math.sin(ang) * baseSpd * 1.4;
  }

  // 2. Navigation target
  if (m.state === 'PATROL' || m.state === 'LOST') {
    if (Math.hypot(m.lastKnownX - m.x, m.lastKnownY - m.y) < 12 || ctx.tick % 90 === 0) {
      for (let i = 0; i < 8; i++) {
        const pc = 1 + Math.floor(ctx.rand() * (GRID_COLS - 2));
        const pr = 1 + Math.floor(ctx.rand() * (GRID_ROWS - 2));
        if (grid[pr][pc] === 0) {
          m.lastKnownX = pc * TILE_SIZE;
          m.lastKnownY = pr * TILE_SIZE;
          break;
        }
      }
    }
  } else if (m.state === 'SEARCH' && Math.hypot(m.lastKnownX - m.x, m.lastKnownY - m.y) < 10) {
    m.state = 'LOST';
  }

  // 3. Throttled A* path calculation (every ~12 ticks max per monster for crisp 60FPS)
  if (!m.path || m.path.length === 0 || ctx.tick % 12 === m.id % 12) {
    const sc = clamp(Math.floor((m.x + 4) / TILE_SIZE), 0, GRID_COLS - 1);
    const sr = clamp(Math.floor((m.y + 4) / TILE_SIZE), 0, GRID_ROWS - 1);
    const gc = clamp(Math.floor((m.lastKnownX + 4) / TILE_SIZE), 0, GRID_COLS - 1);
    const gr = clamp(Math.floor((m.lastKnownY + 4) / TILE_SIZE), 0, GRID_ROWS - 1);
    m.path = findAStarPath(
      grid,
      sc,
      sr,
      gc,
      gr,
      m.type === 'FLYER',
      m.type === 'BREAKER'
    );
  }

  let destX = m.lastKnownX;
  let destY = m.lastKnownY;
  if (m.path && m.path.length > 0) {
    const [nc, nr] = m.path[0];
    destX = nc * TILE_SIZE + 0.5;
    destY = nr * TILE_SIZE + 0.5;
    if (Math.hypot(destX - m.x, destY - m.y) < 4) {
      m.path.shift();
    }
  }

  const dx = destX - m.x;
  const dy = destY - m.y;
  const len = Math.hypot(dx, dy) || 1;
  const spdMul = m.state === 'CHASE' ? 1.05 : m.state === 'INVESTIGATE' ? 0.85 : 0.68;
  moveMonsterWithPhysics(ctx, m, (dx / len) * baseSpd * spdMul, (dy / len) * baseSpd * spdMul, dt);
}

function moveMonsterWithPhysics(
  ctx: ModeEngineContext,
  m: RunMonsterEntity,
  vx: number,
  vy: number,
  dt: number
): void {
  const isFlyer = m.type === 'FLYER';
  const grid = ctx.mazeGrid!;
  const nx = m.x + vx * dt;
  const ny = m.y + vy * dt;

  // BREAKER breaks breakable walls (cell === 2) and BUILD blocks in its way
  if (m.type === 'BREAKER') {
    const tc = clamp(Math.floor((nx + m.w / 2) / TILE_SIZE), 1, GRID_COLS - 2);
    const tr = clamp(Math.floor((ny + m.h / 2) / TILE_SIZE), 1, GRID_ROWS - 2);
    if (grid[tr][tc] === 2) {
      grid[tr][tc] = 0;
      ctx.events.push({ type: 'break' });
      ctx.spawnParticles(tc * TILE_SIZE + 4, tr * TILE_SIZE + 4, 5, 2);
    }
    for (let i = ctx.blocks.length - 1; i >= 0; i--) {
      const b = ctx.blocks[i];
      const bx = b.x ?? b.col * TILE_SIZE;
      const by = b.y ?? b.row * TILE_SIZE;
      if (rectsOverlap(nx, ny, m.w, m.h, bx, by, TILE_SIZE, TILE_SIZE)) {
        ctx.blocks.splice(i, 1);
        ctx.events.push({ type: 'break' });
      }
    }
  }

  if (!collidesGridCell(ctx, nx, m.y, m.w, m.h, isFlyer)) {
    m.x = clamp(nx, 2, ARENA_W - m.w - 2);
  }
  if (!collidesGridCell(ctx, m.x, ny, m.w, m.h, isFlyer)) {
    m.y = clamp(ny, 2, ARENA_H - m.h - 2);
  }
}
