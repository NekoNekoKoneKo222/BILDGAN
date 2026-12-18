import { PlayerInput, TurnBasedState } from '../types';
import {
  ModeEngineContext,
  clamp,
  justPressedA,
  justPressedB,
  justPressedDir,
} from './shared';

const TETROMINOS: number[][][] = [
  [[1, 1, 1, 1]], // I
  [[1, 1], [1, 1]], // O
  [[0, 1, 0], [1, 1, 1]], // T
  [[1, 0, 0], [1, 1, 1]], // L
  [[0, 1, 1], [1, 1, 0]], // S
];

function rotateMatrix(mat: number[][]): number[][] {
  const rows = mat.length;
  const cols = mat[0].length;
  return Array.from({ length: cols }, (_, c) =>
    Array.from({ length: rows }, (__, r) => mat[rows - 1 - r][c])
  );
}

function getTetrominoShape(kind: number, rot: number): number[][] {
  let m = TETROMINOS[kind % TETROMINOS.length];
  for (let i = 0; i < (rot % 4); i++) {
    m = rotateMatrix(m);
  }
  return m;
}

function fitsTetris(grid: number[][], kind: number, x: number, y: number, rot: number): boolean {
  const shape = getTetrominoShape(kind, rot);
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[0].length; c++) {
      if (!shape[r][c]) continue;
      const gx = x + c;
      const gy = y + r;
      if (gx < 0 || gx >= 8 || gy >= 14) return false;
      if (gy >= 0 && grid[gy][gx] !== 0) return false;
    }
  }
  return true;
}

// 6x6 Mini Chess helpers
function isP0Piece(ch: string): boolean {
  return ch !== '.' && ch === ch.toUpperCase();
}
function isP1Piece(ch: string): boolean {
  return ch !== '.' && ch === ch.toLowerCase();
}

export function getChessMoves(board: (string | number)[][], r: number, c: number, player: 0 | 1): [number, number][] {
  const piece = String(board[r]?.[c] ?? '.');
  if (piece === '.' || (player === 0 ? !isP0Piece(piece) : !isP1Piece(piece))) return [];
  const lower = piece.toLowerCase();
  const isMine = (ch: string) => (player === 0 ? isP0Piece(ch) : isP1Piece(ch));
  const moves: [number, number][] = [];

  const slide = (dirs: [number, number][], maxSteps = 6) => {
    for (const [dr, dc] of dirs) {
      for (let s = 1; s <= maxSteps; s++) {
        const nr = r + dr * s;
        const nc = c + dc * s;
        if (nr < 0 || nr >= 6 || nc < 0 || nc >= 6) break;
        const cell = String(board[nr][nc]);
        if (isMine(cell)) break;
        moves.push([nr, nc]);
        if (cell !== '.') break;
      }
    }
  };

  if (lower === 'p') {
    const dir = player === 0 ? -1 : 1;
    if (r + dir >= 0 && r + dir < 6) {
      if (String(board[r + dir][c]) === '.') moves.push([r + dir, c]);
      for (const dc of [-1, 1]) {
        const nc = c + dc;
        if (nc >= 0 && nc < 6) {
          const target = String(board[r + dir][nc]);
          if (target !== '.' && !isMine(target)) moves.push([r + dir, nc]);
        }
      }
    }
  } else if (lower === 'r') {
    slide([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  } else if (lower === 'b') {
    slide([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
  } else if (lower === 'q') {
    slide([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]);
  } else if (lower === 'k') {
    slide([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], 1);
  } else if (lower === 'n') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 6 && nc >= 0 && nc < 6 && !isMine(String(board[nr][nc]))) {
        moves.push([nr, nc]);
      }
    }
  }
  return moves;
}

// 6x6 Reversi helpers
export function getReversiFlips(board: (string | number)[][], r: number, c: number, player: 0 | 1): [number, number][] {
  if (Number(board[r]?.[c]) !== -1) return [];
  const opp = player === 0 ? 1 : 0;
  const allFlips: [number, number][] = [];
  for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
    const line: [number, number][] = [];
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 6 && nc >= 0 && nc < 6 && Number(board[nr][nc]) === opp) {
      line.push([nr, nc]);
      nr += dr;
      nc += dc;
    }
    if (line.length > 0 && nr >= 0 && nr < 6 && nc >= 0 && nc < 6 && Number(board[nr][nc]) === player) {
      allFlips.push(...line);
    }
  }
  return allFlips;
}

