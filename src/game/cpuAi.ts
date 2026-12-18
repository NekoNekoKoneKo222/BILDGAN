import { CpuDifficulty, GRID_COLS, GRID_ROWS, GameSnapshot, PlayerInput, TILE_SIZE } from './types';

interface CpuMemory {
  decisionTimer: number;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  a: boolean;
  b: boolean;
  select: boolean;
}

export class CpuController {
  private mem: Record<number, CpuMemory> = {};

  public computeInput(
    snapshot: GameSnapshot,
    cpuId: 0 | 1,
    difficulty: CpuDifficulty,
    dt: number
  ): PlayerInput {
    if (!this.mem[cpuId]) {
      this.mem[cpuId] = {
        decisionTimer: 0,
        left: false,
        right: false,
        up: false,
        down: false,
        a: false,
        b: false,
        select: false,
      };
    }

    const m = this.mem[cpuId];
    const interval = difficulty === 'EASY' ? 0.3 : difficulty === 'NORMAL' ? 0.18 : 0.11;
    m.decisionTimer -= dt;
    if (m.decisionTimer > 0) {
      return {
        seq: snapshot.tick,
        left: m.left,
        right: m.right,
        up: m.up,
        down: m.down,
        a: false,
        b: false,
        select: false,
      };
    }
    m.decisionTimer = interval;

    const me = snapshot.players[cpuId];
    const enemy = snapshot.players[cpuId === 0 ? 1 : 0];
    const rules = snapshot.rules;
    m.left = false;
    m.right = false;
    m.up = false;
    m.down = false;
    m.a = false;
    m.b = false;
    m.select = false;

    // 1. Common RULE disruption trigger when enemy is aligned or close
    const distEnemy = Math.hypot(enemy.x - me.x, enemy.y - me.y);
    const activeAction = rules.actions[me.selectedActionIndex] ?? 'TACKLE';
    if (
      me.actionCooldown <= 0 &&
      activeAction !== 'TACKLE' &&
      ((activeAction === 'SHOOT' && me.ammo > 0 && Math.abs(enemy.y - me.y) < 16) ||
        (activeAction === 'BOOST' && (snapshot.gameRomId === 'GAME_002' || snapshot.gameRomId === 'GAME_003' || snapshot.gameRomId === 'GAME_005')) ||
        (activeAction === 'TRAP' && distEnemy < 40) ||
        (activeAction === 'FREEZE' && distEnemy < 65 && Math.abs(enemy.y - me.y) < 18))
    ) {
      m.a = true;
    }

    // 2. Genre-specific goal-oriented AI!
    switch (snapshot.gameRomId) {
      case 'GAME_002': {
        // SKI: dodge nearby obstacles ahead, tuck downward
        const ahead = snapshot.obstacles.find(
          (o) => o.kind !== 'RAMP' && o.y > me.y && o.y - me.y < 38 && Math.abs(o.x - me.x) < 14
        );
        if (ahead) {
          if (ahead.x >= me.x) m.left = true;
          else m.right = true;
        } else {
          m.down = true;
        }
        break;
      }
      case 'GAME_003': {
        // RACE: steer toward current checkpoint waypoint
        const targets = [
          { x: 132, y: 96 }, // CP0 -> CP1
          { x: 132, y: 20 }, // CP1 -> CP2
          { x: 24, y: 20 },  // CP2 -> CP3
          { x: 24, y: 96 },  // CP3 -> Finish
        ];
        const tgt = targets[me.checkpoint % 4];
        const desiredAngle = Math.atan2(tgt.y - me.y, tgt.x - me.x);
        let diff = desiredAngle - me.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        m.up = true;
        if (diff > 0.2) m.right = true;
        else if (diff < -0.2) m.left = true;
        break;
      }
      case 'GAME_004': {
        // FISHING: move to pier edge, cast, catch on bite!
        if (me.y < 32) {
          m.down = true;
        } else if (!me.isFishing) {
          m.b = true;
        } else if (me.biteTimer > 0) {
          m.b = true;
        }
        break;
      }
      case 'GAME_005': {
        // FARM: sell ripe crops if carrying, else tend nearest plot
        const stallX = cpuId === 0 ? 16 : 144;
        if (me.carryingOreCount > 0 || (me.seeds === 0 && me.points >= 1)) {
          this.steerTopDown(me.x, me.y, stallX, 56, m);
          if (Math.hypot(me.x - stallX, me.y - 56) < 20) m.b = true;
        } else {
          const ripe = snapshot.farmPlots.find((p) => p.stage === 3);
          const ready = snapshot.farmPlots.find((p) => p.stage === 0 || (p.stage === 1 && me.seeds > 0));
          const tgt = ripe ?? ready;
          if (tgt) {
            this.steerTopDown(me.x, me.y, tgt.x, tgt.y, m);
            if (Math.hypot(me.x - tgt.x, me.y - tgt.y) < 16) m.b = true;
          }
        }
        break;
      }
      case 'GAME_006': {
        // TENNIS: track ball Y and swing when near
        const ball = snapshot.balls[0];
        if (ball) {
          if (ball.y < me.y - 4) m.up = true;
          else if (ball.y > me.y + 4) m.down = true;
          const homeX = cpuId === 0 ? 28 : 126;
          if (me.x < homeX - 4) m.right = true;
          else if (me.x > homeX + 4) m.left = true;
          if (Math.hypot(ball.x - me.x, ball.y - me.y) < 18) m.b = true;
        }
        break;
      }
      case 'GAME_007': {
        // CLIMB: jump toward higher platforms
        const higher = snapshot.obstacles
          .filter((o) => !o.broken && o.y < me.y + 2 && me.y - o.y < 36)
          .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
        if (higher) {
          if (higher.x + higher.w / 2 < me.x) m.left = true;
          else if (higher.x + higher.w / 2 > me.x + 8) m.right = true;
        }
        if (me.grounded) m.up = true;
        break;
      }
      case 'GAME_008': {
        // MINING: return to surface when carrying >= 2 ores, else mine nearest ore
        if (me.carryingOreCount >= 2) {
          this.steerTopDown(me.x, me.y, cpuId === 0 ? 24 : 128, 16, m);
        } else {
          let best = snapshot.ores.find((o) => !o.mined && o.tier === 3) ?? snapshot.ores.find((o) => !o.mined);
          if (best) {
            this.steerTopDown(me.x, me.y, best.x, best.y, m);
            if (Math.hypot(me.x - best.x, me.y - best.y) < 14) m.b = true;
          }
        }
        break;
      }
      case 'GAME_009': {
        // SOCCER: get behind ball relative to opponent goal and kick
        const ball = snapshot.balls[0];
        if (ball) {
          const oppGoalX = cpuId === 0 ? 152 : 8;
          const behindX = ball.x + (cpuId === 0 ? -8 : 8);
          this.steerTopDown(me.x, me.y, behindX, ball.y, m);
          if (Math.hypot(ball.x - me.x, ball.y - me.y) < 14 && (oppGoalX - me.x) * (ball.x - me.x) > 0) {
            m.b = true;
          }
        }
        break;
      }
      case 'GAME_010': {
        // MAZE: BFS shortest path toward Exit!
        const step = this.findMazeNextStep(snapshot, me.x, me.y);
        if (step) {
          this.steerTopDown(me.x, me.y, step.x, step.y, m);
        }
        break;
      }
      default: {
        // GAME_001 BATTLE
        let tx = enemy.x;
        let ty = enemy.y;
        if (rules.enableMoneyCoins && snapshot.coins.length > 0 && !rules.reverseDamageAndHeal) {
          tx = snapshot.coins[0].x;
          ty = snapshot.coins[0].y;
        }
        if (tx < me.x - 10) m.left = true;
        else if (tx > me.x + 10) m.right = true;
        if (me.grounded && ty < me.y - 12) m.up = true;
        if (rules.reverseDamageAndHeal && distEnemy < 26) m.b = true;
        else if (distEnemy < 22 && me.bCooldown <= 0) m.b = true;
        break;
      }
    }

    return {
      seq: snapshot.tick,
      left: m.left,
      right: m.right,
      up: m.up,
      down: m.down,
      a: m.a,
      b: m.b,
      select: m.select,
    };
  }

