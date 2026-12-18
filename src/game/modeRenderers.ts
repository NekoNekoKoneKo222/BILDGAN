import { findAStarPath } from './modes/shared';
import { drawPixelText } from './pixelFont';
import {
  ARENA_H,
  ARENA_W,
  GRID_COLS,
  GRID_ROWS,
  GameSnapshot,
  HUD_TOP_H,
  PlayerState,
  RunMonsterEntity,
  TILE_SIZE,
} from './types';

export interface RenderDrawHelpers {
  setPixel: (x: number, y: number, tone: 0 | 1 | 2 | 3) => void;
  fillRect: (x: number, y: number, w: number, h: number, tone: 0 | 1 | 2 | 3) => void;
  strokeRect: (x: number, y: number, w: number, h: number, tone: 0 | 1 | 2 | 3) => void;
  drawClippedRect: (rx: number, ry: number, rw: number, rh: number, tone: 0 | 1 | 2 | 3) => void;
  drawClippedPixel: (px: number, py: number, tone: 0 | 1 | 2 | 3) => void;
}

export function formatModeHudStat(snap: GameSnapshot, p: PlayerState): string {
  const num = Number(snap.gameRomId.replace('GAME_', ''));
  switch (num) {
    case 11:
      return `${Math.round(p.progress / 10)}%`;
    case 12:
      return `${snap.modeData?.golfFinished?.[p.id] ? 'IN' : 'H'}:${snap.modeData?.golfStrokes?.[p.id] ?? 0}`;
    case 13:
      return `${p.points}P`;
    case 14:
      return `${Math.round(p.progress / 10)}%`;
    case 15:
      return `${p.points}T`;
    case 16:
      return `${Math.round(p.progress / 10)}%`;
    case 17:
      return `${p.points}PT`;
    case 18:
      return `${Math.round(Math.abs(snap.modeData?.tugRopePos ?? 0))}`;
    case 29:
      return `${p.points}LN`;
    case 30:
    case 31: {
      const turn = snap.modeData?.turnState?.currentTurn === p.id ? '*' : '';
      return `${turn}${p.points}`;
    }
    case 32:
      return `${p.points}PR`;
    case 33:
    case 34:
    case 35:
    case 36:
      return `${Math.round(p.progress / 10)}%`;
    case 38:
      return `${Math.min(100, Math.round(p.carryData ?? 0))}%`;
    case 41:
      return `${p.points}PH`;
    case 42:
      return p.alive ? 'OK' : 'FL';
    case 44:
      return `${p.points}G/${p.carryData ?? 0}`;
    case 45:
      return `${p.points}T`;
    case 46:
      return `HP${p.hp}`;
    case 47:
      return `${Math.round(p.progress / 10)}%`;
    case 49:
      return `${p.points}/6`;
    case 50: {
      if (snap.modeData?.runMode === 'PLAYER_MONSTER' && p.id === 1) {
        const m = snap.modeData.monsters?.[0];
        return `MH${m?.hp ?? 0}`;
      }
      if (p.escaped) return 'ESC!';
      if (!p.alive) return 'DEAD';
      const hasKey = snap.modeData?.runKeyPos?.collected ? 'K' : '-';
      return `H${p.hp}${hasKey}`;
    }
    default:
      return `${p.points}PT`;
  }
}