export function getLegalReversiMoves(board: (string | number)[][], player: 0 | 1): [number, number][] {
  const res: [number, number][] = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      if (getReversiFlips(board, r, c, player).length > 0) res.push([r, c]);
    }
  }
  return res;
}

// Circuit connection check (4x4 pipes encoded as bitmask 1=N, 2=E, 4=S, 8=W)
function rotatePipeMask(mask: number): number {
  let out = 0;
  if (mask & 1) out |= 2;
  if (mask & 2) out |= 4;
  if (mask & 4) out |= 8;
  if (mask & 8) out |= 1;
  return out;
}

function isCircuitConnected(grid: number[][]): boolean {
  const visited = new Set<string>(['0,0']);
  const queue: [number, number][] = [[0, 0]];
  const dirs: [number, number, number, number][] = [
    [-1, 0, 1, 4],
    [0, 1, 2, 8],
    [1, 0, 4, 1],
    [0, -1, 8, 2],
  ];
  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    if (r === 3 && c === 3) return true;
    const m = grid[r][c];
    for (const [dr, dc, outBit, inBit] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= 4 || nc < 0 || nc >= 4) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      if ((m & outBit) && (grid[nr][nc] & inBit)) {
        visited.add(key);
        queue.push([nr, nc]);
      }
    }
  }
  return false;
}

function makeCircuitBoard(ctx: ModeEngineContext): number[][] {
  // Always build a guaranteed-solvable path and scramble rotations!
  const solution = [
    [6, 10, 12, 5],
    [5, 3, 9, 5],
    [5, 10, 6, 9],
    [3, 10, 9, 11],
  ];
  return solution.map((row, r) =>
    row.map((mask, c) => {
      let cur = mask;
      const rots = r === 0 && c === 0 ? 0 : 1 + Math.floor(ctx.rand() * 3);
      for (let i = 0; i < rots; i++) cur = rotatePipeMask(cur);
      return cur;
    })
  );
}

function makeSlidePuzzle(ctx: ModeEngineContext): number[][] {
  // Start from solved 3x3 and apply 24 valid random moves so 100% solvable!
  const flat = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  let blank = 8;
  for (let i = 0; i < 24; i++) {
    const r = Math.floor(blank / 3);
    const c = blank % 3;
    const opts: number[] = [];
    if (r > 0) opts.push((r - 1) * 3 + c);
    if (r < 2) opts.push((r + 1) * 3 + c);
    if (c > 0) opts.push(r * 3 + (c - 1));
    if (c < 2) opts.push(r * 3 + (c + 1));
    const pick = opts[Math.floor(ctx.rand() * opts.length)];
    flat[blank] = flat[pick];
    flat[pick] = 0;
    blank = pick;
  }
  return [flat.slice(0, 3), flat.slice(3, 6), flat.slice(6, 9)];
}

