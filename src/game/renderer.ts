import { formatActionShort } from './fusion';
import { MAP_BY_ID } from './maps';
import { LCD_PALETTES } from './palettes';
import { drawPixelText, measurePixelText } from './pixelFont';
import { ROM_MAP, ROM_MODULES } from './roms';
import {
  ARENA_H,
  ARENA_W,
  GameSnapshot,
  GRID_COLS,
  GRID_ROWS,
  HUD_TOP_H,
  PaletteId,
  PlayerState,
  RomId,
  SCREEN_H,
  SCREEN_W,
  TILE_SIZE,
} from './types';

export interface LcdMenuState {
  screen:
    | 'BOOT'
    | 'TITLE'
    | 'CPU_SETUP'
    | 'LOCAL_SETUP'
    | 'LINK_MENU'
    | 'ROM_SELECT'
    | 'FUSION'
    | 'COUNTDOWN'
    | 'BATTLE'
    | 'ROUND_RESULT'
    | 'ROM_CHANGE'
    | 'MATCH_RESULT'
    | 'ROM_LAB_SETUP'
    | 'ROM_LIBRARY'
    | 'SETTINGS';
  bootProgress: number; // 0..1
  cursor: number;
  subCursor: number;
  titleItems: string[];
  romCursor: number;
  selectedSlot1: RomId | null;
  selectedSlot2: RomId | null;
  slot1Locked: boolean;
  slot2Locked: boolean;
  countdownNum: number;
  fusionProgress: number; // 0..1
  romChangeTimer: number;
  romChangeTargetPlayer: 0 | 1 | 'BOTH' | null;
  isLocalSplitMode: boolean;
  viewerId: 0 | 1; // 0 in CPU/Online P1/Lab, 1 in Online P2
  showHitboxes: boolean;
  networkStatusLabel?: string;
  pingMs?: number;
  reconnecting?: boolean;
  roomCode?: string;
  statusBanner?: string;
}

export class PixelRenderer {
  private buffer = new Uint8Array(SCREEN_W * SCREEN_H);
  private prevBuffer = new Uint8Array(SCREEN_W * SCREEN_H);
  private hasPrev = false;
  private imageData: ImageData | null = null;

  public clear(tone: 0 | 1 | 2 | 3 = 0): void {
    this.buffer.fill(tone);
  }

