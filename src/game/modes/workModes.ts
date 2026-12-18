import { ARENA_H, ARENA_W, PlayerInput } from '../types';
import {
  ModeEngineContext,
  clamp,
  justPressedB,
  movePlayerTopDown,
  rectsOverlap,
} from './shared';

export function initWorkWorld(ctx: ModeEngineContext): void {
  const p0 = ctx.players[0];
  const p1 = ctx.players[1];
  ctx.obstacles = [];
  ctx.modeData.items = [];
  ctx.modeData.npcs = [];

  p0.x = 24; p0.y = 60; p0.carryKind = ''; p0.carryData = 0; p0.points = 0;
  p1.x = 128; p1.y = 60; p1.carryKind = ''; p1.carryData = 0; p1.points = 0;

  switch (ctx.gameRomId) {
    case 'GAME_019': {
      // COOKING: Crates, Stoves, Serving Counter
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 20, y: 24, kind: 'CRATE', value: 1, ownerId: null, state: 0, timer: 0, label: 'ING' },
        { id: ctx.allocId(), x: 20, y: 92, kind: 'CRATE', value: 1, ownerId: null, state: 0, timer: 0, label: 'ING' },
        { id: ctx.allocId(), x: 76, y: 36, kind: 'STOVE', value: 1, ownerId: null, state: 0, timer: 0, label: 'PAN' },
        { id: ctx.allocId(), x: 76, y: 80, kind: 'STOVE', value: 1, ownerId: null, state: 0, timer: 0, label: 'PAN' },
        { id: ctx.allocId(), x: 138, y: 58, kind: 'SERVE', value: 3, ownerId: null, state: 0, timer: 0, label: 'OUT' }
      );
      break;
    }
    case 'GAME_020': {
      // DELIVERY: Depot + 4 delivery houses
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 76, y: 58, kind: 'DEPOT', value: 1, ownerId: null, state: 0, timer: 0, label: 'PKG' },
        { id: ctx.allocId(), x: 16, y: 18, kind: 'HOUSE', value: 3, ownerId: null, state: 1, timer: 0, label: 'H1' },
        { id: ctx.allocId(), x: 136, y: 18, kind: 'HOUSE', value: 3, ownerId: null, state: 2, timer: 0, label: 'H2' },
        { id: ctx.allocId(), x: 16, y: 98, kind: 'HOUSE', value: 3, ownerId: null, state: 3, timer: 0, label: 'H3' },
        { id: ctx.allocId(), x: 136, y: 98, kind: 'HOUSE', value: 3, ownerId: null, state: 4, timer: 0, label: 'H4' }
      );
      break;
    }
    case 'GAME_021': {
      // CLEANING: Trash piles + dust chutes
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 12, y: 58, kind: 'CHUTE', value: 1, ownerId: 0, state: 0, timer: 0, label: 'BIN' },
        { id: ctx.allocId(), x: 142, y: 58, kind: 'CHUTE', value: 1, ownerId: 1, state: 0, timer: 0, label: 'BIN' }
      );
      for (let i = 0; i < 8; i++) {
        ctx.modeData.items.push({
          id: ctx.allocId(),
          x: 28 + Math.floor(ctx.rand() * 100),
          y: 16 + Math.floor(ctx.rand() * 88),
          kind: 'TRASH',
          value: 1,
          ownerId: null,
          state: 0,
          timer: 0,
        });
      }
      break;
    }
    case 'GAME_022': {
      // SHOP: Wholesale + 2 shop shelves + NPC buyers
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 76, y: 94, kind: 'WHOLESALE', value: 1, ownerId: null, state: 0, timer: 0, label: 'BUY' },
        { id: ctx.allocId(), x: 30, y: 26, kind: 'SHELF', value: 2, ownerId: 0, state: 2, timer: 0, label: 'P1' },
        { id: ctx.allocId(), x: 124, y: 26, kind: 'SHELF', value: 2, ownerId: 1, state: 2, timer: 0, label: 'P2' }
      );
      ctx.modeData.npcs.push(
        { id: ctx.allocId(), x: 60, y: 52, vx: 0, vy: 0, kind: 'CUSTOMER', state: 0, timer: 1.5, targetX: 30, targetY: 32, value: 3 },
        { id: ctx.allocId(), x: 100, y: 52, vx: 0, vy: 0, kind: 'CUSTOMER', state: 0, timer: 1.8, targetX: 124, targetY: 32, value: 3 }
      );
      break;
    }
    case 'GAME_023': {
      // CONSTRUCTION: Materials + Blueprints
      for (let i = 0; i < 4; i++) {
        ctx.modeData.items.push({
          id: ctx.allocId(),
          x: 24 + (i % 2) * 106,
          y: 20 + Math.floor(i / 2) * 76,
          kind: 'MAT',
          value: 1,
          ownerId: null,
          state: 0,
          timer: 0,
        });
      }
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 54, y: 56, kind: 'SITE', value: 4, ownerId: 0, state: 0, timer: 0, label: 'B1' },
        { id: ctx.allocId(), x: 100, y: 56, kind: 'SITE', value: 4, ownerId: 1, state: 0, timer: 0, label: 'B2' }
      );
      break;
    }
    case 'GAME_024': {
      // FACTORY: Input -> Machine -> Conveyor -> Sell Gate (capped items)
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 20, y: 58, kind: 'INPUT', value: 1, ownerId: null, state: 0, timer: 0, label: 'RAW' },
        { id: ctx.allocId(), x: 74, y: 58, kind: 'MACHINE', value: 2, ownerId: null, state: 0, timer: 0, label: 'MCH' },
        { id: ctx.allocId(), x: 138, y: 58, kind: 'SELLGATE', value: 3, ownerId: null, state: 0, timer: 0, label: 'OUT' }
      );
      break;
    }
    case 'GAME_025': {
      // POSTMAN: Office + 4 numbered mailboxes
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 76, y: 98, kind: 'POST_OFFICE', value: 1, ownerId: null, state: 0, timer: 0, label: 'PO' },
        { id: ctx.allocId(), x: 18, y: 18, kind: 'MAILBOX', value: 3, ownerId: null, state: 1, timer: 0, label: 'M1' },
        { id: ctx.allocId(), x: 60, y: 18, kind: 'MAILBOX', value: 3, ownerId: null, state: 2, timer: 0, label: 'M2' },
        { id: ctx.allocId(), x: 98, y: 18, kind: 'MAILBOX', value: 3, ownerId: null, state: 3, timer: 0, label: 'M3' },
        { id: ctx.allocId(), x: 138, y: 18, kind: 'MAILBOX', value: 3, ownerId: null, state: 4, timer: 0, label: 'M4' }
      );
      break;
    }
    case 'GAME_026': {
      // SCHOOL: 4 numbered study stations + Teacher podium
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 76, y: 16, kind: 'PODIUM', value: 2, ownerId: null, state: 0, timer: 0, label: 'T' },
        { id: ctx.allocId(), x: 24, y: 46, kind: 'DESK', value: 2, ownerId: null, state: 1, timer: 0, label: 'A' },
        { id: ctx.allocId(), x: 128, y: 46, kind: 'DESK', value: 2, ownerId: null, state: 0, timer: 0, label: 'B' },
        { id: ctx.allocId(), x: 24, y: 90, kind: 'DESK', value: 2, ownerId: null, state: 0, timer: 0, label: 'C' },
        { id: ctx.allocId(), x: 128, y: 90, kind: 'DESK', value: 2, ownerId: null, state: 0, timer: 0, label: 'D' }
      );
      break;
    }
    case 'GAME_027': {
      // LIBRARY: Counter + 4 book shelves
      p0.carryData = 1 + Math.floor(ctx.rand() * 4);
      p1.carryData = 1 + Math.floor(ctx.rand() * 4);
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 76, y: 100, kind: 'LIB_DESK', value: 3, ownerId: null, state: 0, timer: 0, label: 'RET' },
        { id: ctx.allocId(), x: 20, y: 20, kind: 'SHELF_BOOK', value: 1, ownerId: null, state: 1, timer: 0, label: '1' },
        { id: ctx.allocId(), x: 56, y: 20, kind: 'SHELF_BOOK', value: 1, ownerId: null, state: 2, timer: 0, label: '2' },
        { id: ctx.allocId(), x: 96, y: 20, kind: 'SHELF_BOOK', value: 1, ownerId: null, state: 3, timer: 0, label: '3' },
        { id: ctx.allocId(), x: 134, y: 20, kind: 'SHELF_BOOK', value: 1, ownerId: null, state: 4, timer: 0, label: '4' }
      );
      break;
    }
    case 'GAME_028': {
      // FIREFIGHTER: Safe exit + fires + rescue NPCs
      ctx.modeData.items.push(
        { id: ctx.allocId(), x: 76, y: 100, kind: 'SAFE_ZONE', value: 4, ownerId: null, state: 0, timer: 0, label: 'SAFE' }
      );
      for (let i = 0; i < 4; i++) {
        ctx.obstacles.push({
          id: ctx.allocId(),
          x: 24 + i * 32,
          y: 26 + (i % 2) * 38,
          w: 10,
          h: 10,
          kind: 'FIRE',
          hp: 2,
        });
      }
      ctx.modeData.npcs.push(
        { id: ctx.allocId(), x: 32, y: 22, vx: 0, vy: 0, kind: 'RESCUE', state: 0, timer: 0, targetX: 76, targetY: 100, value: 4 },
        { id: ctx.allocId(), x: 120, y: 24, vx: 0, vy: 0, kind: 'RESCUE', state: 0, timer: 0, targetX: 76, targetY: 100, value: 4 }
      );
      break;
    }
  }
}

