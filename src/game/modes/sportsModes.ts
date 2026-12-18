import { ARENA_H, ARENA_W, PlayerInput } from '../types';
import {
  ModeEngineContext,
  clamp,
  justPressedB,
  rectsOverlap,
} from './shared';

export function initSportsWorld(ctx: ModeEngineContext): void {
  const p0 = ctx.players[0];
  const p1 = ctx.players[1];
  ctx.balls = [];
  ctx.obstacles = [];
  ctx.modeData.items = [];

  switch (ctx.gameRomId) {
    case 'GAME_011': {
      // SWIMMING: 2 horizontal lanes, 4 laps (right -> left -> right -> left)
      p0.x = 14; p0.y = 34; p0.lap = 1; p0.stamina = 100; p0.progress = 0;
      p1.x = 14; p1.y = 78; p1.lap = 1; p1.stamina = 100; p1.progress = 0;
      break;
    }
    case 'GAME_012': {
      // GOLF: 3 holes stroke play
      p0.x = 20; p0.y = 34; p0.angle = 0; p0.speed = 65; p0.lap = 1; p0.points = 0;
      p1.x = 20; p1.y = 84; p1.angle = 0; p1.speed = 65; p1.lap = 1; p1.points = 0;
      ctx.balls = [
        { id: ctx.allocId(), x: 20, y: 34, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: 0, bouncesOnSide: [0, 0], portalCooldown: 0 },
        { id: ctx.allocId(), x: 20, y: 84, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: 1, bouncesOnSide: [0, 0], portalCooldown: 0 },
      ];
      ctx.modeData.golfHole = [138, 60];
      ctx.modeData.golfStrokes = [0, 0];
      ctx.modeData.golfFinished = [false, false];
      // Hazards (water / bunker)
      ctx.obstacles.push(
        { id: ctx.allocId(), x: 74, y: 42, w: 14, h: 36, kind: 'WALL' },
        { id: ctx.allocId(), x: 102, y: 12, w: 14, h: 24, kind: 'ROCK' }
      );
      break;
    }
    case 'GAME_013': {
      // BOWLING: 5 frames, 2 lanes (top lane P0, bottom lane P1)
      p0.x = 18; p0.y = 30; p0.lap = 1; p0.points = 0;
      p1.x = 18; p1.y = 86; p1.lap = 1; p1.points = 0;
      ctx.balls = [
        { id: ctx.allocId(), x: 22, y: 30, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: 0, bouncesOnSide: [0, 0], portalCooldown: 0 },
        { id: ctx.allocId(), x: 22, y: 86, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: 1, bouncesOnSide: [0, 0], portalCooldown: 0 },
      ];
      ctx.modeData.bowlingFrame = 1;
      ctx.modeData.bowlingPins = [
        Array.from({ length: 10 }, () => true),
        Array.from({ length: 10 }, () => true),
      ];
      break;
    }
    case 'GAME_014': {
      // MARATHON: 1000m endurance race + water bottles & hurdles
      p0.x = 20; p0.y = 86; p0.stamina = 100; p0.progress = 0;
      p1.x = 20; p1.y = 92; p1.stamina = 100; p1.progress = 0;
      for (let i = 0; i < 6; i++) {
        ctx.modeData.items.push({
          id: ctx.allocId(),
          x: 60 + i * 55,
          y: 88,
          kind: i % 2 === 0 ? 'WATER' : 'HURDLE',
          value: 25,
          ownerId: null,
          state: 0,
          timer: 0,
        });
      }
      break;
    }
    case 'GAME_015': {
      // SKATE: skatepark ramps + grind rail
      p0.x = 24; p0.y = 96; p0.grounded = true;
      p1.x = 124; p1.y = 96; p1.grounded = true;
      ctx.obstacles.push(
        { id: ctx.allocId(), x: 26, y: 92, w: 22, h: 12, kind: 'RAMP' },
        { id: ctx.allocId(), x: 60, y: 74, w: 40, h: 4, kind: 'PLATFORM' },
        { id: ctx.allocId(), x: 112, y: 92, w: 22, h: 12, kind: 'RAMP' }
      );
      break;
    }
    case 'GAME_016': {
      // CYCLING: 1000m road race with slope & drafting
      p0.x = 20; p0.y = 66; p0.stamina = 100; p0.progress = 0;
      p1.x = 20; p1.y = 84; p1.stamina = 100; p1.progress = 0;
      break;
    }
    case 'GAME_017': {
      // SKYDIVE: fall from altitude 0..1000 through rings & deploy chute
      p0.x = 46; p0.y = 20; p0.progress = 0; p0.carryingOreCount = 0; // 0 = freefall, 1 = chute open
      p1.x = 106; p1.y = 20; p1.progress = 0; p1.carryingOreCount = 0;
      for (let i = 0; i < 8; i++) {
        ctx.modeData.items.push({
          id: ctx.allocId(),
          x: 24 + Math.floor(ctx.rand() * 110),
          y: 120 + i * 105,
          kind: 'RING',
          value: 2,
          ownerId: null,
          state: 0,
          timer: 0,
        });
      }
      break;
    }
    case 'GAME_018': {
      // TUG OF WAR: timing meter + stamina
      p0.x = 44; p0.y = 76; p0.stamina = 100;
      p1.x = 108; p1.y = 76; p1.stamina = 100;
      ctx.modeData.tugRopePos = 0;
      ctx.modeData.tugMeter = [0, 0];
      break;
    }
  }
}

