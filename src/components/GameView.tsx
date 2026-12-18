import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bug,
  Cpu,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { MOD_CATALOG, WEAPON_INFO } from '../data/catalog';
import { GameEngine } from '../engine/GameEngine';
import { renderGameCanvas } from '../engine/renderer';
import {
  BossWeaponId,
  CheatState,
  EndingId,
  HudSnapshot,
  InputState,
  ModId,
  SaveData,
  StageId,
} from '../types/game';
import { BugDatabase } from './BugDatabase';
import { CheatConsole } from './CheatConsole';
import { ModManager } from './ModManager';
import { EndingModal } from './SettingsCreditsEnding';

interface GameViewProps {
  stageId: StageId;
  save: SaveData;
  cheats: CheatState;
  onSaveUpdate: (updater: (prev: SaveData) => SaveData) => void;
  onCheatsSync: (next: CheatState) => void;
  onSwitchStage: (stageId: StageId) => void;
  onExitToStageSelect: () => void;
  onToggleEquipMod: (modId: ModId) => void;
  onBuyMod: (modId: ModId, price: number) => void;
  onUpgradeCapacity: (cost: number) => void;
  onUnlockCheat: (cmd: string, cost: number) => void;
  onSelectWeapon: (weapon: BossWeaponId) => void;
}

const INITIAL_HUD: HudSnapshot = {
  hp: 1,
  maxHp: 1,
  bossName: null,
  bossHp: 0,
  bossMaxHp: 1,
  bossPhase: 1,
  bossSealedAbility: null,
  detection: 0,
  detectionLevel: 'NORMAL',
  cheatLockedTimer: 0,
  modSuppressed: false,
  progressPercent: 0,
  jetpackFuel: 3,
  shieldActive: false,
  hitboxErrorTimer: 0,
  momentumStored: 0,
  rewindReady: false,
  checkpointPlaced: false,
  activeWeapon: 'BUSTER',
  scoreBytesEarnedInRun: 0,
  stageName: '',
  isDead: false,
  deathQuote: '',
  deathCause: '',
  paused: false,
  comboBanner: null,
  notificationText: null,
  activeStageTimeScale: 1,
  gravityInverted: false,
};