export function renderModeWorld(
  snap: GameSnapshot,
  viewerId: 0 | 1,
  vpX: number,
  vpW: number,
  h: RenderDrawHelpers,
  showMonsterPath = false
): void {
  const num = Number(snap.gameRomId.replace('GAME_', ''));
  const md = snap.modeData;

  if (num === 50) {
    renderRunWorld(snap, viewerId, vpX, vpW, h, showMonsterPath);
    return;
  }

  // SPORTS (11..18)
  if (num === 11) {
    // SWIMMING
    h.drawClippedRect(0, 12, ARENA_W, 96, 0);
    for (let lx = 0; lx < ARENA_W; lx += 12) {
      h.drawClippedRect(lx + ((snap.tick >> 2) % 6), 58, 6, 1, 1);
      h.drawClippedRect(lx + ((snap.tick >> 2) % 6), 34, 4, 1, 1);
      h.drawClippedRect(lx + ((snap.tick >> 2) % 6), 86, 4, 1, 1);
    }
    h.drawClippedRect(0, 59, ARENA_W, 2, 2);
    h.drawClippedRect(146, 10, 2, 100, 3); // finish
  } else if (num === 12) {
    // GOLF
    h.drawClippedRect(6, 6, ARENA_W - 12, ARENA_H - 12, 0);
    h.strokeRect(vpX + 6, HUD_TOP_H + 6, Math.min(vpW, ARENA_W) - 12, ARENA_H - 12, 2);
    // Bunkers
    h.drawClippedRect(52, 26, 22, 16, 1);
    h.drawClippedRect(90, 72, 24, 18, 1);
    const hole = md?.golfHole ?? [138, 60];
    h.drawClippedRect(hole[0] - 4, hole[1] - 4, 8, 8, 3);
    h.drawClippedRect(hole[0] - 2, hole[1] - 2, 4, 4, 0);
    h.drawClippedRect(hole[0], hole[1] - 11, 1, 10, 3);
    h.drawClippedRect(hole[0] + 1, hole[1] - 11, 5, 3, 2);
    // Aim reticle for players
    for (const p of snap.players) {
      const ax = p.x + Math.cos(p.angle) * 14;
      const ay = p.y + Math.sin(p.angle) * 14;
      h.drawClippedRect(ax - 1, ay - 1, 2, 2, 2);
    }
  } else if (num === 13) {
    // BOWLING
    h.drawClippedRect(10, 12, ARENA_W - 20, 44, 1);
    h.drawClippedRect(10, 64, ARENA_W - 20, 44, 1);
    h.drawClippedRect(10, 58, ARENA_W - 20, 2, 3);
    const pins = md?.bowlingPins ?? [[], []];
    for (const pid of [0, 1] as const) {
      const baseY = pid === 0 ? 34 : 86;
      let pi = 0;
      for (let col = 0; col < 4; col++) {
        for (let r = 0; r <= col; r++) {
          if (pins[pid]?.[pi]) {
            const px = 122 + col * 6;
            const py = baseY + (r - col / 2) * 7;
            h.drawClippedRect(px - 1, py - 2, 3, 4, 3);
          }
          pi++;
        }
      }
    }
  } else if (num === 14) {
    // MARATHON
    h.drawClippedRect(0, 16, ARENA_W, 88, 0);
    for (let x = 0; x < ARENA_W; x += 16) {
      h.drawClippedRect((x + 160 - ((snap.tick * 2) % 160)) % 160, 60, 8, 1, 2);
    }
    h.drawClippedRect(148, 16, 3, 88, 3);
  } else if (num === 15) {
    // SKATE
    h.strokeRect(vpX + 8, HUD_TOP_H + 8, Math.min(vpW, ARENA_W) - 16, ARENA_H - 16, 2);
    h.drawClippedRect(72, 52, 16, 16, 1);
  } else if (num === 16) {
    // CYCLING
    h.drawClippedRect(0, 16, ARENA_W, 88, 0);
    h.drawClippedRect(0, 16, ARENA_W, 2, 2);
    h.drawClippedRect(0, 102, ARENA_W, 2, 2);
    h.drawClippedRect(148, 16, 2, 88, 3);
  } else if (num === 17) {
    // SKYDIVE
    for (let wy = 0; wy < ARENA_H; wy += 24) {
      const y = (wy + 120 - ((snap.tick * 3) % 120)) % 120;
      h.drawClippedRect(20, y, 1, 6, 1);
      h.drawClippedRect(138, y, 1, 6, 1);
    }
  } else if (num === 18) {
    // TUG OF WAR
    const ropeShift = md?.tugRopePos ?? 0;
    h.drawClippedRect(78, 30, 4, 60, 2); // Pit
    h.drawClippedRect(24, 60, 112, 2, 3); // Rope
    h.drawClippedRect(80 + ropeShift - 2, 54, 4, 12, 3); // Center Flag
  }

  // WORK (19..28)
  if (num >= 19 && num <= 28) {
    h.strokeRect(vpX + 4, HUD_TOP_H + 4, Math.min(vpW, ARENA_W) - 8, ARENA_H - 8, 2);
    if (num === 19) {
      // COOKING counters
      h.drawClippedRect(14, 14, 24, 14, 3);
      h.drawClippedRect(68, 14, 24, 14, 2);
      h.drawClippedRect(122, 14, 24, 14, 3);
    } else if (num === 24) {
      // FACTORY conveyor belt
      h.drawClippedRect(16, 56, 128, 10, 2);
      for (let x = 20; x < 140; x += 12) {
        h.drawClippedRect(x + ((snap.tick >> 2) % 8), 60, 4, 2, 0);
      }
    } else if (num === 26) {
      // SCHOOL desks
      for (const dy of [30, 62, 86]) {
        h.drawClippedRect(36, dy, 16, 8, 2);
        h.drawClippedRect(108, dy, 16, 8, 2);
      }
    }
  }

  // PUZZLE / BOARD (29..36)
  if (num === 29 && md?.tetris) {
    renderTetris(md.tetris, h);
  } else if ((num === 30 || num === 31) && md?.turnState?.board) {
    renderBoard8x8(num, md.turnState, snap.players, h);
  } else if (num === 32 && md?.turnState?.cards) {
    renderMemoryGrid(md.turnState, snap.players, h);
  } else if ((num === 33 || num === 34) && md?.turnState?.board) {
    renderTilePuzzle(num, md.turnState, snap.players, h);
  } else if (num === 35 && md?.turnState?.board) {
    renderCircuitGrid(md.turnState, snap.players, h);
  } else if (num === 36 && md?.turnState) {
    renderPasswordBoard(md.turnState, snap.players, h);
  }

  // SPECIAL (37..49)
  if (num === 38) {
    // SLEEP beds + Zzz gauge
    h.drawClippedRect(22, 44, 20, 28, 2);
    h.drawClippedRect(118, 44, 20, 28, 2);
  } else if (num === 40) {
    // HIDE pillars
    for (const [hx, hy] of [[44, 34], [104, 34], [44, 82], [104, 82]]) {
      h.drawClippedRect(hx, hy, 12, 12, 3);
    }
    if ((md?.hidePrepTimer ?? 0) > 0) {
      drawPixelText(h.setPixel, `HIDE ${Math.ceil(md?.hidePrepTimer ?? 0)}`, 60, HUD_TOP_H + 3, 3, 1);
    }
  } else if (num === 41) {
    // PHOTO viewfinder frames around players
    for (const p of snap.players) {
      h.drawClippedRect(p.x - 10, p.y - 8, 28, 1, 2);
      h.drawClippedRect(p.x - 10, p.y + 18, 28, 1, 2);
    }
  } else if (num === 42) {
    // BALANCE seesaw
    const tilt = md?.balanceTilt ?? 0;
    h.drawClippedRect(76, 68, 8, 22, 3); // Fulcrum
    for (let bx = 20; bx <= 140; bx += 4) {
      const by = 64 + ((bx - 80) / 60) * tilt * 24;
      h.drawClippedRect(bx, by, 4, 3, 3);
    }
  } else if (num === 44) {
    // AUCTION stage
    drawPixelText(h.setPixel, `ITEM VALUE:${md?.auctionItemValue ?? 5}G`, 38, HUD_TOP_H + 14, 3, 1);
    drawPixelText(h.setPixel, `P1 BID:${snap.players[0].carryData ?? 0}`, 20, HUD_TOP_H + 44, 3, 1);
    drawPixelText(h.setPixel, `P2 BID:${snap.players[1].carryData ?? 0}`, 90, HUD_TOP_H + 44, 2, 1);
    drawPixelText(h.setPixel, 'UP/DN:BID  B:LOCK', 34, HUD_TOP_H + 88, 2, 1);
  } else if (num === 45 && md?.territory) {
    // TERRITORY: distinct monochrome patterns for P1 (solid check), P2 (ring/cross), Neutral (blank)
    const { cols, rows, cells } = md.territory;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const owner = cells[r * cols + c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        if (owner === 0) {
          h.drawClippedRect(x, y, TILE_SIZE - 1, TILE_SIZE - 1, 3);
          h.drawClippedPixel(x + 2, y + 2, 0);
        } else if (owner === 1) {
          h.drawClippedRect(x, y, TILE_SIZE - 1, TILE_SIZE - 1, 2);
          h.drawClippedRect(x + 2, y + 2, 3, 3, 0);
        }
      }
    }
  } else if (num === 46) {
    // SURVIVAL weather indicator
    const wk = md?.weatherKind ?? 'METEOR';
    drawPixelText(h.setPixel, `DISASTER:${wk}`, 4, HUD_TOP_H + 2, 3, 1);
    if (wk === 'FLOOD') {
      h.drawClippedRect(0, 92, ARENA_W, 28, 2);
    }
  } else if (num === 47) {
    // ELEVATOR shafts & rooftop
    h.drawClippedRect(0, 14, ARENA_W, 2, 3);
    h.drawClippedRect(8, 16, 14, 100, 1);
    h.drawClippedRect(138, 16, 14, 100, 1);
    h.drawClippedRect(42, 16, 12, 100, 1);
    h.drawClippedRect(74, 16, 12, 100, 1);
    h.drawClippedRect(106, 16, 12, 100, 1);
  } else if (num === 48) {
    // TRAIN tracks & switches
    h.drawClippedRect(6, 36, ARENA_W - 12, 2, 3);
    h.drawClippedRect(6, 60, ARENA_W - 12, 2, 2);
    h.drawClippedRect(6, 88, ARENA_W - 12, 2, 3);
    const sw = md?.trainSwitches?.[0] ?? 0;
    h.drawClippedRect(76, sw === 0 ? 34 : 58, 8, 8, 3);
  } else if (num === 49) {
    // TOWER goal line & blocks
    h.drawClippedRect(8, 48, ARENA_W - 16, 1, 2); // 6-block height threshold
    h.drawClippedRect(20, 118, 48, 2, 3);
    h.drawClippedRect(92, 118, 48, 2, 3);
    for (const tb of md?.towerBlocks ?? []) {
      h.drawClippedRect(tb.x, tb.y, tb.w, tb.h, tb.ownerId === 0 ? 3 : 2);
      h.drawClippedRect(tb.x + 2, tb.y + 2, tb.w - 4, tb.h - 4, tb.ownerId === 0 ? 1 : 0);
    }
  }

  // Generic Obstacles (for modes using obstacles e.g. SKYDIVE rings)
  for (const obs of snap.obstacles) {
    if (obs.kind === 'RAMP') {
      h.drawClippedRect(obs.x, obs.y, obs.w, 2, 3);
      h.drawClippedRect(obs.x, obs.y + obs.h - 2, obs.w, 2, 3);
    } else if (!obs.broken) {
      h.drawClippedRect(obs.x, obs.y, obs.w, obs.h, 3);
    }
  }

  // Generic Mode Items
  for (const it of md?.items ?? []) {
    if (it.kind === 'ZONE' || it.kind === 'DELIVER' || it.kind === 'STATION') {
      h.drawClippedRect(it.x - 6, it.y - 6, 12, 12, 2);
      h.drawClippedRect(it.x - 4, it.y - 4, 8, 8, 0);
      if (it.label) drawPixelText(h.setPixel, it.label.slice(0, 3), it.x - 5, it.y - 2 + HUD_TOP_H, 3, 1);
    } else if (it.kind === 'ELV') {
      h.drawClippedRect(it.x - 6, it.y, 12, 6, 3);
      h.drawClippedRect(it.x - 4, it.y + 1, 8, 3, 0);
    } else if (it.kind === 'HAZARD') {
      const blink = (snap.tick >> 2) % 2 === 0;
      h.drawClippedRect(it.x - 5, it.y - 5, 10, 10, blink ? 3 : 2);
      h.drawClippedRect(it.x - 2, it.y - 2, 4, 4, 0);
    } else if (it.kind === 'BTN') {
      h.drawClippedRect(it.x - 5, it.y - 5, 10, 10, 3);
      h.drawClippedRect(it.x - 2, it.y - 2, 4, 4, 0);
    } else if (it.kind === 'DECOY') {
      h.drawClippedRect(it.x - 4, it.y - 4, 8, 8, 2);
      h.drawClippedPixel(it.x, it.y, 3);
    } else if (it.kind === 'FIRE') {
      const fH = 6 + (snap.tick % 4);
      h.drawClippedRect(it.x - 3, it.y - fH / 2, 6, fH, 3);
      h.drawClippedRect(it.x - 1, it.y - 2, 2, 4, 0);
    } else {
      h.drawClippedRect(it.x - 3, it.y - 3, 6, 6, 3);
      h.drawClippedPixel(it.x, it.y, 1);
    }
  }

  // NPCs (Customers, Rescues, Cats, Passengers, Judges)
  for (const npc of md?.npcs ?? []) {
    if (npc.kind === 'CAT') {
      h.drawClippedRect(npc.x - 3, npc.y - 2, 6, 5, 3);
      h.drawClippedPixel(npc.x - 3, npc.y - 3, 3);
      h.drawClippedPixel(npc.x + 2, npc.y - 3, 3);
      h.drawClippedPixel(npc.x - 1, npc.y - 1, 0);
      h.drawClippedPixel(npc.x + 1, npc.y - 1, 0);
    } else {
      h.drawClippedRect(npc.x - 3, npc.y - 4, 6, 8, npc.state === 1 ? 1 : 3);
      h.drawClippedRect(npc.x - 1, npc.y - 2, 2, 2, 0);
    }
  }
}

