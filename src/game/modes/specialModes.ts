import { ARENA_H, ARENA_W, GRID_COLS, GRID_ROWS, PlayerInput, TILE_SIZE } from '../types';
import {
  ModeEngineContext,
  clamp,
  justPressedB,
  justPressedDir,
  movePlayerTopDown,
  rectsOverlap,
} from './shared';

export function initSpecialWorld(ctx: ModeEngineContext): void {
  const p0 = ctx.players[0];
  const p1 = ctx.players[1];
  ctx.obstacles = [];
  ctx.modeData.items = [];
  ctx.modeData.npcs = [];
  p0.points = 0; p1.points = 0;
  p0.hp = ctx.rules.maxHp; p1.hp = ctx.rules.maxHp;

  switch (ctx.gameRomId) {
    case 'GAME_037': {
      // BUTTON: glowing target buttons
      p0.x = 28; p0.y = 60; p1.x = 124; p1.y = 60;
      for (let i = 0; i < 3; i++) {
        ctx.modeData.items.push({
          id: ctx.allocId(),
          x: 24 + Math.floor(ctx.rand() * 110),
          y: 18 + Math.floor(ctx.rand() * 82),
          kind: 'BTN',
          value: 1,
          ownerId: null,
          state: i === 0 ? 2 : 1,
          timer: 0,
        });
      }
      break;
    }
    case 'GAME_038': {
      // SLEEP: beds in corners
      p0.x = 24; p0.y = 26; p1.x = 126; p1.y = 86;
      ctx.obstacles.push(
        { id: ctx.allocId(), x: 18, y: 20, w: 18, h: 12, kind: 'BED', ownerId: 0 },
        { id: ctx.allocId(), x: 122, y: 82, w: 18, h: 12, kind: 'BED', ownerId: 1 },
        { id: ctx.allocId(), x: 70, y: 50, w: 18, h: 12, kind: 'BED', ownerId: null }
      );
      break;
    }
    case 'GAME_039': {
      // EATING: food plates
      p0.x = 28; p0.y = 60; p1.x = 124; p1.y = 60;
      for (let i = 0; i < 6; i++) {
        ctx.modeData.items.push({
          id: ctx.allocId(),
          x: 20 + Math.floor(ctx.rand() * 118),
          y: 16 + Math.floor(ctx.rand() * 86),
          kind: 'FOOD',
          value: i === 5 ? -1 : (i % 3) + 1,
          ownerId: null,
          state: 0,
          timer: 0,
        });
      }
      break;
    }
    case 'GAME_040': {
      // HIDE: seeker vs hider + pillars
      p0.x = 18; p0.y = 18; p1.x = 132; p1.y = 94;
      ctx.modeData.hideSeeker = 0;
      ctx.modeData.hidePrepTimer = 3.0;
      ctx.obstacles.push(
        { id: ctx.allocId(), x: 46, y: 30, w: 14, h: 24, kind: 'WALL' },
        { id: ctx.allocId(), x: 96, y: 30, w: 14, h: 24, kind: 'WALL' },
        { id: ctx.allocId(), x: 70, y: 70, w: 20, h: 14, kind: 'WALL' }
      );
      break;
    }
    case 'GAME_041': {
      // PHOTO: moving subjects
      p0.x = 30; p0.y = 90; p1.x = 120; p1.y = 90;
      for (let i = 0; i < 3; i++) {
        ctx.modeData.npcs.push({
          id: ctx.allocId(),
          x: 30 + i * 45,
          y: 30 + (i % 2) * 30,
          vx: (i % 2 === 0 ? 1 : -1) * 36,
          vy: 22,
          kind: 'CAT',
          state: 0,
          timer: 0,
          targetX: 80,
          targetY: 50,
          value: 2 + (i === 1 ? 2 : 0),
        });
      }
      break;
    }
    case 'GAME_042': {
      // BALANCE: seesaw beam
      p0.x = 46; p0.y = 54; p0.grounded = true;
      p1.x = 106; p1.y = 54; p1.grounded = true;
      ctx.modeData.balanceTilt = 0;
      break;
    }
    case 'GAME_043': {
      // CAT: wandering cats + treats
      p0.x = 24; p0.y = 60; p1.x = 128; p1.y = 60;
      for (let i = 0; i < 5; i++) {
        ctx.modeData.npcs.push({
          id: ctx.allocId(),
          x: 40 + (i % 3) * 35,
          y: 26 + Math.floor(i / 3) * 52,
          vx: (ctx.rand() - 0.5) * 44,
          vy: (ctx.rand() - 0.5) * 44,
          kind: 'CAT',
          state: 0,
          timer: 0,
          targetX: 80,
          targetY: 60,
          value: 2,
        });
      }
      break;
    }
    case 'GAME_044': {
      // AUCTION: in-game coins & bidding
      p0.points = 20; p1.points = 20; // Starting auction bank
      p0.carryData = 3; p1.carryData = 3; // Current bid amount
      p0.bCooldown = 0; p1.bCooldown = 0; // Carry locked flag in carryKind='LOCKED'
      p0.carryKind = ''; p1.carryKind = '';
      ctx.modeData.auctionItemValue = 4 + Math.floor(ctx.rand() * 8);
      ctx.modeData.auctionBids = [0, 0];
      ctx.modeData.auctionPhaseTimer = 7.0;
      break;
    }
    case 'GAME_045': {
      // TERRITORY: 20x15 paint grid
      p0.x = 20; p0.y = 60; p1.x = 132; p1.y = 60;
      ctx.modeData.territory = {
        cols: GRID_COLS,
        rows: GRID_ROWS,
        cells: Array.from({ length: GRID_COLS * GRID_ROWS }, () => -1),
      };
      paintTerritoryRadius(ctx, p0.x, p0.y, 0, 1);
      paintTerritoryRadius(ctx, p1.x, p1.y, 1, 1);
      break;
    }
    case 'GAME_046': {
      // SURVIVAL: natural disasters
      p0.x = 40; p0.y = 60; p1.x = 112; p1.y = 60;
      p0.alive = true; p1.alive = true;
      ctx.modeData.weatherKind = 'METEOR';
      ctx.modeData.weatherTimer = 8.0;
      ctx.modeData.weatherDir = 1;
      break;
    }
    case 'GAME_047': {
      // ELEVATOR: 10F building
      p0.x = 24; p0.y = 104; p0.grounded = true;
      p1.x = 128; p1.y = 104; p1.grounded = true;
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 46, y: 90, vy: -30, kind: 'ELV', value: 0, ownerId: null, state: 0, timer: 0 },
        { id: ctx.allocId(), x: 96, y: 30, vy: 30, kind: 'ELV', value: 0, ownerId: null, state: 0, timer: 0 }
      );
      break;
    }
    case 'GAME_048': {
      // TRAIN: railway tracks, switches, passengers
      p0.x = 16; p0.y = 32; p0.vx = 48; p0.vy = 0; p0.carryData = 0;
      p1.x = 140; p1.y = 84; p1.vx = -48; p1.vy = 0; p1.carryData = 0;
      ctx.modeData.trainSwitches = [0, 0, 0];
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 76, y: 32, kind: 'PASSENGER', value: 3, ownerId: null, state: 0, timer: 0 },
        { id: ctx.allocId(), x: 76, y: 84, kind: 'PASSENGER', value: 3, ownerId: null, state: 0, timer: 0 },
        { id: ctx.allocId(), x: 140, y: 32, kind: 'STATION', value: 3, ownerId: 0, state: 0, timer: 0, label: 'ST1' },
        { id: ctx.allocId(), x: 16, y: 84, kind: 'STATION', value: 3, ownerId: 1, state: 0, timer: 0, label: 'ST2' }
      );
      break;
    }
    case 'GAME_049': {
      // TOWER: crane stacking
      p0.x = 36; p0.y = 14;
      p1.x = 114; p1.y = 14;
      ctx.modeData.towerBlocks = [];
      ctx.modeData.towerHoldTimers = [0, 0];
      break;
    }
  }
}

