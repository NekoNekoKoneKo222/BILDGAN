import { GameEngine, RuntimeEnemy } from './GameEngine';

const VIEW_W = 960;
const VIEW_H = 540;

export function renderGameCanvas(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
  const { level, save, cheats } = engine;
  const reduceGlitch = save.settings.reduceGlitch;
  const quality = save.settings.graphicsQuality;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Screen shake
  if (engine.shakeTimer > 0 && !reduceGlitch) {
    const sx = (Math.random() - 0.5) * engine.shakeIntensity * 2;
    const sy = (Math.random() - 0.5) * engine.shakeIntensity * 2;
    ctx.translate(sx, sy);
  }

  // 1. Multi-layer Parallax Background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bgGrad.addColorStop(0, level.theme.bgTop);
  bgGrad.addColorStop(1, level.theme.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Parallax distant data pillars
  if (quality !== 'LOW') {
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    const p1Offset = -(engine.camX * 0.2) % 160;
    for (let x = p1Offset - 160; x < VIEW_W + 160; x += 160) {
      const h = 160 + ((Math.abs(Math.round(x + engine.camX * 0.2)) * 17) % 180);
      ctx.fillRect(x, VIEW_H - h, 46, h);
    }

    // Parallax mid-ground circuit grid
    ctx.strokeStyle = level.theme.gridColor;
    ctx.lineWidth = 1;
    const gridOffset = -(engine.camX * 0.45) % 48;
    ctx.beginPath();
    for (let x = gridOffset; x < VIEW_W; x += 48) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VIEW_H);
    }
    for (let y = 0; y < VIEW_H; y += 48) {
      ctx.moveTo(0, y);
      ctx.lineTo(VIEW_W, y);
    }
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(-Math.round(engine.camX), -Math.round(engine.camY));

  const visMinX = engine.camX - 120;
  const visMaxX = engine.camX + VIEW_W + 120;

  // 2. Zones (Gravity invert, MOD suppress, Hint signs)
  for (const z of level.zones) {
    if (z.x + z.w < visMinX || z.x > visMaxX) continue;
    if (z.kind === 'GRAVITY_INVERT') {
      ctx.fillStyle = 'rgba(74, 222, 128, 0.08)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      ctx.setLineDash([]);
      ctx.fillStyle = '#4ade80';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillText('GRAVITY INVERT', z.x + 8, z.y + 18);
    } else if (z.kind === 'MOD_SUPPRESS') {
      ctx.fillStyle = 'rgba(192, 132, 252, 0.1)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)';
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      ctx.fillStyle = '#c084fc';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillText('NO-MOD FIELD', z.x + 8, z.y + 18);
    } else if (z.kind === 'HINT' && z.text) {
      ctx.fillStyle = 'rgba(10, 12, 20, 0.82)';
      ctx.fillRect(z.x, z.y, z.w, 34);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.strokeRect(z.x, z.y, z.w, 34);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '11px "IBM Plex Sans JP", sans-serif';
      ctx.fillText(z.text, z.x + 8, z.y + 21);
    }
  }

  // 3. Warp Doors
  for (const wd of level.warpDoors) {
    if (wd.x + wd.w < visMinX || wd.x > visMaxX) continue;
    ctx.fillStyle = '#1b0e2e';
    ctx.fillRect(wd.x, wd.y, wd.w, wd.h);
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2;
    ctx.strokeRect(wd.x, wd.y, wd.w, wd.h);
    // Glitch portal core
    const pulse = Math.sin(engine.worldTime * 7) * 4;
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(wd.x + 8, wd.y + 10 + pulse * 0.3, wd.w - 16, wd.h - 20);
    ctx.fillStyle = '#f3e8ff';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('WARP', wd.x + 5, wd.y - 6);
  }

  // 4. Platforms (offscreen culled)
  for (const p of engine.platforms) {
    if (p.vanished) continue;
    if (p.currX + p.w < visMinX || p.currX > visMaxX) continue;

    if (p.vanishing && p.vanishTimer > 0 && Math.floor(p.vanishTimer * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    if (p.wallClipable) {
      ctx.fillStyle = '#2e1647';
      ctx.fillRect(p.currX, p.currY, p.w, p.h);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.currX, p.currY, p.w, p.h);
      // Pixel glitch scan stripes
      ctx.fillStyle = 'rgba(192,132,252,0.35)';
      for (let sy = p.currY + 6; sy < p.currY + p.h - 6; sy += 14) {
        ctx.fillRect(p.currX + 3, sy, p.w - 6, 4);
      }
    } else if (p.reflectWall) {
      ctx.fillStyle = '#0f2942';
      ctx.fillRect(p.currX, p.currY, p.w, p.h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.currX, p.currY, p.w, p.h);
    } else if (p.crusher) {
      ctx.fillStyle = '#2b1215';
      ctx.fillRect(p.currX, p.currY, p.w, p.h);
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.currX, p.currY, p.w, p.h);
      // Hazard stripes at bottom
      ctx.fillStyle = '#f87171';
      for (let sx = p.currX + 4; sx < p.currX + p.w - 8; sx += 12) {
        ctx.fillRect(sx, p.currY + p.h - 8, 6, 6);
      }
    } else {
      ctx.fillStyle = p.lagPlatform ? '#2a1c42' : level.theme.tileFill;
      ctx.fillRect(p.currX, p.currY, p.w, p.h);
      // Pixel tile bevel
      ctx.fillStyle = p.lagPlatform ? '#c084fc' : level.theme.tileEdge;
      ctx.fillRect(p.currX, p.currY, p.w, 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.currX, p.currY, p.w, p.h);
    }

    ctx.globalAlpha = 1;

    // Debug / HITBOX EDITOR overlay
    if ((cheats.devMode || save.equippedWeapon === 'HITBOX_EDITOR') && (p.hitboxOffsetX || p.hitboxOffsetY)) {
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(
        p.currX + (p.hitboxOffsetX ?? 0),
        p.currY + (p.hitboxOffsetY ?? 0),
        p.hitboxW ?? p.w,
        p.hitboxH ?? p.h
      );
      ctx.setLineDash([]);
    }
  }

  // Boss lock wall
  if (engine.bossLocked) {
    ctx.fillStyle = 'rgba(248, 113, 113, 0.25)';
    ctx.fillRect(engine.lockWallX - 8, 0, 12, VIEW_H);
    ctx.fillStyle = '#f87171';
    ctx.fillRect(engine.lockWallX - 2, 0, 4, VIEW_H);
  }

  // Stacked glitch crates
  for (const c of engine.crates) {
    ctx.fillStyle = '#3b1c5c';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2;
    ctx.strokeRect(c.x, c.y, c.w, c.h);
    ctx.fillStyle = '#e9d5ff';
    ctx.fillRect(c.x + 6, c.y + 6, c.w - 12, 4);
  }

  // 5. Hazards (Spikes, Falling Ceilings, Delayed Lasers)
  for (const h of engine.hazards) {
    if (h.currX + h.w < visMinX || h.currX > visMaxX) continue;
    if (h.kind === 'SPIKE' || h.kind === 'HOMING_SPIKE') {
      const spikeCount = Math.max(2, Math.floor(h.w / 14));
      const sw = h.w / spikeCount;
      ctx.fillStyle = h.kind === 'HOMING_SPIKE' ? '#fb7185' : '#f87171';
      for (let i = 0; i < spikeCount; i++) {
        const sx = h.currX + i * sw;
        ctx.beginPath();
        ctx.moveTo(sx, h.currY + h.h);
        ctx.lineTo(sx + sw / 2, h.currY);
        ctx.lineTo(sx + sw, h.currY + h.h);
        ctx.closePath();
        ctx.fill();
      }
    } else if (h.kind === 'FALLING_CEILING') {
      ctx.fillStyle = '#3f1d28';
      ctx.fillRect(h.currX, h.currY, h.w, h.h);
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2;
      ctx.strokeRect(h.currX, h.currY, h.w, h.h);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(h.currX + 8, h.currY + h.h - 10, h.w - 16, 4);
    } else if (h.kind === 'LASER_DELAYED') {
      const cycle = h.timer % 3.0;
      if (h.activeLaser) {
        ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.fillRect(h.currX, h.currY, h.w, h.h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(h.currX + h.w * 0.35, h.currY, h.w * 0.3, h.h);
      } else if (cycle > 1.2) {
        // Attack telegraph line
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(h.currX + h.w / 2, h.currY);
        ctx.lineTo(h.currX + h.w / 2, h.currY + h.h);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  // 6. Checkpoints & Custom Checkpoint+
  for (const cp of engine.checkpoints) {
    if (cp.currX + 40 < visMinX || cp.currX > visMaxX) continue;
    ctx.fillStyle = '#475569';
    ctx.fillRect(cp.currX + 10, cp.currY, 4, 48);
    ctx.fillStyle = cp.activated ? '#60a5fa' : '#94a3b8';
    ctx.fillRect(cp.currX + 14, cp.currY + 4, 16, 12);
  }
  if (engine.customCheckpoint) {
    const cx = engine.customCheckpoint.x;
    const cy = engine.customCheckpoint.y;
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx, cy, 24, 34);
    ctx.fillStyle = '#60a5fa';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('CP+', cx + 2, cy - 5);
  }

  // 7. Pickups
  for (const pk of engine.pickups) {
    if (pk.collected) continue;
    if (pk.currX + 30 < visMinX || pk.currX > visMaxX) continue;
    const bob = Math.sin(pk.bobPhase) * 4;
    const py = pk.currY + bob;
    if (pk.kind === 'BYTE') {
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(pk.currX + 4, py + 4, 14, 14);
      ctx.fillStyle = '#dbeafe';
      ctx.fillRect(pk.currX + 8, py + 8, 6, 6);
    } else if (pk.kind === 'FAKE_HEAL') {
      // Looks like a green heal core, slight red flicker clue!
      ctx.fillStyle = Math.sin(engine.worldTime * 15) > 0.85 ? '#f87171' : '#4ade80';
      ctx.fillRect(pk.currX + 2, py + 2, 18, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pk.currX + 9, py + 5, 4, 12);
      ctx.fillRect(pk.currX + 5, py + 9, 12, 4);
    } else if (pk.kind === 'CORE_SHIELD') {
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2;
      ctx.strokeRect(pk.currX + 2, py + 2, 18, 18);
      ctx.fillStyle = '#93c5fd';
      ctx.fillRect(pk.currX + 7, py + 7, 8, 8);
    } else if (pk.kind === 'PURIFY') {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(pk.currX, py, 24, 24);
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.strokeRect(pk.currX, py, 24, 24);
      ctx.fillStyle = '#4ade80';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText('CLR', pk.currX + 2, py - 4);
    }
  }

  // 8. Goals
  for (const g of engine.goals) {
    if (g.currX + g.w < visMinX || g.currX > visMaxX) continue;
    const isLocked = g.kind === 'NORMAL' && engine.boss && !engine.boss.defeated;
    const color =
      g.kind === 'GLITCH_SECRET' ? '#c084fc' : g.kind === 'FAKE' ? '#4ade80' : isLocked ? '#64748b' : '#ffffff';
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(g.currX, g.currY, g.w, g.h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(g.currX, g.currY, g.w, g.h);
    ctx.fillStyle = color;
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(g.kind === 'GLITCH_SECRET' ? 'GLITCH' : 'GOAL', g.currX + 4, g.currY - 6);
  }

  // 9. Enemies
  for (const e of engine.enemies) {
    if (!e.alive) continue;
    if (e.currX + e.w < visMinX || e.currX > visMaxX) continue;
    drawEnemySprite(ctx, e, engine.worldTime);
    if (e.hitboxExpanded > 0 || cheats.devMode) {
      const pad = e.hitboxExpanded > 0 ? 18 : 0;
      ctx.strokeStyle = '#60a5fa';
      ctx.strokeRect(e.currX - pad, e.currY - pad, e.w + pad * 2, e.h + pad * 2);
    }
  }

  // 10. Boss
  if (engine.boss && !engine.boss.defeated) {
    drawBossSprite(ctx, engine);
  }

  // 11. Player (BEGINNER)
  if (!engine.isDead) {
    drawPlayerSprite(ctx, engine);
  }

  // 12. Bullets
  for (const b of engine.bullets) {
    if (!b.active) continue;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 13. Particles & Floating Damage Text
  for (const p of engine.particles) {
    if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  ctx.font = 'bold 12px "JetBrains Mono", monospace';
  for (const f of engine.floatingTexts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.5));
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - 10, f.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore(); // End world camera space

  // 14. Post-process Glitch / Fake Freeze / Detection Effects (lightweight, zero FPS drop)
  if (!reduceGlitch && (engine.glitchBurstTimer > 0 || save.cheatDetection >= 40)) {
    const bars = engine.glitchBurstTimer > 0 ? 5 : 2;
    for (let i = 0; i < bars; i++) {
      if (Math.random() < 0.35 || engine.glitchBurstTimer > 0) {
        const gy = Math.random() * VIEW_H;
        ctx.fillStyle =
          save.cheatDetection >= 80
            ? 'rgba(248, 113, 113, 0.18)'
            : 'rgba(192, 132, 252, 0.18)';
        ctx.fillRect(0, gy, VIEW_W, 3 + Math.random() * 6);
      }
    }
  }

  if (engine.fakeFreezeTimer > 0 && !reduceGlitch) {
    ctx.fillStyle = 'rgba(10, 8, 20, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#c084fc';
    ctx.font = 'bold 16px "JetBrains Mono", monospace';
    ctx.fillText('SYNC LAG... 0 FPS (FAKE FREEZE)', VIEW_W / 2 - 150, 96);
  }

  ctx.restore();
}

function drawPlayerSprite(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
  const { px, py, pDir, onGround, pvx, animTime, cheats, hitboxErrorTimer, shieldActive } = engine;
  if (engine.invulnTimer > 0 && Math.floor(animTime * 20) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  ctx.save();
  const cx = Math.round(px);
  const cy = Math.round(py);

  if (engine.gravityInverted) {
    ctx.translate(cx + 12, cy + 17);
    ctx.scale(1, -1);
    ctx.translate(-(cx + 12), -(cy + 17));
  }

  // Hitbox Error visual desync shadow
  if (hitboxErrorTimer > 0) {
    ctx.fillStyle = 'rgba(192, 132, 252, 0.45)';
    ctx.fillRect(cx + (Math.sin(animTime * 30) * 6), cy - 3, 24, 34);
  }

  // Shield aura
  if (shieldActive) {
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 4, cy - 4, 32, 42);
  }
  if (cheats.god) {
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 3, cy - 3, 30, 40);
  }

  // Pixel art character: BEGINNER (helmet, visor, jacket, buster arm, animated legs)
  // Legs
  const walkOffset = onGround && Math.abs(pvx) > 10 ? Math.sin(animTime * 18) * 3 : 0;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(cx + 5, cy + 25 + walkOffset, 5, 9);
  ctx.fillRect(cx + 14, cy + 25 - walkOffset, 5, 9);

  // Body jacket
  ctx.fillStyle = engine.dashTimer > 0 ? '#60a5fa' : '#334155';
  ctx.fillRect(cx + 4, cy + 13, 16, 13);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx + 9, cy + 15, 6, 8);

  // Helmet / Head
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx + 3, cy + 1, 18, 12);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(cx + 3, cy + 1, 18, 3);
  // Visor
  ctx.fillStyle = hitboxErrorTimer > 0 ? '#c084fc' : '#38bdf8';
  const visorX = pDir > 0 ? cx + 11 : cx + 5;
  ctx.fillRect(visorX, cy + 5, 8, 5);

  // Beginner Buster arm
  ctx.fillStyle = '#94a3b8';
  const armX = pDir > 0 ? cx + 16 : cx - 4;
  ctx.fillRect(armX, cy + 15, 12, 6);
  ctx.fillStyle = '#ffffff';
  const muzzleX = pDir > 0 ? cx + 26 : cx - 6;
  ctx.fillRect(muzzleX, cy + 16, 3, 4);

  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawEnemySprite(ctx: CanvasRenderingContext2D, e: RuntimeEnemy, worldTime: number): void {
  const x = Math.round(e.currX);
  const y = Math.round(e.currY);
  const flash = e.hitFlash > 0;

  if (e.kind === 'DUMMY') {
    ctx.fillStyle = flash ? '#ffffff' : '#475569';
    ctx.fillRect(x, y, e.w, e.h);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(x, y, e.w, e.h);
    ctx.fillStyle = '#f87171';
    ctx.fillRect(x + 8, y + 10, 12, 12);
    return;
  }

  const bodyColor = flash
    ? '#ffffff'
    : e.kind === 'SPLITTER'
    ? '#a855f7'
    : e.kind === 'TELEPORTER'
    ? '#c084fc'
    : e.kind === 'MIMIC'
    ? '#fb7185'
    : e.kind === 'PATCH_DRONE'
    ? '#4ade80'
    : '#f87171';

  if (e.teleportFlash > 0) {
    ctx.strokeStyle = '#e9d5ff';
    ctx.strokeRect(x - 4, y - 4, e.w + 8, e.h + 8);
  }

  // Pixel chassis
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x, y, e.w, e.h);
  ctx.fillStyle = bodyColor;
  ctx.fillRect(x + 3, y + 3, e.w - 6, e.h - 10);
  // Eye / Core
  ctx.fillStyle = '#ffffff';
  const eyeBounce = Math.sin(worldTime * 8) * 2;
  ctx.fillRect(x + 8, y + 9 + eyeBounce * 0.3, 4, 4);
  ctx.fillRect(x + e.w - 12, y + 9 + eyeBounce * 0.3, 4, 4);
  // Treads
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(x + 2, y + e.h - 5, 8, 5);
  ctx.fillRect(x + e.w - 10, y + e.h - 5, 8, 5);
}

function drawBossSprite(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
  const boss = engine.boss!;
  const scale = boss.hitboxExpandedTimer > 0 ? 1.45 : boss.hitboxScale;
  const bw = boss.w * scale;
  const bh = boss.h * scale;
  const bx = Math.round(boss.x - (bw - boss.w) / 2);
  const by = Math.round(boss.y - (bh - boss.h) / 2);

  // Attack Telegraph Aura
  if (boss.telegraphTimer > 0) {
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - 6, by - 6, bw + 12, bh + 12);
  }

  const kind = boss.def.bossKind;
  const mainColor =
    boss.hitFlash > 0
      ? '#ffffff'
      : kind === 'HITBOX_MAN'
      ? '#60a5fa'
      : kind === 'LAG_MAN'
      ? '#c084fc'
      : kind === 'PATCH_MAN'
      ? '#4ade80'
      : kind === 'SYSTEM_GUARDIAN'
      ? '#f87171'
      : '#e2e8f0';

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = mainColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, bw, bh);

  // Inner pixel armor
  ctx.fillStyle = mainColor;
  ctx.fillRect(bx + 6, by + 6, bw - 12, 10);
  ctx.fillRect(bx + 10, by + 22, bw - 20, bh - 32);

  // Glowing Boss Eyes
  ctx.fillStyle = boss.phase === 2 ? '#ef4444' : '#ffffff';
  ctx.fillRect(bx + bw * 0.25, by + 18, 6, 6);
  ctx.fillRect(bx + bw * 0.65, by + 18, 6, 6);

  if (boss.sealedAbility) {
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.fillText(`SEAL: ${boss.sealedAbility}`, bx, by - 10);
  }
}