export function initPuzzleWorld(ctx: ModeEngineContext): void {
  const p0 = ctx.players[0];
  const p1 = ctx.players[1];
  p0.points = 0;
  p1.points = 0;
  p0.cursorX = 0; p0.cursorY = 0;
  p1.cursorX = 0; p1.cursorY = 0;
  ctx.modeData.turnState = undefined;
  ctx.modeData.tetris = undefined;

  switch (ctx.gameRomId) {
    case 'GAME_029': {
      // BLOCK: 8x14 boards
      const empty = () => Array.from({ length: 14 }, () => Array.from({ length: 8 }, () => 0));
      ctx.modeData.tetris = {
        grids: [empty(), empty()],
        active: [
          { kind: Math.floor(ctx.rand() * TETROMINOS.length), x: 3, y: 0, rot: 0 },
          { kind: Math.floor(ctx.rand() * TETROMINOS.length), x: 3, y: 0, rot: 0 },
        ],
        dropTimers: [0.45, 0.45],
        lines: [0, 0],
      };
      break;
    }
    case 'GAME_030': {
      // CHESS: 6x6
      const board: string[][] = [
        ['r', 'n', 'q', 'k', 'b', 'r'],
        ['p', 'p', 'p', 'p', 'p', 'p'],
        ['.', '.', '.', '.', '.', '.'],
        ['.', '.', '.', '.', '.', '.'],
        ['P', 'P', 'P', 'P', 'P', 'P'],
        ['R', 'N', 'Q', 'K', 'B', 'R'],
      ];
      p0.cursorX = 3; p0.cursorY = 4;
      p1.cursorX = 3; p1.cursorY = 1;
      ctx.modeData.turnState = {
        currentTurn: 0,
        turnTimer: 12,
        selectedCell: null,
        board,
      };
      break;
    }
    case 'GAME_031': {
      // REVERSI: 6x6
      const board: number[][] = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => -1));
      board[2][2] = 1; board[2][3] = 0;
      board[3][2] = 0; board[3][3] = 1;
      p0.cursorX = 2; p0.cursorY = 1;
      p1.cursorX = 3; p1.cursorY = 1;
      p0.points = 2; p1.points = 2;
      ctx.modeData.turnState = {
        currentTurn: 0,
        turnTimer: 10,
        board,
      };
      break;
    }
    case 'GAME_032': {
      // MEMORY: 4x4 (8 pairs)
      const vals = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8];
      for (let i = vals.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rand() * (i + 1));
        [vals[i], vals[j]] = [vals[j], vals[i]];
      }
      ctx.modeData.turnState = {
        currentTurn: 0,
        turnTimer: 10,
        cards: vals.map((v) => ({ value: v, faceUp: false, matchedBy: null })),
        flippedIndices: [],
        revealTimer: 0,
      };
      break;
    }
    case 'GAME_033': {
      // NUMBER: 4x4 2048 boards in tetris.grids
      const mk = () => {
        const g = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => 0));
        g[0][0] = 2; g[1][2] = 2;
        return g;
      };
      ctx.modeData.tetris = {
        grids: [mk(), mk()],
        active: [null, null],
        dropTimers: [0, 0],
        lines: [0, 0],
      };
      break;
    }
    case 'GAME_034': {
      // PUZZLE: 3x3 slide puzzle per player
      ctx.modeData.tetris = {
        grids: [makeSlidePuzzle(ctx), makeSlidePuzzle(ctx)],
        active: [null, null],
        dropTimers: [0, 0],
        lines: [0, 0],
      };
      break;
    }
    case 'GAME_035': {
      // CIRCUIT: 4x4 pipe grid per player
      const b0 = makeCircuitBoard(ctx);
      const b1 = b0.map((r) => [...r]);
      ctx.modeData.tetris = {
        grids: [b0, b1],
        active: [null, null],
        dropTimers: [0, 0],
        lines: [0, 0],
      };
      break;
    }
    case 'GAME_036': {
      // PASSWORD: 3-digit secret code (0..5)
      const digits = [
        Math.floor(ctx.rand() * 6),
        Math.floor(ctx.rand() * 6),
        Math.floor(ctx.rand() * 6),
      ];
      p0.cursorX = 0; p0.carryData = 0; // holds packed digits in carryData (e.g. d0*100 + d1*10 + d2)
      p1.cursorX = 0; p1.carryData = 0;
      ctx.modeData.turnState = {
        currentTurn: 0,
        turnTimer: 80,
        secretCode: digits.join(''),
        guessHistory: [],
        coolDowns: [0, 0],
      };
      break;
    }
  }
}