export function paintTerritoryRadius(
  ctx: ModeEngineContext,
  px: number,
  py: number,
  ownerId: 0 | 1,
  cellRadius = 0
): void {
  const ter = ctx.modeData.territory;
  if (!ter) return;
  const cc = clamp(Math.floor((px + 3) / TILE_SIZE), 0, ter.cols - 1);
  const cr = clamp(Math.floor((py + 3) / TILE_SIZE), 0, ter.rows - 1);
  for (let dr = -cellRadius; dr <= cellRadius; dr++) {
    for (let dc = -cellRadius; dc <= cellRadius; dc++) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc >= 0 && nc < ter.cols && nr >= 0 && nr < ter.rows) {
        ter.cells[nr * ter.cols + nc] = ownerId;
      }
    }
  }
  let s0 = 0;
  let s1 = 0;
  for (const c of ter.cells) {
    if (c === 0) s0++;
    else if (c === 1) s1++;
  }
  ctx.players[0].points = s0;
  ctx.players[1].points = s1;
}

export function stepSpecialModes(
  ctx: ModeEngineContext,
  inputs: [PlayerInput, PlayerInput],
  dt: number
): void {
  const p0 = ctx.players[0];
  const p1 = ctx.players[1];
  const items = ctx.modeData.items ?? [];

  switch (ctx.gameRomId) {
    case 'GAME_037': {
      // BUTTON: 10 pts target
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        movePlayerTopDown(ctx, p, inp, dt, 66, false);
        for (const btn of items) {
          if (btn.kind !== 'BTN') continue;
          if (rectsOverlap(p.x, p.y, p.w, p.h, btn.x - 4, btn.y - 4, 10, 10) && (justPressedB(p, inp) || ctx.tick % 4 === 0)) {
            p.points += btn.state * ctx.rules.valueMultiplier;
            btn.x = 20 + Math.floor(ctx.rand() * 118);
            btn.y = 18 + Math.floor(ctx.rand() * 82);
            ctx.events.push({ type: 'score' });
            ctx.spawnParticles(btn.x, btn.y, 6, 3);
            if (p.points >= 10) {
              ctx.endRoundWithWinner(id, '10PT BUTTON');
              return;
            }
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'BUTTON SCORE');
      }
      return;
    }

    case 'GAME_038': {
      // SLEEP: sleep in bed while B held; wake up if stunned/hit
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        movePlayerTopDown(ctx, p, inp, dt, 58, false);
        const inBed = ctx.obstacles.some(
          (o) => o.kind === 'BED' && rectsOverlap(p.x, p.y, p.w, p.h, o.x, o.y, o.w, o.h)
        );
        if (inBed && inp.b && p.stunTimer <= 0) {
          p.carryKind = 'SLEEPING';
          p.progress += 22 * dt * ctx.rules.valueMultiplier;
          p.points = Math.floor(p.progress / 10);
          if (ctx.tick % 20 === 0) ctx.events.push({ type: 'heal' });
        } else {
          p.carryKind = '';
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'BEST SLEEP');
      }
      return;
    }

    case 'GAME_039': {
      // EATING
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const dash = inp.b && p.stamina > 10 ? 1.45 : 1.0;
        if (inp.b && p.stamina > 10) p.stamina -= 35 * dt;
        else p.stamina = Math.min(100, p.stamina + 18 * dt);
        movePlayerTopDown(ctx, p, inp, dt, 62 * dash, false);

        if (ctx.rules.attractObjects) {
          for (const f of items) {
            const d = Math.hypot(p.x - f.x, p.y - f.y);
            if (d > 4 && d < 40) {
              f.x += ((p.x - f.x) / d) * 32 * dt;
              f.y += ((p.y - f.y) / d) * 32 * dt;
            }
          }
        }

        for (let i = items.length - 1; i >= 0; i--) {
          const f = items[i];
          if (rectsOverlap(p.x, p.y, p.w, p.h, f.x - 3, f.y - 3, 8, 8)) {
            p.points = Math.max(0, p.points + f.value * ctx.rules.valueMultiplier);
            ctx.events.push({ type: f.value > 0 ? 'coin' : 'hit' });
            f.x = 18 + Math.floor(ctx.rand() * 120);
            f.y = 16 + Math.floor(ctx.rand() * 88);
            f.value = ctx.rand() < 0.14 ? -1 : 1 + Math.floor(ctx.rand() * 3);
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'FULLNESS WIN');
      }
      return;
    }

    case 'GAME_040': {
      // HIDE: swap seeker/hider
      const seekerId = ctx.modeData.hideSeeker ?? 0;
      const hiderId: 0 | 1 = seekerId === 0 ? 1 : 0;
      if (ctx.modeData.hidePrepTimer && ctx.modeData.hidePrepTimer > 0) {
        ctx.modeData.hidePrepTimer = Math.max(0, ctx.modeData.hidePrepTimer - dt);
      }

      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        if (id === seekerId && (ctx.modeData.hidePrepTimer ?? 0) > 0) continue;
        const speed = id === seekerId ? 68 : 60;
        movePlayerTopDown(ctx, p, inp, dt, speed, false);
        for (const ob of ctx.obstacles) {
          if (rectsOverlap(p.x, p.y, p.w, p.h, ob.x, ob.y, ob.w, ob.h)) {
            p.x = clamp(p.x - p.vx * dt, 4, ARENA_W - 12);
            p.y = clamp(p.y - p.vy * dt, 4, ARENA_H - 12);
          }
        }
      }

      const seeker = ctx.players[seekerId];
      const hider = ctx.players[hiderId];
      if ((ctx.modeData.hidePrepTimer ?? 0) <= 0) {
        if (ctx.tick % 30 === 0) hider.points += 1 * ctx.rules.valueMultiplier;
        if (
          Math.hypot(seeker.x - hider.x, seeker.y - hider.y) < 16 &&
          justPressedB(seeker, inputs[seekerId])
        ) {
          seeker.points += 5 * ctx.rules.valueMultiplier;
          ctx.events.push({ type: 'score' });
          ctx.modeData.hideSeeker = hiderId;
          ctx.modeData.hidePrepTimer = 2.5;
          p0.x = 18; p0.y = 18; p1.x = 132; p1.y = 94;
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'HIDE & SEEK');
      }
      return;
    }

    case 'GAME_041': {
      // PHOTO: snap moving subjects
      for (const npc of ctx.modeData.npcs ?? []) {
        npc.x += npc.vx * dt;
        npc.y += npc.vy * dt;
        if (npc.x < 12 || npc.x > ARENA_W - 18) npc.vx = -npc.vx;
        if (npc.y < 14 || npc.y > ARENA_H - 20) npc.vy = -npc.vy;
      }
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        movePlayerTopDown(ctx, p, inp, dt, 64, false);
        if (justPressedB(p, inp) && p.bCooldown <= 0) {
          p.bCooldown = 0.65;
          ctx.screenFlash = 0.1;
          ctx.events.push({ type: 'select' });
          let best = 0;
          for (const npc of ctx.modeData.npcs ?? []) {
            const d = Math.hypot(npc.x - p.x, npc.y - p.y);
            if (d < 34) {
              best = Math.max(best, d < 14 ? npc.value + 1 : npc.value);
            }
          }
          const other = ctx.players[id === 0 ? 1 : 0];
          if (Math.hypot(other.x - p.x, other.y - p.y) < 26) best = Math.max(best, 2);
          if (best > 0) {
            p.points += best * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'PHOTO SCORE');
      }
      return;
    }

    case 'GAME_042': {
      // BALANCE: seesaw beam
      let tilt = ctx.modeData.balanceTilt ?? 0;
      let torque = 0;
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
        p.vx += (moveX * 64 + tilt * (ctx.rules.iceFriction ? 95 : 58) - p.vx) * Math.min(1, dt * 6);
        if (p.grounded && inp.up) {
          p.vy = -110;
          p.grounded = false;
          ctx.events.push({ type: 'jump' });
        }
        p.vy += 260 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const beamY = 64 + ((p.x - 80) / 60) * tilt * 24;
        if (p.x >= 18 && p.x <= 138 && p.y + p.h >= beamY && p.vy >= 0 && p.y < beamY + 10) {
          p.y = beamY - p.h;
          p.vy = 0;
          p.grounded = true;
          torque += ((p.x - 80) / 60) * (p.scale > 1.2 ? 1.8 : 1.0);
        }

        if (justPressedB(p, inp) && p.bCooldown <= 0) {
          p.bCooldown = 0.5;
          const other = ctx.players[id === 0 ? 1 : 0];
          if (Math.hypot(other.x - p.x, other.y - p.y) < 16) {
            other.vx += (other.x >= p.x ? 1 : -1) * 95;
            ctx.events.push({ type: 'tackle' });
          }
        }
      }
      ctx.modeData.balanceTilt = clamp(tilt + (torque * 0.8 - tilt * 0.5) * dt, -1, 1);

      const p0Fall = p0.y > 112;
      const p1Fall = p1.y > 112;
      if (p0Fall && p1Fall) ctx.endRoundWithWinner('DRAW', 'BOTH FELL');
      else if (p1Fall) ctx.endRoundWithWinner(0, 'BALANCE WIN');
      else if (p0Fall) ctx.endRoundWithWinner(1, 'BALANCE WIN');
      else if (ctx.roundTimeLeft <= 0) {
        const d0 = Math.abs(p0.x - 80);
        const d1 = Math.abs(p1.x - 80);
        ctx.endRoundWithWinner(d0 < d1 ? 0 : d1 < d0 ? 1 : 'DRAW', 'CENTER BALANCE');
      }
      return;
    }

    case 'GAME_043': {
      // CAT: ATTRACT & REPEL chaos
      for (const npc of ctx.modeData.npcs ?? []) {
        if (ctx.rules.attractObjects) {
          for (const p of ctx.players) {
            const d = Math.hypot(p.x - npc.x, p.y - npc.y);
            if (d > 6 && d < 52) {
              npc.vx += ((p.x - npc.x) / d) * 45 * dt;
              npc.vy += ((p.y - npc.y) / d) * 45 * dt;
            }
          }
        }
        npc.x += npc.vx * dt;
        npc.y += npc.vy * dt;
        if (npc.x < 10 || npc.x > ARENA_W - 14) npc.vx = -npc.vx;
        if (npc.y < 14 || npc.y > ARENA_H - 14) npc.vy = -npc.vy;
        npc.vx = clamp(npc.vx, -65, 65);
        npc.vy = clamp(npc.vy, -65, 65);
      }
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        movePlayerTopDown(ctx, p, inp, dt, 64, false);
        if (justPressedB(p, inp) && p.bCooldown <= 0) {
          p.bCooldown = 0.45;
          ctx.events.push({ type: 'coin' });
          for (const npc of ctx.modeData.npcs ?? []) {
            if (Math.hypot(npc.x - p.x, npc.y - p.y) < 18) {
              p.points += npc.value * ctx.rules.valueMultiplier;
              ctx.events.push({ type: 'score' });
              npc.vx = (ctx.rand() - 0.5) * 90;
              npc.vy = (ctx.rand() - 0.5) * 90;
            }
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'CAT AFFECTION');
      }
      return;
    }

    case 'GAME_044': {
      // AUCTION: bid coins for item value
      ctx.modeData.auctionPhaseTimer = (ctx.modeData.auctionPhaseTimer ?? 7) - dt;
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        if (p.carryKind === 'LOCKED') continue;
        const dir = justPressedDir(p, inp);
        const curBid = p.carryData ?? 0;
        if (dir.up) { p.carryData = clamp(curBid + 1, 0, p.points); ctx.events.push({ type: 'select' }); }
        if (dir.down) { p.carryData = clamp(curBid - 1, 0, p.points); ctx.events.push({ type: 'select' }); }
        if (justPressedB(p, inp)) {
          p.carryKind = 'LOCKED';
          ctx.events.push({ type: 'turn_move' });
        }
      }
      if ((p0.carryKind === 'LOCKED' && p1.carryKind === 'LOCKED') || (ctx.modeData.auctionPhaseTimer ?? 0) <= 0) {
        const b0 = p0.carryData ?? 0;
        const b1 = p1.carryData ?? 0;
        const val = (ctx.modeData.auctionItemValue ?? 6) * ctx.rules.valueMultiplier;
        if (b0 > b1 && p0.points >= b0) {
          p0.points += val - b0;
          ctx.events.push({ type: 'score' });
        } else if (b1 > b0 && p1.points >= b1) {
          p1.points += val - b1;
          ctx.events.push({ type: 'score' });
        }
        p0.carryKind = ''; p1.carryKind = '';
        p0.carryData = Math.min(3, p0.points);
        p1.carryData = Math.min(3, p1.points);
        ctx.modeData.auctionItemValue = 4 + Math.floor(ctx.rand() * 9);
        ctx.modeData.auctionPhaseTimer = 7.0;
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'AUCTION PROFIT');
      }
      return;
    }

    case 'GAME_045': {
      // TERRITORY: paint tiles on walk & dash
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const dash = justPressedB(p, inp) && p.bCooldown <= 0;
        if (dash) {
          p.bCooldown = 0.65;
          p.boostTimer = Math.max(p.boostTimer, 0.35);
          paintTerritoryRadius(ctx, p.x, p.y, id, 1);
          ctx.events.push({ type: 'build' });
        }
        movePlayerTopDown(ctx, p, inp, dt, 66, false);
        paintTerritoryRadius(ctx, p.x, p.y, id, 0);
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'TERRITORY AREA');
      }
      return;
    }

    case 'GAME_046': {
      // SURVIVAL: rotating disasters
      ctx.modeData.weatherTimer = (ctx.modeData.weatherTimer ?? 8) - dt;
      if ((ctx.modeData.weatherTimer ?? 0) <= 0) {
        const kinds: ('METEOR' | 'WIND' | 'FLOOD' | 'LIGHTNING')[] = ['METEOR', 'WIND', 'FLOOD', 'LIGHTNING'];
        const cur = ctx.modeData.weatherKind ?? 'METEOR';
        ctx.modeData.weatherKind = kinds[(kinds.indexOf(cur as typeof kinds[number]) + 1) % kinds.length];
        ctx.modeData.weatherTimer = 8.0;
        ctx.modeData.weatherDir = ctx.rand() < 0.5 ? -1 : 1;
      }

      if (ctx.tick % 24 === 0 && (ctx.modeData.weatherKind === 'METEOR' || ctx.modeData.weatherKind === 'LIGHTNING')) {
        items.push({
          id: ctx.allocId(),
          x: 16 + Math.floor(ctx.rand() * 128),
          y: 16 + Math.floor(ctx.rand() * 88),
          kind: 'HAZARD',
          value: 1,
          ownerId: null,
          state: 0,
          timer: 1.2,
        });
      }

      for (let i = items.length - 1; i >= 0; i--) {
        const h = items[i];
        h.timer -= dt;
        if (h.timer <= 0) {
          ctx.spawnParticles(h.x, h.y, 6, 3);
          ctx.events.push({ type: 'explode' });
          for (const p of ctx.players) {
            if (p.alive && p.invulnTimer <= 0 && Math.hypot(p.x + 4 - h.x, p.y + 4 - h.y) < 16) {
              p.hp = Math.max(0, p.hp - 1);
              p.invulnTimer = 1.0;
              ctx.events.push({ type: 'hit' });
              if (p.hp <= 0) p.alive = false;
            }
          }
          items.splice(i, 1);
        }
      }

      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        if (!p.alive) continue;
        const inp = inputs[id];
        if (justPressedB(p, inp) && p.bCooldown <= 0) {
          p.bCooldown = 0.8;
          p.invulnTimer = 0.45;
          p.boostTimer = 0.3;
          ctx.events.push({ type: 'jump' });
        }
        movePlayerTopDown(ctx, p, inp, dt, 62, false);
        if (ctx.modeData.weatherKind === 'WIND') {
          p.x = clamp(p.x + (ctx.modeData.weatherDir ?? 1) * 28 * dt, 4, ARENA_W - 12);
        }
        if (ctx.modeData.weatherKind === 'FLOOD' && p.y > 92 && p.invulnTimer <= 0) {
          p.hp = Math.max(0, p.hp - 1);
          p.invulnTimer = 1.2;
          if (p.hp <= 0) p.alive = false;
        }
        p.points = p.hp;
      }

      if (!p0.alive && !p1.alive) ctx.endRoundWithWinner('DRAW', 'BOTH LOST');
      else if (!p1.alive) ctx.endRoundWithWinner(0, 'SURVIVED');
      else if (!p0.alive) ctx.endRoundWithWinner(1, 'SURVIVED');
      else if (ctx.roundTimeLeft <= 0) {
        const w = p0.hp > p1.hp ? 0 : p1.hp > p0.hp ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'SURVIVAL TIME UP');
      }
      return;
    }

    case 'GAME_047': {
      // ELEVATOR: shafts & stairs to top y <= 14
      for (const elv of items) {
        if (elv.kind !== 'ELV') continue;
        elv.y += (elv.vy ?? 28) * dt;
        if (elv.y <= 16) { elv.y = 16; elv.vy = 28; }
        if (elv.y >= 106) { elv.y = 106; elv.vy = -28; }
      }
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        if (p.stunTimer > 0) continue;
        const mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
        p.x = clamp(p.x + mx * 60 * dt, 4, ARENA_W - 12);

        const riding = items.find(
          (e) => e.kind === 'ELV' && Math.abs(p.x - e.x) < 12 && Math.abs(p.y - e.y) < 12
        );
        if (riding) {
          p.y = clamp(riding.y + ((inp.down ? 1 : 0) - (inp.up ? 1 : 0)) * 20 * dt, 10, 106);
        } else {
          // Side stairs near x <= 20 or x >= 134
          if ((p.x <= 22 || p.x >= 130) && (inp.up || inp.down)) {
            p.y = clamp(p.y + ((inp.down ? 1 : 0) - (inp.up ? 1 : 0)) * 34 * dt, 10, 106);
          }
        }
        p.progress = clamp(Math.round(((106 - p.y) / 96) * 1000), 0, 1000);
        if (p.y <= 14) {
          ctx.endRoundWithWinner(id, 'ROOFTOP EXIT');
          return;
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.y < p1.y ? 0 : p1.y < p0.y ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'HIGHEST FLOOR');
      }
      return;
    }

    case 'GAME_048': {
      // TRAIN: moving railway cars + track switches + passengers
      const switches = ctx.modeData.trainSwitches ?? [0, 0, 0];
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        if (justPressedB(p, inp)) {
          switches[id % switches.length] = switches[id % switches.length] === 0 ? 1 : 0;
          ctx.events.push({ type: 'select' });
        }
        const dirX = p.vx >= 0 ? 1 : -1;
        const spd = (inp.up ? 64 : 44) * (p.boostTimer > 0 ? 1.35 : 1);
        p.x += dirX * spd * dt;
        if (p.x >= 146) { p.x = 146; p.vx = -spd; }
        if (p.x <= 10) { p.x = 10; p.vx = spd; }
        // Junction switch shifts track Y at center x=72..88
        if (p.x > 72 && p.x < 88) {
          p.y = switches[0] === 0 ? (id === 0 ? 32 : 84) : 58;
        } else {
          p.y = id === 0 ? 32 : 84;
        }

        for (const it of items) {
          if (it.kind === 'PASSENGER' && Math.hypot(p.x - it.x, p.y - it.y) < 12 && !p.carryKind) {
            p.carryKind = 'PSG';
            it.x = 30 + Math.floor(ctx.rand() * 100);
            ctx.events.push({ type: 'coin' });
          } else if (it.kind === 'STATION' && p.carryKind === 'PSG' && Math.hypot(p.x - it.x, p.y - it.y) < 14) {
            p.carryKind = '';
            p.points += it.value * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'RAILWAY SCORE');
      }
      return;
    }

    case 'GAME_049': {
      // TOWER: stack blocks & hold target height 3s
      const towers = ctx.modeData.towerBlocks ?? [];
      const holds = ctx.modeData.towerHoldTimers ?? [0, 0];

      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const minX = id === 0 ? 12 : 88;
        const maxX = id === 0 ? 64 : 140;
        const baseX = id === 0 ? 40 : 116;

        p.x = clamp(p.x + ((inp.right ? 1 : 0) - (inp.left ? 1 : 0)) * 55 * dt, minX, maxX);
        const myBlocks = towers.filter((b) => b.ownerId === id);

        if (justPressedB(p, inp) && p.bCooldown <= 0) {
          p.bCooldown = 0.45;
          const stackTopY = 108 - myBlocks.length * 10;
          const prevX = myBlocks.length > 0 ? myBlocks[myBlocks.length - 1].x : baseX;
          if (Math.abs(p.x - prevX) > 12) {
            // Unstable drop collapses top 2 blocks!
            for (let k = 0; k < 2; k++) {
              let idx = -1;
              for (let ti = towers.length - 1; ti >= 0; ti--) {
                if (towers[ti].ownerId === id) {
                  idx = ti;
                  break;
                }
              }
              if (idx >= 0) towers.splice(idx, 1);
            }
            ctx.events.push({ type: 'break' });
          } else {
            towers.push({ ownerId: id, x: p.x, y: stackTopY, w: 18, h: 10 });
            ctx.events.push({ type: 'build' });
          }
        }

        const heightCount = towers.filter((b) => b.ownerId === id).length;
        p.points = heightCount;
        if (heightCount >= 6) {
          holds[id] += dt;
          if (holds[id] >= 3.0) {
            ctx.endRoundWithWinner(id, 'TOWER STABLE 3S');
            return;
          }
        } else {
          holds[id] = 0;
        }
      }
      ctx.modeData.towerBlocks = towers;
      ctx.modeData.towerHoldTimers = holds;
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'TALLEST TOWER');
      }
      return;
    }
  }
}
