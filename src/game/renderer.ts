import { formatActionShort } from './fusion';
import { GAME_ROMS, GAME_ROM_MAP } from './gameRoms';
import { MAP_BY_ID } from './maps';
import { formatModeHudStat, renderModeWorld } from './modeRenderers';
import { LCD_PALETTES } from './palettes';
import { drawPixelText, measurePixelText } from './pixelFont';
import { ROM_MAP, ROM_MODULES } from './roms';
import {
  ARENA_H,
  ARENA_W,
  GameRomId,
  GameSelectMode,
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
    | 'GAME_SELECT'
    | 'ROM_SELECT'
    | 'FUSION'
    | 'COUNTDOWN'
    | 'BATTLE'
    | 'ROUND_RESULT'
    | 'ROM_CHANGE'
    | 'MATCH_RESULT'
    | 'ROM_LAB_SETUP'
    | 'GENRE_FUSION'
    | 'ROM_LIBRARY'
    | 'GAME_LIBRARY'
    | 'SETTINGS';
  bootProgress: number; // 0..1
  cursor: number;
  subCursor: number;
  titleItems: string[];
  gameCursor: number;
  selectedGameRom: GameRomId;
  gameSelectMode: GameSelectMode;
  gameVotes: [GameRomId | null, GameRomId | null];
  romCursor: number;
  selectedSlot1: RomId | null;
  selectedSlot2: RomId | null;
  slot1Locked: boolean;
  slot2Locked: boolean;
  countdownNum: number;
  fusionProgress: number; // 0..1
  fusionGeneratedTitle?: string;
  fusionVictoryText?: string;
  romChangeTimer: number;
  romChangeTargetPlayer: 0 | 1 | 'BOTH' | null;
  isLocalSplitMode: boolean;
  viewerId: 0 | 1; // 0 in CPU/Online P1/Lab, 1 in Online P2
  showHitboxes: boolean;
  showMonsterPath?: boolean;
  networkStatusLabel?: string;
  pingMs?: number;
  reconnecting?: boolean;
  roomCode?: string;
  statusBanner?: string;
}