  public setPixel = (x: number, y: number, tone: 0 | 1 | 2 | 3): void => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= SCREEN_W || iy < 0 || iy >= SCREEN_H) return;
    this.buffer[iy * SCREEN_W + ix] = tone;
  };

  public fillRect(x: number, y: number, w: number, h: number, tone: 0 | 1 | 2 | 3): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(SCREEN_W, Math.floor(x + w));
    const y1 = Math.min(SCREEN_H, Math.floor(y + h));
    for (let py = y0; py < y1; py++) {
      const rowOffset = py * SCREEN_W;
      for (let px = x0; px < x1; px++) {
        this.buffer[rowOffset + px] = tone;
      }
    }
  }

  public strokeRect(x: number, y: number, w: number, h: number, tone: 0 | 1 | 2 | 3): void {
    this.fillRect(x, y, w, 1, tone);
    this.fillRect(x, y + h - 1, w, 1, tone);
    this.fillRect(x, y, 1, h, tone);
    this.fillRect(x + w - 1, y, 1, h, tone);
  }

  public drawIcon(bitmap: number[], x: number, y: number, tone: 0 | 1 | 2 | 3): void {
    for (let r = 0; r < bitmap.length; r++) {
      const row = bitmap[r];
      for (let c = 0; c < 8; c++) {
        if ((row >> (7 - c)) & 1) {
          this.setPixel(x + c, y + r, tone);
        }
      }
    }
  }

  public renderFrame(
    ctx: CanvasRenderingContext2D,
    paletteId: PaletteId,
    ghosting: boolean,
    menu: LcdMenuState,
    snapshot: GameSnapshot | null,
    enableShake: boolean,
    enableFlash: boolean
  ): void {
    this.clear(0);

    if (menu.screen === 'BOOT') {
      this.renderBoot(menu.bootProgress);
    } else if (menu.screen === 'TITLE') {
      this.renderTitle(menu);
    } else if (menu.screen === 'FUSION' && menu.selectedSlot1 && menu.selectedSlot2) {
      this.renderFusion(menu.selectedSlot1, menu.selectedSlot2, menu.fusionProgress);
    } else if (menu.screen === 'ROM_SELECT' || menu.screen === 'ROM_CHANGE') {
      this.renderRomSelect(menu);
    } else if (
      (menu.screen === 'BATTLE' ||
        menu.screen === 'COUNTDOWN' ||
        menu.screen === 'ROUND_RESULT' ||
        menu.screen === 'MATCH_RESULT') &&
      snapshot
    ) {
      this.renderBattle(snapshot, menu, enableShake, enableFlash);
    } else {
      this.renderSubMenuOverlay(menu);
    }

    if (menu.reconnecting) {
      this.fillRect(20, 62, 120, 20, 3);
      this.strokeRect(21, 63, 118, 18, 0);
      drawPixelText(this.setPixel, 'RECONNECTING...', 36, 70, 0);
    }

    this.flushToCanvas(ctx, paletteId, ghosting);
  }

  private renderBoot(progress: number): void {
    const targetY = 58;
    const dropY = Math.min(targetY, Math.floor(-12 + progress * 1.45 * (targetY + 12)));
    const title = 'ROM MIX';
    const w = measurePixelText(title, 2);
    drawPixelText(this.setPixel, title, Math.floor((SCREEN_W - w) / 2), dropY, 3, 2);

    if (progress > 0.65) {
      this.fillRect(42, 74, 76, 1, 2);
      const sub = 'FUSION ENGINE 1.0';
      const sw = measurePixelText(sub, 1);
      drawPixelText(this.setPixel, sub, Math.floor((SCREEN_W - sw) / 2), 80, 2, 1);
    }
    if (progress > 0.85) {
      drawPixelText(this.setPixel, '20 ROMS READY', 46, 108, 2, 1);
    }
  }

  private renderTitle(menu: LcdMenuState): void {
    // Decorative cartridge top header
    this.fillRect(0, 0, SCREEN_W, 38, 3);
    this.fillRect(4, 4, SCREEN_W - 8, 30, 0);
    this.strokeRect(6, 6, SCREEN_W - 12, 26, 2);
    const title = 'ROM MIX';
    const tw = measurePixelText(title, 2);
    drawPixelText(this.setPixel, title, Math.floor((SCREEN_W - tw) / 2), 11, 3, 2);
    drawPixelText(this.setPixel, 'RULE FUSION ARENA', 37, 24, 2, 1);

    // Menu items
    const startY = 48;
    menu.titleItems.forEach((item, idx) => {
      const y = startY + idx * 13;
      const selected = idx === menu.cursor;
      if (selected) {
        this.fillRect(18, y - 2, 124, 10, 3);
        drawPixelText(this.setPixel, '>', 22, y, 0, 1);
        drawPixelText(this.setPixel, item, 31, y, 0, 1);
      } else {
        drawPixelText(this.setPixel, item, 31, y, 3, 1);
      }
    });

    this.fillRect(0, 132, SCREEN_W, 12, 1);
    drawPixelText(this.setPixel, 'A:OK  UP/DN:MOVE', 32, 136, 3, 1);
  }

  private renderRomSelect(menu: LcdMenuState): void {
    this.fillRect(0, 0, SCREEN_W, 14, 3);
    const header =
      menu.screen === 'ROM_CHANGE'
        ? `SWAP ROM (${Math.ceil(menu.romChangeTimer)}S)`
        : 'SELECT YOUR ROM';
    drawPixelText(this.setPixel, header, 6, 4, 0, 1);

    // Two slots display at top
    this.fillRect(4, 17, 73, 18, 1);
    this.strokeRect(4, 17, 73, 18, 3);
    this.fillRect(83, 17, 73, 18, 1);
    this.strokeRect(83, 17, 73, 18, 3);

    const s1Label = menu.slot1Locked
      ? menu.viewerId === 0 || menu.slot2Locked
        ? ROM_MAP[menu.selectedSlot1!]?.name ?? 'LOCKED'
        : '??? LOCKED'
      : menu.selectedSlot1
      ? ROM_MAP[menu.selectedSlot1]?.name ?? '...'
      : 'SLOT 1';
    const s2Label = menu.slot2Locked
      ? menu.viewerId === 1 || menu.slot1Locked
        ? ROM_MAP[menu.selectedSlot2!]?.name ?? 'LOCKED'
        : '??? LOCKED'
      : menu.selectedSlot2
      ? ROM_MAP[menu.selectedSlot2]?.name ?? '...'
      : 'SLOT 2';

    drawPixelText(this.setPixel, 'P1', 7, 20, 2, 1);
    drawPixelText(this.setPixel, s1Label.slice(0, 10), 7, 27, 3, 1);
    drawPixelText(this.setPixel, 'P2', 86, 20, 2, 1);
    drawPixelText(this.setPixel, s2Label.slice(0, 10), 86, 27, 3, 1);

    // 4x5 ROM Grid (20 ROMs)
    const gridX = 8;
    const gridY = 39;
    const cellW = 28;
    const cellH = 16;

    for (let i = 0; i < ROM_MODULES.length; i++) {
      const rom = ROM_MODULES[i];
      const col = i % 5;
      const row = Math.floor(i / 5);
      const cx = gridX + col * (cellW + 1);
      const cy = gridY + row * (cellH + 1);
      const isCursor = i === menu.romCursor;

      if (isCursor) {
        this.fillRect(cx, cy, cellW, cellH, 3);
        this.drawIcon(rom.iconBitmap, cx + 2, cy + 4, 0);
        drawPixelText(this.setPixel, rom.shortName, cx + 12, cy + 6, 0, 1);
      } else {
        this.fillRect(cx, cy, cellW, cellH, 1);
        this.strokeRect(cx, cy, cellW, cellH, 2);
        this.drawIcon(rom.iconBitmap, cx + 2, cy + 4, 3);
        drawPixelText(this.setPixel, rom.shortName, cx + 12, cy + 6, 3, 1);
      }
    }

    // Bottom focused ROM detail
    const focused = ROM_MODULES[menu.romCursor] ?? ROM_MODULES[0];
    this.fillRect(0, 112, SCREEN_W, 32, 3);
    drawPixelText(this.setPixel, `${focused.code}:${focused.name}`, 6, 116, 0, 1);
    drawPixelText(this.setPixel, `CAT:${focused.category}`, 6, 124, 1, 1);
    drawPixelText(this.setPixel, 'A:SET ROM  B:BACK', 6, 134, 0, 1);
  }

  private renderFusion(slot1: RomId, slot2: RomId, progress: number): void {
    const r1 = ROM_MAP[slot1];
    const r2 = ROM_MAP[slot2];

    this.fillRect(0, 0, SCREEN_W, SCREEN_H, 3);
    this.fillRect(4, 4, SCREEN_W - 8, SCREEN_H - 8, 0);

    const slide = Math.min(1, progress * 1.8);
    const leftX = Math.floor(10 + slide * 28);
    const rightX = Math.floor(118 - slide * 28);

    // Cartridges converging
    this.fillRect(leftX, 24, 34, 24, 2);
    this.strokeRect(leftX, 24, 34, 24, 3);
    this.drawIcon(r1.iconBitmap, leftX + 13, 28, 0);
    drawPixelText(this.setPixel, r1.shortName, leftX + 10, 40, 0, 1);

    this.fillRect(rightX, 24, 34, 24, 2);
    this.strokeRect(rightX, 24, 34, 24, 3);
    this.drawIcon(r2.iconBitmap, rightX + 13, 28, 0);
    drawPixelText(this.setPixel, r2.shortName, rightX + 10, 40, 0, 1);

    if (progress < 0.6) {
      const msg = 'FUSING ROMS...';
      const mw = measurePixelText(msg, 1);
      drawPixelText(this.setPixel, msg, Math.floor((SCREEN_W - mw) / 2), 68, 3, 1);
      this.strokeRect(30, 80, 100, 8, 3);
      this.fillRect(32, 82, Math.floor(96 * Math.min(1, progress / 0.6)), 4, 3);
    } else {
      this.fillRect(10, 60, 140, 14, 3);
      drawPixelText(this.setPixel, 'FUSION COMPLETE!', 34, 65, 0, 1);
      drawPixelText(this.setPixel, `${r1.name} +`, 14, 82, 3, 1);
      drawPixelText(this.setPixel, `${r2.name}`, 14, 92, 3, 1);
      drawPixelText(this.setPixel, 'GET READY!', 52, 118, 2, 1);
    }
  }

  private renderSubMenuOverlay(menu: LcdMenuState): void {
    this.fillRect(0, 0, SCREEN_W, 16, 3);
    drawPixelText(this.setPixel, menu.screen.replace('_', ' '), 6, 6, 0, 1);
    drawPixelText(this.setPixel, menu.statusBanner ?? 'USE PANEL OR D-PAD', 10, 44, 3, 1);
    drawPixelText(this.setPixel, 'B:RETURN TO TITLE', 10, 126, 2, 1);
  }

  private renderBattle(
    snap: GameSnapshot,
    menu: LcdMenuState,
    enableShake: boolean,
    enableFlash: boolean
  ): void {
    // 1. Top HUD Bar (y: 0..15)
    this.fillRect(0, 0, SCREEN_W, HUD_TOP_H, 3);
    const p0 = snap.players[0];
    const p1 = snap.players[1];

    // P1 HP/Points + Round stars
    drawPixelText(this.setPixel, 'P1', 3, 2, 0, 1);
    this.drawHpOrPts(p0, 15, 2, snap.rules.victoryMode === 'POINTS');
    for (let r = 0; r < 3; r++) {
      this.fillRect(3 + r * 5, 10, 3, 3, r < snap.roundsWon[0] ? 0 : 2);
    }

    // Center Timer & Active ROM shortcodes
    const secs = Math.ceil(snap.roundTimeLeft).toString().padStart(2, '0');
    drawPixelText(this.setPixel, secs, 75, 2, 0, 1);
    const r1s = ROM_MAP[snap.rules.slot1]?.shortName ?? '---';
    const r2s = ROM_MAP[snap.rules.slot2]?.shortName ?? '---';
    const romPairTxt = `${r1s}+${r2s}`;
    const rw = measurePixelText(romPairTxt, 1);
    drawPixelText(this.setPixel, romPairTxt, Math.floor((SCREEN_W - rw) / 2), 9, 1, 1);

    // P2 HP/Points + Round stars
    drawPixelText(this.setPixel, 'P2', 147, 2, 0, 1);
    this.drawHpOrPts(p1, 121, 2, snap.rules.victoryMode === 'POINTS', true);
    for (let r = 0; r < 3; r++) {
      this.fillRect(142 + r * 5, 10, 3, 3, r < snap.roundsWon[1] ? 0 : 2);
    }

    // 2. Arena Rendering
    const shakeX = enableShake && snap.screenShake > 0 ? Math.round((Math.sin(snap.tick * 2.1)) * snap.screenShake) : 0;
    const shakeY = enableShake && snap.screenShake > 0 ? Math.round((Math.cos(snap.tick * 2.7)) * snap.screenShake) : 0;

    if (snap.rules.darkFog && menu.isLocalSplitMode) {
      // Split-screen independent visibility for Local 2P!
      this.renderViewport(snap, 0, 0, 79, shakeX, shakeY, menu.showHitboxes);
      this.renderViewport(snap, 1, 81, 79, shakeX, shakeY, menu.showHitboxes);
      this.fillRect(79, HUD_TOP_H, 2, ARENA_H, 3);
    } else {
      this.renderViewport(snap, menu.viewerId, 0, SCREEN_W, shakeX, shakeY, menu.showHitboxes);
    }

    // Hit flash inversion
    if (enableFlash && snap.screenFlash > 0.04) {
      for (let i = 0; i < this.buffer.length; i++) {
        this.buffer[i] = (3 - this.buffer[i]) as 0 | 1 | 2 | 3;
      }
    }

    // RANDOM ROM banner
    if (snap.randomBannerTimer > 0 && snap.lastRandomRomName) {
      this.fillRect(16, 20, 128, 12, 3);
      this.strokeRect(17, 21, 126, 10, 0);
      const txt = `+ROM: ${snap.lastRandomRomName}`;
      const tw = measurePixelText(txt, 1);
      drawPixelText(this.setPixel, txt, Math.floor((SCREEN_W - tw) / 2), 24, 0, 1);
    }

    // 3. Bottom Action Strip (y: 136..143)
    this.fillRect(0, 136, SCREEN_W, 8, 3);
    const viewer = snap.players[menu.viewerId];
    const activeAction = snap.rules.actions[viewer.selectedActionIndex] ?? 'TACKLE';
    const bAction = snap.rules.actions[0] === 'TACKLE' ? 'EVD' : 'TCK';
    let botText = `A:${formatActionShort(activeAction)} B:${bAction}`;
    if (snap.rules.actions.length > 1) {
      botText += ' SEL';
    }
    if (viewer.maxAmmo > 0) {
      botText += ` AM:${viewer.ammo}`;
    } else if (snap.rules.timeSlowWhileStill) {
      botText += ` TM:${Math.ceil(viewer.timeStamina * 33)}%`;
    }
    drawPixelText(this.setPixel, botText, 3, 138, 0, 1);

    if (menu.networkStatusLabel) {
      const nw = measurePixelText(menu.networkStatusLabel, 1);
      drawPixelText(this.setPixel, menu.networkStatusLabel, SCREEN_W - nw - 3, 138, 1, 1);
    }

    // 4. Countdown / Round Result / Match Result overlays
    if (menu.screen === 'COUNTDOWN') {
      this.fillRect(42, 58, 76, 24, 3);
      this.strokeRect(43, 59, 74, 22, 0);
      const label = menu.countdownNum > 0 ? `${menu.countdownNum}` : 'FIGHT!';
      const lw = measurePixelText(label, 2);
      drawPixelText(this.setPixel, label, Math.floor((SCREEN_W - lw) / 2), 65, 0, 2);
    } else if (menu.screen === 'ROUND_RESULT' && snap.roundWinner !== null) {
      this.fillRect(20, 52, 120, 34, 3);
      this.strokeRect(21, 53, 118, 32, 0);
      const winText =
        snap.roundWinner === 'DRAW'
          ? 'ROUND DRAW!'
          : `P${snap.roundWinner + 1} WIN ROUND!`;
      const ww = measurePixelText(winText, 1);
      drawPixelText(this.setPixel, winText, Math.floor((SCREEN_W - ww) / 2), 60, 0, 1);
      const reason = snap.roundEndReason ?? '';
      const rw2 = measurePixelText(reason, 1);
      drawPixelText(this.setPixel, reason, Math.floor((SCREEN_W - rw2) / 2), 72, 1, 1);
    } else if (menu.screen === 'MATCH_RESULT') {
      this.fillRect(14, 42, 132, 54, 3);
      this.strokeRect(15, 43, 130, 52, 0);
      const w0 = snap.roundsWon[0];
      const w1 = snap.roundsWon[1];
      const champ = w0 > w1 ? 'P1 VICTORY!' : w1 > w0 ? 'P2 VICTORY!' : 'MATCH DRAW!';
      const cw = measurePixelText(champ, 1);
      drawPixelText(this.setPixel, champ, Math.floor((SCREEN_W - cw) / 2), 51, 0, 1);
      const score = `${w0} - ${w1}`;
      const sw = measurePixelText(score, 2);
      drawPixelText(this.setPixel, score, Math.floor((SCREEN_W - sw) / 2), 63, 0, 2);
      drawPixelText(this.setPixel, 'A:REMATCH  B:EXIT', 35, 83, 1, 1);
    }
  }

  private drawHpOrPts(
    p: PlayerState,
    x: number,
    y: number,
    isPointsMode: boolean,
    alignRight = false
  ): void {
    if (isPointsMode) {
      const txt = `${p.points}PT`;
      drawPixelText(this.setPixel, txt, x, y, 0, 1);
      return;
    }
    const maxHearts = Math.min(5, p.maxHp);
    for (let i = 0; i < maxHearts; i++) {
      const idx = alignRight ? maxHearts - 1 - i : i;
      const hx = x + idx * 7;
      const filled = i < p.hp;
      if (filled) {
        this.fillRect(hx, y, 5, 5, 0);
      } else {
        this.strokeRect(hx, y, 5, 5, 1);
      }
    }
  }

  private renderViewport(
    snap: GameSnapshot,
    viewerId: 0 | 1,
    vpX: number,
    vpW: number,
    shakeX: number,
    shakeY: number,
    showHitboxes: boolean
  ): void {
    const viewer = snap.players[viewerId];
    const camX =
      vpW < SCREEN_W
        ? Math.max(0, Math.min(ARENA_W - vpW, Math.round(viewer.x + viewer.w / 2 - vpW / 2)))
        : 0;
    const map = MAP_BY_ID[snap.mapId];
    const broken = new Set(snap.brokenTiles);

    const drawClippedRect = (rx: number, ry: number, rw: number, rh: number, tone: 0 | 1 | 2 | 3) => {
      const sx = Math.floor(rx - camX + vpX + shakeX);
      const sy = Math.floor(ry + HUD_TOP_H + shakeY);
      const x0 = Math.max(vpX, sx);
      const x1 = Math.min(vpX + vpW, sx + rw);
      const y0 = Math.max(HUD_TOP_H, sy);
      const y1 = Math.min(HUD_TOP_H + ARENA_H, sy + rh);
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          this.setPixel(px, py, tone);
        }
      }
    };

    const drawClippedPixel = (px: number, py: number, tone: 0 | 1 | 2 | 3) => {
      const sx = Math.floor(px - camX + vpX + shakeX);
      const sy = Math.floor(py + HUD_TOP_H + shakeY);
      if (sx >= vpX && sx < vpX + vpW && sy >= HUD_TOP_H && sy < HUD_TOP_H + ARENA_H) {
        this.setPixel(sx, sy, tone);
      }
    };

    // Tiles
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (snap.rules.horizontalLoop && (c === 0 || c === GRID_COLS - 1) && r > 0 && r < GRID_ROWS - 1) {
          // Dotted portal edge indicator
          if (r % 2 === 0) {
            drawClippedRect(c * TILE_SIZE + (c === 0 ? 0 : 7), r * TILE_SIZE + 2, 1, 4, 1);
          }
          continue;
        }
        const t = map.grid[r][c];
        if (t === 1) {
          drawClippedRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE, 2);
          drawClippedRect(c * TILE_SIZE + 1, r * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2, 3);
        } else if (t === 2 && !broken.has(`${r},${c}`)) {
          drawClippedRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE, 3);
          drawClippedRect(c * TILE_SIZE + 2, r * TILE_SIZE + 2, 4, 4, 1);
        } else if (t === 3) {
          drawClippedRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, 2, 2);
          drawClippedRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, 1, 3);
        }
      }
    }

    // BUILD blocks
    for (const blk of snap.blocks) {
      const bx = blk.col * TILE_SIZE;
      const by = blk.row * TILE_SIZE;
      drawClippedRect(bx, by, TILE_SIZE, TILE_SIZE, 3);
      drawClippedRect(bx + 1, by + 1, TILE_SIZE - 2, TILE_SIZE - 2, blk.ownerId === 0 ? 1 : 2);
    }

    // Portals
    for (const pt of snap.portals) {
      const blink = (snap.tick >> 2) % 2;
      drawClippedRect(pt.x - 4, pt.y - 5, 8, 10, 3);
      drawClippedRect(pt.x - 2, pt.y - 3, 4, 6, blink === 0 ? 0 : 1);
      if (pt.pairIndex === 1) {
        drawClippedPixel(pt.x, pt.y, 3);
      }
    }

    // Coins
    for (const coin of snap.coins) {
      const bob = Math.round(Math.sin(coin.bobPhase));
      drawClippedRect(coin.x - 2, coin.y - 3 + bob, 4, 6, 3);
      drawClippedRect(coin.x - 1, coin.y - 2 + bob, 2, 4, 0);
    }

    // Clones
    for (const cl of snap.clones) {
      if ((snap.tick + cl.id) % 2 === 0) {
        drawClippedRect(cl.x, cl.y, cl.w, cl.h, 1);
        drawClippedRect(cl.x + 1, cl.y + 1, cl.w - 2, cl.h - 2, 2);
      }
    }

    // Players
    for (const p of snap.players) {
      if (p.hitFlashTimer > 0 && (snap.tick % 2 === 0)) continue;
      // DARK hiding rule: enemy hidden unless inside vision or flashing
      if (snap.rules.darkFog && p.id !== viewerId) {
        const dist = Math.hypot(
          p.x + p.w / 2 - (viewer.x + viewer.w / 2),
          p.y + p.h / 2 - (viewer.y + viewer.h / 2)
        );
        const visRad = viewer.lightFlashTimer > 0 ? 54 : 38;
        if (dist > visRad && p.lightFlashTimer <= 0) {
          continue;
        }
      }

      const bodyTone: 0 | 1 | 2 | 3 = p.id === 0 ? 3 : 2;
      const trimTone: 0 | 1 | 2 | 3 = p.id === 0 ? 0 : 3;
      drawClippedRect(p.x, p.y, p.w, p.h, bodyTone);
      // Visor / Eye indicating facing and gravity
      const eyeY = p.gravityDir === 1 ? p.y + 2 : p.y + p.h - 4;
      const eyeX = p.facing === 1 ? p.x + p.w - 4 : p.x + 1;
      drawClippedRect(eyeX, eyeY, 3, 2, trimTone);

      // P2 crown/stripe distinction
      if (p.id === 1) {
        drawClippedRect(p.x + 1, p.y + Math.floor(p.h / 2), p.w - 2, 1, 0);
      }

      // Sword slash visual
      if (p.swordTimer > 0) {
        const sx = p.facing === 1 ? p.x + p.w : p.x - 10;
        drawClippedRect(sx, p.y + 1, 10, 2, 3);
        drawClippedRect(sx + (p.facing === 1 ? 2 : 0), p.y + 3, 8, 2, 1);
      }

      if (showHitboxes) {
        // Outline hitbox
        drawClippedRect(p.x, p.y, p.w, 1, 3);
        drawClippedRect(p.x, p.y + p.h - 1, p.w, 1, 3);
      }
    }

    // Bombs
    for (const b of snap.bombs) {
      const flash = b.fuse < 0.6 && (snap.tick % 4 < 2);
      drawClippedRect(b.x, b.y, 6, 6, flash ? 0 : 3);
      drawClippedRect(b.x + 1, b.y + 1, 4, 4, flash ? 3 : 2);
      drawClippedPixel(b.x + 3, b.y - 1, 3);
    }

    // Bullets
    for (const bul of snap.bullets) {
      drawClippedRect(bul.x, bul.y, bul.isShockwave ? 3 : 2, bul.isShockwave ? 3 : 2, 3);
      drawClippedPixel(bul.x, bul.y, 0);
    }

    // Particles
    for (const pt of snap.particles) {
      drawClippedRect(pt.x, pt.y, pt.size, pt.size, pt.tone);
    }

    // DARK Fog-of-War overlay mask
    if (snap.rules.darkFog) {
      const vcx = viewer.x + viewer.w / 2 - camX + vpX + shakeX;
      const vcy = viewer.y + viewer.h / 2 + HUD_TOP_H + shakeY;
      const radius = viewer.lightFlashTimer > 0 ? 54 : 38;
      const rSq = radius * radius;
      for (let py = HUD_TOP_H; py < HUD_TOP_H + ARENA_H; py++) {
        for (let px = vpX; px < vpX + vpW; px++) {
          const dx = px - vcx;
          const dy = py - vcy;
          const dSq = dx * dx + dy * dy;
          if (dSq > rSq) {
            this.setPixel(px, py, 3);
          } else if (dSq > rSq * 0.72 && ((px + py) & 1) === 0) {
            // Dithered penumbra edge
            this.setPixel(px, py, 3);
          }
        }
      }
    }
  }

  private flushToCanvas(ctx: CanvasRenderingContext2D, paletteId: PaletteId, ghosting: boolean): void {
    const palette = LCD_PALETTES[paletteId] ?? LCD_PALETTES.DMG_GREEN;
    if (!this.imageData) {
      this.imageData = ctx.createImageData(SCREEN_W, SCREEN_H);
    }
    const data = this.imageData.data;
    const len = SCREEN_W * SCREEN_H;

    for (let i = 0; i < len; i++) {
      const tone = this.buffer[i];
      const [r, g, b] = palette.colors[tone];
      const offset = i * 4;
      if (ghosting && this.hasPrev) {
        const prevTone = this.prevBuffer[i];
        const [pr, pg, pb] = palette.colors[prevTone];
        data[offset] = Math.round(r * 0.78 + pr * 0.22);
        data[offset + 1] = Math.round(g * 0.78 + pg * 0.22);
        data[offset + 2] = Math.round(b * 0.78 + pb * 0.22);
      } else {
        data[offset] = r;
        data[offset + 1] = g;
        data[offset + 2] = b;
      }
      data[offset + 3] = 255;
    }

    this.prevBuffer.set(this.buffer);
    this.hasPrev = true;
    ctx.putImageData(this.imageData, 0, 0);
  }
}