function renderRunWorld(
  snap: GameSnapshot,
  viewerId: 0 | 1,
  vpX: number,
  vpW: number,
  h: RenderDrawHelpers,
  showMonsterPath: boolean
): void {
  const md = snap.modeData;
  const grid = snap.mazeGrid;
  if (grid) {
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const cell = grid[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        if (cell === 1) {
          h.drawClippedRect(x, y, TILE_SIZE, TILE_SIZE, 3);
          h.drawClippedRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2, 2);
        } else if (cell === 2) {
          h.drawClippedRect(x, y, TILE_SIZE, TILE_SIZE, 3);
          h.drawClippedRect(x + 2, y + 2, 4, 4, 1);
        } else if (cell === 3) {
          const open = Boolean(md?.runExitOpen);
          const blink = (snap.tick >> 3) % 2 === 0;
          h.drawClippedRect(x, y, TILE_SIZE, TILE_SIZE, open ? (blink ? 3 : 1) : 2);
          h.drawClippedRect(x + 2, y + 2, 4, 4, open ? 0 : 3);
        } else if (cell === 4) {
          // Safezone checker
          h.drawClippedPixel(x + 1, y + 1, 1);
          h.drawClippedPixel(x + 5, y + 5, 1);
        }
      }
    }
  }

  // Key
  if (md?.runKeyPos && !md.runKeyPos.collected) {
    const kx = md.runKeyPos.x + 2;
    const ky = md.runKeyPos.y + 2;
    h.drawClippedRect(kx, ky, 4, 3, 3);
    h.drawClippedRect(kx + 2, ky + 3, 2, 3, 3);
    h.drawClippedPixel(kx + 1, ky + 1, 0);
  }

  // Noise pings
  for (const ping of md?.runNoisePings ?? []) {
    const r = Math.max(3, Math.round((1 - ping.life / 0.45) * 16));
    h.drawClippedPixel(ping.x + r, ping.y, 2);
    h.drawClippedPixel(ping.x - r, ping.y, 2);
    h.drawClippedPixel(ping.x, ping.y + r, 2);
    h.drawClippedPixel(ping.x, ping.y - r, 2);
  }

  // Optional FUSION LAB A* path overlay
  const viewer = snap.players[viewerId];
  if (showMonsterPath && grid && md?.monsters?.length) {
    const m = md.monsters[0];
    if (m.state !== 'DEAD') {
      const path = findAStarPath(
        grid,
        Math.floor(m.x / TILE_SIZE),
        Math.floor(m.y / TILE_SIZE),
        Math.floor(viewer.x / TILE_SIZE),
        Math.floor(viewer.y / TILE_SIZE),
        m.type === 'FLYER'
      );
      for (const [pc, pr] of path) {
        h.drawClippedRect(pc * TILE_SIZE + 3, pr * TILE_SIZE + 3, 2, 2, 2);
      }
    }
  }

  // Monsters (5 unique pixel sprites)
  for (const m of md?.monsters ?? []) {
    if (m.state === 'DEAD') continue;
    drawMonsterSprite(m, snap.tick, h);
  }

  // Heartbeat edge border pulse when monster is near
  const hb = md?.heartbeatRate ?? 0;
  if (hb > 0.25 && snap.tick % Math.max(4, Math.round(14 - hb * 10)) < 2) {
    h.drawClippedRect(0, 0, ARENA_W, 2, 3);
    h.drawClippedRect(0, ARENA_H - 2, ARENA_W, 2, 3);
    h.drawClippedRect(0, 0, 2, ARENA_H, 3);
    h.drawClippedRect(ARENA_W - 2, 0, 2, ARENA_H, 3);
  }

  // Monster direction indicator if monster is far / darkFog
  const primaryM = md?.monsters?.find((m) => m.state !== 'DEAD');
  if (primaryM && (snap.rules.darkFog || vpW < 100)) {
    const dist = Math.hypot(primaryM.x - viewer.x, primaryM.y - viewer.y);
    if (dist > 44) {
      const arrowX = primaryM.x > viewer.x ? '>' : '<';
      const badgeX = vpX + 4;
      h.fillRect(badgeX, HUD_TOP_H + 3, 32, 8, 3);
      drawPixelText(h.setPixel, `M:${arrowX}${Math.round(dist)}`, badgeX + 2, HUD_TOP_H + 4, 0, 1);
    }
  }

  if (snap.players[viewerId].escaped) {
    h.fillRect(vpX + 34, HUD_TOP_H + 22, 92, 12, 3);
    drawPixelText(h.setPixel, 'ESCAPED! SAFE', vpX + 42, HUD_TOP_H + 25, 0, 1);
  }
}