export const GameView: React.FC<GameViewProps> = ({
  stageId,
  save,
  cheats,
  onSaveUpdate,
  onCheatsSync,
  onSwitchStage,
  onExitToStageSelect,
  onToggleEquipMod,
  onBuyMod,
  onUpgradeCapacity,
  onUnlockCheat,
  onSelectWeapon,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [overlay, setOverlay] = useState<'NONE' | 'PAUSE' | 'MODS' | 'BUGS' | 'CHEAT'>('NONE');
  const [clearResult, setClearResult] = useState<{
    stageId: StageId;
    ending: EndingId | null;
    bytesEarned: number;
  } | null>(null);
  const [lockdownAlert, setLockdownAlert] = useState(false);

  // Detect touch device for AUTO mode
  const [isTouchCapable, setIsTouchCapable] = useState(false);
  useEffect(() => {
    const hasTouch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    setIsTouchCapable(hasTouch);
  }, []);

  const showTouchControls =
    save.settings.touchMode === 'ALWAYS' ||
    (save.settings.touchMode === 'AUTO' && isTouchCapable);

  // Unified input state (keyboard + multi-touch virtual controls)
  const keysHeld = useRef<Set<string>>(new Set());
  const keysJustPressed = useRef<Set<string>>(new Set());
  const touchButtons = useRef<{
    left: boolean;
    right: boolean;
    up: boolean;
    down: boolean;
    jumpHeld: boolean;
    dashHeld: boolean;
  }>({
    left: false,
    right: false,
    up: false,
    down: false,
    jumpHeld: false,
    dashHeld: false,
  });
  const touchJustPressed = useRef<Set<string>>(new Set());
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const [stickKnob, setStickKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const resetAllInputs = useCallback(() => {
    keysHeld.current.clear();
    keysJustPressed.current.clear();
    touchButtons.current = {
      left: false,
      right: false,
      up: false,
      down: false,
      jumpHeld: false,
      dashHeld: false,
    };
    touchJustPressed.current.clear();
    stickPointerId.current = null;
    setStickKnob({ x: 0, y: 0 });
  }, []);

  // Initialize / Re-initialize Engine on stageId change
  useEffect(() => {
    setClearResult(null);
    setLockdownAlert(false);
    setOverlay('NONE');
    resetAllInputs();

    const engine = new GameEngine(stageId, save, cheats, {
      onSaveUpdate,
      onStageClear: (clearedId, ending, bytesEarned) => {
        setClearResult({ stageId: clearedId, ending, bytesEarned });
      },
      onRequestAnticheatLockdown: () => {
        setLockdownAlert(true);
      },
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
    });
    engineRef.current = engine;

    soundEngine.startBgm(stageId === 'ANTICHEAT_CORE' ? 'ANTICHEAT' : 'STAGE');

    engine.startLoop((eng) => {
      // Build InputState for this frame
      const held = keysHeld.current;
      const jp = keysJustPressed.current;
      const tb = touchButtons.current;
      const tjp = touchJustPressed.current;

      const inp: InputState = {
        left: held.has('KeyA') || held.has('ArrowLeft') || tb.left,
        right: held.has('KeyD') || held.has('ArrowRight') || tb.right,
        up: held.has('KeyW') || held.has('ArrowUp') || tb.up,
        down: held.has('KeyS') || held.has('ArrowDown') || tb.down,
        jumpPressed: jp.has('Space') || tjp.has('jump'),
        jumpHeld: held.has('Space') || tb.jumpHeld,
        shootPressed: jp.has('KeyJ') || held.has('KeyJ') || tjp.has('shoot'),
        specialPressed: jp.has('KeyK') || tjp.has('special'),
        dashPressed: jp.has('ShiftLeft') || jp.has('ShiftRight') || tjp.has('dash'),
        dashHeld: held.has('ShiftLeft') || held.has('ShiftRight') || tb.dashHeld,
        modPressed: jp.has('KeyQ') || tjp.has('mod'),
        bugPressed: jp.has('KeyE') || tjp.has('bug'),
      };
      eng.setInput(inp);
      jp.clear();
      tjp.clear();

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderGameCanvas(ctx, eng);
        }
      }
    });

    return () => {
      engine.stopLoop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageId]);

  // Keep engine save reference fresh
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.updateSaveRef(save);
    }
  }, [save]);

  // Sync overlay pause state to engine
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.paused = overlay !== 'NONE' || clearResult !== null;
      if (overlay === 'MODS') {
        engineRef.current.notifyMenuOpened();
      }
    }
  }, [overlay, clearResult]);

  // Auto-pause on background visibility loss & reset inputs on resume
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        resetAllInputs();
        setOverlay((prev) => (prev === 'NONE' ? 'PAUSE' : prev));
      } else {
        resetAllInputs();
      }
    };
    const onBlur = () => {
      resetAllInputs();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
    };
  }, [resetAllInputs]);

  // Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        setOverlay((prev) => (prev === 'NONE' ? 'PAUSE' : 'NONE'));
        resetAllInputs();
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        setOverlay((prev) => (prev === 'MODS' ? 'NONE' : 'MODS'));
        resetAllInputs();
        return;
      }
      if (e.code === 'KeyC' && overlay !== 'CHEAT') {
        e.preventDefault();
        setOverlay('CHEAT');
        resetAllInputs();
        return;
      }

      if (overlay !== 'NONE') return;

      if (
        ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
      ) {
        e.preventDefault();
      }
      if (!e.repeat) {
        keysJustPressed.current.add(e.code);
      }
      keysHeld.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeld.current.delete(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [overlay, resetAllInputs]);

  const handleCheatExec = (cmd: string) => {
    if (!engineRef.current) return { ok: false, output: 'Engine offline' };
    const res = engineRef.current.executeCheatCommand(cmd);
    onCheatsSync({ ...engineRef.current.cheats });
    return res;
  };

  // Virtual Stick Pointer Handlers
  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setStickKnob({ x: dx, y: dy });
    const nx = dx / maxR;
    const ny = dy / maxR;
    touchButtons.current.left = nx < -0.28;
    touchButtons.current.right = nx > 0.28;
    touchButtons.current.up = ny < -0.45;
    touchButtons.current.down = ny > 0.45;
  };

  const detectionColorClass =
    hud.detection >= 80
      ? 'text-red-400'
      : hud.detection >= 50
      ? 'text-amber-300'
      : hud.detection >= 25
      ? 'text-yellow-200'
      : 'text-green-400';

  return (
    <div
      className="relative h-full w-full bg-[#050508] text-white flex flex-col justify-between overflow-hidden game-touch-lock"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Uncluttered HUD Bar */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0a0b12]/95 border-b border-white/15 font-code text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-white font-semibold">{hud.stageName || stageId}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className={hud.hp > 0 ? 'text-white' : 'text-red-400'}>
            HP {hud.hp}/{hud.maxHp}
            {hud.shieldActive ? ' [SHIELD]' : ''}
            {cheats.god ? ' [GOD]' : ''}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-blue-300">BYTE: {save.errorBytes}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-slate-300">DEATHS: {save.deaths}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className={detectionColorClass}>
            ANTI-CHEAT: {hud.detection}% ({hud.detectionLevel})
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-slate-400">進行 {hud.progressPercent}%</span>
        </div>

        {/* Quick Menu Buttons (Single-line) */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              setOverlay('MODS');
            }}
            className="px-2.5 py-1 border border-blue-400/50 bg-blue-950/30 text-blue-200 hover:bg-blue-900/50 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5" /> MOD (Tab)
          </button>
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              setOverlay('BUGS');
            }}
            className="px-2.5 py-1 border border-purple-400/50 bg-purple-950/30 text-purple-200 hover:bg-purple-900/50 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bug className="w-3.5 h-3.5" /> BUG ({save.discoveredBugs.length}/8)
          </button>
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              setOverlay('CHEAT');
            }}
            className="px-2.5 py-1 border border-green-400/50 bg-green-950/30 text-green-200 hover:bg-green-900/50 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" /> CHEAT (C)
          </button>
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              setOverlay((p) => (p === 'PAUSE' ? 'NONE' : 'PAUSE'));
            }}
            className="px-2.5 py-1 border border-white/25 bg-white/5 text-white hover:bg-white/15 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" /> Esc
          </button>
        </div>
      </div>

      {/* Main Canvas Stage Viewport */}
      <div className="relative flex-1 flex items-center justify-center bg-black overflow-hidden">
        <canvas
          ref={canvasRef}
          width={960}
          height={540}
          className="w-full h-full max-w-[1280px] max-h-full object-contain select-none"
        />

        {/* Subtle Scanline */}
        {!save.settings.reduceGlitch && (
          <div className="scanlines absolute inset-0 pointer-events-none opacity-40" />
        )}

        {/* Boss HP Bar Overlay */}
        {hud.bossName && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 w-[86%] max-w-md bg-black/80 border border-red-400/50 px-3 py-2 pointer-events-none">
            <div className="flex items-center justify-between font-code text-xs mb-1">
              <span className="text-red-300 font-semibold">
                {hud.bossName} (PHASE {hud.bossPhase})
              </span>
              <span className="text-white">
                {hud.bossHp} / {hud.bossMaxHp}
              </span>
            </div>
            <div className="h-2.5 bg-slate-900 border border-red-500/40">
              <div
                className="h-full bg-red-500 transition-all duration-100"
                style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
              />
            </div>
            {hud.bossSealedAbility && (
              <div className="font-code text-[11px] text-green-300 mt-1">
                SEALED BY PATCH MAN: {hud.bossSealedAbility}
              </div>
            )}
          </div>
        )}

        {/* Compact Active Status Strip (Bottom Left above controls) */}
        <div className="absolute top-3 left-3 flex flex-col gap-1 pointer-events-none font-code text-[11px]">
          <div className="bg-black/70 border border-white/15 px-2.5 py-1 text-slate-200">
            武器: {WEAPON_INFO[hud.activeWeapon].name} · MOD:{' '}
            {save.equippedMods.length > 0
              ? save.equippedMods
                  .map((id) => MOD_CATALOG.find((m) => m.id === id)?.name ?? id)
                  .join(', ')
              : 'NONE'}
          </div>
          {hud.modSuppressed && (
            <div className="bg-purple-950/85 border border-purple-400 px-2.5 py-0.5 text-purple-200">
              MOD能力無効化ゾーン
            </div>
          )}
          {hud.hitboxErrorTimer > 0 && (
            <div className="bg-purple-950/85 border border-purple-400 px-2.5 py-0.5 text-purple-200">
              HITBOX ERROR 無敵 ({hud.hitboxErrorTimer.toFixed(1)}s)
            </div>
          )}
          {hud.momentumStored > 0 && (
            <div className="bg-purple-950/85 border border-purple-400 px-2.5 py-0.5 text-purple-200">
              MOMENTUM STORED: ジャンプで解放
            </div>
          )}
        </div>

        {/* Glitch / Bug / Boss Banner */}
        {hud.comboBanner && (
          <div
            className={`absolute top-16 left-1/2 -translate-x-1/2 px-6 py-3 border bg-black/90 text-center pointer-events-none ${
              hud.comboBanner.color === 'purple'
                ? 'border-purple-400 text-purple-200'
                : hud.comboBanner.color === 'blue'
                ? 'border-blue-400 text-blue-200'
                : hud.comboBanner.color === 'green'
                ? 'border-green-400 text-green-200'
                : 'border-red-400 text-red-200'
            }`}
          >
            <div className="font-pixel text-lg tracking-wider">{hud.comboBanner.title}</div>
            <div className="font-code text-xs mt-0.5">{hud.comboBanner.subtitle}</div>
          </div>
        )}

        {/* Toast Notification */}
        {hud.notificationText && !hud.comboBanner && (
          <div className="absolute top-14 right-4 bg-black/85 border border-white/25 px-3 py-1.5 font-code text-xs text-white pointer-events-none">
            {hud.notificationText}
          </div>
        )}

        {/* Death Quote Overlay */}
        {hud.isDead && (
          <div className="absolute inset-0 bg-black/65 flex items-center justify-center p-4 pointer-events-none">
            <div className="bg-[#0b0b12] border border-red-400/60 px-6 py-5 max-w-md w-full text-center space-y-2">
              <div className="font-code text-xs text-red-400">
                SYSTEM TERMINATED · {hud.deathCause}
              </div>
              <div className="font-pixel text-xl text-white">{hud.deathQuote}</div>
              <div className="font-code text-[11px] text-slate-400">
                チェックポイントから自動復帰中...
              </div>
            </div>
          </div>
        )}

        {/* Anti-Cheat 100% Lockdown Prompt */}
        {lockdownAlert && (
          <div className="absolute inset-0 z-30 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-[#16070a] border border-red-500 max-w-md w-full p-6 space-y-4">
              <div className="flex items-center gap-2 text-red-400 font-code text-sm">
                <ShieldAlert className="w-5 h-5" />
                <span>SYSTEM LOCKDOWN (検知率 100%)</span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                アンチチート監視システムが最大警戒状態に達しました。監視中枢核「SYSTEM GUARDIAN」へ強制アクセスして破壊しますか？（そのまま続行も可能です）
              </p>
              <div className="flex items-center justify-end gap-3">
                <button
                  onClick={() => setLockdownAlert(false)}
                  className="px-4 py-2 border border-white/25 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  このまま続行
                </button>
                <button
                  onClick={() => {
                    setLockdownAlert(false);
                    onSwitchStage('ANTICHEAT_CORE');
                  }}
                  className="px-4 py-2 bg-red-600 text-white text-xs font-semibold hover:bg-red-500 cursor-pointer"
                >
                  中枢核へ突入する
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Touch Controls Overlay (iPad / Smartphone Multi-Touch) */}
        {showTouchControls && overlay === 'NONE' && !clearResult && (
          <div className="absolute inset-x-0 bottom-0 z-20 flex items-end justify-between p-4 pointer-events-none">
            {/* Left Virtual Stick */}
            <div
              ref={stickRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                stickPointerId.current = e.pointerId;
                updateStickFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (stickPointerId.current === e.pointerId) {
                  updateStickFromPointer(e.clientX, e.clientY);
                }
              }}
              onPointerUp={(e) => {
                if (stickPointerId.current === e.pointerId) {
                  stickPointerId.current = null;
                  setStickKnob({ x: 0, y: 0 });
                  touchButtons.current.left = false;
                  touchButtons.current.right = false;
                  touchButtons.current.up = false;
                  touchButtons.current.down = false;
                }
              }}
              onPointerCancel={() => {
                stickPointerId.current = null;
                setStickKnob({ x: 0, y: 0 });
                touchButtons.current.left = false;
                touchButtons.current.right = false;
                touchButtons.current.up = false;
                touchButtons.current.down = false;
              }}
              className="pointer-events-auto relative w-28 h-28 rounded-full border-2 border-white/30 bg-black/50 flex items-center justify-center"
            >
              <div
                className="w-11 h-11 rounded-full bg-white/75 border border-white"
                style={{ transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)` }}
              />
            </div>

            {/* Right Multi-touch Action Pad */}
            <div className="pointer-events-auto grid grid-cols-3 gap-2">
              <button
                onPointerDown={() => touchJustPressed.current.add('mod')}
                className="w-13 h-13 border border-blue-400/70 bg-blue-950/70 text-blue-200 font-code text-xs active:bg-blue-700"
              >
                MOD
              </button>
              <button
                onPointerDown={() => touchJustPressed.current.add('bug')}
                className="w-13 h-13 border border-purple-400/70 bg-purple-950/70 text-purple-200 font-code text-xs active:bg-purple-700"
              >
                BUG
              </button>
              <button
                onPointerDown={() => touchJustPressed.current.add('special')}
                className="w-13 h-13 border border-green-400/70 bg-green-950/70 text-green-200 font-code text-xs active:bg-green-700"
              >
                SP
              </button>

              <button
                onPointerDown={() => {
                  touchJustPressed.current.add('dash');
                  touchButtons.current.dashHeld = true;
                }}
                onPointerUp={() => {
                  touchButtons.current.dashHeld = false;
                }}
                onPointerCancel={() => {
                  touchButtons.current.dashHeld = false;
                }}
                className="w-13 h-13 border border-white/50 bg-slate-900/75 text-white font-code text-xs active:bg-white/30"
              >
                DASH
              </button>
              <button
                onPointerDown={() => touchJustPressed.current.add('shoot')}
                className="w-13 h-13 border border-white/70 bg-slate-800/80 text-white font-code text-xs active:bg-white/30"
              >
                ATK
              </button>
              <button
                onPointerDown={() => {
                  touchJustPressed.current.add('jump');
                  touchButtons.current.jumpHeld = true;
                }}
                onPointerUp={() => {
                  touchButtons.current.jumpHeld = false;
                }}
                onPointerCancel={() => {
                  touchButtons.current.jumpHeld = false;
                }}
                className="w-13 h-13 border border-white bg-white/25 text-white font-code text-xs font-bold active:bg-white/50"
              >
                JUMP
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Compact Control Bar */}
      <div className="relative z-20 px-4 py-1.5 bg-[#0a0b12] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-code text-[11px] text-slate-400">
        <span>A/D:移動 · SPACE:跳 · J:攻撃 · K:特殊 · SHIFT:ダッシュ · Q:MOD · E:BUG · ↓+E:足場生成</span>
        <div className="flex items-center gap-3">
          {(['BUSTER', 'HITBOX_EDITOR', 'TIME_CONTROLLER', 'PATCH_BLOCKER'] as BossWeaponId[]).map(
            (w) =>
              save.unlockedWeapons.includes(w) && (
                <button
                  key={w}
                  onClick={() => onSelectWeapon(w)}
                  className={`px-2 py-0.5 border cursor-pointer ${
                    save.equippedWeapon === w
                      ? 'border-blue-400 text-blue-300 bg-blue-950/40'
                      : 'border-white/15 text-slate-400 hover:text-white'
                  }`}
                >
                  {WEAPON_INFO[w].name}
                </button>
              )
          )}
        </div>
      </div>

      {/* Overlays: PAUSE / MODS / BUGS / CHEAT */}
      {overlay === 'PAUSE' && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0d0e16] border border-white/25 max-w-sm w-full p-6 space-y-4">
            <h2 className="font-pixel text-2xl text-white">PAUSED</h2>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => setOverlay('NONE')}
                className="py-2.5 px-4 bg-white text-black font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" /> ゲームを再開
              </button>
              <button
                onClick={() => {
                  setOverlay('NONE');
                  engineRef.current?.initStage(stageId);
                }}
                className="py-2.5 px-4 border border-white/25 text-sm text-white hover:bg-white/10 flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> ステージ最初から
              </button>
              <button
                onClick={onExitToStageSelect}
                className="py-2.5 px-4 border border-red-400/50 text-sm text-red-300 hover:bg-red-950/40 cursor-pointer"
              >
                ステージ選択へ戻る
              </button>
            </div>
          </div>
        </div>
      )}

      {overlay === 'MODS' && (
        <div className="fixed inset-0 z-40 bg-black/85">
          <ModManager
            save={save}
            onToggleEquip={onToggleEquipMod}
            onBuyMod={onBuyMod}
            onUpgradeCapacity={onUpgradeCapacity}
            onBack={() => setOverlay('NONE')}
          />
        </div>
      )}

      {overlay === 'BUGS' && (
        <div className="fixed inset-0 z-40 bg-black/85">
          <BugDatabase save={save} onBack={() => setOverlay('NONE')} />
        </div>
      )}

      {overlay === 'CHEAT' && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <CheatConsole
            save={save}
            cheats={cheats}
            onExecute={handleCheatExec}
            onUnlockCheat={onUnlockCheat}
            onBack={() => setOverlay('NONE')}
            isOverlay
          />
        </div>
      )}

      {clearResult && (
        <EndingModal
          ending={clearResult.ending}
          stageName={hud.stageName || stageId}
          bytesEarned={clearResult.bytesEarned}
          deaths={save.deaths}
          onContinuePlaying={onExitToStageSelect}
          onReplayStage={() => {
            setClearResult(null);
            engineRef.current?.initStage(stageId);
          }}
        />
      )}
    </div>
  );
};
