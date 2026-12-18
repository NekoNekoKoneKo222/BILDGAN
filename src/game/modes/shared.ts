import {
  ARENA_H,
  ARENA_W,
  BallEntity,
  BuildBlockEntity,
  FusedRules,
  GRID_COLS,
  GRID_ROWS,
  GameRomId,
  ModeExtraState,
  ParticleEntity,
  PlayerInput,
  PlayerState,
  SoundEvent,
  TILE_SIZE,
  WorldObstacle,
} from '../types';

export interface ModeEngineContext {
  tick: number;
  gameRomId: GameRomId;
  seed: number;
  roundTimeLeft: number;
  matchTimeLeft: number;
  rules: FusedRules;
  players: [PlayerState, PlayerState];
  blocks: BuildBlockEntity[];
  balls: BallEntity[];
  obstacles: WorldObstacle[];
  mazeGrid?: number[][];
  mazeExit?: { x: number; y: number };
  modeData: ModeExtraState;
  events: SoundEvent[];
  screenShake: number;
  screenFlash: number;
  roundWinner: 0 | 1 | 'DRAW' | null;
  roundEndReason: string | null;
  roundsWon: [number, number];
  staticVersion: number;

  rand(): number;
  allocId(): number;
  spawnParticles(x: number, y: number, count: number, tone: 1 | 2 | 3): void;
  collidesSolid(x: number, y: number, w: number, h: number, includeBlocks?: boolean): boolean;
  applyGenreStun(attackerId: 0 | 1, targetId: 0 | 1, duration: number, pushX?: number, pushY?: number): void;
  endRoundWithWinner(winner: 0 | 1 | 'DRAW', reason: string): void;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function rectsOverlap(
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

export function justPressedA(p: PlayerState, inp: PlayerInput): boolean {
  return inp.a && !p.prevA;
}

export function justPressedB(p: PlayerState, inp: PlayerInput): boolean {
  return inp.b && !p.prevB;
}

export function justPressedDir(p: PlayerState, inp: PlayerInput): {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
} {
  return {
    left: inp.left && !p.prevLeft,
    right: inp.right && !p.prevRight,
    up: inp.up && !p.prevUp,
    down: inp.down && !p.prevDown,
  };
}

export function movePlayerTopDown(
  ctx: ModeEngineContext,
  p: PlayerState,
  inp: PlayerInput,
  dt: number,
  baseSpeed = 62,
  useGridCollisions = false
): void {
  if (p.stunTimer > 0) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }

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
    if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
    p.facingY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    p.angle = Math.atan2(dy, dx);
  }

  const speed = baseSpeed * (p.boostTimer > 0 ? 1.55 : 1) * (p.scale > 1.2 ? 0.92 : 1);
  if (ctx.rules.iceFriction) {
    p.vx += (dx * speed - p.vx) * Math.min(1, dt * 4.5);
    p.vy += (dy * speed - p.vy) * Math.min(1, dt * 4.5);
  } else {
    p.vx = dx * speed;
    p.vy = dy * speed;
  }

  const nx = p.x + p.vx * dt;
  const ny = p.y + p.vy * dt;

  if (!useGridCollisions) {
    if (ctx.rules.horizontalLoop) {
      p.x = ((nx % ARENA_W) + ARENA_W) % ARENA_W;
    } else {
      p.x = clamp(nx, 2, ARENA_W - p.w - 2);
    }
    p.y = clamp(ny, 2, ARENA_H - p.h - 2);
    return;
  }

  // Axis-separated tile & block collision check
  if (!collidesGridCell(ctx, nx, p.y, p.w, p.h, false)) {
    p.x = clamp(nx, 1, ARENA_W - p.w - 1);
  } else {
    p.vx = 0;
  }
  if (!collidesGridCell(ctx, p.x, ny, p.w, p.h, false)) {
    p.y = clamp(ny, 1, ARENA_H - p.h - 1);
  } else {
    p.vy = 0;
  }
}