function drawMonsterSprite(m: RunMonsterEntity, tick: number, h: RenderDrawHelpers): void {
  const stunned = m.state === 'STUN';
  const bodyTone: 0 | 1 | 2 | 3 = stunned ? (tick % 2 === 0 ? 1 : 2) : 3;
  if (m.type === 'BREAKER') {
    h.drawClippedRect(m.x, m.y, 10, 10, bodyTone);
    h.drawClippedRect(m.x + 2, m.y + 2, 2, 2, 0);
    h.drawClippedRect(m.x + 6, m.y + 2, 2, 2, 0);
    h.drawClippedRect(m.x + 2, m.y + 6, 6, 2, 0);
  } else if (m.type === 'FLYER') {
    const flap = (tick >> 2) % 2 === 0 ? 0 : 2;
    h.drawClippedRect(m.x + 2, m.y + 2, 5, 5, bodyTone);
    h.drawClippedRect(m.x - 2, m.y + flap, 3, 3, 2);
    h.drawClippedRect(m.x + 8, m.y + flap, 3, 3, 2);
  } else if (m.type === 'GLITCH') {
    const jx = (tick % 3) - 1;
    h.drawClippedRect(m.x + jx, m.y, 8, 8, bodyTone);
    h.drawClippedPixel(m.x + 2, m.y + 2, 0);
    h.drawClippedPixel(m.x + 5, m.y + 4, 0);
  } else if (m.type === 'MIMIC') {
    h.drawClippedRect(m.x, m.y, 8, 9, bodyTone);
    h.drawClippedRect(m.x + 2, m.y + 2, 4, 2, 0);
  } else {
    // CHASER
    h.drawClippedRect(m.x, m.y, 9, 9, bodyTone);
    h.drawClippedRect(m.x + 2, m.y + 2, 2, 2, 0);
    h.drawClippedRect(m.x + 5, m.y + 2, 2, 2, 0);
  }

  // State indicator above monster (! chase / ? search)
  if (m.state === 'CHASE' || m.state === 'ATTACK') {
    h.drawClippedRect(m.x + 3, m.y - 5, 2, 3, 3);
    h.drawClippedPixel(m.x + 3, m.y - 1, 3);
  } else if (m.state === 'SEARCH' || m.state === 'INVESTIGATE') {
    h.drawClippedRect(m.x + 2, m.y - 4, 3, 2, 2);
  }

  // Monster HP pip strip
  const hpRatio = Math.max(0, Math.min(8, Math.ceil((m.hp / m.maxHp) * 8)));
  h.drawClippedRect(m.x, m.y + 10, hpRatio, 1, 3);
}

