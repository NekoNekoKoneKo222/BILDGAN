import React, { useCallback, useEffect, useRef } from 'react';
import { GAME_ROM_MAP } from '../game/gameRoms';
import { SHELL_THEMES } from '../game/palettes';
import { ROM_MAP } from '../game/roms';
import { GameRomId, GameSettings, RomId, SCREEN_H, SCREEN_W } from '../game/types';

export interface VirtualPadState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  a: boolean;
  b: boolean;
  select: boolean;
  start: boolean;
}

interface HandheldConsoleProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  settings: GameSettings;
  poweredOn: boolean;
  linkConnected: boolean;
  linkActive: boolean;
  gameRom: GameRomId | null;
  gameInserted: boolean;
  slot1Rom: RomId | null;
  slot2Rom: RomId | null;
  slot1Hidden?: boolean;
  slot2Hidden?: boolean;
  slot1Inserted: boolean;
  slot2Inserted: boolean;
  padState: VirtualPadState;
  onPadChange: (next: VirtualPadState) => void;
  consoleContainerRef: React.RefObject<HTMLDivElement | null>;
  onCanvasAim?: (x: number, y: number) => void;
}

export const HandheldConsole: React.FC<HandheldConsoleProps> = ({
  canvasRef,
  settings,
  poweredOn,
  linkConnected,
  linkActive,
  gameRom,
  gameInserted,
  slot1Rom,
  slot2Rom,
  slot1Hidden,
  slot2Hidden,
  slot1Inserted,
  slot2Inserted,
  padState,
  onPadChange,
  consoleContainerRef,
  onCanvasAim,
}) => {
  const theme = SHELL_THEMES[settings.shellColor] ?? SHELL_THEMES.CLASSIC_GRAY;
  const padRef = useRef<VirtualPadState>(padState);
  padRef.current = padState;

  const activePointers = useRef<Map<number, keyof VirtualPadState | 'DPAD'>>(new Map());
  const dpadElementRef = useRef<HTMLDivElement | null>(null);

  const emitPad = useCallback(
    (updater: (prev: VirtualPadState) => VirtualPadState) => {
      const next = updater(padRef.current);
      padRef.current = next;
      onPadChange(next);
    },
    [onPadChange]
  );

  const clearAllTouch = useCallback(() => {
    activePointers.current.clear();
    emitPad(() => ({
      left: false,
      right: false,
      up: false,
      down: false,
      a: false,
      b: false,
      select: false,
      start: false,
    }));
  }, [emitPad]);

  useEffect(() => {
    window.addEventListener('blur', clearAllTouch);
    return () => window.removeEventListener('blur', clearAllTouch);
  }, [clearAllTouch]);

  const handleCanvasPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!onCanvasAim) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const sx = ((e.clientX - rect.left) / rect.width) * SCREEN_W;
      const sy = ((e.clientY - rect.top) / rect.height) * SCREEN_H;
      const ax = Math.max(0, Math.min(SCREEN_W, sx));
      const ay = Math.max(0, Math.min(120, sy - 16));
      onCanvasAim(Math.round(ax), Math.round(ay));
    },
    [onCanvasAim]
  );

  const computeDpadFromPointer = (clientX: number, clientY: number) => {
    const el = dpadElementRef.current;
    if (!el) return { left: false, right: false, up: false, down: false };
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dead = rect.width * 0.14;
    return {
      left: dx < -dead,
      right: dx > dead,
      up: dy < -dead,
      down: dy > dead,
    };
  };

  const handleDpadPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    activePointers.current.set(e.pointerId, 'DPAD');
    const dirs = computeDpadFromPointer(e.clientX, e.clientY);
    emitPad((prev) => ({ ...prev, ...dirs }));
  };

  const handleDpadPointerMove = (e: React.PointerEvent) => {
    if (activePointers.current.get(e.pointerId) !== 'DPAD') return;
    e.preventDefault();
    const dirs = computeDpadFromPointer(e.clientX, e.clientY);
    emitPad((prev) => ({ ...prev, ...dirs }));
  };

  const handleDpadPointerUp = (e: React.PointerEvent) => {
    if (activePointers.current.get(e.pointerId) !== 'DPAD') return;
    activePointers.current.delete(e.pointerId);
    emitPad((prev) => ({ ...prev, left: false, right: false, up: false, down: false }));
  };

  const makeButtonHandlers = (btn: keyof VirtualPadState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      activePointers.current.set(e.pointerId, btn);
      emitPad((prev) => ({ ...prev, [btn]: true }));
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (activePointers.current.get(e.pointerId) === btn) {
        activePointers.current.delete(e.pointerId);
        emitPad((prev) => ({ ...prev, [btn]: false }));
      }
    },
    onPointerCancel: (e: React.PointerEvent) => {
      if (activePointers.current.get(e.pointerId) === btn) {
        activePointers.current.delete(e.pointerId);
        emitPad((prev) => ({ ...prev, [btn]: false }));
      }
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const btnScale =
    settings.touchSize === 'SMALL' ? 'w-11 h-11 text-xs' : settings.touchSize === 'LARGE' ? 'w-16 h-16 text-base' : 'w-14 h-14 text-sm';
  const dpadSize =
    settings.touchSize === 'SMALL' ? 'w-28 h-28' : settings.touchSize === 'LARGE' ? 'w-36 h-36' : 'w-32 h-32';

  const gameLabel = gameRom ? GAME_ROM_MAP[gameRom]?.shortName ?? 'GAME' : 'EMPTY';
  const slot1Label = slot1Hidden ? '???' : slot1Rom ? ROM_MAP[slot1Rom]?.shortName ?? 'RULE' : 'EMPTY';
  const slot2Label = slot2Hidden ? '???' : slot2Rom ? ROM_MAP[slot2Rom]?.shortName ?? 'RULE' : 'EMPTY';
  const slot1Special = !slot1Hidden && Boolean(slot1Rom && ROM_MAP[slot1Rom]?.isSpecial);
  const slot2Special = !slot2Hidden && Boolean(slot2Rom && ROM_MAP[slot2Rom]?.isSpecial);

  const cartridges = [
    {
      label: 'GAME',
      romLabel: gameLabel,
      inserted: gameInserted,
      hasRom: Boolean(gameRom),
      className: 'border-sky-600/80 bg-sky-950/90',
      tagColor: 'text-sky-300',
    },
    {
      label: 'RULE 1',
      romLabel: slot1Label,
      inserted: slot1Inserted,
      hasRom: Boolean(slot1Rom),
      className: slot1Special
        ? 'border-purple-500/85 bg-purple-950/90'
        : 'border-emerald-600/80 bg-emerald-950/90',
      tagColor: slot1Special ? 'text-purple-300' : 'text-emerald-300',
    },
    {
      label: 'RULE 2',
      romLabel: slot2Label,
      inserted: slot2Inserted,
      hasRom: Boolean(slot2Rom),
      className: slot2Special
        ? 'border-purple-500/85 bg-purple-950/90'
        : 'border-emerald-600/80 bg-emerald-950/90',
      tagColor: slot2Special ? 'text-purple-300' : 'text-emerald-300',
    },
  ];

  return (
    <div
      ref={consoleContainerRef}
      onContextMenu={(e) => e.preventDefault()}
      className="handheld-play-surface relative flex flex-col items-center select-none"
    >
      {/* Triple Top Cartridge Slots: GAME + RULE 1 + RULE 2 */}
      <div className="flex items-end justify-center gap-2 sm:gap-2.5 -mb-2 z-0 px-3 w-full max-w-[420px]">
        {cartridges.map((slot) => (
          <div
            key={slot.label}
            className={`flex-1 rounded-t-md border-2 border-b-0 px-2 pt-1.5 pb-3 transition-transform duration-300 ${slot.className}`}
            style={{
              transform: slot.inserted ? 'translateY(4px)' : 'translateY(-6px)',
              opacity: slot.hasRom ? 1 : 0.65,
            }}
          >
            <div className={`flex items-center justify-between text-[8px] font-mono-num ${slot.tagColor}`}>
              <span>{slot.label}</span>
              <span>{slot.inserted ? 'IN' : 'OPEN'}</span>
            </div>
            <div className="mt-1 rounded bg-zinc-950/85 px-1 py-0.5 text-center font-display text-[11px] font-bold tracking-wider text-zinc-100">
              {slot.romLabel}
            </div>
          </div>
        ))}
      </div>

      {/* Handheld Main Chassis */}
      <div
        className="relative z-10 w-full max-w-[440px] rounded-t-2xl rounded-b-[42px] border-4 p-4 sm:p-5 shadow-2xl"
        style={{
          backgroundColor: theme.bodyBg,
          borderColor: theme.bodyBorder,
        }}
      >
        {/* Top Recessed Line */}
        <div className="mb-3 flex items-center justify-between border-b-2 border-black/15 pb-1.5 text-[10px] font-display font-bold tracking-widest" style={{ color: theme.textMuted }}>
          <span>DMG-MIX COLLECTION</span>
          <span>50 GAMES x 30 RULES</span>
        </div>

        {/* Screen Bezel */}
        <div
          className="relative rounded-xl rounded-br-[30px] border-2 border-black/30 p-3 sm:p-4 shadow-inner"
          style={{ backgroundColor: theme.bezelBg }}
        >
          {/* Bezel Header */}
          <div className="mb-2 flex items-center justify-between text-[9px] font-mono-num tracking-wider text-zinc-300">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-black/50"
                style={{
                  backgroundColor: poweredOn ? '#ef4444' : '#450a0a',
                  boxShadow: poweredOn ? '0 0 6px #ef4444' : 'none',
                }}
              />
              <span>POWER</span>
            </div>
            <span className="font-display font-bold tracking-widest text-zinc-200">
              DOT MATRIX LCD
            </span>
            <div className="flex items-center gap-1.5">
              <span>LINK</span>
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-black/50"
                style={{
                  backgroundColor: linkActive
                    ? linkConnected
                      ? '#22c55e'
                      : '#f59e0b'
                    : '#1f2937',
                  boxShadow: linkActive && linkConnected ? '0 0 6px #22c55e' : 'none',
                }}
              />
            </div>
          </div>

          {/* 160x144 Pixelated LCD Screen */}
          <div className="relative mx-auto w-full overflow-hidden rounded border-2 border-black/60 bg-black shadow-inner">
            <canvas
              ref={canvasRef}
              width={SCREEN_W}
              height={SCREEN_H}
              onPointerDown={handleCanvasPointer}
              onPointerMove={handleCanvasPointer}
              className="pixelated-canvas block w-full h-auto aspect-[160/144]"
            />
          </div>
        </div>

        {/* Brand Mark Below Screen */}
        <div className="mt-2.5 flex items-baseline justify-between px-1">
          <div className="font-display text-lg font-bold italic tracking-wider" style={{ color: theme.textMuted }}>
            ROM MIX v2.1
          </div>
          <div className="text-[10px] font-mono-num tracking-wider" style={{ color: theme.textMuted }}>
            160x144 MONO
          </div>
        </div>

        {/* Controls Deck: D-Pad + A/B */}
        <div className="mt-4 flex items-center justify-between px-1 sm:px-2">
          {/* Interactive Cross D-Pad */}
          <div
            ref={dpadElementRef}
            onPointerDown={handleDpadPointerDown}
            onPointerMove={handleDpadPointerMove}
            onPointerUp={handleDpadPointerUp}
            onPointerCancel={handleDpadPointerUp}
            onContextMenu={(e) => e.preventDefault()}
            className={`handheld-btn relative ${dpadSize} flex items-center justify-center rounded-full bg-black/10 p-1.5`}
            aria-label="方向キー"
          >
            <div
              className="absolute h-[32%] w-[86%] rounded-md shadow-md"
              style={{ backgroundColor: theme.dpadBg }}
            />
            <div
              className="absolute h-[86%] w-[32%] rounded-md shadow-md"
              style={{ backgroundColor: theme.dpadBg }}
            />
            <div className="z-10 h-5 w-5 rounded-full bg-black/30 shadow-inner" />
            {padState.up && <div className="absolute top-2 h-3 w-4 rounded-sm bg-white/25" />}
            {padState.down && <div className="absolute bottom-2 h-3 w-4 rounded-sm bg-white/25" />}
            {padState.left && <div className="absolute left-2 h-4 w-3 rounded-sm bg-white/25" />}
            {padState.right && <div className="absolute right-2 h-4 w-3 rounded-sm bg-white/25" />}
          </div>

          {/* Interactive A & B Angled Buttons */}
          <div className="flex items-center gap-4 sm:gap-5 -rotate-12 pr-1">
            <div className="flex flex-col items-center gap-1 translate-y-3">
              <button
                type="button"
                {...makeButtonHandlers('b')}
                className={`handheld-btn ${btnScale} rounded-full border-2 border-black/40 font-display font-bold text-white shadow-lg transition-transform active:scale-95 ${
                  padState.b ? 'scale-95 brightness-125' : ''
                }`}
                style={{ backgroundColor: theme.accentBtn }}
                aria-label="Bボタン"
              >
                B
              </button>
            </div>
            <div className="flex flex-col items-center gap-1 -translate-y-2">
              <button
                type="button"
                {...makeButtonHandlers('a')}
                className={`handheld-btn ${btnScale} rounded-full border-2 border-black/40 font-display font-bold text-white shadow-lg transition-transform active:scale-95 ${
                  padState.a ? 'scale-95 brightness-125' : ''
                }`}
                style={{ backgroundColor: theme.accentBtn }}
                aria-label="Aボタン"
              >
                A
              </button>
            </div>
          </div>
        </div>

        {/* Bottom SELECT / START & Speaker Grille */}
        <div className="mt-5 flex items-end justify-between px-2 pb-1">
          <div className="w-14" />
          <div className="flex items-center gap-5">
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                {...makeButtonHandlers('select')}
                className={`handheld-btn h-4 w-12 -rotate-12 rounded-full border border-black/40 bg-zinc-700 shadow transition-transform ${
                  padState.select ? 'scale-95 bg-zinc-500' : ''
                }`}
                aria-label="SELECTボタン"
              />
              <span className="text-[9px] font-display font-bold tracking-widest" style={{ color: theme.textMuted }}>
                SELECT
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                {...makeButtonHandlers('start')}
                className={`handheld-btn h-4 w-12 -rotate-12 rounded-full border border-black/40 bg-zinc-700 shadow transition-transform ${
                  padState.start ? 'scale-95 bg-zinc-500' : ''
                }`}
                aria-label="STARTボタン"
              />
              <span className="text-[9px] font-display font-bold tracking-widest" style={{ color: theme.textMuted }}>
                START
              </span>
            </div>
          </div>

          <div className="flex gap-1.5 -rotate-25 opacity-70" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((slot) => (
              <div
                key={slot}
                className="h-7 w-1 rounded-full bg-black/45 shadow-inner"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