export function stepSportsModes(
  ctx: ModeEngineContext,
  inputs: [PlayerInput, PlayerInput],
  dt: number
): void {
  const p0 = ctx.players[0];
  const p1 = ctx.players[1];

  switch (ctx.gameRomId) {
    case 'GAME_011': {
      // SWIMMING
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        if (p.stunTimer > 0) continue;

        const dir = p.lap % 2 === 1 ? 1 : -1;
        p.facing = dir;
        if (inp.up) p.y = clamp(p.y - 22 * dt, id === 0 ? 22 : 66, id === 0 ? 48 : 96);
        if (inp.down) p.y = clamp(p.y + 22 * dt, id === 0 ? 22 : 66, id === 0 ? 48 : 96);

        p.stamina = clamp(p.stamina + 14 * dt, 0, 100);
        let vx = dir * 16;
        if (justPressedB(p, inp) && p.stamina >= 12) {
          p.stamina -= 12;
          p.vx = dir * 74 * (p.boostTimer > 0 ? 1.35 : 1);
          ctx.events.push({ type: 'jump' });
          ctx.spawnParticles(p.x + 4, p.y + 4, 3, 1);
        }
        p.vx += (vx - p.vx) * Math.min(1, dt * (ctx.rules.iceFriction ? 2 : 5));
        p.x += p.vx * dt;

        // Turn walls at x=12 and x=144
        if (dir === 1 && p.x >= 142) {
          p.x = 142;
          p.lap++;
          ctx.events.push({ type: 'score' });
        } else if (dir === -1 && p.x <= 12) {
          p.x = 12;
          p.lap++;
          ctx.events.push({ type: 'score' });
        }

        const lapFrac = dir === 1 ? (p.x - 12) / 130 : (142 - p.x) / 130;
        p.progress = clamp(Math.round(((p.lap - 1 + lapFrac) / 4) * 1000), 0, 1000);
        if (p.lap > 4) {
          ctx.endRoundWithWinner(id, 'SWIM FINISH');
          return;
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.progress > p1.progress ? 0 : p1.progress > p0.progress ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'SWIM LEAD');
      }
      return;
    }

    case 'GAME_012': {
      // GOLF: 3 holes stroke play
      const hole = ctx.modeData.golfHole ?? [138, 60];
      const strokes = ctx.modeData.golfStrokes ?? [0, 0];
      const finished = ctx.modeData.golfFinished ?? [false, false];

      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const ball = ctx.balls[id];
        if (!ball || finished[id]) continue;

        const moving = Math.hypot(ball.vx, ball.vy) > 4;
        if (!moving && p.stunTimer <= 0) {
          p.x = ball.x;
          p.y = ball.y;
          if (inp.left) p.angle -= 2.3 * dt;
          if (inp.right) p.angle += 2.3 * dt;
          if (inp.up) p.speed = clamp(p.speed + 55 * dt, 25, 145);
          if (inp.down) p.speed = clamp(p.speed - 55 * dt, 25, 145);

          if (justPressedB(p, inp)) {
            ball.vx = Math.cos(p.angle) * p.speed * (p.boostTimer > 0 ? 1.25 : 1);
            ball.vy = Math.sin(p.angle) * p.speed * (p.boostTimer > 0 ? 1.25 : 1);
            ball.bouncesOnSide = [ctx.rules.reflectCount, ctx.rules.reflectCount];
            strokes[id]++;
            p.points = strokes[id];
            ctx.events.push({ type: 'tackle' });
          }
        } else {
          // Move ball with ice/fairway friction & wall reflection
          const fric = ctx.rules.iceFriction ? 0.985 : 0.95;
          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
          ball.vx *= Math.pow(fric, dt * 30);
          ball.vy *= Math.pow(fric, dt * 30);

          if (ball.x < 6 || ball.x > ARENA_W - 8) {
            ball.x = clamp(ball.x, 6, ARENA_W - 8);
            ball.vx = -ball.vx * (ctx.rules.reflectCount > 0 ? 0.92 : 0.55);
            ctx.events.push({ type: 'deflect' });
          }
          if (ball.y < 6 || ball.y > ARENA_H - 8) {
            ball.y = clamp(ball.y, 6, ARENA_H - 8);
            ball.vy = -ball.vy * (ctx.rules.reflectCount > 0 ? 0.92 : 0.55);
            ctx.events.push({ type: 'deflect' });
          }

          // Obstacle bounce
          for (const ob of ctx.obstacles) {
            if (rectsOverlap(ball.x - 2, ball.y - 2, 4, 4, ob.x, ob.y, ob.w, ob.h)) {
              if (ob.kind === 'ROCK') {
                // Water hazard penalty + reset
                ball.x = 20;
                ball.y = id === 0 ? 34 : 84;
                ball.vx = 0;
                ball.vy = 0;
                strokes[id]++;
                p.points = strokes[id];
              } else {
                ball.vx = -ball.vx * 0.85;
                ball.x += ball.vx * dt * 2;
              }
            }
          }

          if (Math.hypot(ball.vx, ball.vy) <= 4) {
            ball.vx = 0;
            ball.vy = 0;
          }

          // Cup check
          if (Math.hypot(ball.x - hole[0], ball.y - hole[1]) < 6.5) {
            ctx.events.push({ type: 'score' });
            ctx.spawnParticles(hole[0], hole[1], 10, 3);
            if (p.lap < 3) {
              p.lap++;
              ball.x = 20;
              ball.y = p.lap === 2 ? 60 : id === 0 ? 28 : 92;
              ball.vx = 0;
              ball.vy = 0;
              hole[0] = p.lap === 2 ? 142 : 128;
              hole[1] = p.lap === 2 ? 26 : 64;
            } else {
              finished[id] = true;
            }
          }
        }
      }

      if (finished[0] && finished[1]) {
        const w = strokes[0] < strokes[1] ? 0 : strokes[1] < strokes[0] ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, '3-HOLE GOLF');
      } else if (ctx.roundTimeLeft <= 0) {
        const s0 = finished[0] ? strokes[0] : strokes[0] + (4 - p0.lap) * 3;
        const s1 = finished[1] ? strokes[1] : strokes[1] + (4 - p1.lap) * 3;
        const w = s0 < s1 ? 0 : s1 < s0 ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'GOLF TIME UP');
      }
      return;
    }

    case 'GAME_013': {
      // BOWLING: 5 frames
      const pins = ctx.modeData.bowlingPins ?? [[], []];
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        const ball = ctx.balls[id];
        if (!ball || p.lap > 5) continue;

        const laneMinY = id === 0 ? 14 : 70;
        const laneMaxY = id === 0 ? 48 : 106;

        if (ball.vx === 0 && p.stunTimer <= 0) {
          if (inp.up) p.y = clamp(p.y - 45 * dt, laneMinY, laneMaxY);
          if (inp.down) p.y = clamp(p.y + 45 * dt, laneMinY, laneMaxY);
          ball.x = p.x + 6;
          ball.y = p.y + 4;
          if (justPressedB(p, inp)) {
            ball.vx = 115 * (p.boostTimer > 0 ? 1.25 : 1);
            ball.vy = inp.up ? -18 : inp.down ? 18 : 0;
            ctx.events.push({ type: 'tackle' });
          }
        } else if (ball.vx > 0) {
          ball.x += ball.vx * dt;
          ball.y = clamp(ball.y + ball.vy * dt + (ctx.rules.allowGravityFlip ? p.gravityDir * 12 * dt : 0), laneMinY, laneMaxY);
          // Check pin hits near x=126..144
          const pPins = pins[id];
          const baseY = id === 0 ? 31 : 88;
          for (let pi = 0; pi < 10; pi++) {
            if (!pPins[pi]) continue;
            const col = pi < 1 ? 0 : pi < 3 ? 1 : pi < 6 ? 2 : 3;
            const idxInCol = pi - (col === 0 ? 0 : col === 1 ? 1 : col === 2 ? 3 : 6);
            const px = 124 + col * 6;
            const py = baseY + (idxInCol - col * 0.5) * 6;
            const radius = p.scale > 1.2 ? 9 : 6;
            if (Math.hypot(ball.x - px, ball.y - py) < radius) {
              pPins[pi] = false;
              p.points += 1 * ctx.rules.valueMultiplier;
              ctx.events.push({ type: 'hit' });
              ctx.spawnParticles(px, py, 3, 2);
            }
          }

          if (ball.x >= 152) {
            p.lap++;
            ball.vx = 0;
            ball.vy = 0;
            ball.x = p.x + 6;
            ball.y = p.y + 4;
            pins[id] = Array.from({ length: 10 }, () => true);
          }
        }
      }

      if ((p0.lap > 5 && p1.lap > 5) || ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, '5-FRAME BOWLING');
      }
      return;
    }

    case 'GAME_014': {
      // MARATHON
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        if (p.stunTimer > 0) continue;

        if (!p.grounded) {
          p.vy += 260 * dt;
          p.y += p.vy * dt;
          if (p.y >= 88) {
            p.y = 88;
            p.vy = 0;
            p.grounded = true;
          }
        } else if (inp.up) {
          p.vy = -105;
          p.grounded = false;
          ctx.events.push({ type: 'jump' });
        }

        let speed = 18;
        if (inp.right) {
          const sprinting = inp.b && p.stamina > 8;
          if (sprinting) p.stamina = Math.max(0, p.stamina - 28 * dt);
          else p.stamina = Math.min(100, p.stamina + 8 * dt);
          speed = (sprinting ? 44 : 28) * (p.boostTimer > 0 ? 1.35 : 1);
        } else {
          p.stamina = Math.min(100, p.stamina + 20 * dt);
        }

        p.progress = Math.min(1000, p.progress + speed * dt);
        p.x = 20 + (p.progress / 1000) * 116;

        for (const item of ctx.modeData.items ?? []) {
          const screenX = item.x - p.progress * 0.35;
          const wrapX = ((screenX % 160) + 160) % 160;
          if (Math.abs(wrapX - p.x) < 6 && Math.abs(item.y - p.y) < 9) {
            if (item.kind === 'WATER' && item.timer <= 0) {
              p.stamina = Math.min(100, p.stamina + 35);
              item.timer = 3.0;
              ctx.events.push({ type: 'heal' });
            } else if (item.kind === 'HURDLE' && p.grounded && p.invulnTimer <= 0) {
              p.stunTimer = 0.45;
              p.invulnTimer = 0.8;
              ctx.events.push({ type: 'hit' });
            }
          }
        }

        if (p.progress >= 1000) {
          ctx.endRoundWithWinner(id, 'MARATHON FINISH');
          return;
        }
      }
      for (const item of ctx.modeData.items ?? []) {
        if (item.timer > 0) item.timer = Math.max(0, item.timer - dt);
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.progress > p1.progress ? 0 : p1.progress > p0.progress ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'MARATHON LEAD');
      }
      return;
    }

    case 'GAME_015': {
      // SKATE: Trick combos on ramps and rails
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        if (p.stunTimer > 0) continue;

        const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
        if (moveX !== 0) p.facing = moveX > 0 ? 1 : -1;
        const accel = ctx.rules.iceFriction ? 180 : 280;
        p.vx += (moveX * 72 * (p.boostTimer > 0 ? 1.35 : 1) - p.vx) * Math.min(1, dt * (accel / 40));

        if (p.grounded && inp.up) {
          p.vy = -120;
          p.grounded = false;
          p.carryingOreCount = 0; // Air trick combo count
          ctx.events.push({ type: 'jump' });
        }

        // Mid-air tricks!
        if (!p.grounded && justPressedB(p, inp)) {
          p.carryingOreCount++;
          p.angle += Math.PI * 0.65;
          ctx.events.push({ type: 'select' });
          ctx.spawnParticles(p.x + 4, p.y + 4, 3, 2);
        }

        p.vy += 260 * p.gravityDir * dt;
        p.x = ctx.rules.horizontalLoop
          ? ((p.x + p.vx * dt) % ARENA_W + ARENA_W) % ARENA_W
          : clamp(p.x + p.vx * dt, 4, ARENA_W - 12);
        p.y += p.vy * dt;

        // Ramp launch & rail grind
        let landed = false;
        for (const ob of ctx.obstacles) {
          if (ob.kind === 'RAMP' && Math.abs(p.vx) > 25 && rectsOverlap(p.x, p.y, p.w, p.h, ob.x, ob.y, ob.w, ob.h)) {
            if (p.grounded) {
              p.vy = -135;
              p.grounded = false;
            }
          }
          if (ob.kind === 'PLATFORM' && p.vy >= 0 && rectsOverlap(p.x, p.y + p.h - 2, p.w, 4, ob.x, ob.y, ob.w, ob.h)) {
            p.y = ob.y - p.h;
            p.vy = 0;
            landed = true;
            if (Math.abs(p.vx) > 15 && ctx.tick % 10 === 0) {
              p.points += 1 * ctx.rules.valueMultiplier;
            }
          }
        }

        if (p.y >= 100) {
          p.y = 100;
          p.vy = 0;
          landed = true;
        }

        if (landed && !p.grounded) {
          p.grounded = true;
          p.angle = 0;
          if (p.carryingOreCount > 0) {
            p.points += p.carryingOreCount * 2 * ctx.rules.valueMultiplier;
            p.carryingOreCount = 0;
            ctx.events.push({ type: 'score' });
          }
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'SKATE SCORE');
      }
      return;
    }

    case 'GAME_016': {
      // CYCLING: hills + slipstream drafting + attack
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const other = ctx.players[id === 0 ? 1 : 0];
        const inp = inputs[id];
        if (p.stunTimer > 0) continue;

        const slope = Math.sin(p.progress * 0.025); // + = uphill, - = downhill
        if (inp.up) p.y = clamp(p.y - 35 * dt, 50, 98);
        if (inp.down) p.y = clamp(p.y + 35 * dt, 50, 98);

        const drafting =
          other.progress > p.progress &&
          other.progress - p.progress < 36 &&
          Math.abs(other.y - p.y) < 12;

        let spd = inp.right ? 26 : 14;
        if (inp.b && p.stamina > 10) {
          p.stamina -= 24 * dt;
          spd += 16;
        } else {
          p.stamina = Math.min(100, p.stamina + 12 * dt);
        }
        spd -= slope * 8;
        if (drafting) spd *= 1.25;
        if (p.boostTimer > 0) spd *= 1.35;

        p.progress = Math.min(1000, p.progress + Math.max(8, spd) * dt);
        p.x = 18 + (p.progress / 1000) * 120;
        if (p.progress >= 1000) {
          ctx.endRoundWithWinner(id, 'CYCLING FINISH');
          return;
        }
      }
      if (ctx.roundTimeLeft <= 0) {
        const w = p0.progress > p1.progress ? 0 : p1.progress > p0.progress ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'CYCLING LEAD');
      }
      return;
    }

    case 'GAME_017': {
      // SKYDIVE
      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        if (p.progress >= 1000) continue;
        if (p.stunTimer > 0) continue;

        const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
        p.x = ctx.rules.horizontalLoop
          ? ((p.x + moveX * 68 * dt) % ARENA_W + ARENA_W) % ARENA_W
          : clamp(p.x + moveX * 68 * dt, 6, ARENA_W - 14);

        if (justPressedB(p, inp) && p.carryingOreCount === 0) {
          p.carryingOreCount = 1; // Deploy parachute
          ctx.events.push({ type: 'jump' });
        }

        const fallRate = p.carryingOreCount === 1 ? 14 : 30 * (p.boostTimer > 0 ? 1.3 : 1);
        p.progress = Math.min(1000, p.progress + fallRate * dt);

        // Ring check
        for (const item of ctx.modeData.items ?? []) {
          if (item.state === 0 && Math.abs(item.y - p.progress) < 16 && Math.abs(item.x - p.x) < 12) {
            item.state = 1;
            p.points += item.value * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'coin' });
          }
        }

        if (p.progress >= 1000) {
          // Safe chute accuracy bonus (bulls-eye center x=80)
          if (p.carryingOreCount === 1) {
            const acc = Math.max(1, Math.round(10 - Math.abs(p.x - 80) / 7));
            p.points += acc * ctx.rules.valueMultiplier;
            ctx.events.push({ type: 'score' });
          } else {
            // Hard crash without parachute!
            p.points = Math.max(0, p.points - 3);
            ctx.events.push({ type: 'hit' });
          }
        }
      }

      if ((p0.progress >= 1000 && p1.progress >= 1000) || ctx.roundTimeLeft <= 0) {
        const w = p0.points > p1.points ? 0 : p1.points > p0.points ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'SKYDIVE SCORE');
      }
      return;
    }

    case 'GAME_018': {
      // TUG OF WAR: Timing & stamina based
      const meter = ctx.modeData.tugMeter ?? [0, 0];
      let rope = ctx.modeData.tugRopePos ?? 0;

      for (const id of [0, 1] as const) {
        const p = ctx.players[id];
        const inp = inputs[id];
        meter[id] = Math.abs(Math.sin(ctx.tick * 0.14 + id * 1.1));
        if (p.stunTimer > 0) continue;

        if (inp.down) {
          p.stamina = Math.min(100, p.stamina + 34 * dt);
        } else {
          p.stamina = Math.min(100, p.stamina + 8 * dt);
        }

        if (justPressedB(p, inp) && p.stamina >= 12) {
          p.stamina -= 12;
          const timingQuality = meter[id] > 0.7 ? 2.1 : meter[id] > 0.4 ? 1.1 : 0.35;
          const scaleBonus = p.scale > 1.2 ? 1.35 : 1.0;
          const slipPenalty = ctx.rules.iceFriction ? 0.72 : 1.0;
          const pull = 5.5 * timingQuality * scaleBonus * slipPenalty * (p.boostTimer > 0 ? 1.35 : 1);
          rope += id === 0 ? -pull : pull;
          ctx.events.push({ type: 'tackle' });
          ctx.spawnParticles(80 + rope, 76, 3, 2);
        }
      }

      ctx.modeData.tugRopePos = clamp(rope, -44, 44);
      p0.x = 44 + ctx.modeData.tugRopePos * 0.6;
      p1.x = 108 + ctx.modeData.tugRopePos * 0.6;
      p0.points = Math.round(Math.max(0, -ctx.modeData.tugRopePos));
      p1.points = Math.round(Math.max(0, ctx.modeData.tugRopePos));

      if (ctx.modeData.tugRopePos <= -40) {
        ctx.endRoundWithWinner(0, 'ROPE PULLED');
      } else if (ctx.modeData.tugRopePos >= 40) {
        ctx.endRoundWithWinner(1, 'ROPE PULLED');
      } else if (ctx.roundTimeLeft <= 0) {
        const w = ctx.modeData.tugRopePos < -1 ? 0 : ctx.modeData.tugRopePos > 1 ? 1 : 'DRAW';
        ctx.endRoundWithWinner(w, 'ROPE LEAD');
      }
      return;
    }
  }
}