function renderTetris(
  tetris: NonNullable<GameSnapshot['modeData']>['tetris'],
  h: RenderDrawHelpers
): void {
  if (!tetris) return;
  for (const pid of [0, 1] as const) {
    const ox = pid === 0 ? 12 : 88;
    const oy = HUD_TOP_H + 6;
    h.strokeRect(ox - 1, oy - 1, 62, 100, 3);
    const grid = tetris.grids[pid];
    for (let r = 0; r < 14; r++) {
      for (let c = 0; c < 10; c++) {
        if (grid[r]?.[c]) {
          h.fillRect(ox + c * 6, oy + r * 7, 5, 6, 3);
        }
      }
    }
    const act = tetris.active[pid];
    if (act) {
      h.fillRect(ox + act.x * 6, oy + act.y * 7, 5, 6, 2);
    }
  }
}

function renderBoard8x8(
  num: number,
  ts: NonNullable<GameSnapshot['modeData']>['turnState'],
  players: [PlayerState, PlayerState],
  h: RenderDrawHelpers
): void {
  if (!ts?.board) return;
  const ox = 28;
  const oy = HUD_TOP_H + 8;
  const cell = 13;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const x = ox + c * cell;
      const y = oy + r * cell;
      const bg: 0 | 1 = (r + c) % 2 === 0 ? 0 : 1;
      h.fillRect(x, y, cell, cell, bg);
      const val = ts.board[r]?.[c];
      if (num === 30 && typeof val === 'string' && val) {
        const isW = val.startsWith('W');
        const piece = val.slice(1);
        h.fillRect(x + 2, y + 2, cell - 4, cell - 4, isW ? 0 : 3);
        h.strokeRect(x + 2, y + 2, cell - 4, cell - 4, 3);
        drawPixelText(h.setPixel, piece, x + 4, y + 4, isW ? 3 : 0, 1);
      } else if (num === 31 && typeof val === 'number' && val >= 0) {
        h.fillRect(x + 2, y + 2, cell - 4, cell - 4, val === 0 ? 3 : 0);
        h.strokeRect(x + 2, y + 2, cell - 4, cell - 4, 3);
      }
    }
  }
  const active = players[ts.currentTurn];
  h.strokeRect(ox + active.cursorX * cell, oy + active.cursorY * cell, cell, cell, 3);
  if (ts.selectedCell) {
    h.strokeRect(ox + ts.selectedCell[1] * cell + 1, oy + ts.selectedCell[0] * cell + 1, cell - 2, cell - 2, 2);
  }
  drawPixelText(h.setPixel, `TURN:P${ts.currentTurn + 1} ${Math.ceil(ts.turnTimer)}S`, 38, HUD_TOP_H + 1, 3, 1);
}