export function collidesGridCell(
  ctx: ModeEngineContext,
  x: number,
  y: number,
  w: number,
  h: number,
  isFlyer: boolean
): boolean {
  const grid = ctx.mazeGrid;
  if (!grid) return false;
  const c0 = Math.floor(x / TILE_SIZE);
  const c1 = Math.floor((x + w - 0.1) / TILE_SIZE);
  const r0 = Math.floor(y / TILE_SIZE);
  const r1 = Math.floor((y + h - 0.1) / TILE_SIZE);

  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) return true;
      const cell = grid[r][c];
      if (cell === 1) return true;
      if (cell === 2 && !isFlyer) return true;
    }
  }

  if (!isFlyer) {
    for (const blk of ctx.blocks) {
      const bx = blk.x ?? blk.col * TILE_SIZE;
      const by = blk.y ?? blk.row * TILE_SIZE;
      if (rectsOverlap(x, y, w, h, bx, by, TILE_SIZE, TILE_SIZE)) return true;
    }
  }

  return false;
}

export function findAStarPath(
  grid: number[][],
  startCol: number,
  startRow: number,
  goalCol: number,
  goalRow: number,
  isFlyer = false,
  canBreak = false
): [number, number][] {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  if (rows === 0 || cols === 0) return [];
  const sc = clamp(startCol, 0, cols - 1);
  const sr = clamp(startRow, 0, rows - 1);
  const gc = clamp(goalCol, 0, cols - 1);
  const gr = clamp(goalRow, 0, rows - 1);

  if (sc === gc && sr === gr) return [[gc, gr]];

  const open: { c: number; r: number; g: number; f: number }[] = [
    { c: sc, r: sr, g: 0, f: Math.abs(gc - sc) + Math.abs(gr - sr) },
  ];
  const gScore = new Map<string, number>();
  const parent = new Map<string, string>();
  const closed = new Set<string>();
  gScore.set(`${sr},${sc}`, 0);

  let iters = 0;
  while (open.length > 0 && iters < 500) {
    iters++;
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const key = `${cur.r},${cur.c}`;
    if (cur.c === gc && cur.r === gr) {
      const path: [number, number][] = [];
      let walk: string | undefined = key;
      while (walk && walk !== `${sr},${sc}`) {
        const [pr, pc] = walk.split(',').map(Number);
        path.unshift([pc, pr]);
        walk = parent.get(walk);
      }
      return path;
    }
    closed.add(key);

    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nKey = `${nr},${nc}`;
      if (closed.has(nKey)) continue;
      const cell = grid[nr][nc];
      if (cell === 1) continue;
      if (cell === 2 && !isFlyer && !canBreak) continue;

      const stepCost = cell === 2 && canBreak ? 3 : 1;
      const tentG = cur.g + stepCost;
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentG < prevG) {
        parent.set(nKey, key);
        gScore.set(nKey, tentG);
        const h = Math.abs(gc - nc) + Math.abs(gr - nr);
        const existing = open.find((n) => n.c === nc && n.r === nr);
        if (existing) {
          existing.g = tentG;
          existing.f = tentG + h;
        } else {
          open.push({ c: nc, r: nr, g: tentG, f: tentG + h });
        }
      }
    }
  }
  return [];
}

export function bfsDistanceCells(
  grid: number[][],
  startCol: number,
  startRow: number,
  goalCol: number,
  goalRow: number,
  allowBreakable = true
): number {
  const path = findAStarPath(grid, startCol, startRow, goalCol, goalRow, allowBreakable, false);
  return path.length > 0 ? path.length : 9999;
}

export function hasLineOfSight(
  grid: number[][],
  x0: number,
  y0: number,
  x1: number,
  y1: number
): boolean {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / 4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    const c = clamp(Math.floor(px / TILE_SIZE), 0, GRID_COLS - 1);
    const r = clamp(Math.floor(py / TILE_SIZE), 0, GRID_ROWS - 1);
    if (grid[r]?.[c] === 1) return false;
  }
  return true;
}