const SKI_COURSE_LEN = 960;
const SKI_FINISH_Y = 910;
const CLIMB_TOWER_H = 440;
const CLIMB_SUMMIT_Y = 26;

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
    } else if (menu.screen === 'GAME_SELECT') {
      this.renderGameSelect(menu);
    } else if (menu.screen === 'FUSION' && menu.selectedSlot1 && menu.selectedSlot2) {
      this.renderFusion(menu);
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
    const targetY = 50;
    const dropY = Math.min(targetY, Math.floor(-14 + progress * 1.45 * (targetY + 14)));
    const title = 'ROM MIX v2.1';
    const w = measurePixelText(title, 2);
    drawPixelText(this.setPixel, title, Math.floor((SCREEN_W - w) / 2), dropY, 3, 2);

    if (progress > 0.55) {
      this.fillRect(22, 68, 116, 1, 2);
      const sub = 'GAME COLLECTION';
      const sw = measurePixelText(sub, 1);
      drawPixelText(this.setPixel, sub, Math.floor((SCREEN_W - sw) / 2), 75, 3, 1);
    }
    if (progress > 0.8) {
      const cap = `${GAME_ROMS.length} GAMES + ${ROM_MODULES.length} RULES`;
      const cw = measurePixelText(cap, 1);
      drawPixelText(this.setPixel, cap, Math.floor((SCREEN_W - cw) / 2), 104, 2, 1);
    }
  }

  private renderTitle(menu: LcdMenuState): void {
    this.fillRect(0, 0, SCREEN_W, 34, 3);
    this.fillRect(4, 4, SCREEN_W - 8, 26, 0);
    this.strokeRect(6, 6, SCREEN_W - 12, 22, 2);
    const title = 'ROM MIX v2.1';
    const tw = measurePixelText(title, 2);
    drawPixelText(this.setPixel, title, Math.floor((SCREEN_W - tw) / 2), 9, 3, 2);
    const sub = 'GAME COLLECTION UNIT';
    const sw = measurePixelText(sub, 1);
    drawPixelText(this.setPixel, sub, Math.floor((SCREEN_W - sw) / 2), 21, 2, 1);

    // Scrollable menu window (6 visible items)
    const maxVisible = 6;
    const total = menu.titleItems.length;
    const scrollStart = Math.max(
      0,
      Math.min(Math.max(0, total - maxVisible), menu.cursor - Math.floor(maxVisible / 2))
    );
    const startY = 42;
    for (let i = 0; i < maxVisible; i++) {
      const idx = scrollStart + i;
      if (idx >= total) break;
      const item = menu.titleItems[idx];
      const y = startY + i * 14;
      const selected = idx === menu.cursor;
      if (selected) {
        this.fillRect(14, y - 2, 132, 11, 3);
        drawPixelText(this.setPixel, '>', 18, y, 0, 1);
        drawPixelText(this.setPixel, item.slice(0, 18), 27, y, 0, 1);
      } else {
        drawPixelText(this.setPixel, item.slice(0, 18), 27, y, 3, 1);
      }
    }

    if (scrollStart > 0) {
      drawPixelText(this.setPixel, '^', 148, 40, 2, 1);
    }
    if (scrollStart + maxVisible < total) {
      drawPixelText(this.setPixel, 'v', 148, 120, 2, 1);
    }

    this.fillRect(0, 132, SCREEN_W, 12, 1);
    drawPixelText(this.setPixel, 'A:OK  UP/DN:MOVE', 32, 136, 3, 1);
  }

  private renderGameSelect(menu: LcdMenuState): void {
    const perPage = 10;
    const page = Math.floor(menu.gameCursor / perPage);
    const totalPages = Math.ceil(GAME_ROMS.length / perPage);
    const startIdx = page * perPage;

    this.fillRect(0, 0, SCREEN_W, 14, 3);
    drawPixelText(this.setPixel, `GAME ROM P${page + 1}/${totalPages}`, 6, 4, 0, 1);
    const modeTag = menu.gameSelectMode;
    const mw = measurePixelText(modeTag, 1);
    drawPixelText(this.setPixel, modeTag, SCREEN_W - mw - 5, 4, 1, 1);

    // 5x2 grid per page (50 games across 5 pages)
    const gridX = 8;
    const gridY = 20;
    const cellW = 28;
    const cellH = 35;

    for (let slot = 0; slot < perPage; slot++) {
      const idx = startIdx + slot;
      if (idx >= GAME_ROMS.length) break;
      const grom = GAME_ROMS[idx];
      const col = slot % 5;
      const row = Math.floor(slot / 5);
      const cx = gridX + col * (cellW + 1);
      const cy = gridY + row * (cellH + 3);
      const isCursor = idx === menu.gameCursor;

      if (isCursor) {
        this.fillRect(cx, cy, cellW, cellH, 3);
        this.drawIcon(grom.iconBitmap, cx + 10, cy + 5, 0);
        drawPixelText(this.setPixel, grom.shortName, cx + 5, cy + 17, 0, 1);
        drawPixelText(this.setPixel, grom.code, cx + 5, cy + 25, 1, 1);
      } else {
        this.fillRect(cx, cy, cellW, cellH, 1);
        this.strokeRect(cx, cy, cellW, cellH, grom.isFlagship ? 3 : 2);
        this.drawIcon(grom.iconBitmap, cx + 10, cy + 5, 3);
        drawPixelText(this.setPixel, grom.shortName, cx + 5, cy + 17, 3, 1);
        drawPixelText(this.setPixel, grom.code, cx + 5, cy + 25, 2, 1);
      }
    }

    const focused = GAME_ROMS[menu.gameCursor] ?? GAME_ROMS[0];
    this.fillRect(0, 100, SCREEN_W, 44, 3);
    const sp = focused.isFlagship ? ' [SP]' : '';
    drawPixelText(this.setPixel, `${focused.code}:${focused.name}${sp}`.slice(0, 25), 6, 104, 0, 1);
    drawPixelText(this.setPixel, `${focused.category} | ${focused.perspective}`, 6, 114, 1, 1);
    drawPixelText(this.setPixel, focused.victoryText.slice(0, 25), 6, 123, 0, 1);
    drawPixelText(this.setPixel, 'A:SET GAME  B:BACK', 6, 134, 1, 1);
  }

  private renderRomSelect(menu: LcdMenuState): void {
    this.fillRect(0, 0, SCREEN_W, 14, 3);
    const grom = GAME_ROM_MAP[menu.selectedGameRom] ?? GAME_ROMS[0];
    const header =
      menu.screen === 'ROM_CHANGE'
        ? `SWAP (${Math.ceil(menu.romChangeTimer)}S)`
        : 'RULE ROM SELECT';
    drawPixelText(this.setPixel, header, 4, 4, 0, 1);
    const gTag = `G:${grom.shortName}`;
    const gw = measurePixelText(gTag, 1);
    drawPixelText(this.setPixel, gTag, SCREEN_W - gw - 4, 4, 1, 1);

    // Two slots display at top
    this.fillRect(4, 16, 73, 17, 1);
    this.strokeRect(4, 16, 73, 17, 3);
    this.fillRect(83, 16, 73, 17, 1);
    this.strokeRect(83, 16, 73, 17, 3);

    const s1Label = menu.slot1Locked
      ? menu.viewerId === 0 || menu.slot2Locked
        ? ROM_MAP[menu.selectedSlot1!]?.name ?? 'LOCKED'
        : '??? LOCKED'
      : menu.selectedSlot1
      ? ROM_MAP[menu.selectedSlot1]?.name ?? '...'
      : 'RULE 1';
    const s2Label = menu.slot2Locked
      ? menu.viewerId === 1 || menu.slot1Locked
        ? ROM_MAP[menu.selectedSlot2!]?.name ?? 'LOCKED'
        : '??? LOCKED'
      : menu.selectedSlot2
      ? ROM_MAP[menu.selectedSlot2]?.name ?? '...'
      : 'RULE 2';

    drawPixelText(this.setPixel, 'P1', 7, 18, 2, 1);
    drawPixelText(this.setPixel, s1Label.slice(0, 10), 7, 25, 3, 1);
    drawPixelText(this.setPixel, 'P2', 86, 18, 2, 1);
    drawPixelText(this.setPixel, s2Label.slice(0, 10), 86, 25, 3, 1);

    // Scrollable 5-column grid (4 visible rows of 5 = 20 cells, scrolling through 30 ROMs)
    const cols = 5;
    const visibleRows = 4;
    const cursorRow = Math.floor(menu.romCursor / cols);
    const totalRows = Math.ceil(ROM_MODULES.length / cols);
    const startRow = Math.max(0, Math.min(totalRows - visibleRows, cursorRow - 1));

    const gridX = 7;
    const gridY = 36;
    const cellW = 28;
    const cellH = 17;

    for (let r = 0; r < visibleRows; r++) {
      const actualRow = startRow + r;
      for (let c = 0; c < cols; c++) {
        const idx = actualRow * cols + c;
        if (idx >= ROM_MODULES.length) break;
        const rom = ROM_MODULES[idx];
        const cx = gridX + c * (cellW + 1);
        const cy = gridY + r * (cellH + 1);
        const isCursor = idx === menu.romCursor;

        if (isCursor) {
          this.fillRect(cx, cy, cellW, cellH, 3);
          this.drawIcon(rom.iconBitmap, cx + 2, cy + 4, 0);
          drawPixelText(this.setPixel, rom.shortName, cx + 12, cy + 6, 0, 1);
          if (rom.isSpecial) this.fillRect(cx + cellW - 3, cy + 1, 2, 2, 0);
        } else {
          this.fillRect(cx, cy, cellW, cellH, 1);
          this.strokeRect(cx, cy, cellW, cellH, rom.isSpecial ? 3 : 2);
          this.drawIcon(rom.iconBitmap, cx + 2, cy + 4, 3);
          drawPixelText(this.setPixel, rom.shortName, cx + 12, cy + 6, 3, 1);
          if (rom.isSpecial) this.fillRect(cx + cellW - 3, cy + 1, 2, 2, 3);
        }
      }
    }

    // Scroll indicator bar on right edge
    if (totalRows > visibleRows) {
      const trackH = 68;
      const thumbH = Math.max(12, Math.floor((visibleRows / totalRows) * trackH));
      const thumbY = gridY + Math.floor((startRow / (totalRows - visibleRows)) * (trackH - thumbH));
      this.fillRect(154, gridY, 3, trackH, 1);
      this.fillRect(154, thumbY, 3, thumbH, 3);
    }

    const focused = ROM_MODULES[menu.romCursor] ?? ROM_MODULES[0];
    this.fillRect(0, 111, SCREEN_W, 33, 3);
    const spBadge = focused.isSpecial ? ' [SP]' : '';
    drawPixelText(this.setPixel, `${focused.code}:${focused.name}${spBadge}`, 6, 114, 0, 1);
    drawPixelText(this.setPixel, `CAT:${focused.category}`, 6, 123, 1, 1);
    drawPixelText(this.setPixel, 'A:SET RULE  B:BACK', 6, 134, 0, 1);
  }

  private renderFusion(menu: LcdMenuState): void {
    const grom = GAME_ROM_MAP[menu.selectedGameRom] ?? GAME_ROMS[0];
    const r1 = ROM_MAP[menu.selectedSlot1!];
    const r2 = ROM_MAP[menu.selectedSlot2!];
    const progress = menu.fusionProgress;

    this.fillRect(0, 0, SCREEN_W, SCREEN_H, 3);
    this.fillRect(4, 4, SCREEN_W - 8, SCREEN_H - 8, 0);

    // Three cartridges along top
    const slide = Math.min(1, progress * 1.5);
    const yGame = Math.floor(8 + slide * 8);
    const yRule = Math.floor(4 + slide * 12);

    // GAME slot cartridge (center top)
    this.fillRect(60, yGame, 40, 22, 3);
    this.strokeRect(61, yGame + 1, 38, 20, 0);
    this.drawIcon(grom.iconBitmap, 64, yGame + 6, 0);
    drawPixelText(this.setPixel, grom.shortName, 76, yGame + 8, 0, 1);

    // RULE 1 (left) & RULE 2 (right)
    this.fillRect(14, yRule, 38, 22, 2);
    this.strokeRect(14, yRule, 38, 22, 3);
    this.drawIcon(r1.iconBitmap, 17, yRule + 6, 0);
    drawPixelText(this.setPixel, r1.shortName, 29, yRule + 8, 0, 1);

    this.fillRect(108, yRule, 38, 22, 2);
    this.strokeRect(108, yRule, 38, 22, 3);
    this.drawIcon(r2.iconBitmap, 111, yRule + 6, 0);
    drawPixelText(this.setPixel, r2.shortName, 123, yRule + 8, 0, 1);

    // Step-by-step load sequence
    const isRun = grom.id === 'GAME_050';
    const lines: { text: string; activeAt: number; tone: 0 | 1 | 2 | 3 }[] = isRun
      ? [
          { text: 'UNKNOWN ENTITY DETECTED', activeAt: 0.05, tone: 3 },
          { text: `RULE1:${r1.shortName}  RULE2:${r2.shortName}`, activeAt: 0.25, tone: 3 },
          { text: 'MONSTER ACTIVE', activeAt: 0.45, tone: 2 },
          { text: 'ESCAPE OR FIGHT', activeAt: 0.6, tone: 3 },
        ]
      : [
          { text: `GAME ROM LOADED: ${grom.shortName}`, activeAt: 0.05, tone: 3 },
          { text: `RULE ROM 1 LOADED: ${r1.shortName}`, activeAt: 0.22, tone: 3 },
          { text: `RULE ROM 2 LOADED: ${r2.shortName}`, activeAt: 0.38, tone: 3 },
          { text: 'FUSION PROCESSING...', activeAt: 0.54, tone: 2 },
        ];

    let yCursor = 46;
    for (const ln of lines) {
      if (progress >= ln.activeAt) {
        drawPixelText(this.setPixel, ln.text, 10, yCursor, ln.tone, 1);
      }
      yCursor += 10;
    }

    if (progress < 0.75) {
      this.strokeRect(20, 92, 120, 8, 3);
      this.fillRect(22, 94, Math.floor(116 * Math.min(1, progress / 0.75)), 4, 3);
    } else {
      this.fillRect(8, 86, 144, 13, 3);
      const genHdr = isRun ? 'ESCAPE PROTOCOL LIVE!' : 'NEW GAME GENERATED!';
      const gw = measurePixelText(genHdr, 1);
      drawPixelText(this.setPixel, genHdr, Math.floor((SCREEN_W - gw) / 2), 90, 0, 1);

      const genTitle = (menu.fusionGeneratedTitle || `${grom.name} x ${r1.name} x ${r2.name}`).slice(0, 26);
      const tw = measurePixelText(genTitle, 1);
      drawPixelText(this.setPixel, genTitle, Math.max(6, Math.floor((SCREEN_W - tw) / 2)), 104, 3, 1);

      const vic = (menu.fusionVictoryText || grom.victoryText).slice(0, 26);
      const vw = measurePixelText(vic, 1);
      drawPixelText(this.setPixel, vic, Math.max(6, Math.floor((SCREEN_W - vw) / 2)), 118, 2, 1);
    }
  }

  private renderSubMenuOverlay(menu: LcdMenuState): void {
    this.fillRect(0, 0, SCREEN_W, 16, 3);
    drawPixelText(this.setPixel, menu.screen.replace('_', ' '), 6, 5, 0, 1);
    drawPixelText(this.setPixel, menu.statusBanner ?? 'USE SIDE PANEL OR D-PAD', 10, 44, 3, 1);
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

    // Left (P1) and Right (P2) genre-aware stats
    this.drawGenrePlayerHud(snap, p0, 2, false);
    this.drawGenrePlayerHud(snap, p1, 108, true);

    // Center Timer & Active ROM shortcodes
    const secs = Math.ceil(snap.roundTimeLeft).toString().padStart(2, '0');
    drawPixelText(this.setPixel, secs, 75, 1, 0, 1);
    const gs = GAME_ROM_MAP[snap.gameRomId]?.shortName ?? 'G01';
    const r1s = ROM_MAP[snap.rules.slot1]?.shortName ?? '---';
    const r2s = ROM_MAP[snap.rules.slot2]?.shortName ?? '---';
    const romPairTxt = `${gs}:${r1s}+${r2s}`;
    const rw = measurePixelText(romPairTxt, 1);
    drawPixelText(this.setPixel, romPairTxt, Math.floor((SCREEN_W - rw) / 2), 9, 1, 1);

    // 2. Arena / World Rendering
    const shakeX = enableShake && snap.screenShake > 0 ? Math.round(Math.sin(snap.tick * 2.1) * snap.screenShake) : 0;
    const shakeY = enableShake && snap.screenShake > 0 ? Math.round(Math.cos(snap.tick * 2.7) * snap.screenShake) : 0;

    const needsSplitForScroll =
      menu.isLocalSplitMode &&
      (snap.gameRomId === 'GAME_002' || snap.gameRomId === 'GAME_007' || snap.rules.darkFog);

    if (needsSplitForScroll) {
      this.renderViewport(snap, 0, 0, 79, shakeX, shakeY, menu.showHitboxes, menu.showMonsterPath);
      this.renderViewport(snap, 1, 81, 79, shakeX, shakeY, menu.showHitboxes, menu.showMonsterPath);
      this.fillRect(79, HUD_TOP_H, 2, ARENA_H, 3);
    } else {
      this.renderViewport(snap, menu.viewerId, 0, SCREEN_W, shakeX, shakeY, menu.showHitboxes, menu.showMonsterPath);
    }

    // RUN Slow-motion & Critical Kill pulse banner
    if (snap.modeData?.runSlowMoTimer && snap.modeData.runSlowMoTimer > 0) {
      this.fillRect(36, HUD_TOP_H + 6, 88, 11, 3);
      drawPixelText(this.setPixel, 'ENTITY SLAIN!', 47, HUD_TOP_H + 8, 0, 1);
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
    const grom = GAME_ROM_MAP[snap.gameRomId];
    const bAction = snap.gameRomId === 'GAME_001'
      ? (snap.rules.actions[0] === 'TACKLE' ? 'EVD' : 'TCK')
      : grom.primaryActionLabel.slice(0, 4);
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
      const label = menu.countdownNum > 0 ? `${menu.countdownNum}` : 'GO!';
      const lw = measurePixelText(label, 2);
      drawPixelText(this.setPixel, label, Math.floor((SCREEN_W - lw) / 2), 65, 0, 2);
    } else if (menu.screen === 'ROUND_RESULT' && snap.roundWinner !== null) {
      this.fillRect(16, 52, 128, 34, 3);
      this.strokeRect(17, 53, 126, 32, 0);
      const winText =
        snap.roundWinner === 'DRAW'
          ? 'ROUND DRAW!'
          : `P${snap.roundWinner + 1} WIN ROUND!`;
      const ww = measurePixelText(winText, 1);
      drawPixelText(this.setPixel, winText, Math.floor((SCREEN_W - ww) / 2), 60, 0, 1);
      const reason = (snap.roundEndReason ?? '').slice(0, 24);
      const rw2 = measurePixelText(reason, 1);
      drawPixelText(this.setPixel, reason, Math.floor((SCREEN_W - rw2) / 2), 72, 1, 1);
    } else if (menu.screen === 'MATCH_RESULT') {
      this.fillRect(12, 42, 136, 54, 3);
      this.strokeRect(13, 43, 134, 52, 0);
      const w0 = snap.roundsWon[0];
      const w1 = snap.roundsWon[1];
      const champ = w0 > w1 ? 'P1 VICTORY!' : w1 > w0 ? 'P2 VICTORY!' : 'MATCH DRAW!';
      const cw = measurePixelText(champ, 1);
      drawPixelText(this.setPixel, champ, Math.floor((SCREEN_W - cw) / 2), 51, 0, 1);
      const score = `${w0} - ${w1}`;
      const sw = measurePixelText(score, 2);
      drawPixelText(this.setPixel, score, Math.floor((SCREEN_W - sw) / 2), 63, 0, 2);
      drawPixelText(this.setPixel, 'A:REMATCH  B:EXIT', 33, 83, 1, 1);
    }
  }

  private drawGenrePlayerHud(snap: GameSnapshot, p: PlayerState, baseX: number, isRight: boolean): void {
    const label = `P${p.id + 1}`;
    if (snap.gameRomId === 'GAME_001') {
      if (!isRight) {
        drawPixelText(this.setPixel, label, 3, 2, 0, 1);
        this.drawHpOrPts(p, 15, 2, snap.rules.victoryMode === 'POINTS', false);
        for (let r = 0; r < 3; r++) {
          this.fillRect(3 + r * 5, 10, 3, 3, r < snap.roundsWon[0] ? 0 : 2);
        }
      } else {
        drawPixelText(this.setPixel, label, 147, 2, 0, 1);
        this.drawHpOrPts(p, 114, 2, snap.rules.victoryMode === 'POINTS', true);
        for (let r = 0; r < 3; r++) {
          this.fillRect(142 + r * 5, 10, 3, 3, r < snap.roundsWon[1] ? 0 : 2);
        }
      }
      return;
    }

    const num = Number(snap.gameRomId.replace('GAME_', ''));
    let stat = `${p.points}`;
    if (num >= 11) {
      stat = formatModeHudStat(snap, p);
    } else {
      switch (snap.gameRomId) {
        case 'GAME_002': {
          const pct = Math.min(100, Math.max(0, Math.round((p.progress / 1000) * 100)));
          stat = `${pct}%`;
          break;
        }
        case 'GAME_003':
          stat = `L${p.lap}/3`;
          break;
        case 'GAME_004':
          stat = `${p.points}G`;
          break;
        case 'GAME_005':
          stat = `${p.points}G S${p.seeds}`;
          break;
        case 'GAME_006':
          stat = `${p.points}/5`;
          break;
        case 'GAME_007': {
          const pct = Math.min(100, Math.max(0, Math.round((p.progress / 1000) * 100)));
          stat = `${pct}%`;
          break;
        }
        case 'GAME_008':
          stat = p.carryingOreValue > 0 ? `${p.points}+${p.carryingOreValue}` : `${p.points}G`;
          break;
        case 'GAME_009':
          stat = `${p.points}GL`;
          break;
        case 'GAME_010':
          stat = `D${Math.round(p.progress / 10)}%`;
          break;
      }
    }

    const txt = `${label}:${stat}`;
    if (!isRight) {
      drawPixelText(this.setPixel, txt, baseX, 2, 0, 1);
    } else {
      const tw = measurePixelText(txt, 1);
      drawPixelText(this.setPixel, txt, SCREEN_W - tw - 2, 2, 0, 1);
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
    showHitboxes: boolean,
    showMonsterPath = false
  ): void {
    const viewer = snap.players[viewerId];
    const camX =
      vpW < SCREEN_W && snap.gameRomId !== 'GAME_002' && snap.gameRomId !== 'GAME_007'
        ? Math.max(0, Math.min(ARENA_W - vpW, Math.round(viewer.x + viewer.w / 2 - vpW / 2)))
        : 0;

    let camY = 0;
    if (snap.gameRomId === 'GAME_002') {
      camY = Math.max(0, Math.min(SKI_COURSE_LEN - ARENA_H, Math.round(viewer.y - 36)));
    } else if (snap.gameRomId === 'GAME_007') {
      camY = Math.max(0, Math.min(CLIMB_TOWER_H - ARENA_H, Math.round(viewer.y - ARENA_H * 0.55)));
    }

    const scaleX = vpW < SCREEN_W && (snap.gameRomId === 'GAME_002' || snap.gameRomId === 'GAME_007')
      ? 0.5
      : 1;

    const drawClippedRect = (rx: number, ry: number, rw: number, rh: number, tone: 0 | 1 | 2 | 3) => {
      const adjX = scaleX === 1 ? rx - camX : rx * 0.5;
      const adjW = scaleX === 1 ? rw : Math.max(1, Math.round(rw * 0.5));
      const sx = Math.floor(adjX + vpX + shakeX);
      const sy = Math.floor(ry - camY + HUD_TOP_H + shakeY);
      const x0 = Math.max(vpX, sx);
      const x1 = Math.min(vpX + vpW, sx + adjW);
      const y0 = Math.max(HUD_TOP_H, sy);
      const y1 = Math.min(HUD_TOP_H + ARENA_H, sy + rh);
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          this.setPixel(px, py, tone);
        }
      }
    };

    const drawClippedPixel = (px: number, py: number, tone: 0 | 1 | 2 | 3) => {
      const adjX = scaleX === 1 ? px - camX : px * 0.5;
      const sx = Math.floor(adjX + vpX + shakeX);
      const sy = Math.floor(py - camY + HUD_TOP_H + shakeY);
      if (sx >= vpX && sx < vpX + vpW && sy >= HUD_TOP_H && sy < HUD_TOP_H + ARENA_H) {
        this.setPixel(sx, sy, tone);
      }
    };

    const gameNum = Number(snap.gameRomId.replace('GAME_', ''));
    if (gameNum >= 11) {
      renderModeWorld(
        snap,
        viewerId,
        vpX,
        vpW,
        {
          setPixel: this.setPixel,
          fillRect: this.fillRect.bind(this),
          strokeRect: this.strokeRect.bind(this),
          drawClippedRect,
          drawClippedPixel,
        },
        showMonsterPath
      );
    }

    // 1. Legacy Genre Background & World Terrain (GAME_001..GAME_010)
    switch (snap.gameRomId) {
      case 'GAME_001': {
        const map = MAP_BY_ID[snap.mapId];
        const broken = new Set(snap.brokenTiles);
        for (let r = 0; r < GRID_ROWS; r++) {
          for (let c = 0; c < GRID_COLS; c++) {
            if (snap.rules.horizontalLoop && (c === 0 || c === GRID_COLS - 1) && r > 0 && r < GRID_ROWS - 1) {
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
        break;
      }

      case 'GAME_002': {
        // SKI slope rails + finish line + obstacles
        drawClippedRect(0, 0, 6, SKI_COURSE_LEN, 2);
        drawClippedRect(ARENA_W - 6, 0, 6, SKI_COURSE_LEN, 2);
        for (let m = 100; m < SKI_FINISH_Y; m += 100) {
          for (let x = 12; x < ARENA_W - 12; x += 16) {
            drawClippedRect(x, m, 6, 1, 1);
          }
        }
        // Checkered finish line
        for (let x = 6; x < ARENA_W - 6; x += 8) {
          drawClippedRect(x, SKI_FINISH_Y, 4, 4, 3);
          drawClippedRect(x + 4, SKI_FINISH_Y + 4, 4, 4, 3);
        }
        for (const obs of snap.obstacles) {
          if (obs.kind === 'TREE') {
            drawClippedRect(obs.x + 2, obs.y, 4, 3, 3);
            drawClippedRect(obs.x, obs.y + 3, 8, 3, 3);
            drawClippedRect(obs.x + 3, obs.y + 6, 2, 2, 2);
          } else if (obs.kind === 'ROCK') {
            drawClippedRect(obs.x + 1, obs.y + 1, 6, 6, 2);
            drawClippedRect(obs.x + 2, obs.y + 2, 4, 4, 3);
          } else if (obs.kind === 'RAMP') {
            drawClippedRect(obs.x, obs.y + 4, obs.w, 4, 2);
            drawClippedRect(obs.x + 2, obs.y + 1, obs.w - 4, 3, 1);
          }
        }
        break;
      }

      case 'GAME_003': {
        // RACE: perimeter wall + center island + start/finish line
        drawClippedRect(0, 0, ARENA_W, 8, 3);
        drawClippedRect(0, ARENA_H - 8, ARENA_W, 8, 3);
        drawClippedRect(0, 0, 8, ARENA_H, 3);
        drawClippedRect(ARENA_W - 8, 0, 8, ARENA_H, 3);
        // Track edge dashes
        for (let x = 14; x < ARENA_W - 14; x += 12) {
          drawClippedRect(x, 20, 4, 1, 1);
          drawClippedRect(x, 98, 4, 1, 1);
        }
        // Center island (x: 44..116, y: 36..84)
        drawClippedRect(44, 36, 72, 48, 2);
        drawClippedRect(47, 39, 66, 42, 3);
        drawClippedRect(52, 44, 56, 32, 1);
        // Start/Finish checkered strip at x=80, y=84..112
        for (let py = 84; py < 112; py += 4) {
          drawClippedRect(79, py, 2, 2, (py >> 2) % 2 === 0 ? 3 : 1);
          drawClippedRect(81, py, 2, 2, (py >> 2) % 2 === 0 ? 1 : 3);
        }
        break;
      }

      case 'GAME_004': {
        // FISHING: wooden pier (top), animated water (bottom), fish
        drawClippedRect(0, 0, ARENA_W, 44, 1);
        for (let px = 8; px < ARENA_W; px += 12) {
          drawClippedRect(px, 8, 1, 36, 2);
        }
        drawClippedRect(0, 44, ARENA_W, 3, 3);
        // Water waves
        const waveShift = Math.floor(snap.tick / 12) % 8;
        for (let wy = 56; wy < ARENA_H; wy += 14) {
          for (let wx = 4 + ((wy + waveShift) % 12); wx < ARENA_W - 8; wx += 20) {
            drawClippedRect(wx, wy, 6, 1, 1);
          }
        }
        // Fishes
        for (const f of snap.fishes) {
          const fw = f.sizeClass === 3 ? 10 : f.sizeClass === 2 ? 7 : 4;
          const fh = f.sizeClass === 3 ? 5 : f.sizeClass === 2 ? 4 : 2;
          const tone: 0 | 1 | 2 | 3 = f.sizeClass === 3 ? 3 : 2;
          drawClippedRect(f.x - fw / 2, f.y - fh / 2, fw, fh, tone);
          const tailX = f.vx >= 0 ? f.x - fw / 2 - 2 : f.x + fw / 2;
          drawClippedRect(tailX, f.y - 1, 2, 3, tone);
        }
        break;
      }

      case 'GAME_005': {
        // FARM: stalls on left & right + 8 farm plots
        drawClippedRect(0, 0, ARENA_W, 8, 2);
        drawClippedRect(0, ARENA_H - 8, ARENA_W, 8, 2);
        // Market stalls
        drawClippedRect(6, 42, 14, 28, 2);
        drawClippedRect(8, 44, 10, 24, 3);
        drawClippedRect(140, 42, 14, 28, 2);
        drawClippedRect(142, 44, 10, 24, 3);

        for (const plot of snap.farmPlots) {
          drawClippedRect(plot.x - 8, plot.y - 8, 16, 16, 1);
          drawClippedRect(plot.x - 7, plot.y - 7, 14, 14, 0);
          if (plot.stage === 1) {
            for (let fy = -4; fy <= 4; fy += 4) {
              drawClippedRect(plot.x - 5, plot.y + fy, 10, 1, 2);
            }
          } else if (plot.stage === 2) {
            drawClippedRect(plot.x - 2, plot.y - 2, 4, 4, 2);
          } else if (plot.stage === 3) {
            drawClippedRect(plot.x - 4, plot.y - 4, 8, 8, 3);
            drawClippedRect(plot.x - 2, plot.y - 2, 4, 4, 1);
          }
          if (plot.ownerId !== null) {
            drawClippedRect(plot.x - 7, plot.y - 7, 3, 3, plot.ownerId === 0 ? 3 : 2);
          }
        }
        break;
      }

      case 'GAME_006': {
        // TENNIS: court border & center net
        drawClippedRect(8, 8, ARENA_W - 16, 2, 3);
        drawClippedRect(8, ARENA_H - 10, ARENA_W - 16, 2, 3);
        drawClippedRect(8, 8, 2, ARENA_H - 16, 2);
        drawClippedRect(ARENA_W - 10, 8, 2, ARENA_H - 16, 2);
        for (let ny = 10; ny < ARENA_H - 10; ny += 4) {
          drawClippedRect(79, ny, 2, 2, 3);
        }
        break;
      }

      case 'GAME_007': {
        // CLIMB: side tower walls, summit flag, platforms
        drawClippedRect(0, 0, 8, CLIMB_TOWER_H, 3);
        drawClippedRect(ARENA_W - 8, 0, 8, CLIMB_TOWER_H, 3);
        drawClippedRect(8, CLIMB_TOWER_H - 16, ARENA_W - 16, 16, 3);
        // Summit line + flag
        drawClippedRect(8, CLIMB_SUMMIT_Y, ARENA_W - 16, 2, 2);
        drawClippedRect(78, CLIMB_SUMMIT_Y - 12, 2, 12, 3);
        drawClippedRect(80, CLIMB_SUMMIT_Y - 12, 8, 5, 3);
        for (const plat of snap.obstacles) {
          if (plat.broken) continue;
          drawClippedRect(plat.x, plat.y, plat.w, plat.h, 3);
          drawClippedRect(plat.x + 1, plat.y + 1, plat.w - 2, 1, 1);
        }
        break;
      }

      case 'GAME_008': {
        // MINING: top surface sell station & ore nodes
        drawClippedRect(0, 0, ARENA_W, 24, 1);
        drawClippedRect(0, 23, ARENA_W, 1, 3);
        // Surface Sell zones left & right
        drawClippedRect(18, 10, 22, 12, 2);
        drawClippedRect(120, 10, 22, 12, 2);
        for (const ore of snap.ores) {
          if (ore.mined && !ore.droppedItem) continue;
          if (ore.droppedItem) {
            drawClippedRect(ore.x + 2, ore.y + 2, 4, 4, 3);
            drawClippedPixel(ore.x + 3, ore.y + 3, 0);
          } else {
            drawClippedRect(ore.x, ore.y, TILE_SIZE, TILE_SIZE, 2);
            const coreTone: 0 | 1 | 2 | 3 = ore.tier === 3 ? 0 : ore.tier === 2 ? 1 : 3;
            drawClippedRect(ore.x + 2, ore.y + 2, 4, 4, coreTone);
            if (ore.tier === 3) drawClippedPixel(ore.x + 3, ore.y + 3, 3);
          }
        }
        break;
      }

      case 'GAME_009': {
        // SOCCER: pitch lines & goal cages
        drawClippedRect(8, 10, ARENA_W - 16, 1, 2);
        drawClippedRect(8, ARENA_H - 11, ARENA_W - 16, 1, 2);
        drawClippedRect(8, 10, 1, 30, 2);
        drawClippedRect(8, 80, 1, 30, 2);
        drawClippedRect(ARENA_W - 9, 10, 1, 30, 2);
        drawClippedRect(ARENA_W - 9, 80, 1, 30, 2);
        // Goals
        drawClippedRect(1, 40, 7, 40, 1);
        drawClippedRect(0, 40, 8, 2, 3);
        drawClippedRect(0, 78, 8, 2, 3);
        drawClippedRect(ARENA_W - 8, 40, 7, 40, 1);
        drawClippedRect(ARENA_W - 8, 40, 8, 2, 3);
        drawClippedRect(ARENA_W - 8, 78, 8, 2, 3);
        // Center line & circle
        drawClippedRect(79, 10, 2, ARENA_H - 20, 1);
        drawClippedRect(72, 52, 16, 16, 1);
        drawClippedRect(74, 54, 12, 12, 0);
        break;
      }

      case 'GAME_010': {
        // MAZE: 20x15 seeded symmetric mazeGrid
        if (snap.mazeGrid) {
          for (let r = 0; r < GRID_ROWS; r++) {
            for (let c = 0; c < GRID_COLS; c++) {
              const cell = snap.mazeGrid[r][c];
              if (cell === 1) {
                drawClippedRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE, 3);
                drawClippedRect(c * TILE_SIZE + 1, r * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2, 2);
              } else if (cell === 2) {
                drawClippedRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE, 3);
                drawClippedRect(c * TILE_SIZE + 2, r * TILE_SIZE + 2, 4, 4, 1);
              } else if (cell === 3) {
                const blink = (snap.tick >> 3) % 2 === 0;
                drawClippedRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE, blink ? 3 : 1);
                drawClippedRect(c * TILE_SIZE + 2, r * TILE_SIZE + 2, 4, 4, 0);
              }
            }
          }
        }
        break;
      }
    }

    // 2. Shared Rule Entities: BUILD blocks, Portals, Traps, Coins, Clones
    for (const blk of snap.blocks) {
      const bx = blk.x ?? blk.col * TILE_SIZE;
      const by = blk.y ?? blk.row * TILE_SIZE;
      drawClippedRect(bx, by, TILE_SIZE, TILE_SIZE, 3);
      drawClippedRect(bx + 1, by + 1, TILE_SIZE - 2, TILE_SIZE - 2, blk.ownerId === 0 ? 1 : 2);
    }

    for (const pt of snap.portals) {
      const blink = (snap.tick >> 2) % 2;
      drawClippedRect(pt.x - 4, pt.y - 5, 8, 10, 3);
      drawClippedRect(pt.x - 2, pt.y - 3, 4, 6, blink === 0 ? 0 : 1);
      if (pt.pairIndex === 1) {
        drawClippedPixel(pt.x, pt.y, 3);
      }
    }

    for (const tr of snap.traps) {
      drawClippedRect(tr.x - 3, tr.y - 3, 6, 6, 3);
      drawClippedRect(tr.x - 1, tr.y - 1, 2, 2, 0);
    }

    for (const coin of snap.coins) {
      const bob = Math.round(Math.sin(coin.bobPhase));
      drawClippedRect(coin.x - 2, coin.y - 3 + bob, 4, 6, 3);
      drawClippedRect(coin.x - 1, coin.y - 2 + bob, 2, 4, 0);
    }

    for (const cl of snap.clones) {
      if ((snap.tick + cl.id) % 2 === 0) {
        drawClippedRect(cl.x, cl.y, cl.w, cl.h, 1);
        drawClippedRect(cl.x + 1, cl.y + 1, cl.w - 2, cl.h - 2, 2);
      }
    }

    // 3. Balls (TENNIS / SOCCER)
    for (const ball of snap.balls) {
      if (snap.gameRomId === 'GAME_006') {
        // Shadow on ground
        drawClippedRect(ball.x - 2, ball.y - 1, 4, 2, 2);
        // Elevated ball
        const elevY = ball.y - ball.z * 0.45;
        drawClippedRect(ball.x - 2, elevY - 2, 4, 4, 3);
        drawClippedPixel(ball.x, elevY, 0);
      } else {
        // Soccer ball
        drawClippedRect(ball.x - 3, ball.y - 3, 6, 6, 3);
        drawClippedRect(ball.x - 2, ball.y - 2, 4, 4, 0);
        drawClippedRect(ball.x - 1, ball.y - 1, 2, 2, 3);
      }
    }

    // 4. Players (hide avatars on pure board/auction modes or dead/escaped players)
    const hideAvatarMode = (gameNum >= 29 && gameNum <= 36) || gameNum === 44;
    for (const p of snap.players) {
      if (hideAvatarMode || !p.alive || p.escaped) continue;
      if (p.hitFlashTimer > 0 && snap.tick % 2 === 0) continue;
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

      if (snap.gameRomId === 'GAME_003') {
        // Car heading indicator nose
        const nx = p.x + p.w / 2 + Math.cos(p.angle) * 4;
        const ny = p.y + p.h / 2 + Math.sin(p.angle) * 4;
        drawClippedRect(nx - 1, ny - 1, 2, 2, trimTone);
      } else {
        const eyeY = p.gravityDir === 1 ? p.y + 2 : p.y + p.h - 4;
        const eyeX = p.facing === 1 ? p.x + p.w - 4 : p.x + 1;
        drawClippedRect(eyeX, eyeY, 3, 2, trimTone);
      }

      if (p.id === 1) {
        drawClippedRect(p.x + 1, p.y + Math.floor(p.h / 2), p.w - 2, 1, 0);
      }

      if (p.stunTimer > 0) {
        drawClippedRect(p.x, p.y - 3, p.w, 2, 1);
      }
      if (p.boostTimer > 0 && snap.tick % 2 === 0) {
        drawClippedRect(p.x - p.facing * 3, p.y + 2, 2, p.h - 4, 2);
      }

      // Fishing rod & bobber
      if (snap.gameRomId === 'GAME_004' && p.isFishing) {
        const hx = p.x + p.w / 2;
        const hy = p.y + 24;
        for (let ly = p.y + p.h; ly < hy; ly += 2) {
          drawClippedPixel(hx, ly, 2);
        }
        drawClippedRect(hx - 2, hy - 2, 4, 4, p.biteTimer > 0 ? 0 : 3);
        if (p.biteTimer > 0) {
          // Exclamation cue above player
          drawClippedRect(p.x + 3, p.y - 9, 2, 5, 3);
          drawClippedRect(p.x + 3, p.y - 3, 2, 2, 3);
        }
      }

      // Racket swing arc in TENNIS
      if (p.racketTimer > 0) {
        const rx = p.id === 0 ? p.x + p.w : p.x - 6;
        drawClippedRect(rx, p.y - 2, 6, p.h + 4, 3);
      }

      // Sword slash visual
      if (p.swordTimer > 0) {
        const sx = p.facing === 1 ? p.x + p.w : p.x - 10;
        drawClippedRect(sx, p.y + 1, 10, 2, 3);
        drawClippedRect(sx + (p.facing === 1 ? 2 : 0), p.y + 3, 8, 2, 1);
      }

      if (showHitboxes) {
        drawClippedRect(p.x, p.y, p.w, 1, 3);
        drawClippedRect(p.x, p.y + p.h - 1, p.w, 1, 3);
      }
    }

    // 5. Bombs & Bullets & Particles
    for (const b of snap.bombs) {
      const flash = b.fuse < 0.6 && snap.tick % 4 < 2;
      drawClippedRect(b.x, b.y, 6, 6, flash ? 0 : 3);
      drawClippedRect(b.x + 1, b.y + 1, 4, 4, flash ? 3 : 2);
      drawClippedPixel(b.x + 3, b.y - 1, 3);
    }

    for (const bul of snap.bullets) {
      if (bul.isFreeze) {
        drawClippedRect(bul.x - 1, bul.y - 1, 4, 4, 2);
        drawClippedRect(bul.x, bul.y, 2, 2, 0);
      } else {
        drawClippedRect(bul.x, bul.y, bul.isShockwave ? 3 : 2, bul.isShockwave ? 3 : 2, 3);
        drawClippedPixel(bul.x, bul.y, 0);
      }
    }

    for (const pt of snap.particles) {
      drawClippedRect(pt.x, pt.y, pt.size, pt.size, pt.tone);
    }

    // 6. Offscreen Opponent Distance Badge in Scrolling Modes (SKI / CLIMB)
    if (snap.gameRomId === 'GAME_002' || snap.gameRomId === 'GAME_007') {
      const other = snap.players[viewerId === 0 ? 1 : 0];
      const relY = other.y - camY;
      const badgeX = vpX + vpW - 44;
      if (relY < 0) {
        const distM = Math.max(1, Math.round((camY - other.y) / 10));
        this.fillRect(badgeX, HUD_TOP_H + 2, 42, 9, 3);
        drawPixelText(this.setPixel, `^P${other.id + 1} ${distM}M`, badgeX + 2, HUD_TOP_H + 4, 0, 1);
      } else if (relY > ARENA_H) {
        const distM = Math.max(1, Math.round((other.y - (camY + ARENA_H)) / 10));
        this.fillRect(badgeX, HUD_TOP_H + ARENA_H - 11, 42, 9, 3);
        drawPixelText(this.setPixel, `vP${other.id + 1} ${distM}M`, badgeX + 2, HUD_TOP_H + ARENA_H - 9, 0, 1);
      }
    }

    // 7. DARK Fog-of-War overlay mask
    if (snap.rules.darkFog) {
      const adjPlayerX = scaleX === 1 ? viewer.x + viewer.w / 2 - camX : (viewer.x + viewer.w / 2) * 0.5;
      const vcx = adjPlayerX + vpX + shakeX;
      const vcy = viewer.y + viewer.h / 2 - camY + HUD_TOP_H + shakeY;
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