function renderMemoryGrid(
  ts: NonNullable<GameSnapshot['modeData']>['turnState'],
  players: [PlayerState, PlayerState],
  h: RenderDrawHelpers
): void {
  if (!ts?.cards) return;
  const ox = 36;
  const oy = HUD_TOP_H + 12;
  const cell = 22;
  for (let i = 0; i < 16; i++) {
    const r = Math.floor(i / 4);
    const c = i % 4;
    const x = ox + c * cell;
    const y = oy + r * cell;
    const card = ts.cards[i];
    if (card.matchedBy !== null) {
      h.fillRect(x + 2, y + 2, cell - 4, cell - 4, 1);
    } else if (card.faceUp) {
      h.fillRect(x + 1, y + 1, cell - 2, cell - 2, 0);
      h.strokeRect(x + 1, y + 1, cell - 2, cell - 2, 3);
      drawPixelText(h.setPixel, `${card.value}`, x + 8, y + 8, 3, 1);
    } else {
      h.fillRect(x + 1, y + 1, cell - 2, cell - 2, 3);
    }
  }
  const active = players[ts.currentTurn];
  h.strokeRect(ox + active.cursorX * cell, oy + active.cursorY * cell, cell, cell, 2);
  drawPixelText(h.setPixel, `P${ts.currentTurn + 1} TURN`, 56, HUD_TOP_H + 2, 3, 1);
}

