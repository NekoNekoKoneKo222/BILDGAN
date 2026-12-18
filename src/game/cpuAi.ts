import { getChessMoves, getLegalReversiMoves, getReversiFlips } from './modes/puzzleModes';
import { findAStarPath } from './modes/shared';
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
    const interval =
      difficulty === 'EASY'
        ? 0.28
        : difficulty === 'NORMAL'
        ? 0.16
        : difficulty === 'HARD'
        ? 0.1
        : 0.06;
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

    const num = Number(snapshot.gameRomId.replace('GAME_', ''));

    // 1. Common RULE disruption trigger when aligned or tactical
    const distEnemy = Math.hypot(enemy.x - me.x, enemy.y - me.y);
    const activeAction = rules.actions[me.selectedActionIndex] ?? 'TACKLE';
    if (
      me.actionCooldown <= 0 &&
      activeAction !== 'TACKLE' &&
      ((activeAction === 'SHOOT' && me.ammo > 0 && (Math.abs(enemy.y - me.y) < 16 || num === 50 || num === 37)) ||
        (activeAction === 'BOOST' && (num === 2 || num === 3 || num === 5 || num === 14 || num === 16 || num === 50)) ||
        (activeAction === 'TRAP' && distEnemy < 42) ||
        (activeAction === 'FREEZE' && distEnemy < 65 && Math.abs(enemy.y - me.y) < 18) ||
        (activeAction === 'REPEL' && (distEnemy < 28 || num === 50)))
    ) {
      m.a = true;
    }

    // 2. Genre-specific goal-oriented AI for all 50 GAME ROMs
    if (num <= 10) {
      this.computeLegacyCpu(snapshot, cpuId, m);
    } else if (num === 50) {
      this.computeRunCpu(snapshot, cpuId, difficulty, m);
    } else if (num >= 11 && num <= 18) {
      this.computeSportsCpu(snapshot, num, cpuId, m);
    } else if (num >= 19 && num <= 28) {
      this.computeWorkCpu(snapshot, cpuId, m);
    } else if (num >= 29 && num <= 36) {
      this.computePuzzleCpu(snapshot, num, cpuId, m);
    } else {
      this.computeSpecialCpu(snapshot, num, cpuId, m);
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

  private computeLegacyCpu(snapshot: GameSnapshot, cpuId: 0 | 1, m: CpuMemory): void {
    const me = snapshot.players[cpuId];
    const enemy = snapshot.players[cpuId === 0 ? 1 : 0];
    const rules = snapshot.rules;
    const distEnemy = Math.hypot(enemy.x - me.x, enemy.y - me.y);

    switch (snapshot.gameRomId) {
      case 'GAME_002': {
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
        const targets = [
          { x: 132, y: 96 },
          { x: 132, y: 20 },
          { x: 24, y: 20 },
          { x: 24, y: 96 },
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
        if (me.y < 32) m.down = true;
        else if (!me.isFishing) m.b = true;
        else if (me.biteTimer > 0) m.b = true;
        break;
      }
      case 'GAME_005': {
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
        if (me.carryingOreCount >= 2) {
          this.steerTopDown(me.x, me.y, cpuId === 0 ? 24 : 128, 16, m);
        } else {
          const best =
            snapshot.ores.find((o) => !o.mined && o.tier === 3) ?? snapshot.ores.find((o) => !o.mined);
          if (best) {
            this.steerTopDown(me.x, me.y, best.x, best.y, m);
            if (Math.hypot(me.x - best.x, me.y - best.y) < 14) m.b = true;
          }
        }
        break;
      }
      case 'GAME_009': {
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
        const step = this.findMazeNextStep(snapshot, me.x, me.y);
        if (step) this.steerTopDown(me.x, me.y, step.x, step.y, m);
        break;
      }
      default: {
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
  }

  private computeRunCpu(
    snapshot: GameSnapshot,
    cpuId: 0 | 1,
    difficulty: CpuDifficulty,
    m: CpuMemory
  ): void {
    const md = snapshot.modeData;
    const grid = snapshot.mazeGrid;
    const me = snapshot.players[cpuId];
    if (!md || !grid) return;

    // Human-controlled monster slot if P2 is CPU in PLAYER_MONSTER mode
    if (md.runMode === 'PLAYER_MONSTER' && cpuId === 1) {
      const mon = md.monsters?.[0];
      const prey = snapshot.players[0];
      if (!mon || !prey.alive) return;
      const path = findAStarPath(
        grid,
        Math.floor(mon.x / TILE_SIZE),
        Math.floor(mon.y / TILE_SIZE),
        Math.floor(prey.x / TILE_SIZE),
        Math.floor(prey.y / TILE_SIZE),
        mon.type === 'FLYER'
      );
      if (path.length > 0) {
        this.steerTopDown(mon.x, mon.y, path[0][0] * TILE_SIZE, path[0][1] * TILE_SIZE, m);
      } else {
        this.steerTopDown(mon.x, mon.y, prey.x, prey.y, m);
      }
      if (Math.hypot(mon.x - prey.x, mon.y - prey.y) < 16) m.b = true;
      return;
    }

    const monster = md.monsters?.find((mon) => mon.state !== 'DEAD');
    if (monster) {
      const mDist = Math.hypot(monster.x - me.x, monster.y - me.y);
      if (mDist < 22 && me.bCooldown <= 0) {
        m.b = true;
      }
      if (mDist < 36 && difficulty !== 'EASY') {
        if (me.ammo > 0 && snapshot.rules.actions.includes('SHOOT')) {
          m.a = true;
        }
        // Evade monster when too close unless HUNT mode
        if (md.runMode !== 'HUNT' && mDist < 26) {
          this.steerTopDown(me.x, me.y, me.x + (me.x - monster.x), me.y + (me.y - monster.y), m);
          return;
        }
      }
    }

    let targetX = snapshot.mazeExit?.x ?? 144;
    let targetY = snapshot.mazeExit?.y ?? 16;
    if (md.runMode === 'HUNT' && monster) {
      targetX = monster.x;
      targetY = monster.y;
    } else if (md.runKeyPos && !md.runKeyPos.collected) {
      targetX = md.runKeyPos.x;
      targetY = md.runKeyPos.y;
    }

    const path = findAStarPath(
      grid,
      Math.floor((me.x + 3) / TILE_SIZE),
      Math.floor((me.y + 3) / TILE_SIZE),
      Math.floor(targetX / TILE_SIZE),
      Math.floor(targetY / TILE_SIZE),
      false,
      snapshot.rules.breakBlocks
    );
    if (path.length > 0) {
      this.steerTopDown(me.x, me.y, path[0][0] * TILE_SIZE + 1, path[0][1] * TILE_SIZE + 1, m);
    } else {
      this.steerTopDown(me.x, me.y, targetX, targetY, m);
    }
  }

  private computeSportsCpu(
    snapshot: GameSnapshot,
    num: number,
    cpuId: 0 | 1,
    m: CpuMemory
  ): void {
    const me = snapshot.players[cpuId];
    switch (num) {
      case 11:
      case 14:
      case 16: {
        // SWIMMING, MARATHON, CYCLING: rhythm B + forward
        m.right = true;
        if (snapshot.tick % 4 === 0 && me.stamina > 25) m.b = true;
        break;
      }
      case 12: {
        // GOLF: aim angle toward golfHole & charge/release B
        const hole = snapshot.modeData?.golfHole ?? [138, 60];
        const ball = snapshot.balls.find((b) => b.lastTouch === cpuId) ?? snapshot.balls[0];
        const bx = ball?.x ?? me.x;
        const by = ball?.y ?? me.y;
        const want = Math.atan2(hole[1] - by, hole[0] - bx);
        let diff = want - me.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (diff > 0.14) m.down = true;
        else if (diff < -0.14) m.up = true;
        else if (Math.abs(ball?.vx ?? 0) < 2 && Math.abs(ball?.vy ?? 0) < 2) {
          m.b = !me.prevB; // Tap/release shot cleanly
        }
        break;
      }
      case 13: {
        // BOWLING: move near Y center & throw
        const targetY = cpuId === 0 ? 34 : 86;
        if (me.y < targetY - 3) m.down = true;
        else if (me.y > targetY + 3) m.up = true;
        else m.b = true;
        break;
      }
      case 15: {
        // SKATE: glide in figure-8 & perform tricks
        m.right = Math.sin(snapshot.tick * 0.08 + cpuId) >= 0;
        m.left = !m.right;
        m.down = Math.cos(snapshot.tick * 0.06) >= 0;
        m.up = !m.down;
        if (snapshot.tick % 10 === 0) m.b = true;
        break;
      }
      case 17: {
        // SKYDIVE: fly toward lowest RAMP ring
        const ring = snapshot.obstacles
          .filter((o) => o.kind === 'RAMP' && o.y > me.y)
          .sort((a, b) => a.y - b.y)[0];
        if (ring) {
          this.steerTopDown(me.x, me.y, ring.x + ring.w / 2, ring.y, m);
        } else {
          m.down = true;
        }
        break;
      }
      case 18: {
        // TUG_OF_WAR: alternate B & directional pull
        m.b = snapshot.tick % 2 === 0;
        if (cpuId === 0) m.left = true;
        else m.right = true;
        break;
      }
    }
  }

  private computeWorkCpu(snapshot: GameSnapshot, cpuId: 0 | 1, m: CpuMemory): void {
    const me = snapshot.players[cpuId];
    const items = snapshot.modeData?.items ?? [];
    const npcs = snapshot.modeData?.npcs ?? [];

    if (me.carryKind) {
      const dest =
        items.find((it) => it.kind === 'DELIVER' || it.kind === 'ZONE') ??
        items.find((it) => it.kind === 'COUNTER' || it.kind === 'DESK');
      if (dest) {
        this.steerTopDown(me.x, me.y, dest.x, dest.y, m);
        if (Math.hypot(me.x - dest.x, me.y - dest.y) < 15) m.b = true;
        return;
      }
    }

    const activePickup =
      items.find(
        (it) =>
          it.kind !== 'DELIVER' &&
          it.kind !== 'ZONE' &&
          it.kind !== 'STATION' &&
          it.kind !== 'HAZARD'
      ) ??
      (npcs.length > 0 ? { x: npcs[0].x, y: npcs[0].y } : undefined);

    if (activePickup) {
      this.steerTopDown(me.x, me.y, activePickup.x, activePickup.y, m);
      if (Math.hypot(me.x - activePickup.x, me.y - activePickup.y) < 15) m.b = true;
    }
  }

  private computePuzzleCpu(
    snapshot: GameSnapshot,
    num: number,
    cpuId: 0 | 1,
    m: CpuMemory
  ): void {
    const me = snapshot.players[cpuId];
    const ts = snapshot.modeData?.turnState;

    if (num === 29 && snapshot.modeData?.tetris) {
      const act = snapshot.modeData.tetris.active[cpuId];
      if (act) {
        const wantCol = (snapshot.tick + cpuId * 3) % 9;
        if (act.x < wantCol) m.right = true;
        else if (act.x > wantCol) m.left = true;
        m.down = snapshot.tick % 3 === 0;
        if (snapshot.tick % 12 === 0) m.b = true;
      }
      return;
    }

    if (!ts) return;
    if (ts.currentTurn !== cpuId && (num === 30 || num === 31 || num === 32 || num === 36)) {
      return;
    }

    if (num === 30 && ts.board) {
      // CHESS AI: find move (prioritizing capture)
      if (!ts.selectedCell) {
        let bestPiece: [number, number] | null = null;
        let bestVal = -1;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = ts.board[r][c];
            if (typeof p !== 'string' || !p.startsWith(cpuId === 0 ? 'W' : 'B')) continue;
            const moves = getChessMoves(ts.board, r, c, cpuId);
            for (const [mr, mc] of moves) {
              const target = ts.board[mr][mc];
              const score = typeof target === 'string' && target ? (target.endsWith('K') ? 100 : 10) : 1;
              if (score > bestVal) {
                bestVal = score;
                bestPiece = [r, c];
              }
            }
          }
        }
        if (bestPiece) {
          this.steerCursor(me.cursorX, me.cursorY, bestPiece[1], bestPiece[0], m);
          if (me.cursorX === bestPiece[1] && me.cursorY === bestPiece[0]) m.b = true;
        }
      } else {
        const [sr, sc] = ts.selectedCell;
        const moves = getChessMoves(ts.board, sr, sc, cpuId);
        let bestDest = moves[0];
        let bestScore = -99;
        for (const [mr, mc] of moves) {
          const target = ts.board[mr][mc];
          const scVal = typeof target === 'string' && target ? 20 : cpuId === 0 ? sr - mr : mr - sr;
          if (scVal > bestScore) {
            bestScore = scVal;
            bestDest = [mr, mc];
          }
        }
        if (bestDest) {
          this.steerCursor(me.cursorX, me.cursorY, bestDest[1], bestDest[0], m);
          if (me.cursorX === bestDest[1] && me.cursorY === bestDest[0]) m.b = true;
        }
      }
      return;
    }

    if (num === 31 && ts.board) {
      // REVERSI AI: prefer corners, then max flips
      const moves = getLegalReversiMoves(ts.board, cpuId);
      if (moves.length > 0) {
        let best = moves[0];
        let bestScore = -1;
        for (const [mr, mc] of moves) {
          const isCorner = (mr === 0 || mr === 7) && (mc === 0 || mc === 7);
          const score = (isCorner ? 50 : 0) + getReversiFlips(ts.board, mr, mc, cpuId).length;
          if (score > bestScore) {
            bestScore = score;
            best = [mr, mc];
          }
        }
        this.steerCursor(me.cursorX, me.cursorY, best[1], best[0], m);
        if (me.cursorX === best[1] && me.cursorY === best[0]) m.b = true;
      }
      return;
    }

    if (num === 32 && ts.cards) {
      const idx = ts.cards.findIndex((c) => !c.faceUp && c.matchedBy === null);
      if (idx >= 0) {
        const tx = idx % 4;
        const ty = Math.floor(idx / 4);
        this.steerCursor(me.cursorX, me.cursorY, tx, ty, m);
        if (me.cursorX === tx && me.cursorY === ty) m.b = true;
      }
      return;
    }

    // 33..36 cursor-driven puzzles
    if (snapshot.tick % 3 === 0) {
      const dirs = ['left', 'right', 'up', 'down'] as const;
      m[dirs[(snapshot.tick + cpuId) % 4]] = true;
    } else {
      m.b = true;
    }
  }

  private computeSpecialCpu(snapshot: GameSnapshot, num: number, cpuId: 0 | 1, m: CpuMemory): void {
    const me = snapshot.players[cpuId];
    const enemy = snapshot.players[cpuId === 0 ? 1 : 0];
    const items = snapshot.modeData?.items ?? [];

    switch (num) {
      case 37: {
        const btn = items.find((it) => it.kind === 'BTN');
        if (btn) {
          this.steerTopDown(me.x, me.y, btn.x, btn.y, m);
          if (Math.hypot(me.x - btn.x, me.y - btn.y) < 16) m.b = true;
        }
        break;
      }
      case 38: {
        const bedX = cpuId === 0 ? 28 : 124;
        this.steerTopDown(me.x, me.y, bedX, 54, m);
        if (Math.hypot(me.x - bedX, me.y - 54) < 16) m.b = true;
        break;
      }
      case 39: {
        const food = items.find((it) => it.kind === 'FOOD' || it.kind === 'DRINK');
        if (food) {
          this.steerTopDown(me.x, me.y, food.x, food.y, m);
          if (Math.hypot(me.x - food.x, me.y - food.y) < 16) m.b = true;
        }
        break;
      }
      case 40: {
        if (snapshot.modeData?.hideSeeker === cpuId && (snapshot.modeData.hidePrepTimer ?? 0) <= 0) {
          this.steerTopDown(me.x, me.y, enemy.x, enemy.y, m);
          if (Math.hypot(enemy.x - me.x, enemy.y - me.y) < 18) m.b = true;
        } else {
          this.steerTopDown(me.x, me.y, me.x + (me.x - enemy.x), me.y + (me.y - enemy.y), m);
        }
        break;
      }
      case 41: {
        const sub = snapshot.modeData?.npcs?.[0] ?? enemy;
        this.steerTopDown(me.x, me.y, sub.x, sub.y, m);
        if (Math.hypot(sub.x - me.x, sub.y - me.y) < 28) m.b = true;
        break;
      }
      case 42: {
        if (me.x < 76) m.right = true;
        else if (me.x > 84) m.left = true;
        if (Math.hypot(enemy.x - me.x, enemy.y - me.y) < 15) m.b = true;
        break;
      }
      case 43: {
        const cat = snapshot.modeData?.npcs?.[0];
        if (cat) {
          this.steerTopDown(me.x, me.y, cat.x, cat.y, m);
          if (Math.hypot(cat.x - me.x, cat.y - me.y) < 16) m.b = true;
        }
        break;
      }
      case 44: {
        const want = Math.min(me.points, Math.max(1, (snapshot.modeData?.auctionItemValue ?? 5) - 1));
        if ((me.carryData ?? 0) < want) m.up = true;
        else if ((me.carryData ?? 0) > want) m.down = true;
        else m.b = true;
        break;
      }
      case 45: {
        const terr = snapshot.modeData?.territory;
        if (terr) {
          const tc = (snapshot.tick + cpuId * 7) % terr.cols;
          const tr = (Math.floor(snapshot.tick / 12) + cpuId * 5) % terr.rows;
          this.steerTopDown(me.x, me.y, tc * TILE_SIZE, tr * TILE_SIZE, m);
          if (snapshot.tick % 9 === 0) m.b = true;
        }
        break;
      }
      case 46: {
        const haz = items.find((it) => it.kind === 'HAZARD' && Math.hypot(it.x - me.x, it.y - me.y) < 28);
        if (haz) {
          this.steerTopDown(me.x, me.y, me.x + (me.x - haz.x), me.y + (me.y - haz.y), m);
          m.b = true;
        } else if (me.y > 76) {
          m.up = true;
        }
        break;
      }
      case 47: {
        const elv = items.find((it) => it.kind === 'ELV');
        if (elv && Math.abs(elv.y - me.y) < 20) {
          this.steerTopDown(me.x, me.y, elv.x, me.y, m);
          m.up = true;
        } else {
          this.steerTopDown(me.x, me.y, cpuId === 0 ? 14 : 138, 12, m);
          m.up = true;
        }
        break;
      }
      case 48: {
        const target = me.carryKind === 'PSG' ? items.find((it) => it.kind === 'STATION') : items.find((it) => it.kind === 'PASSENGER');
        if (target && Math.abs(target.y - me.y) > 10 && snapshot.tick % 10 === 0) m.b = true;
        m.up = true;
        break;
      }
      case 49: {
        const blocks = (snapshot.modeData?.towerBlocks ?? []).filter((b) => b.ownerId === cpuId);
        const targetX = blocks.length > 0 ? blocks[blocks.length - 1].x : cpuId === 0 ? 40 : 116;
        if (me.x < targetX - 2) m.right = true;
        else if (me.x > targetX + 2) m.left = true;
        else m.b = true;
        break;
      }
    }
  }

  private steerCursor(cx: number, cy: number, tx: number, ty: number, m: CpuMemory): void {
    if (tx < cx) m.left = true;
    else if (tx > cx) m.right = true;
    else if (ty < cy) m.up = true;
    else if (ty > cy) m.down = true;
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