export function stepPuzzleModes(
  ctx: ModeEngineContext,
  inputs: [PlayerInput, PlayerInput],
  dt: number
): void {
  const p0 = ctx.players[0];
  const p1 = ctx.players[1];

  switch (ctx.gameRomId) {
    case 'GAME_029': {
      // BLOCK (Tetromino)
      const tet = ctx.modeData.tetris;
      if (!tet) break;
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const grid = tet.grids[id];
        let piece = tet.active[id];
        if (!piece) continue;

        const dir = justPressedDir(p, inp);
        if (dir.left && fitsTetris(grid, piece.kind, piece.x - 1, piece.y, piece.rot)) {
          piece.x--;
          ctx.events.push({ type: 'select' });
        }
        if (dir.right && fitsTetris(grid, piece.kind, piece.x + 1, piece.y, piece.rot)) {
          piece.x++;
          ctx.events.push({ type: 'select' });
        }
        if (justPressedB(p, inp) && fitsTetris(grid, piece.kind, piece.x, piece.y, (piece.rot + 1) % 4)) {
          piece.rot = (piece.rot + 1) % 4;
          ctx.events.push({ type: 'turn_move' });
        }

        // RULE action in BLOCK: Bomb / Break clears bottom row on rival or self!
        if (justPressedA(p, inp) && p.actionCooldown <= 0 && ctx.rules.actions[0] !== 'TACKLE') {
          p.actionCooldown = 4.0;
          if (ctx.rules.breakBlocks) {
            grid.shift();
            grid.unshift(Array.from({ length: 8 }, () => 0));
            ctx.events.push({ type: 'break' });
          } else {
            const other = tet.grids[id === 0 ? 1 : 0];
            other.shift();
            const gRow = Array.from({ length: 8 }, (_, c) => (c === (ctx.tick % 8) ? 0 : 1));
            other.push(gRow);
            ctx.events.push({ type: 'hit' });
          }
        }

        tet.dropTimers[id] -= dt * (inp.down ? 6 : 1);
        if (tet.dropTimers[id] <= 0) {
          tet.dropTimers[id] = 0.45;
          if (fitsTetris(grid, piece.kind, piece.x, piece.y + 1, piece.rot)) {
            piece.y++;
          } else {
            // Lock piece
            const shape = getTetrominoShape(piece.kind, piece.rot);
            for (let r = 0; r < shape.length; r++) {
              for (let c = 0; c < shape[0].length; c++) {
                if (shape[r][c] && piece.y + r >= 0 && piece.y + r < 14) {
                  grid[piece.y + r][piece.x + c] = 1;
                }
              }
            }
            // Clear completed lines
            let cleared = 0;
            for (let r = 13; r >= 0; r--) {
              if (grid[r].every((cell) => cell !== 0)) {
                grid.splice(r, 1);
                grid.unshift(Array.from({ length: 8 }, () => 0));
                cleared++;
                r++;
              }
            }
            if (cleared > 0) {
              tet.lines[id] += cleared;
              p.points += cleared * 3 * ctx.rules.valueMultiplier;
              ctx.events.push({ type: 'score' });
            }

            // Spawn next piece
            const nextP = { kind: Math.floor(ctx.rand() * TETROMINOS.length), x: 3, y: 0, rot: 0 };
            if (!fitsTetris(grid, nextP.kind, nextP.x, nextP.y, nextP.rot)) {
              ctx.endRoundWithWinner(id === 0 ? 1 : 0, 'TOP OUT');
              return;
            }
            tet.active[id] = nextP;
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'BLOCK SCORE');
      }
      return;
    }

    case 'GAME_030': {
      // CHESS (6x6 Turn-Based)
      const ts = ctx.modeData.turnState as TurnBasedState;
      const board = ts.board as string[][];
      if (!ts || !board) break;
      ts.turnTimer -= dt;

      const cur = ts.currentTurn;
      const p = ctx.players[cur];
      const inp = inputs[cur];
      const dir = justPressedDir(p, inp);
      if (dir.left) { p.cursorX = clamp(p.cursorX - 1, 0, 5); ctx.events.push({ type: 'select' }); }
      if (dir.right) { p.cursorX = clamp(p.cursorX + 1, 0, 5); ctx.events.push({ type: 'select' }); }
      if (dir.up) { p.cursorY = clamp(p.cursorY - 1, 0, 5); ctx.events.push({ type: 'select' }); }
      if (dir.down) { p.cursorY = clamp(p.cursorY + 1, 0, 5); ctx.events.push({ type: 'select' }); }

      // Turn-based RULE conversion special (once per 2 turns / cooldown)
      if (justPressedA(p, inp) && p.actionCooldown <= 0 && ctx.rules.actions[0] !== 'TACKLE') {
        p.actionCooldown = 6.0;
        const target = board[p.cursorY][p.cursorX];
        const enemyPawn = cur === 0 ? 'p' : 'P';
        if (target === enemyPawn) {
          board[p.cursorY][p.cursorX] = '.';
          p.points += 1 * ctx.rules.valueMultiplier;
          ctx.events.push({ type: 'shoot' });
        }
      }

      const executeChessMove = (sr: number, sc: number, tr: number, tc: number) => {
        const piece = board[sr][sc];
        const captured = board[tr][tc];
        board[tr][tc] = piece;
        board[sr][sc] = '.';
        // Pawn promotion to Queen!
        if (piece === 'P' && tr === 0) board[tr][tc] = 'Q';
        if (piece === 'p' && tr === 5) board[tr][tc] = 'q';

        ctx.events.push({ type: 'turn_move' });
        if (captured !== '.') {
          p.points += (captured.toLowerCase() === 'q' ? 4 : 2) * ctx.rules.valueMultiplier;
          ctx.events.push({ type: 'hit' });
          if (captured.toLowerCase() === 'k') {
            ctx.endRoundWithWinner(cur, 'KING CAPTURED');
            return true;
          }
        }
        ts.selectedCell = null;
        ts.currentTurn = cur === 0 ? 1 : 0;
        ts.turnTimer = 12;
        return false;
      };

      if (justPressedB(p, inp)) {
        const r = p.cursorY;
        const c = p.cursorX;
        const cell = board[r][c];
        const isMine = cur === 0 ? isP0Piece(cell) : isP1Piece(cell);
        if (ts.selectedCell) {
          const [sr, sc] = ts.selectedCell;
          const legal = getChessMoves(board, sr, sc, cur);
          if (legal.some(([lr, lc]) => lr === r && lc === c)) {
            if (executeChessMove(sr, sc, r, c)) return;
          } else if (isMine) {
            ts.selectedCell = [r, c];
          } else {
            ts.selectedCell = null;
          }
        } else if (isMine) {
          ts.selectedCell = [r, c];
          ctx.events.push({ type: 'select' });
        }
      }

      // Timeout anti-stall: auto-make a legal move!
      if (ts.turnTimer <= 0) {
        let moved = false;
        for (let r = 0; r < 6 && !moved; r++) {
          for (let c = 0; c < 6 && !moved; c++) {
            const mvs = getChessMoves(board, r, c, cur);
            if (mvs.length > 0) {
              const [tr, tc] = mvs[Math.floor(ctx.rand() * mvs.length)];
              moved = true;
              if (executeChessMove(r, c, tr, tc)) return;
            }
          }
        }
        if (!moved) {
          ts.currentTurn = cur === 0 ? 1 : 0;
          ts.turnTimer = 12;
        }
      }

      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'CHESS MATERIAL');
      }
      return;
    }

    case 'GAME_031': {
      // REVERSI (6x6)
      const ts = ctx.modeData.turnState as TurnBasedState;
      const board = ts.board as number[][];
      if (!ts || !board) break;
      ts.turnTimer -= dt;

      const cur = ts.currentTurn;
      const legal = getLegalReversiMoves(board, cur);
      if (legal.length === 0) {
        const oppLegal = getLegalReversiMoves(board, cur === 0 ? 1 : 0);
        if (oppLegal.length === 0) {
          const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
          ctx.endRoundWithWinner(w, 'REVERSI COMPLETE');
          return;
        }
        ts.currentTurn = cur === 0 ? 1 : 0;
        ts.turnTimer = 10;
        ts.extraLabel = 'PASS';
        return;
      }

      const p = ctx.players[cur];
      const inp = inputs[cur];
      const dir = justPressedDir(p, inp);
      if (dir.left) p.cursorX = clamp(p.cursorX - 1, 0, 5);
      if (dir.right) p.cursorX = clamp(p.cursorX + 1, 0, 5);
      if (dir.up) p.cursorY = clamp(p.cursorY - 1, 0, 5);
      if (dir.down) p.cursorY = clamp(p.cursorY + 1, 0, 5);

      const placeDisc = (r: number, c: number) => {
        const flips = getReversiFlips(board, r, c, cur);
        if (flips.length === 0) return false;
        board[r][c] = cur;
        for (const [fr, fc] of flips) board[fr][fc] = cur;
        let c0 = 0;
        let c1 = 0;
        for (const row of board) {
          for (const v of row) {
            if (v === 0) c0++;
            else if (v === 1) c1++;
          }
        }
        p0.points = c0;
        p1.points = c1;
        ts.extraLabel = undefined;
        ts.currentTurn = cur === 0 ? 1 : 0;
        ts.turnTimer = 10;
        ctx.events.push({ type: 'turn_move' });
        return true;
      };

      if (justPressedB(p, inp)) {
        placeDisc(p.cursorY, p.cursorX);
      } else if (ts.turnTimer <= 0) {
        const [r, c] = legal[Math.floor(ctx.rand() * legal.length)];
        placeDisc(r, c);
      }

      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'REVERSI SCORE');
      }
      return;
    }

    case 'GAME_032': {
      // MEMORY (4x4 Concentration)
      const ts = ctx.modeData.turnState as TurnBasedState;
      const cards = ts.cards;
      if (!ts || !cards) break;

      if (ts.revealTimer && ts.revealTimer > 0) {
        ts.revealTimer -= dt;
        if (ts.revealTimer <= 0) {
          const [i1, i2] = ts.flippedIndices ?? [];
          if (i1 !== undefined && i2 !== undefined) {
            if (cards[i1].value === cards[i2].value) {
              cards[i1].matchedBy = ts.currentTurn;
              cards[i2].matchedBy = ts.currentTurn;
              ctx.players[ts.currentTurn].points += 2 * ctx.rules.valueMultiplier;
              ctx.events.push({ type: 'score' });
            } else {
              cards[i1].faceUp = false;
              cards[i2].faceUp = false;
              ts.currentTurn = ts.currentTurn === 0 ? 1 : 0;
            }
          }
          ts.flippedIndices = [];
          ts.turnTimer = 10;
        }
        return;
      }

      if (cards.every((c) => c.matchedBy !== null) || ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'MEMORY COMPLETE');
        return;
      }

      ts.turnTimer -= dt;
      const cur = ts.currentTurn;
      const p = ctx.players[cur];
      const inp = inputs[cur];
      const dir = justPressedDir(p, inp);
      if (dir.left) p.cursorX = clamp(p.cursorX - 1, 0, 3);
      if (dir.right) p.cursorX = clamp(p.cursorX + 1, 0, 3);
      if (dir.up) p.cursorY = clamp(p.cursorY - 1, 0, 3);
      if (dir.down) p.cursorY = clamp(p.cursorY + 1, 0, 3);

      const flipAt = (idx: number) => {
        if (!cards[idx] || cards[idx].faceUp || cards[idx].matchedBy !== null) return;
        cards[idx].faceUp = true;
        ts.flippedIndices = [...(ts.flippedIndices ?? []), idx];
        ctx.events.push({ type: 'turn_move' });
        if (ts.flippedIndices.length >= 2) {
          ts.revealTimer = 0.6;
        }
      };

      if (justPressedB(p, inp)) {
        flipAt(p.cursorY * 4 + p.cursorX);
      } else if (ts.turnTimer <= 0) {
        const hidden = cards.map((c, i) => (c.faceUp || c.matchedBy !== null ? -1 : i)).filter((i) => i >= 0);
        if (hidden.length > 0) flipAt(hidden[Math.floor(ctx.rand() * hidden.length)]);
      }
      return;
    }

    case 'GAME_033': {
      // NUMBER (2048 Merge)
      const tet = ctx.modeData.tetris;
      if (!tet) break;
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const g = tet.grids[id];
        const dir = justPressedDir(p, inp);
        let dRow = 0;
        let dCol = 0;
        if (dir.left) dCol = -1;
        else if (dir.right) dCol = 1;
        else if (dir.up) dRow = -1;
        else if (dir.down) dRow = 1;

        if (dRow !== 0 || dCol !== 0) {
          let moved = false;
          const slideLine = (arr: number[]) => {
            const nz = arr.filter((v) => v > 0);
            const res: number[] = [];
            for (let i = 0; i < nz.length; i++) {
              if (i + 1 < nz.length && nz[i] === nz[i + 1] && nz[i] < 2048) {
                const merged = nz[i] * 2;
                res.push(merged);
                p.points += merged;
                i++;
              } else {
                res.push(nz[i]);
              }
            }
            while (res.length < 4) res.push(0);
            return res;
          };

          for (let i = 0; i < 4; i++) {
            const line = dCol !== 0
              ? [g[i][0], g[i][1], g[i][2], g[i][3]]
              : [g[0][i], g[1][i], g[2][i], g[3][i]];
            const ordered = dCol > 0 || dRow > 0 ? [...line].reverse() : line;
            const slid = slideLine(ordered);
            const finalLine = dCol > 0 || dRow > 0 ? [...slid].reverse() : slid;
            for (let j = 0; j < 4; j++) {
              const oldVal = dCol !== 0 ? g[i][j] : g[j][i];
              if (oldVal !== finalLine[j]) moved = true;
              if (dCol !== 0) g[i][j] = finalLine[j];
              else g[j][i] = finalLine[j];
            }
          }

          if (moved) {
            ctx.events.push({ type: 'turn_move' });
            const empties: [number, number][] = [];
            for (let r = 0; r < 4; r++) {
              for (let c = 0; c < 4; c++) {
                if (g[r][c] === 0) empties.push([r, c]);
                if (g[r][c] >= 512) {
                  ctx.endRoundWithWinner(id, '512 REACHED');
                  return;
                }
              }
            }
            if (empties.length > 0) {
              const [er, ec] = empties[Math.floor(ctx.rand() * empties.length)];
              g[er][ec] = ctx.rand() < 0.85 ? 2 : 4;
            }
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'NUMBER SCORE');
      }
      return;
    }

    case 'GAME_034': {
      // PUZZLE (3x3 Slide)
      const tet = ctx.modeData.tetris;
      if (!tet) break;
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const g = tet.grids[id];
        const dir = justPressedDir(p, inp);
        if (!dir.left && !dir.right && !dir.up && !dir.down) continue;

        let br = 0; let bc = 0;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (g[r][c] === 0) { br = r; bc = c; }
        let sr = br; let sc = bc;
        if (dir.left) sc = bc + 1;
        if (dir.right) sc = bc - 1;
        if (dir.up) sr = br + 1;
        if (dir.down) sr = br - 1;

        if (sr >= 0 && sr < 3 && sc >= 0 && sc < 3) {
          g[br][bc] = g[sr][sc];
          g[sr][sc] = 0;
          ctx.events.push({ type: 'turn_move' });
          const flat = [...g[0], ...g[1], ...g[2]];
          if (flat.every((v, idx) => v === (idx === 8 ? 0 : idx + 1))) {
            p.points += 5 * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
            tet.grids[id] = makeSlidePuzzle(ctx);
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'PUZZLE SCORE');
      }
      return;
    }

    case 'GAME_035': {
      // CIRCUIT (4x4 rotating pipes)
      const tet = ctx.modeData.tetris;
      if (!tet) break;
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const g = tet.grids[id];
        const dir = justPressedDir(p, inp);
        if (dir.left) p.cursorX = clamp(p.cursorX - 1, 0, 3);
        if (dir.right) p.cursorX = clamp(p.cursorX + 1, 0, 3);
        if (dir.up) p.cursorY = clamp(p.cursorY - 1, 0, 3);
        if (dir.down) p.cursorY = clamp(p.cursorY + 1, 0, 3);

        if (justPressedB(p, inp)) {
          g[p.cursorY][p.cursorX] = rotatePipeMask(g[p.cursorY][p.cursorX]);
          ctx.events.push({ type: 'turn_move' });
          if (isCircuitConnected(g)) {
            p.points += 5 * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
            tet.grids[id] = makeCircuitBoard(ctx);
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'CIRCUIT SCORE');
      }
      return;
    }

    case 'GAME_036': {
      // PASSWORD (3-digit game code cracker)
      const ts = ctx.modeData.turnState as TurnBasedState;
      if (!ts || !ts.secretCode) break;
      const cds = ts.coolDowns ?? [0, 0];

      for (const id of [0, 1] as const) {
        cds[id] = Math.max(0, cds[id] - dt);
        const p = ctx.players[id];
        const inp = inputs[id];
        const dir = justPressedDir(p, inp);
        if (dir.left) p.cursorX = clamp(p.cursorX - 1, 0, 2);
        if (dir.right) p.cursorX = clamp(p.cursorX + 1, 0, 2);

        const curVal = p.carryData ?? 0;
        const d = [
          Math.floor(curVal / 100) % 10,
          Math.floor(curVal / 10) % 10,
          curVal % 10,
        ];
        if (dir.up) { d[p.cursorX] = (d[p.cursorX] + 1) % 6; ctx.events.push({ type: 'select' }); }
        if (dir.down) { d[p.cursorX] = (d[p.cursorX] + 5) % 6; ctx.events.push({ type: 'select' }); }
        p.carryData = d[0] * 100 + d[1] * 10 + d[2];

        if (justPressedB(p, inp) && cds[id] <= 0) {
          const guess = `${d[0]}${d[1]}${d[2]}`;
          const secret = ts.secretCode;
          let exact = 0;
          let partial = 0;
          const usedS = [false, false, false];
          const usedG = [false, false, false];
          for (let i = 0; i < 3; i++) {
            if (guess[i] === secret[i]) {
              exact++;
              usedS[i] = true;
              usedG[i] = true;
            }
          }
          for (let i = 0; i < 3; i++) {
            if (usedG[i]) continue;
            for (let j = 0; j < 3; j++) {
              if (!usedS[j] && guess[i] === secret[j]) {
                partial++;
                usedS[j] = true;
                break;
              }
            }
          }

          ts.guessHistory = [...(ts.guessHistory ?? []).slice(-4), { guess, exact, partial, ownerId: id }];
          if (exact === 3) {
            p.points += 5 * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
            ts.secretCode = `${Math.floor(ctx.rand() * 6)}${Math.floor(ctx.rand() * 6)}${Math.floor(ctx.rand() * 6)}`;
          } else {
            cds[id] = 0.7; // Cooldown prevents spam guessing
            ctx.events.push({ type: 'turn_move' });
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'PASSWORD CRACK');
      }
      return;
    }
  }
}