function renderTilePuzzle(
  num: number,
  ts: NonNullable<GameSnapshot['modeData']>['turnState'],
  players: [PlayerState, PlayerState],
  h: RenderDrawHelpers
): void {
  if (!ts?.board) return;
  const size = num === 33 ? 4 : 3;
  const ox = 40;
  const oy = HUD_TOP_H + 14;
  const cell = num === 33 ? 20 : 26;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const val = Number(ts.board[r]?.[c] ?? 0);
      const x = ox + c * cell;
      const y = oy + r * cell;
      if (val === 0 && num === 33) {
        h.fillRect(x + 1, y + 1, cell - 2, cell - 2, 1);
      } else {
        h.fillRect(x + 1, y + 1, cell - 2, cell - 2, 2);
        h.strokeRect(x + 1, y + 1, cell - 2, cell - 2, 3);
        drawPixelText(h.setPixel, `${val}`, x + 5, y + 7, 0, 1);
      }
    }
  }
  const p = players[0];
  h.strokeRect(ox + p.cursorX * cell, oy + p.cursorY * cell, cell, cell, 3);
  if (ts.extraLabel) {
    drawPixelText(h.setPixel, ts.extraLabel.slice(0, 20), 20, HUD_TOP_H + 2, 3, 1);
  }
}