export function stepWorkModes(
  ctx: ModeEngineContext,
  inputs: [PlayerInput, PlayerInput],
  dt: number
): void {
  const items = ctx.modeData.items ?? [];
  const p0 = ctx.players[0];
  const p1 = ctx.players[1];

  for (const id of [0, 1] as const) {
    const p = ctx.players[id];
    const inp = inputs[id];
    movePlayerTopDown(ctx, p, inp, dt, 64, false);

    // ATTRACT passive helper for loose items
    if (ctx.rules.attractObjects) {
      for (const it of items) {
        if (['TRASH', 'MAT', 'DROPPED_PKG', 'PRODUCT'].includes(it.kind)) {
          const dx = p.x - it.x;
          const dy = p.y - it.y;
          const d = Math.hypot(dx, dy);
          if (d > 4 && d < 42) {
            it.x += (dx / d) * 34 * dt;
            it.y += (dy / d) * 34 * dt;
          }
        }
      }
    }

    if (!justPressedB(p, inp) || p.stunTimer > 0) continue;

    switch (ctx.gameRomId) {
      case 'GAME_019': {
        // COOKING
        const near = items.find((it) => Math.hypot(it.x - p.x, it.y - p.y) < 18);
        if (!near) break;
        if (near.kind === 'CRATE' && !p.carryKind) {
          p.carryKind = 'RAW';
          ctx.events.push({ type: 'select' });
        } else if (near.kind === 'STOVE' && p.carryKind === 'RAW') {
          p.carryKind = 'COOKED';
          ctx.events.push({ type: 'heal' });
          ctx.spawnParticles(near.x + 4, near.y + 4, 4, 2);
        } else if (near.kind === 'SERVE' && p.carryKind === 'COOKED') {
          p.carryKind = '';
          p.points += 3 * ctx.rules.valueMultiplier;
          ctx.events.push({ type: 'score' });
        }
        break;
      }

      case 'GAME_020': {
        // DELIVERY
        const near = items.find((it) => Math.hypot(it.x - p.x, it.y - p.y) < 18);
        if (!near) break;
        if (near.kind === 'DROPPED_PKG' && !p.carryKind) {
          p.carryKind = 'PKG';
          p.carryData = near.state;
          const idx = items.indexOf(near);
          if (idx >= 0) items.splice(idx, 1);
          ctx.events.push({ type: 'coin' });
        } else if (near.kind === 'DEPOT' && !p.carryKind) {
          p.carryKind = 'PKG';
          p.carryData = 1 + Math.floor(ctx.rand() * 4);
          ctx.events.push({ type: 'select' });
        } else if (near.kind === 'HOUSE' && p.carryKind === 'PKG' && near.state === p.carryData) {
          p.carryKind = '';
          p.carryData = 0;
          p.points += 3 * ctx.rules.valueMultiplier;
          ctx.events.push({ type: 'score' });
          ctx.spawnParticles(near.x + 4, near.y + 4, 8, 3);
        }
        break;
      }

      case 'GAME_021': {
        // CLEANING
        const nearTrashIdx = items.findIndex(
          (it) => it.kind === 'TRASH' && Math.hypot(it.x - p.x, it.y - p.y) < 16
        );
        const carried = p.carryData ?? 0;
        if (nearTrashIdx >= 0 && carried < 3) {
          items.splice(nearTrashIdx, 1);
          p.carryKind = 'TRASH';
          p.carryData = carried + 1;
          ctx.events.push({ type: 'coin' });
        } else {
          const nearChute = items.find(
            (it) => it.kind === 'CHUTE' && Math.hypot(it.x - p.x, it.y - p.y) < 18
          );
          if (nearChute && carried > 0) {
            p.points += carried * 2 * ctx.rules.valueMultiplier;
            p.carryData = 0;
            p.carryKind = '';
            ctx.events.push({ type: 'score' });
          }
        }
        break;
      }

      case 'GAME_022': {
        // SHOP
        const near = items.find((it) => Math.hypot(it.x - p.x, it.y - p.y) < 18);
        if (!near) break;
        if (near.kind === 'WHOLESALE' && !p.carryKind) {
          p.carryKind = 'GOODS';
          ctx.events.push({ type: 'select' });
        } else if (near.kind === 'SHELF' && p.carryKind === 'GOODS') {
          p.carryKind = '';
          near.state = Math.min(5, near.state + 2);
          ctx.events.push({ type: 'build' });
        }
        break;
      }

      case 'GAME_023': {
        // CONSTRUCTION
        const nearMatIdx = items.findIndex(
          (it) => it.kind === 'MAT' && Math.hypot(it.x - p.x, it.y - p.y) < 16
        );
        if (nearMatIdx >= 0 && !p.carryKind) {
          items.splice(nearMatIdx, 1);
          p.carryKind = 'MAT';
          ctx.events.push({ type: 'select' });
          break;
        }
        const nearSite = items.find(
          (it) => it.kind === 'SITE' && Math.hypot(it.x - p.x, it.y - p.y) < 18
        );
        if (nearSite && p.carryKind === 'MAT') {
          p.carryKind = '';
          nearSite.state++;
          ctx.events.push({ type: 'build' });
          if (nearSite.state >= 3) {
            nearSite.state = 0;
            p.points += 4 * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
          }
        }
        break;
      }

      case 'GAME_024': {
        // FACTORY: RAW -> MACHINE -> PRODUCT -> SELLGATE
        const near = items.find((it) => Math.hypot(it.x - p.x, it.y - p.y) < 18);
        if (!near) break;
        if (near.kind === 'INPUT' && !p.carryKind) {
          p.carryKind = 'RAW';
          ctx.events.push({ type: 'select' });
        } else if (near.kind === 'MACHINE' && p.carryKind === 'RAW') {
          p.carryKind = '';
          // Spawn moving PRODUCT on conveyor toward sell gate (capped <= 10)
          if (items.filter((i) => i.kind === 'PRODUCT').length < 10) {
            items.push({
              id: ctx.allocId(),
              x: near.x + 10,
              y: near.y + (id === 0 ? -6 : 6),
              vx: 26,
              vy: 0,
              kind: 'PRODUCT',
              value: 2,
              ownerId: id,
              state: 0,
              timer: 0,
            });
          }
          ctx.events.push({ type: 'build' });
        } else if (near.kind === 'PRODUCT' && !p.carryKind) {
          p.carryKind = 'PRODUCT';
          p.carryData = near.value;
          const idx = items.indexOf(near);
          if (idx >= 0) items.splice(idx, 1);
          ctx.events.push({ type: 'coin' });
        } else if (near.kind === 'SELLGATE' && p.carryKind === 'PRODUCT') {
          p.points += (p.carryData || 2) * ctx.rules.valueMultiplier;
          p.carryKind = '';
          p.carryData = 0;
          ctx.events.push({ type: 'score' });
        }
        break;
      }

      case 'GAME_025': {
        // POSTMAN
        const near = items.find((it) => Math.hypot(it.x - p.x, it.y - p.y) < 18);
        if (!near) break;
        if (near.kind === 'POST_OFFICE' && !p.carryKind) {
          p.carryKind = 'MAIL';
          p.carryData = 1 + Math.floor(ctx.rand() * 4);
          ctx.events.push({ type: 'select' });
        } else if (near.kind === 'MAILBOX' && p.carryKind === 'MAIL') {
          if (near.state === p.carryData) {
            p.points += 3 * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
          } else {
            p.points = Math.max(0, p.points - 1);
            ctx.events.push({ type: 'hit' });
          }
          p.carryKind = '';
          p.carryData = 0;
        }
        break;
      }

      case 'GAME_026': {
        // SCHOOL
        const nearDesk = items.find(
          (it) => it.kind === 'DESK' && it.state === 1 && Math.hypot(it.x - p.x, it.y - p.y) < 18
        );
        if (nearDesk && !p.carryKind) {
          p.carryKind = 'HOMEWORK';
          nearDesk.state = 0;
          const desks = items.filter((it) => it.kind === 'DESK');
          const nextDesk = desks[Math.floor(ctx.rand() * desks.length)];
          if (nextDesk) nextDesk.state = 1;
          ctx.events.push({ type: 'select' });
        } else {
          const podium = items.find(
            (it) => it.kind === 'PODIUM' && Math.hypot(it.x - p.x, it.y - p.y) < 18
          );
          if (podium && p.carryKind === 'HOMEWORK') {
            p.carryKind = '';
            p.points += 3 * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
          }
        }
        break;
      }

      case 'GAME_027': {
        // LIBRARY
        const nearShelf = items.find(
          (it) => it.kind === 'SHELF_BOOK' && Math.hypot(it.x - p.x, it.y - p.y) < 18
        );
        if (nearShelf && !p.carryKind && nearShelf.state === p.carryData) {
          p.carryKind = 'BOOK';
          ctx.events.push({ type: 'select' });
        } else {
          const desk = items.find(
            (it) => it.kind === 'LIB_DESK' && Math.hypot(it.x - p.x, it.y - p.y) < 18
          );
          if (desk && p.carryKind === 'BOOK') {
            p.carryKind = '';
            p.carryData = 1 + Math.floor(ctx.rand() * 4);
            p.points += 3 * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
          }
        }
        break;
      }

      case 'GAME_028': {
        // FIREFIGHTER
        const fire = ctx.obstacles.find(
          (o) => o.kind === 'FIRE' && !o.broken && Math.hypot(o.x - p.x, o.y - p.y) < 20
        );
        if (fire) {
          fire.hp = (fire.hp ?? 2) - 1;
          ctx.spawnParticles(fire.x + 4, fire.y + 4, 4, 1);
          ctx.events.push({ type: 'break' });
          if (fire.hp <= 0) {
            fire.broken = true;
            p.points += 2 * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
          }
          break;
        }
        const rescue = (ctx.modeData.npcs ?? []).find(
          (n) => n.kind === 'RESCUE' && n.state === 0 && Math.hypot(n.x - p.x, n.y - p.y) < 16
        );
        if (rescue && !p.carryKind) {
          rescue.state = 1;
          rescue.value = id;
          p.carryKind = 'RESCUE';
          ctx.events.push({ type: 'select' });
          break;
        }
        const safe = items.find(
          (it) => it.kind === 'SAFE_ZONE' && Math.hypot(it.x - p.x, it.y - p.y) < 18
        );
        if (safe && p.carryKind === 'RESCUE') {
          p.carryKind = '';
          p.points += 4 * ctx.rules.valueMultiplier;
          ctx.events.push({ type: 'score' });
        }
        break;
      }
    }
  }

  // Delivery drop-on-stun mechanic (§9)
  if (ctx.gameRomId === 'GAME_020') {
    for (const p of ctx.players) {
      if (p.stunTimer > 0 && p.carryKind === 'PKG') {
        items.push({
          id: ctx.allocId(),
          x: p.x,
          y: p.y,
          kind: 'DROPPED_PKG',
          value: 3,
          ownerId: null,
          state: p.carryData || 1,
          timer: 0,
        });
        p.carryKind = '';
        p.carryData = 0;
      }
    }
  }

  // Periodic mode updates (respawning trash/mats/fires, NPC customers, factory conveyor)
  if (ctx.gameRomId === 'GAME_021' && ctx.tick % 75 === 0) {
    if (items.filter((i) => i.kind === 'TRASH').length < 10) {
      items.push({
        id: ctx.allocId(),
        x: 24 + Math.floor(ctx.rand() * 108),
        y: 14 + Math.floor(ctx.rand() * 90),
        kind: 'TRASH',
        value: 1,
        ownerId: null,
        state: 0,
        timer: 0,
      });
    }
  }

  if (ctx.gameRomId === 'GAME_022') {
    for (const npc of ctx.modeData.npcs ?? []) {
      const shelf = items.find((i) => i.kind === 'SHELF' && i.ownerId === (npc.id % 2 === 0 ? 0 : 1));
      if (!shelf) continue;
      const dx = shelf.x - npc.x;
      const dy = shelf.y + 8 - npc.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        npc.x += (dx / d) * 26 * dt;
        npc.y += (dy / d) * 26 * dt;
      } else {
        npc.timer -= dt;
        if (npc.timer <= 0 && shelf.state > 0) {
          shelf.state--;
          npc.timer = 2.0;
          const owner = ctx.players[shelf.ownerId ?? 0];
          owner.points += 2 * ctx.rules.valueMultiplier;
          ctx.events.push({ type: 'coin' });
        }
      }
    }
  }

  if (ctx.gameRomId === 'GAME_023' && ctx.tick % 70 === 0) {
    if (items.filter((i) => i.kind === 'MAT').length < 6) {
      items.push({
        id: ctx.allocId(),
        x: 20 + Math.floor(ctx.rand() * 116),
        y: 16 + Math.floor(ctx.rand() * 88),
        kind: 'MAT',
        value: 1,
        ownerId: null,
        state: 0,
        timer: 0,
      });
    }
  }

  if (ctx.gameRomId === 'GAME_024') {
    const sellGate = items.find((i) => i.kind === 'SELLGATE');
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (it.kind !== 'PRODUCT') continue;
      it.x = clamp(it.x + (it.vx ?? 24) * dt, 8, ARENA_W - 10);
      if (sellGate && Math.hypot(it.x - sellGate.x, it.y - sellGate.y) < 12) {
        const owner = ctx.players[it.ownerId ?? 0];
        owner.points += it.value * ctx.rules.valueMultiplier;
        items.splice(i, 1);
        ctx.events.push({ type: 'coin' });
      }
    }
  }

  if (ctx.gameRomId === 'GAME_028') {
    for (const npc of ctx.modeData.npcs ?? []) {
      if (npc.kind === 'RESCUE' && npc.state === 1) {
        const carrier = ctx.players[npc.value === 1 ? 1 : 0];
        if (carrier.carryKind === 'RESCUE') {
          npc.x = carrier.x;
          npc.y = carrier.y - 6;
        } else {
          npc.state = 0;
          npc.x = 24 + Math.floor(ctx.rand() * 108);
          npc.y = 18 + Math.floor(ctx.rand() * 44);
        }
      }
    }
    if (ctx.tick % 90 === 0 && ctx.obstacles.filter((o) => o.kind === 'FIRE' && !o.broken).length < 5) {
      ctx.obstacles.push({
        id: ctx.allocId(),
        x: 20 + Math.floor(ctx.rand() * 114),
        y: 16 + Math.floor(ctx.rand() * 64),
        w: 10,
        h: 10,
        kind: 'FIRE',
        hp: 2,
      });
    }
  }

  if (ctx.roundTimeLeft <= 0) {
    const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
    ctx.endRoundWithWinner(w, 'WORK TIME UP');
  }
}