  private steerTopDown(x: number, y: number, tx: number, ty: number, m: CpuMemory): void {
    if (tx < x - 3) m.left = true;
    else if (tx > x + 3) m.right = true;
    if (ty < y - 3) m.up = true;
    else if (ty > y + 3) m.down = true;
  }

  private findMazeNextStep(snap: GameSnapshot, px: number, py: number): { x: number; y: number } | null {
    const grid = snap.mazeGrid;
    const exit = snap.mazeExit;
    if (!grid || !exit) return null;

    const sc = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((px + 4) / TILE_SIZE)));
    const sr = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((py + 4) / TILE_SIZE)));
    const ec = Math.floor(exit.x / TILE_SIZE);
    const er = Math.floor(exit.y / TILE_SIZE);

    const queue: [number, number][] = [[sr, sc]];
    const parent = new Map<string, string | null>();
    parent.set(`${sr},${sc}`, null);

    while (queue.length > 0) {
      const [r, c] = queue.shift()!;
      if (r === er && c === ec) {
        let cur = `${r},${c}`;
        let prev = parent.get(cur);
        while (prev && prev !== `${sr},${sc}`) {
          cur = prev;
          prev = parent.get(cur);
        }
        const [nr, nc] = cur.split(',').map(Number);
        return { x: nc * TILE_SIZE + 2, y: nr * TILE_SIZE + 2 };
      }
      for (const [dr, dc] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= GRID_ROWS || nc < 0 || nc >= GRID_COLS) continue;
        const key = `${nr},${nc}`;
        if (parent.has(key)) continue;
        const cell = grid[nr][nc];
        if (cell === 1 || (cell === 2 && !snap.rules.breakBlocks)) continue;
        parent.set(key, `${r},${c}`);
        queue.push([nr, nc]);
      }
    }
    return exit;
  }
}