function renderCircuitGrid(
  ts: NonNullable<GameSnapshot['modeData']>['turnState'],
  players: [PlayerState, PlayerState],
  h: RenderDrawHelpers
): void {
  if (!ts?.board) return;
  const ox = 30;
  const oy = HUD_TOP_H + 12;
  const cell = 20;
  drawPixelText(h.setPixel, 'SRC', 6, oy + 44, 3, 1);
  drawPixelText(h.setPixel, 'OUT', 134, oy + 44, 3, 1);
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const rot = Number(ts.board[r]?.[c] ?? 0);
      const x = ox + c * cell;
      const y = oy + r * cell;
      h.strokeRect(x, y, cell, cell, 1);
      h.fillRect(x + 8, y + 8, 4, 4, 3);
      if (rot === 0 || rot === 2) {
        h.fillRect(x + 2, y + 9, 16, 2, 3);
      } else {
        h.fillRect(x + 9, y + 2, 2, 16, 3);
      }
    }
  }
  const p = players[0];
  h.strokeRect(ox + p.cursorX * cell, oy + p.cursorY * cell, cell, cell, 3);
}

function renderPasswordBoard(
  ts: NonNullable<GameSnapshot['modeData']>['turnState'],
  players: [PlayerState, PlayerState],
  h: RenderDrawHelpers
): void {
  if (!ts) return;
  const p = players[ts.currentTurn];
  const digits = [
    Math.floor((p.carryData ?? 0) / 1000) % 10,
    Math.floor((p.carryData ?? 0) / 100) % 10,
    Math.floor((p.carryData ?? 0) / 10) % 10,
    (p.carryData ?? 0) % 10,
  ];
  drawPixelText(h.setPixel, `CRACK CODE (P${ts.currentTurn + 1})`, 26, HUD_TOP_H + 6, 3, 1);
  for (let i = 0; i < 4; i++) {
    const bx = 34 + i * 24;
    const by = HUD_TOP_H + 20;
    h.fillRect(bx, by, 18, 22, p.cursorX === i ? 3 : 1);
    drawPixelText(h.setPixel, `${digits[i]}`, bx + 5, by + 6, p.cursorX === i ? 0 : 3, 2);
  }
  const hist = ts.guessHistory ?? [];
  const start = Math.max(0, hist.length - 4);
  let hy = HUD_TOP_H + 50;
  for (let i = start; i < hist.length; i++) {
    const entry = hist[i];
    drawPixelText(
      h.setPixel,
      `P${entry.ownerId + 1}:${entry.guess} E:${entry.exact} P:${entry.partial}`,
      18,
      hy,
      3,
      1
    );
    hy += 10;
  }
  drawPixelText(h.setPixel, 'LR:SLOT UD:NUM B:TEST', 20, HUD_TOP_H + 104, 2, 1);
}
