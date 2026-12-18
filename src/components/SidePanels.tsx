import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CpuController } from '../game/cpuAi';
import { GameEngine } from '../game/engine';
import { fuseRoms, getTotalCombinationCount } from '../game/fusion';
import { GAME_CATEGORIES, GAME_ROMS, GAME_ROM_MAP } from '../game/gameRoms';
import { MAPS } from '../game/maps';
import { RUN_MODES, RUN_MONSTER_TYPES, RUN_STAGES } from '../game/modes/runMode';
import { LCD_PALETTES, SHELL_THEMES } from '../game/palettes';
import { LcdMenuState, PixelRenderer } from '../game/renderer';
import { ROM_MAP, ROM_MODULES, getInteractionsForRom } from '../game/roms';
import { getCompatibleRuleSummary } from '../game/ruleTransform';
import { formatKeyCode } from '../game/settings';
import {
  CpuDifficulty,
  FIXED_DT,
  FusionCombinationRecord,
  GameCategory,
  GameRomId,
  GameSelectMode,
  GameSettings,
  GameSnapshot,
  KeyBindings,
  MapId,
  MatchTimePreset,
  PaletteId,
  RomId,
  RunMode,
  RunMonsterType,
  RunStageId,
  SCREEN_H,
  SCREEN_W,
  ShellColorId,
  ShooterAimMode,
  TouchSizeId,
} from '../game/types';
import type { OpenRoomSummary, RoomStatePayload } from '../server/roomManager';

export const RomPixelIcon: React.FC<{ bitmap: number[]; size?: number }> = ({ bitmap, size = 28 }) => {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" className="shrink-0 rounded bg-[#9bbc0f] p-0.5">
      {bitmap.map((row, r) =>
        Array.from({ length: 8 }).map((_, c) =>
          (row >> (7 - c)) & 1 ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f380f" /> : null
        )
      )}
    </svg>
  );
};

const MiniGamePreviewCanvas: React.FC<{
  gameRomId: GameRomId;
  palette: PaletteId;
  runStageId: RunStageId;
  runMonsterType: RunMonsterType;
}> = ({ gameRomId, palette, runStageId, runMonsterType }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const gameMod = GAME_ROM_MAP[gameRomId] ?? GAME_ROMS[0];
    const r1 = gameMod.recommendedRules[0] ?? 'ROM_001';
    const r2 = gameMod.recommendedRules[1] ?? 'ROM_005';
    const engine = new GameEngine({
      gameRomId,
      mapId: 'CLASSIC_ARENA',
      slot1: r1,
      slot2: r2,
      p1Cpu: true,
      p2Cpu: true,
      seed: 12345 + gameMod.num * 77,
      runStageId,
      runMonsterType,
      runMode: 'NORMAL',
    });
    const cpu0 = new CpuController();
    const cpu1 = new CpuController();
    const renderer = new PixelRenderer();
    const previewMenu: LcdMenuState = {
      screen: 'BATTLE',
      bootProgress: 1,
      cursor: 0,
      subCursor: 0,
      titleItems: [],
      gameCursor: 0,
      selectedGameRom: gameRomId,
      gameSelectMode: 'HOST',
      gameVotes: [null, null],
      romCursor: 0,
      selectedSlot1: r1,
      selectedSlot2: r2,
      slot1Locked: true,
      slot2Locked: true,
      countdownNum: 0,
      fusionProgress: 1,
      romChangeTimer: 0,
      romChangeTargetPlayer: null,
      isLocalSplitMode: false,
      viewerId: 0,
      showHitboxes: false,
    };

    const drawCurrent = () => {
      ctx.imageSmoothingEnabled = false;
      renderer.renderFrame(ctx, palette, false, previewMenu, engine.getSnapshot(), false, false);
    };
    drawCurrent();

    if (paused) return;
    const timer = window.setInterval(() => {
      const snap = engine.getSnapshot();
      const i0 = cpu0.computeInput(snap, 0, 'NORMAL', FIXED_DT);
      const i1 = cpu1.computeInput(snap, 1, 'NORMAL', FIXED_DT);
      engine.step([i0, i1], FIXED_DT);
      if (engine.roundWinner !== null) {
        engine.resetForNextRound();
      }
      drawCurrent();
    }, 66);

    return () => window.clearInterval(timer);
  }, [gameRomId, palette, paused, runMonsterType, runStageId]);

  return (
    <div className="rounded border border-zinc-800 bg-black p-1.5">
      <div className="mb-1 flex items-center justify-between text-[10px] font-mono-num text-zinc-400">
        <span>LIVE PREVIEW (160x144)</span>
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-200 hover:bg-zinc-800"
        >
          {paused ? 'RESUME' : 'PAUSE'}
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={SCREEN_W}
        height={SCREEN_H}
        className="pixelated-canvas block w-full h-auto aspect-[160/144] rounded border border-zinc-800"
      />
    </div>
  );
};

interface SidePanelProps {
  mode: string;
  screen: string;
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onBackToTitle: () => void;
  // Game & Rule ROM selection
  selectedGameRom: GameRomId;
  onSelectGameRom: (g: GameRomId) => void;
  selectedMap: MapId;
  onSelectMap: (m: MapId) => void;
  cpuDifficulty: CpuDifficulty;
  onSelectCpuDiff: (d: CpuDifficulty) => void;
  matchTimePreset: MatchTimePreset;
  customRoundSec: number;
  onChangeMatchTime: (preset: MatchTimePreset, customSec: number) => void;
  runStageId: RunStageId;
  runMonsterType: RunMonsterType;
  runMode: RunMode;
  runMonsterAiEnabled: boolean;
  onChangeRunConfig: (cfg: {
    stageId?: RunStageId;
    monsterType?: RunMonsterType;
    runMode?: RunMode;
    aiEnabled?: boolean;
  }) => void;
  onStartCpuMatch: () => void;
  onStartLocalMatch: () => void;
  p1Rom: RomId;
  p2Rom: RomId;
  onPickRom: (slot: 1 | 2, romId: RomId) => void;
  onLockRom: (explicitRomId?: RomId) => void;
  // Genre Fusion & Random Fusion
  genreFusionOpponent: 'CPU' | 'LOCAL';
  onChangeGenreFusionOpponent: (opp: 'CPU' | 'LOCAL') => void;
  onStartGenreFusion: () => void;
  onRandomFusion: () => void;
  // Fusion Lab + Favorites/History
  labHp: number;
  onChangeLabHp: (hp: number) => void;
  labGameSpeed: number;
  onChangeLabGameSpeed: (speed: number) => void;
  labHasCpu: boolean;
  onToggleLabCpu: () => void;
  labShowHitboxes: boolean;
  onToggleLabHitboxes: () => void;
  labShowPath: boolean;
  onToggleLabPath: () => void;
  onResetLab: () => void;
  onStartLabPlay: () => void;
  favorites: FusionCombinationRecord[];
  history: FusionCombinationRecord[];
  recentGames: GameRomId[];
  onSaveFavorite: () => void;
  onRemoveFavorite: (idx: number) => void;
  onLoadCombination: (rec: FusionCombinationRecord) => void;
  snapshot: GameSnapshot | null;
  // Online Link Battle
  playerName: string;
  onChangePlayerName: (name: string) => void;
  roomInput: string;
  onChangeRoomInput: (code: string) => void;
  roomState: RoomStatePayload | null;
  openRooms: OpenRoomSummary[];
  linkConnected: boolean;
  pingMs: number;
  linkError: string | null;
  onQuickMatch: () => void;
  onRefreshOpenRooms: () => void;
  onJoinOpenRoom: (code: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onLeaveRoom: () => void;
  onToggleReady: () => void;
  onTogglePublic: () => void;
  onToggleRounds: () => void;
  onToggleCpuFill: () => void;
  onAddCpu: () => void;
  onRemoveCpu: () => void;
  onChangeOnlineGameRom: (g: GameRomId) => void;
  onChangeOnlineGameSelectMode: (m: GameSelectMode) => void;
  onSelectOnlineGameRom: (g: GameRomId, lock: boolean) => void;
  onChangeOnlineMap: (m: MapId) => void;
  onChangeOnlineDiff: (d: CpuDifficulty) => void;
  onChangeOnlineMatchTime: (preset: MatchTimePreset, roundDurationSec?: number) => void;
  onChangeOnlineRunConfig: (cfg: {
    runStageId?: RunStageId;
    runMonsterType?: RunMonsterType;
    runMode?: RunMode;
  }) => void;
  onStartOnlineMatch: () => void;
  onOnlineRematch: () => void;
  onOnlineLobby: () => void;
  // Fullscreen & Navigation
  onToggleFullscreen: () => void;
  onNavigateMode: (
    screen:
      | 'LINK_MENU'
      | 'CPU_SETUP'
      | 'LOCAL_SETUP'
      | 'GENRE_FUSION'
      | 'ROM_LAB_SETUP'
      | 'GAME_LIBRARY'
      | 'ROM_LIBRARY'
      | 'SETTINGS'
  ) => void;
}

const MATCH_PRESETS: { id: MatchTimePreset; label: string; sec: number }[] = [
  { id: 'QUICK', label: 'QUICK (35s)', sec: 35 },
  { id: 'NORMAL', label: 'NORMAL (60s)', sec: 60 },
  { id: 'LONG', label: 'LONG (120s)', sec: 120 },
  { id: 'CUSTOM', label: 'CUSTOM', sec: 90 },
];

export const SidePanels: React.FC<SidePanelProps> = (props) => {
  const [libFilter, setLibFilter] = useState<string>('ALL');
  const [libSelected, setLibSelected] = useState<RomId>('ROM_001');
  const [gameLibCategory, setGameLibCategory] = useState<'ALL' | GameCategory>('ALL');
  const [gameLibFilter, setGameLibFilter] = useState<'ALL' | 'FAVORITE' | 'RECENT' | 'UNPLAYED'>('ALL');
  const [gameSearch, setGameSearch] = useState<string>('');
  const [gameLibSelected, setGameLibSelected] = useState<GameRomId>('GAME_050');
  const [setupCatFilter, setSetupCatFilter] = useState<'ALL' | GameCategory>('ALL');
  const [bindingTarget, setBindingTarget] = useState<keyof KeyBindings | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const favGameSet = useMemo(() => new Set(props.favorites.map((f) => f.gameRomId)), [props.favorites]);
  const recentGameSet = useMemo(() => new Set(props.recentGames), [props.recentGames]);

  const handleKeyCapture = (e: React.KeyboardEvent, keyName: keyof KeyBindings) => {
    e.preventDefault();
    e.stopPropagation();
    props.onUpdateSettings({
      ...props.settings,
      keyBindings: {
        ...props.settings.keyBindings,
        [keyName]: e.code,
      },
    });
    setBindingTarget(null);
  };

  const renderMatchTimerSelector = (
    preset: MatchTimePreset,
    customSec: number,
    onChange: (p: MatchTimePreset, sec: number) => void
  ) => (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-bold text-zinc-300">試合時間プリセット</span>
        <span className="font-mono-num text-emerald-400">
          {preset === 'CUSTOM'
            ? `${customSec}s`
            : preset === 'QUICK'
            ? '35s'
            : preset === 'LONG'
            ? '120s'
            : '60s'}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {MATCH_PRESETS.map((mp) => (
          <button
            key={mp.id}
            type="button"
            onClick={() => onChange(mp.id, mp.id === 'CUSTOM' ? customSec : mp.sec)}
            className={`rounded border px-1.5 py-1 text-[10px] font-bold ${
              preset === mp.id
                ? 'border-emerald-500 bg-emerald-950/50 text-emerald-300'
                : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700'
            }`}
          >
            {mp.label}
          </button>
        ))}
      </div>
      {preset === 'CUSTOM' && (
        <label className="flex items-center gap-3 pt-1">
          <span className="text-zinc-400">秒数:</span>
          <input
            type="range"
            min={20}
            max={240}
            step={5}
            value={customSec}
            onChange={(e) => onChange('CUSTOM', Number(e.target.value))}
            className="flex-1 accent-emerald-500"
          />
          <span className="font-mono-num w-10 text-right text-white">{customSec}s</span>
        </label>
      )}
    </div>
  );

  const renderRunConfigPanel = (
    stageId: RunStageId,
    monsterType: RunMonsterType,
    runModeVal: RunMode,
    showAiToggle: boolean,
    aiEnabled: boolean,
    onUpdate: (cfg: {
      stageId?: RunStageId;
      monsterType?: RunMonsterType;
      runMode?: RunMode;
      aiEnabled?: boolean;
    }) => void
  ) => (
    <div className="rounded-lg border border-red-800/50 bg-red-950/20 p-3 text-xs space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="font-display font-bold text-red-300">GAME 050: RUN ― MONSTER ESCAPE 設定</span>
        <span className="font-mono-num text-[10px] text-zinc-400">7 STAGES / 5 MONSTERS / 6 MODES</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="block">
          <span className="text-zinc-400">ステージ</span>
          <select
            value={stageId}
            onChange={(e) => onUpdate({ stageId: e.target.value as RunStageId })}
            className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
          >
            {RUN_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-zinc-400">モンスター種別</span>
          <select
            value={monsterType}
            onChange={(e) => onUpdate({ monsterType: e.target.value as RunMonsterType })}
            className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
          >
            {RUN_MONSTER_TYPES.map((mt) => (
              <option key={mt} value={mt}>
                {mt}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-zinc-400">ホラーモード</span>
          <select
            value={runModeVal}
            onChange={(e) => onUpdate({ runMode: e.target.value as RunMode })}
            className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
          >
            {RUN_MODES.map((rm) => (
              <option key={rm} value={rm}>
                {rm}
              </option>
            ))}
          </select>
        </label>
      </div>
      {showAiToggle && (
        <label className="flex items-center justify-between pt-1">
          <span className="text-zinc-300">モンスターAI追跡 (テスト用に停止可)</span>
          <input
            type="checkbox"
            checked={aiEnabled}
            onChange={(e) => onUpdate({ aiEnabled: e.target.checked })}
            className="h-4 w-4 accent-red-500"
          />
        </label>
      )}
    </div>
  );

  // 1A. GAME ROM LIBRARY (All 50 Games + Live Preview + Search/Categories + Compatible Rules)
  if (props.screen === 'GAME_LIBRARY') {
    const query = gameSearch.trim().toLowerCase();
    const filteredGames = GAME_ROMS.filter((g) => {
      if (gameLibCategory !== 'ALL' && g.category !== gameLibCategory) return false;
      if (gameLibFilter === 'FAVORITE' && !favGameSet.has(g.id)) return false;
      if (gameLibFilter === 'RECENT' && !recentGameSet.has(g.id)) return false;
      if (gameLibFilter === 'UNPLAYED' && recentGameSet.has(g.id)) return false;
      if (query) {
        const hay = `${g.code} ${g.name} ${g.category} ${g.description} ${g.victoryText}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
    const activeGame = GAME_ROM_MAP[gameLibSelected] ?? GAME_ROMS[0];
    const compatRules = getCompatibleRuleSummary(activeGame.id);

    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100 space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-sky-300">
              GAME ROM LIBRARY ({GAME_ROMS.length} GAMES)
            </h2>
            <p className="text-xs text-zinc-400">
              全50種類のゲームジャンル図鑑 · ライブプレビュー & 互換RULE確認
            </p>
          </div>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700"
          >
            タイトルへ戻る
          </button>
        </div>

        {/* Search + Quick Status Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={gameSearch}
            onChange={(e) => setGameSearch(e.target.value)}
            placeholder="ゲーム名・コード・ルール検索 (例: RUN, GOLF, G50)"
            className="flex-1 min-w-[180px] rounded-md border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white"
          />
          <div className="flex gap-1">
            {(['ALL', 'FAVORITE', 'RECENT', 'UNPLAYED'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setGameLibFilter(f)}
                className={`rounded border px-2 py-1 text-[10px] font-bold ${
                  gameLibFilter === f
                    ? 'border-sky-500 bg-sky-950/60 text-sky-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                }`}
              >
                {f}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                const pool = filteredGames.length > 0 ? filteredGames : GAME_ROMS;
                const pick = pool[Math.floor(Math.random() * pool.length)];
                setGameLibSelected(pick.id);
              }}
              className="rounded border border-purple-700/70 bg-purple-950/50 px-2.5 py-1 text-[10px] font-bold text-purple-200 hover:bg-purple-900/50"
            >
              RANDOM
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1">
          {(['ALL', ...GAME_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setGameLibCategory(cat)}
              className={`rounded px-2 py-1 text-[10px] font-bold transition-colors ${
                gameLibCategory === cat
                  ? 'bg-sky-600 text-white'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Game List */}
          <div className="grid grid-cols-2 gap-1.5 lg:col-span-6 max-h-[390px] overflow-y-auto pr-1 content-start">
            {filteredGames.length === 0 && (
              <div className="col-span-2 rounded border border-zinc-800 bg-zinc-950/60 p-4 text-center text-xs text-zinc-500">
                条件に一致するGAME ROMがありません
              </div>
            )}
            {filteredGames.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGameLibSelected(g.id)}
                className={`flex items-center gap-2 rounded-lg border p-2 text-left transition-colors ${
                  gameLibSelected === g.id
                    ? 'border-sky-500 bg-sky-950/45'
                    : g.isFlagship
                    ? 'border-red-900/60 bg-zinc-950/70 hover:border-red-600'
                    : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-700'
                }`}
              >
                <RomPixelIcon bitmap={g.iconBitmap} size={24} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between font-mono-num text-[9px] text-sky-400">
                    <span>#{g.code}</span>
                    <span className="text-zinc-500">{g.category}</span>
                  </div>
                  <div className="truncate font-display text-xs font-bold">
                    {g.name}{g.isFlagship ? ' [SP]' : ''}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* Detail + Live Preview + Compatible Rules */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5 lg:col-span-6 space-y-2.5 max-h-[390px] overflow-y-auto">
            <div className="flex items-center gap-3">
              <RomPixelIcon bitmap={activeGame.iconBitmap} size={36} />
              <div className="min-w-0">
                <div className="font-mono-num text-[11px] text-sky-400">
                  #{activeGame.code} · {activeGame.category} · {activeGame.perspective}
                </div>
                <h3 className="font-display text-base font-bold truncate">{activeGame.name}</h3>
              </div>
            </div>

            <MiniGamePreviewCanvas
              gameRomId={activeGame.id}
              palette={props.settings.palette}
              runStageId={props.runStageId}
              runMonsterType={props.runMonsterType}
            />

            <p className="text-xs leading-relaxed text-zinc-300">{activeGame.description}</p>
            <div className="rounded border border-sky-900/60 bg-sky-950/25 p-2 text-xs">
              <span className="font-bold text-sky-300">勝利条件: </span>
              {activeGame.victoryText}
            </div>
            <div className="text-xs text-zinc-400">
              <span className="font-bold text-zinc-200">操作: </span>
              {activeGame.controlsText}
            </div>

            <div className="border-t border-zinc-800 pt-2">
              <div className="text-[11px] font-bold text-emerald-300 mb-1">
                対応RULE ROM効果一覧 ({compatRules.length}種)
              </div>
              <div className="max-h-[96px] overflow-y-auto space-y-1 text-[11px] pr-1">
                {compatRules.map((cr) => (
                  <div key={cr.id} className="rounded bg-zinc-900/80 px-2 py-1 text-zinc-300">
                    <span className="font-bold text-emerald-400">{cr.name}: </span>
                    {cr.effect}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  props.onSelectGameRom(activeGame.id);
                  props.onNavigateMode('GENRE_FUSION');
                }}
                className="flex-1 rounded-md bg-sky-600 py-2 text-xs font-bold text-white hover:bg-sky-500"
              >
                このGAME ROMで合成
              </button>
              <button
                type="button"
                onClick={() => {
                  props.onSelectGameRom(activeGame.id);
                  props.onStartCpuMatch();
                }}
                className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                CPU対戦
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 1B. RULE ROM LIBRARY (All 30 ROMs)
  if (props.screen === 'ROM_LIBRARY') {
    const filtered =
      libFilter === 'ALL'
        ? ROM_MODULES
        : ROM_MODULES.filter((r) => r.category === libFilter);
    const activeRom = ROM_MAP[libSelected];
    const interactions = getInteractionsForRom(libSelected);

    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-emerald-300">RULE ROM LIBRARY</h2>
            <p className="text-xs text-zinc-400">全30種類のRULE ROM (通常20種 + 特殊10種) とジャンル別効果</p>
          </div>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700"
          >
            タイトルへ戻る
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {['ALL', 'WEAPON', 'PHYSICS', 'FIELD', 'RULE', 'META', 'SPECIAL'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setLibFilter(cat)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                libFilter === cat
                  ? cat === 'SPECIAL'
                    ? 'bg-purple-600 text-white'
                    : 'bg-emerald-600 text-white'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:col-span-7 max-h-[370px] overflow-y-auto pr-1">
            {filtered.map((rom) => (
              <button
                key={rom.id}
                type="button"
                onClick={() => setLibSelected(rom.id)}
                className={`flex items-center gap-2 rounded-lg border p-2 text-left transition-colors ${
                  libSelected === rom.id
                    ? rom.isSpecial
                      ? 'border-purple-500 bg-purple-950/40'
                      : 'border-emerald-500 bg-emerald-950/40'
                    : rom.isSpecial
                    ? 'border-purple-900/50 bg-zinc-950/60 hover:border-purple-600/60'
                    : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-700'
                }`}
              >
                <RomPixelIcon bitmap={rom.iconBitmap} size={26} />
                <div className="min-w-0">
                  <div className={`font-mono-num text-[10px] ${rom.isSpecial ? 'text-purple-400' : 'text-zinc-400'}`}>
                    #{rom.code}{rom.isSpecial ? ' SP' : ''}
                  </div>
                  <div className="truncate font-display text-xs font-bold">{rom.name}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 lg:col-span-5 max-h-[370px] overflow-y-auto">
            <div className="flex items-center gap-3">
              <RomPixelIcon bitmap={activeRom.iconBitmap} size={40} />
              <div>
                <div className={`font-mono-num text-xs ${activeRom.isSpecial ? 'text-purple-400' : 'text-emerald-400'}`}>
                  RULE {activeRom.code} · {activeRom.category}
                </div>
                <h3 className="font-display text-lg font-bold">{activeRom.name}</h3>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">{activeRom.description}</p>
            <div className="mt-3 border-t border-zinc-800 pt-2.5 text-xs text-zinc-400">
              <span className="font-bold text-zinc-200">操作方法: </span>
              {activeRom.controls}
            </div>
            {Object.keys(activeRom.genreEffects).length > 0 && (
              <div className="mt-2.5 border-t border-zinc-800 pt-2.5 text-xs">
                <div className="font-bold text-sky-300">GAME ROM別適応</div>
                <div className="mt-1 space-y-1 text-zinc-300 max-h-[120px] overflow-y-auto">
                  {(Object.entries(activeRom.genreEffects) as [GameRomId, string][]).map(([gid, desc]) => (
                    <div key={gid}>
                      <span className="font-bold text-zinc-100">{GAME_ROM_MAP[gid]?.name}: </span>
                      {desc}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-2.5 text-xs text-zinc-400">
              <span className="font-bold text-zinc-200">相性の良いROM: </span>
              {activeRom.synergyIds.map((id) => ROM_MAP[id]?.name).join(' / ')}
            </div>
            {interactions.length > 0 && (
              <div className="mt-3 border-t border-zinc-800 pt-2.5">
                <div className="text-xs font-bold text-zinc-200">特殊コンボ</div>
                <div className="mt-1.5 space-y-1.5">
                  {interactions.map((inter) => (
                    <div key={inter.title} className="rounded bg-zinc-900 p-2 text-xs">
                      <div className="font-display font-bold text-emerald-400">{inter.title}</div>
                      <div className="mt-0.5 text-zinc-300">{inter.summary}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. SETTINGS
  if (props.screen === 'SETTINGS') {
    const s = props.settings;
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h2 className="font-display text-lg font-bold">SETTINGS</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={props.onToggleFullscreen}
              className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium hover:bg-zinc-700"
            >
              全画面切替
            </button>
            <button
              type="button"
              onClick={props.onBackToTitle}
              className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
            >
              戻る
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950/50 p-3.5">
            <h3 className="text-xs font-bold text-zinc-300">サウンド & 演出 & 照準</h3>
            <label className="block text-xs">
              <div className="flex justify-between">
                <span>BGM 音量</span>
                <span className="font-mono-num">{s.bgmVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={s.bgmVolume}
                onChange={(e) => props.onUpdateSettings({ ...s, bgmVolume: Number(e.target.value) })}
                className="mt-1 w-full accent-emerald-500"
              />
            </label>
            <label className="block text-xs">
              <div className="flex justify-between">
                <span>SE 音量</span>
                <span className="font-mono-num">{s.seVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={s.seVolume}
                onChange={(e) => props.onUpdateSettings({ ...s, seVolume: Number(e.target.value) })}
                className="mt-1 w-full accent-emerald-500"
              />
            </label>

            {[
              { key: 'screenShake', label: '画面振動' },
              { key: 'screenFlash', label: '被弾点滅演出' },
              { key: 'lcdGhosting', label: '液晶残像 (LCDゴースト)' },
              { key: 'showNetworkInfo', label: '通信状態・Ping表示' },
            ].map((item) => {
              const k = item.key as 'screenShake' | 'screenFlash' | 'lcdGhosting' | 'showNetworkInfo';
              return (
                <label key={k} className="flex items-center justify-between text-xs">
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={s[k]}
                    onChange={(e) => props.onUpdateSettings({ ...s, [k]: e.target.checked })}
                    className="h-4 w-4 accent-emerald-500"
                  />
                </label>
              );
            })}

            <div className="border-t border-zinc-800 pt-2 text-xs">
              <div className="mb-1.5 text-zinc-400">SHOOTER 照準方式 (見下ろし/全ジャンル対応)</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'MOVE_DIR', label: '移動方向(標準)' },
                    { id: 'AUTO_AIM', label: '最寄り自動照準' },
                    { id: 'MOUSE_AIM', label: '画面クリック照準' },
                    { id: 'TOUCH_DIR', label: 'タッチ方向/画面' },
                  ] as { id: ShooterAimMode; label: string }[]
                ).map((am) => (
                  <button
                    key={am.id}
                    type="button"
                    onClick={() => props.onUpdateSettings({ ...s, shooterAimMode: am.id })}
                    className={`rounded border px-2 py-1 text-[11px] text-left ${
                      s.shooterAimMode === am.id
                        ? 'border-emerald-500 bg-emerald-950/40 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                    }`}
                  >
                    {am.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-950/50 p-3.5">
            <h3 className="text-xs font-bold text-zinc-300">本体・液晶カスタマイズ</h3>
            <div className="text-xs">
              <div className="mb-1 text-zinc-400">液晶パレット</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(LCD_PALETTES) as PaletteId[]).map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => props.onUpdateSettings({ ...s, palette: pid })}
                    className={`rounded border px-2 py-1.5 text-left text-[11px] ${
                      s.palette === pid ? 'border-emerald-500 bg-emerald-950/40' : 'border-zinc-800 bg-zinc-900'
                    }`}
                  >
                    {LCD_PALETTES[pid].name}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-xs">
              <div className="mb-1 text-zinc-400">ゲーム機外装カラー</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(SHELL_THEMES) as ShellColorId[]).map((cid) => (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => props.onUpdateSettings({ ...s, shellColor: cid })}
                    className={`flex items-center gap-2 rounded border px-2 py-1.5 text-left text-[11px] ${
                      s.shellColor === cid ? 'border-emerald-500 bg-emerald-950/40' : 'border-zinc-800 bg-zinc-900'
                    }`}
                  >
                    <span className="h-3 w-3 rounded-full border border-white/20" style={{ backgroundColor: SHELL_THEMES[cid].bodyBg }} />
                    <span>{SHELL_THEMES[cid].name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span>タッチボタンサイズ</span>
              <div className="flex gap-1">
                {(['SMALL', 'MEDIUM', 'LARGE'] as TouchSizeId[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => props.onUpdateSettings({ ...s, touchSize: sz })}
                    className={`rounded px-2 py-1 text-[11px] ${
                      s.touchSize === sz ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span>描画品質</span>
              <div className="flex gap-1">
                {(['HIGH', 'ECO'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => props.onUpdateSettings({ ...s, renderQuality: q })}
                    className={`rounded px-2 py-1 text-[11px] ${
                      s.renderQuality === q ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {q === 'HIGH' ? '標準(60FPS)' : '省電力(30FPS)'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-950/50 p-3.5">
          <div className="text-xs font-bold text-zinc-300">キーコンフィグ (クリックしてキー入力)</div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(s.keyBindings) as (keyof KeyBindings)[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setBindingTarget(k)}
                onKeyDown={(e) => {
                  if (bindingTarget === k) handleKeyCapture(e, k);
                }}
                className={`flex items-center justify-between rounded border px-2.5 py-1.5 text-xs ${
                  bindingTarget === k ? 'border-amber-400 bg-amber-950/40 text-amber-200' : 'border-zinc-800 bg-zinc-900'
                }`}
              >
                <span className="uppercase text-zinc-400">{k}</span>
                <span className="font-mono-num font-bold">
                  {bindingTarget === k ? 'PRESS KEY' : formatKeyCode(s.keyBindings[k])}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 3. LINK BATTLE LOBBY & MATCH CONTROLS
  if (props.screen === 'LINK_MENU' || props.mode === 'LINK') {
    const rs = props.roomState;
    const isHost = rs ? rs.mySlot === rs.hostSlot : false;

    if (!rs) {
      return (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <div>
              <h2 className="font-display text-lg font-bold">LINK BATTLE</h2>
              <p className="text-xs text-zinc-400">低遅延(50Hz/20ms) オンライン対戦 · 全50種GAME ROM対応</p>
            </div>
            <button
              type="button"
              onClick={props.onBackToTitle}
              className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
            >
              戻る
            </button>
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>通信状態: {props.linkConnected ? 'サーバー接続済み' : '接続中...'}</span>
              {props.linkConnected && <span className="font-mono-num">{props.pingMs}ms</span>}
            </div>
            {props.linkError && (
              <div className="rounded border border-red-700/60 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {props.linkError}
              </div>
            )}
            <label className="block text-xs">
              <span className="text-zinc-300">プレイヤー名</span>
              <input
                type="text"
                maxLength={12}
                value={props.playerName}
                onChange={(e) => props.onChangePlayerName(e.target.value)}
                className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </label>

            <div className="rounded-lg border border-emerald-700/50 bg-emerald-950/25 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-display text-sm font-bold text-emerald-300">
                    クイックマッチ (ランダムGAME ROM)
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-300">
                    コード入力なしで待機中の相手と即座にFUSION対戦
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!props.linkConnected}
                  onClick={props.onQuickMatch}
                  className="shrink-0 rounded-md bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  すぐ対戦
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-200">公開ルーム一覧</span>
                <button
                  type="button"
                  onClick={props.onRefreshOpenRooms}
                  className="rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300 hover:bg-zinc-700"
                >
                  更新
                </button>
              </div>
              {props.openRooms.length === 0 ? (
                <div className="mt-2 text-xs text-zinc-500">現在参加待ちの公開ルームはありません</div>
              ) : (
                <div className="mt-2 space-y-1.5 max-h-[120px] overflow-y-auto">
                  {props.openRooms.map((rm) => (
                    <div
                      key={rm.roomCode}
                      className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-bold text-zinc-100">{rm.hostName}</span>
                        <span className="mx-1.5 text-zinc-500">·</span>
                        <span className="text-sky-400">{GAME_ROM_MAP[rm.gameRomId]?.name ?? 'BATTLE'}</span>
                        <span className="mx-1.5 text-zinc-500">·</span>
                        <span className="font-mono-num text-emerald-400">{rm.roomCode}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => props.onJoinOpenRoom(rm.roomCode)}
                        className="ml-2 shrink-0 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                      >
                        参加
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5">
                <div className="text-xs font-bold text-zinc-200">新規ルーム作成</div>
                <p className="mt-1 text-xs text-zinc-400">6桁コード・招待URLで友達とGAME + RULE合成対戦</p>
                <button
                  type="button"
                  disabled={!props.linkConnected}
                  onClick={props.onCreateRoom}
                  className="mt-3 w-full rounded-md bg-zinc-700 py-2 text-xs font-bold text-white hover:bg-zinc-600 disabled:opacity-50"
                >
                  ルームを作成
                </button>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5">
                <div className="text-xs font-bold text-zinc-200">コードで参加</div>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="6桁コード入力"
                  value={props.roomInput}
                  onChange={(e) => props.onChangeRoomInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="mt-2 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono-num text-sm tracking-widest text-white"
                />
                <button
                  type="button"
                  disabled={!props.linkConnected || props.roomInput.length !== 6}
                  onClick={props.onJoinRoom}
                  className="mt-2 w-full rounded-md bg-zinc-700 py-2 text-xs font-bold text-white hover:bg-zinc-600 disabled:opacity-50"
                >
                  ルームへ参加
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    const myParticipant = rs.participants[rs.mySlot];
    const otherSlot = rs.mySlot === 0 ? 1 : 0;
    const otherParticipant = rs.participants[otherSlot];
    const activeGame = GAME_ROM_MAP[rs.gameRomId] ?? GAME_ROMS[0];

    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-zinc-400">ROOM CODE</span>
              <span className="font-mono-num text-xl font-bold tracking-widest text-emerald-400">
                {rs.roomCode}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(rs.roomCode);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1500);
                }}
                className="rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] hover:bg-zinc-700"
              >
                {copiedCode ? 'コピー済' : 'コードコピー'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}${window.location.pathname}?room=${rs.roomCode}`;
                  navigator.clipboard?.writeText(url);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1500);
                }}
                className="rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] hover:bg-zinc-700"
              >
                招待URL
              </button>
            </div>
            <div className="mt-0.5 text-xs text-zinc-400">
              GAME: <span className="text-sky-400 font-bold">{activeGame.name}</span> · {rs.roundsToWin === 1 ? '1本勝負' : `${rs.roundsToWin}本先取`} · {rs.matchTimePreset} · Ping: <span className="font-mono-num">{props.pingMs}ms</span>
            </div>
          </div>
          <button
            type="button"
            onClick={props.onLeaveRoom}
            className="rounded-md border border-red-800/70 bg-red-950/50 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-900/60"
          >
            退出
          </button>
        </div>

        {props.linkError && (
          <div className="mt-3 rounded border border-red-700/60 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {props.linkError}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3">
          {rs.participants.map((p) => (
            <div key={p.slot} className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>P{p.slot + 1} {p.slot === rs.hostSlot ? '(HOST)' : ''}</span>
                <span>{p.present ? (p.isCpu ? 'CPU' : p.connected ? '接続中' : '切断中') : '待機中'}</span>
              </div>
              <div className="mt-1 font-display text-sm font-bold">
                {p.present ? p.name : '--- 空き ---'}
              </div>
              {p.present && (
                <div className="mt-1 text-xs text-emerald-400">
                  {rs.phase === 'LOBBY'
                    ? p.ready
                      ? 'READY'
                      : 'NOT READY'
                    : rs.phase === 'GAME_SELECT'
                    ? rs.gameVotes[p.slot]
                      ? `VOTE: ${GAME_ROM_MAP[rs.gameVotes[p.slot]!]?.shortName}`
                      : 'GAME選択中'
                    : p.romLocked
                    ? 'RULE確定'
                    : 'RULE選択中'}
                </div>
              )}
            </div>
          ))}
        </div>

        {rs.phase === 'LOBBY' && (
          <div className="mt-4 space-y-3">
            {isHost ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs">
                    <span className="text-sky-300 font-bold">GAME ROM (全50種)</span>
                    <select
                      value={rs.gameRomId}
                      onChange={(e) => props.onChangeOnlineGameRom(e.target.value as GameRomId)}
                      className="mt-1 w-full rounded border border-sky-700/70 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      {GAME_ROMS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.code}: {g.name} ({g.category})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="text-zinc-400">GAME ROM決定方式</span>
                    <select
                      value={rs.gameSelectMode}
                      onChange={(e) => props.onChangeOnlineGameSelectMode(e.target.value as GameSelectMode)}
                      className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="HOST">ホスト選択</option>
                      <option value="RANDOM">ランダム抽選</option>
                      <option value="VOTE">2人投票</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {rs.gameRomId === 'GAME_001' && (
                    <label className="block text-xs">
                      <span className="text-zinc-400">BATTLEマップ選択</span>
                      <select
                        value={rs.mapId}
                        onChange={(e) => props.onChangeOnlineMap(e.target.value as MapId)}
                        className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        {MAPS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="block text-xs">
                    <span className="text-zinc-400">CPU難易度</span>
                    <select
                      value={rs.cpuDifficulty}
                      onChange={(e) => props.onChangeOnlineDiff(e.target.value as CpuDifficulty)}
                      className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="EASY">EASY</option>
                      <option value="NORMAL">NORMAL</option>
                      <option value="HARD">HARD</option>
                      <option value="EXPERT">EXPERT</option>
                    </select>
                  </label>
                </div>

                {renderMatchTimerSelector(
                  rs.matchTimePreset,
                  rs.roundDurationSec ?? 60,
                  (preset, sec) => props.onChangeOnlineMatchTime(preset, sec)
                )}

                {rs.gameRomId === 'GAME_050' &&
                  renderRunConfigPanel(
                    rs.runStageId,
                    rs.runMonsterType,
                    rs.runMode,
                    false,
                    true,
                    (cfg) =>
                      props.onChangeOnlineRunConfig({
                        runStageId: cfg.stageId,
                        runMonsterType: cfg.monsterType,
                        runMode: cfg.runMode,
                      })
                  )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={props.onToggleRounds}
                    className="rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
                  >
                    勝敗: {rs.roundsToWin === 1 ? '1本勝負' : '3本先取'}
                  </button>
                  <button
                    type="button"
                    onClick={props.onTogglePublic}
                    className="rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
                  >
                    {rs.isPublic ? '公開ルーム' : '非公開ルーム'}
                  </button>
                  <button
                    type="button"
                    onClick={props.onToggleCpuFill}
                    className={`rounded border px-3 py-1.5 text-xs font-medium ${
                      rs.cpuFillEnabled ? 'border-emerald-500 bg-emerald-950/50 text-emerald-300' : 'border-zinc-700 bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    CPU補充: {rs.cpuFillEnabled ? 'ON' : 'OFF'}
                  </button>
                  {!otherParticipant?.present && (
                    <button
                      type="button"
                      onClick={props.onAddCpu}
                      className="rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
                    >
                      CPUを追加
                    </button>
                  )}
                  {otherParticipant?.isCpu && (
                    <button
                      type="button"
                      onClick={props.onRemoveCpu}
                      className="rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
                    >
                      CPUを削除
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={props.onStartOnlineMatch}
                  className="w-full rounded-md bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
                >
                  対戦開始 (GAME / RULE選択へ)
                </button>
              </>
            ) : (
              <div className="space-y-2">
                <div className="text-xs text-zinc-400">
                  決定方式: {rs.gameSelectMode === 'HOST' ? 'ホスト選択' : rs.gameSelectMode === 'RANDOM' ? 'ランダム' : '2人投票'} · GAME: {activeGame.name} · 時間: {rs.matchTimePreset}
                </div>
                <button
                  type="button"
                  onClick={props.onToggleReady}
                  className={`w-full rounded-md py-2.5 text-sm font-bold ${
                    myParticipant?.ready ? 'bg-amber-600 text-white' : 'bg-emerald-600 text-white'
                  }`}
                >
                  {myParticipant?.ready ? '準備解除' : '準備完了にする'}
                </button>
              </div>
            )}
          </div>
        )}

        {rs.phase === 'GAME_SELECT' && (
          <div className="mt-4 space-y-3">
            <div className="text-xs font-bold text-sky-300">
              {rs.gameSelectMode === 'VOTE'
                ? 'GAME ROM投票: 遊びたいジャンルを選択してください'
                : isHost
                ? 'ホスト選択: 遊ぶGAME ROMを決定してください'
                : 'ホストがGAME ROMを決定中...'}
            </div>
            <div className="flex flex-wrap gap-1">
              {(['ALL', ...GAME_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSetupCatFilter(cat)}
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    setupCatFilter === cat ? 'bg-sky-600 text-white' : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 max-h-[210px] overflow-y-auto pr-1">
              {GAME_ROMS.filter((g) => setupCatFilter === 'ALL' || g.category === setupCatFilter).map((g) => {
                const selected = rs.gameSelectMode === 'VOTE' ? rs.gameVotes[rs.mySlot] === g.id : rs.gameRomId === g.id;
                const disabled = rs.gameSelectMode === 'HOST' && !isHost;
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => props.onSelectOnlineGameRom(g.id, false)}
                    className={`flex flex-col items-center rounded border p-2 text-center ${
                      selected
                        ? 'border-sky-500 bg-sky-950/50'
                        : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                    } disabled:opacity-60`}
                  >
                    <RomPixelIcon bitmap={g.iconBitmap} size={22} />
                    <span className="mt-1 font-display text-[10px] font-bold truncate w-full">{g.name}</span>
                  </button>
                );
              })}
            </div>
            <div className="rounded border border-zinc-800 bg-zinc-950/60 p-2.5 text-xs text-zinc-300">
              <div className="font-bold text-sky-300">{activeGame.name}: {activeGame.victoryText}</div>
              <div className="mt-0.5 text-zinc-400">{activeGame.description}</div>
            </div>
            {rs.gameSelectMode === 'HOST' && isHost && (
              <button
                type="button"
                onClick={() => props.onSelectOnlineGameRom(rs.gameRomId, true)}
                className="w-full rounded-md bg-sky-600 py-2.5 text-sm font-bold text-white hover:bg-sky-500"
              >
                {activeGame.name} で決定 (RULE選択へ)
              </button>
            )}
          </div>
        )}

        {(rs.phase === 'ROM_SELECT' || rs.phase === 'ROM_CHANGE') && (
          <div className="mt-3 space-y-2">
            <div className="rounded border border-sky-800/60 bg-sky-950/30 px-3 py-2 text-xs">
              <span className="font-bold text-sky-300">GAME: {activeGame.name}</span>
              <span className="mx-2 text-zinc-500">|</span>
              <span className="text-zinc-300">{activeGame.victoryText}</span>
            </div>
            <RomPickerHelper
              title={rs.phase === 'ROM_SELECT' ? 'あなたのRULE ROMを選択 (同時公開)' : `ラウンド間RULE交換 (残り ${rs.romChangeTimer}秒)`}
              gameRomId={rs.gameRomId}
              disabled={Boolean(
                myParticipant?.romLocked ||
                (rs.phase === 'ROM_CHANGE' &&
                  rs.romChangeEligible !== 'BOTH' &&
                  rs.romChangeEligible !== rs.mySlot)
              )}
              selectedRom={(myParticipant?.selectedRom as RomId) ?? 'ROM_001'}
              onSelect={(id) => props.onPickRom(rs.mySlot === 0 ? 1 : 2, id)}
              onConfirm={(chosenId) => props.onLockRom(chosenId)}
            />
          </div>
        )}

        {rs.phase === 'MATCH_RESULT' && (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={props.onOnlineRematch}
              className="flex-1 rounded-md bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500"
            >
              再戦する
            </button>
            <button
              type="button"
              onClick={props.onOnlineLobby}
              className="flex-1 rounded-md border border-zinc-700 bg-zinc-800 py-2 text-xs font-bold hover:bg-zinc-700"
            >
              ロビーへ戻る
            </button>
          </div>
        )}
      </div>
    );
  }

  // 4. GENRE FUSION (3-Slot Custom Match Builder)
  if (props.screen === 'GENRE_FUSION') {
    const fused = fuseRoms(props.p1Rom, props.p2Rom, [], props.selectedGameRom);
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-sky-300">GENRE FUSION</h2>
            <p className="text-xs text-zinc-400">50 GAME ROM + 2つのRULE ROMを選んで即座に新ゲームを生成</p>
          </div>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            戻る
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block text-xs">
            <span className="font-bold text-sky-400">GAME SLOT (50種)</span>
            <select
              value={props.selectedGameRom}
              onChange={(e) => props.onSelectGameRom(e.target.value as GameRomId)}
              className="mt-1 w-full rounded border border-sky-700/70 bg-zinc-950 px-2.5 py-2 text-xs text-white"
            >
              {GAME_ROMS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code}: {g.name} ({g.category})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="font-bold text-emerald-400">RULE SLOT 1</span>
            <select
              value={props.p1Rom}
              onChange={(e) => props.onPickRom(1, e.target.value as RomId)}
              className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white"
            >
              {ROM_MODULES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}: {r.name}{r.isSpecial ? ' [SP]' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="font-bold text-purple-400">RULE SLOT 2</span>
            <select
              value={props.p2Rom}
              onChange={(e) => props.onPickRom(2, e.target.value as RomId)}
              className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white"
            >
              {ROM_MODULES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}: {r.name}{r.isSpecial ? ' [SP]' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        {props.selectedGameRom === 'GAME_050' &&
          renderRunConfigPanel(
            props.runStageId,
            props.runMonsterType,
            props.runMode,
            false,
            props.runMonsterAiEnabled,
            props.onChangeRunConfig
          )}

        {renderMatchTimerSelector(props.matchTimePreset, props.customRoundSec, props.onChangeMatchTime)}

        <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3.5 text-xs space-y-1.5">
          <div className="font-display text-sm font-bold text-emerald-300">{fused.generatedTitle}</div>
          <div className="text-sky-300">勝利条件: {fused.victoryDescription}</div>
          <div className="text-zinc-300">基本操作: {fused.basicControlsText}</div>
          <div className="text-zinc-300">特殊操作: {fused.specialControlsText}</div>
          <div className="text-zinc-400">妨害ルール: {fused.disruptionText}</div>
          {fused.specialNotes.map((n, idx) => (
            <div key={idx} className="text-amber-300">[COMBO] {n}</div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => props.onChangeGenreFusionOpponent(props.genreFusionOpponent === 'CPU' ? 'LOCAL' : 'CPU')}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-bold hover:bg-zinc-700"
          >
            対戦形式: {props.genreFusionOpponent === 'CPU' ? `vs CPU (${props.cpuDifficulty})` : 'LOCAL 2P'}
          </button>
          <button
            type="button"
            onClick={props.onRandomFusion}
            className="rounded-md border border-purple-700/70 bg-purple-950/50 px-3 py-2 text-xs font-bold text-purple-200 hover:bg-purple-900/60"
          >
            RANDOM FUSION
          </button>
          <button
            type="button"
            onClick={props.onStartGenreFusion}
            className="flex-1 rounded-md bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            FUSION START!
          </button>
        </div>
      </div>
    );
  }

  // 5. FUSION LAB (Offline-only Testing Bench, Diagnostics, Speed/Path Debug, Favorites)
  if (props.screen === 'ROM_LAB_SETUP' || props.mode === 'LAB') {
    const fused = fuseRoms(props.p1Rom, props.p2Rom, [], props.selectedGameRom);
    const snap = props.snapshot;
    const objCount = snap
      ? snap.bullets.length +
        snap.bombs.length +
        snap.blocks.length +
        snap.portals.length +
        snap.clones.length +
        snap.traps.length +
        snap.balls.length +
        snap.fishes.length +
        snap.coins.length
      : 0;
    const monsterCount = snap?.modeData?.monsters?.length ?? 0;

    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100 space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold">FUSION LAB (合成実験室)</h2>
            <p className="text-xs text-zinc-400">
              全{GAME_ROMS.length}ジャンル × 全{ROM_MODULES.length}ルールROMをオフライン検証・お気に入り保存
            </p>
          </div>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            タイトルへ戻る
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <label className="block text-xs">
            <span className="text-sky-400 font-bold">GAME SLOT (50種)</span>
            <select
              value={props.selectedGameRom}
              onChange={(e) => props.onSelectGameRom(e.target.value as GameRomId)}
              className="mt-1 w-full rounded border border-sky-700/70 bg-zinc-950 px-2 py-1.5 text-xs text-white"
            >
              {GAME_ROMS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code}: {g.name} ({g.category})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="text-emerald-400 font-bold">RULE SLOT 1</span>
            <select
              value={props.p1Rom}
              onChange={(e) => props.onPickRom(1, e.target.value as RomId)}
              className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-white"
            >
              {ROM_MODULES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}: {r.name}{r.isSpecial ? ' [SP]' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="text-purple-400 font-bold">RULE SLOT 2</span>
            <select
              value={props.p2Rom}
              onChange={(e) => props.onPickRom(2, e.target.value as RomId)}
              className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-white"
            >
              {ROM_MODULES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}: {r.name}{r.isSpecial ? ' [SP]' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {props.selectedGameRom === 'GAME_001' ? (
            <label className="block text-xs">
              <span className="text-zinc-400">BATTLEステージ</span>
              <select
                value={props.selectedMap}
                onChange={(e) => props.onSelectMap(e.target.value as MapId)}
                className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
              >
                {MAPS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="rounded border border-zinc-800 bg-zinc-950/50 px-2.5 py-1.5 text-xs text-zinc-400 flex items-center">
              専用ステージ: {GAME_ROM_MAP[props.selectedGameRom]?.name}
            </div>
          )}
          <label className="block text-xs">
            <div className="flex justify-between text-zinc-400">
              <span>HP変更</span>
              <span className="font-mono-num text-white">{props.labHp}</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={props.labHp}
              onChange={(e) => props.onChangeLabHp(Number(e.target.value))}
              className="mt-2 w-full accent-emerald-500"
            />
          </label>
          <label className="block text-xs">
            <div className="flex justify-between text-zinc-400">
              <span>検証ゲーム速度</span>
              <span className="font-mono-num text-white">{props.labGameSpeed.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.25}
              value={props.labGameSpeed}
              onChange={(e) => props.onChangeLabGameSpeed(Number(e.target.value))}
              className="mt-2 w-full accent-sky-500"
            />
          </label>
        </div>

        {props.selectedGameRom === 'GAME_050' &&
          renderRunConfigPanel(
            props.runStageId,
            props.runMonsterType,
            props.runMode,
            true,
            props.runMonsterAiEnabled,
            props.onChangeRunConfig
          )}

        {renderMatchTimerSelector(props.matchTimePreset, props.customRoundSec, props.onChangeMatchTime)}

        <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs space-y-1">
          <div className="font-bold text-emerald-400">{fused.generatedTitle}</div>
          <div className="text-sky-300">勝利条件: {fused.victoryDescription}</div>
          <div className="text-zinc-300">{fused.disruptionText}</div>
          {(fused.ruleAdaptations ?? []).map((ra) => (
            <div key={ra.romId} className="text-zinc-400">
              · {ROM_MAP[ra.romId]?.name}: {ra.effectText}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={props.onStartLabPlay}
            className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            テスト開始 / 更新
          </button>
          <button
            type="button"
            onClick={props.onRandomFusion}
            className="rounded-md border border-purple-700/70 bg-purple-950/50 px-3 py-2 text-xs font-bold text-purple-200 hover:bg-purple-900/60"
          >
            ランダム合成
          </button>
          <button
            type="button"
            onClick={props.onSaveFavorite}
            className="rounded-md border border-amber-700/70 bg-amber-950/40 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/50"
          >
            お気に入り保存
          </button>
          <button
            type="button"
            onClick={props.onToggleLabCpu}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs hover:bg-zinc-700"
          >
            CPU: {props.labHasCpu ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={props.onToggleLabHitboxes}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs hover:bg-zinc-700"
          >
            判定: {props.labShowHitboxes ? 'ON' : 'OFF'}
          </button>
          {props.selectedGameRom === 'GAME_050' && (
            <button
              type="button"
              onClick={props.onToggleLabPath}
              className="rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs hover:bg-zinc-700"
            >
              A*経路: {props.labShowPath ? 'ON' : 'OFF'}
            </button>
          )}
          <button
            type="button"
            onClick={props.onResetLab}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs hover:bg-zinc-700"
          >
            リセット
          </button>
        </div>

        {snap && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-zinc-800 pt-2 font-mono-num text-[11px] text-zinc-400">
            <span>OBJECTS: {objCount}</span>
            <span>BULLETS: {snap.bullets.length}</span>
            <span>BOMBS: {snap.bombs.length}</span>
            <span>BLOCKS: {snap.blocks.length}</span>
            <span>MONSTERS: {monsterCount}</span>
            <span>P1/P2 PT: {snap.players[0].points}/{snap.players[1].points}</span>
          </div>
        )}

        {(props.favorites.length > 0 || props.history.length > 0) && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-zinc-800 pt-2.5 text-xs">
            <div>
              <div className="font-bold text-amber-300 mb-1">お気に入り ({props.favorites.length})</div>
              <div className="space-y-1 max-h-[100px] overflow-y-auto">
                {props.favorites.map((fav, idx) => (
                  <div key={`${fav.timestamp}-${idx}`} className="flex items-center justify-between gap-1 rounded bg-zinc-950 px-2 py-1">
                    <button
                      type="button"
                      onClick={() => props.onLoadCombination(fav)}
                      className="truncate text-left text-zinc-200 hover:text-emerald-300"
                    >
                      {fav.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onRemoveFavorite(idx)}
                      className="text-zinc-500 hover:text-red-400 px-1"
                    >
                      x
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="font-bold text-zinc-300 mb-1">生成履歴 (最新{props.history.length})</div>
              <div className="space-y-1 max-h-[100px] overflow-y-auto">
                {props.history.map((h, idx) => (
                  <button
                    key={`${h.timestamp}-${idx}`}
                    type="button"
                    onClick={() => props.onLoadCombination(h)}
                    className="block w-full truncate rounded bg-zinc-950 px-2 py-1 text-left text-zinc-300 hover:text-sky-300"
                  >
                    {h.title}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 6. CPU SETUP / LOCAL SETUP
  if (props.screen === 'CPU_SETUP' || props.screen === 'LOCAL_SETUP') {
    const isCpu = props.screen === 'CPU_SETUP';
    const visibleGames = GAME_ROMS.filter((g) => setupCatFilter === 'ALL' || g.category === setupCatFilter);
    const activeGame = GAME_ROM_MAP[props.selectedGameRom] ?? GAME_ROMS[0];

    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold">
              {isCpu ? 'CPU BATTLE' : 'LOCAL BATTLE (2P)'}
            </h2>
            <p className="text-xs text-zinc-400">
              {isCpu ? '全50ジャンル対応AIと対戦 (EXPERT搭載)' : '1台のキーボードで2人同時対戦'}
            </p>
          </div>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            戻る
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold text-sky-300">GAME ROM ({GAME_ROMS.length}種)</span>
              <button
                type="button"
                onClick={() => {
                  const pick = GAME_ROMS[Math.floor(Math.random() * GAME_ROMS.length)];
                  props.onSelectGameRom(pick.id);
                }}
                className="rounded border border-sky-700/70 bg-sky-950/40 px-2 py-0.5 text-[11px] text-sky-300 hover:bg-sky-900/50"
              >
                ランダム選出
              </button>
            </div>
            <div className="mb-2 flex flex-wrap gap-1">
              {(['ALL', ...GAME_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSetupCatFilter(cat)}
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    setupCatFilter === cat ? 'bg-sky-600 text-white' : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 max-h-[190px] overflow-y-auto pr-1">
              {visibleGames.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => props.onSelectGameRom(g.id)}
                  className={`flex items-center gap-1.5 rounded border p-1.5 text-left ${
                    props.selectedGameRom === g.id
                      ? 'border-sky-500 bg-sky-950/50'
                      : g.isFlagship
                      ? 'border-red-900/60 bg-zinc-950/70 hover:border-red-600'
                      : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-700'
                  }`}
                >
                  <RomPixelIcon bitmap={g.iconBitmap} size={18} />
                  <span className="truncate font-display text-[10px] font-bold">
                    {g.code} {g.name}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-2 rounded border border-zinc-800 bg-zinc-950/60 p-2.5 text-xs space-y-0.5">
              <div className="font-bold text-sky-300">
                {activeGame.name} · {activeGame.victoryText}
              </div>
              <div className="text-zinc-400">操作: {activeGame.controlsText}</div>
            </div>
          </div>

          {props.selectedGameRom === 'GAME_050' &&
            renderRunConfigPanel(
              props.runStageId,
              props.runMonsterType,
              props.runMode,
              false,
              props.runMonsterAiEnabled,
              props.onChangeRunConfig
            )}

          {isCpu && (
            <div>
              <div className="mb-1.5 text-xs text-zinc-400">CPU 難易度</div>
              <div className="grid grid-cols-4 gap-2">
                {(['EASY', 'NORMAL', 'HARD', 'EXPERT'] as CpuDifficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => props.onSelectCpuDiff(d)}
                    className={`rounded-md border py-2 text-xs font-bold ${
                      props.cpuDifficulty === d
                        ? d === 'EXPERT'
                          ? 'border-red-500 bg-red-950/50 text-red-300'
                          : 'border-emerald-500 bg-emerald-950/50 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-950/60 text-zinc-300'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          )}

          {renderMatchTimerSelector(props.matchTimePreset, props.customRoundSec, props.onChangeMatchTime)}

          {props.selectedGameRom === 'GAME_001' && (
            <div>
              <div className="mb-1.5 text-xs text-zinc-400">BATTLE ステージ選択</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MAPS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => props.onSelectMap(m.id)}
                    className={`rounded-lg border p-2 text-left ${
                      props.selectedMap === m.id
                        ? 'border-emerald-500 bg-emerald-950/40'
                        : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-700'
                    }`}
                  >
                    <div className="font-display text-xs font-bold">{m.name}</div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">{m.description}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isCpu && (
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs text-zinc-300">
              <div className="font-bold text-white">ローカル2P キー割り当て</div>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <div>P1: W/A/S/D 移動 · F(A) · G(B) · R(SEL)</div>
                <div>P2: 矢印キー移動 · K(A) · L(B) · RightShift(SEL)</div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={isCpu ? props.onStartCpuMatch : props.onStartLocalMatch}
            className="w-full rounded-md bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
          >
            RULE ROM選択へ進む
          </button>
        </div>
      </div>
    );
  }

  // 7. GAME SELECT (Offline LCD helper)
  if (props.screen === 'GAME_SELECT') {
    const activeGame = GAME_ROM_MAP[props.selectedGameRom] ?? GAME_ROMS[0];
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100 space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h2 className="font-display text-lg font-bold text-sky-300">GAME ROM 選択 ({GAME_ROMS.length}種)</h2>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            戻る
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 max-h-[260px] overflow-y-auto pr-1">
          {GAME_ROMS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => props.onSelectGameRom(g.id)}
              className={`flex flex-col items-center rounded border p-2 ${
                props.selectedGameRom === g.id
                  ? 'border-sky-500 bg-sky-950/50'
                  : 'border-zinc-800 bg-zinc-950/60'
              }`}
            >
              <RomPixelIcon bitmap={g.iconBitmap} size={22} />
              <span className="mt-1 font-display text-[10px] font-bold truncate w-full text-center">{g.name}</span>
            </button>
          ))}
        </div>
        <div className="rounded border border-zinc-800 bg-zinc-950/60 p-3 text-xs">
          <div className="font-bold text-sky-300">{activeGame.name}: {activeGame.victoryText}</div>
          <div className="mt-1 text-zinc-300">{activeGame.description}</div>
          <div className="mt-1 text-zinc-400">操作: {activeGame.controlsText}</div>
        </div>
      </div>
    );
  }

  // 8. LOCAL / CPU ROM SELECT & ROM CHANGE HELPER
  if (props.screen === 'ROM_SELECT' || props.screen === 'ROM_CHANGE') {
    const activeGame = GAME_ROM_MAP[props.selectedGameRom] ?? GAME_ROMS[0];
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold">
              {props.screen === 'ROM_SELECT' ? 'RULE ROM 選択' : '敗者RULE ROM交換 (10秒)'}
            </h2>
            <p className="text-xs text-sky-300">GAME: {activeGame.name} · {activeGame.victoryText}</p>
          </div>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            中止して戻る
          </button>
        </div>
        <RomPickerHelper
          title="効果を確認してRULE ROMを決定 (ゲーム機本体のAボタンでも決定できます)"
          gameRomId={props.selectedGameRom}
          disabled={false}
          selectedRom={props.p1Rom}
          onSelect={(id) => props.onPickRom(1, id)}
          onConfirm={(chosenId) => props.onLockRom(chosenId)}
        />
      </div>
    );
  }

  // 9. ACTIVE BATTLE HUD / CONTROLS GUIDE
  if (
    props.screen === 'BATTLE' ||
    props.screen === 'COUNTDOWN' ||
    props.screen === 'FUSION' ||
    props.screen === 'ROUND_RESULT' ||
    props.screen === 'MATCH_RESULT'
  ) {
    const snap = props.snapshot;
    const fused = snap ? snap.rules : fuseRoms(props.p1Rom, props.p2Rom, [], props.selectedGameRom);
    const activeGame = GAME_ROM_MAP[fused.gameRomId] ?? GAME_ROMS[0];

    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-emerald-300">
              {fused.generatedTitle}
            </h2>
            <p className="text-xs text-zinc-400">
              GAME: {activeGame.name} · RULE: {ROM_MAP[fused.slot1]?.name} × {ROM_MAP[fused.slot2]?.name}
            </p>
          </div>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            対戦を終了
          </button>
        </div>

        <div className="rounded-lg border border-sky-800/50 bg-sky-950/25 p-3 text-xs space-y-1">
          <div className="font-bold text-sky-300">勝利条件 (GAME優先)</div>
          <div className="text-zinc-100">{fused.victoryDescription}</div>
          <div className="text-zinc-400">妨害: {fused.disruptionText}</div>
          {snap?.modeData?.hudNote && (
            <div className="font-mono-num text-amber-300">INFO: {snap.modeData.hudNote}</div>
          )}
        </div>

        <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5 text-xs space-y-1.5">
          <div className="font-bold text-emerald-400">合成ルール詳細</div>
          {fused.summaryLines.map((l, i) => (
            <div key={i} className="text-zinc-200">{l}</div>
          ))}
          {fused.specialNotes.slice(0, 4).map((n, i) => (
            <div key={i} className="text-amber-300">[COMBO] {n}</div>
          ))}
        </div>

        <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5 text-xs space-y-1 text-zinc-300">
          <div className="font-bold text-white">操作ガイド</div>
          <div>基本: {fused.basicControlsText}</div>
          <div>Aボタン ({formatKeyCode(props.settings.keyBindings.a)}): {fused.specialControlsText}</div>
          <div>SELECT ({formatKeyCode(props.settings.keyBindings.select)}): RULEアクション切替</div>
        </div>
      </div>
    );
  }

  // Default: Title Screen Companion Guide & Quick Launch
  const comboTotal = getTotalCombinationCount().toLocaleString();
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100 space-y-4">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div>
          <h2 className="font-display text-lg font-bold">ROM MIX v2.1 ― GAME COLLECTION</h2>
          <p className="text-xs text-zinc-400">
            GAME ROM ({GAME_ROMS.length}種) × RULE ROM ({ROM_MODULES.length}種) = {comboTotal}通りのルール合成
          </p>
        </div>
        <button
          type="button"
          onClick={props.onToggleFullscreen}
          className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
        >
          全画面
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {[
          { label: 'LINK BATTLE', sub: '20ms低遅延オンライン', action: () => props.onNavigateMode('LINK_MENU') },
          { label: 'CPU BATTLE', sub: 'EXPERT AI・50種対戦', action: () => props.onNavigateMode('CPU_SETUP') },
          { label: 'LOCAL BATTLE', sub: '1台で2人対戦', action: () => props.onNavigateMode('LOCAL_SETUP') },
          { label: 'GENRE FUSION', sub: '3スロット自由合成', action: () => props.onNavigateMode('GENRE_FUSION') },
          { label: 'RANDOM FUSION', sub: '即ランダム生成対戦', action: props.onRandomFusion },
          { label: 'FUSION LAB', sub: '実験・速度/経路検証', action: () => props.onNavigateMode('ROM_LAB_SETUP') },
          { label: 'GAME LIBRARY', sub: `全${GAME_ROMS.length}種 + ライブ試遊`, action: () => props.onNavigateMode('GAME_LIBRARY') },
          { label: 'RULE LIBRARY', sub: `全${ROM_MODULES.length}種RULE図鑑`, action: () => props.onNavigateMode('ROM_LIBRARY') },
          { label: 'SETTINGS', sub: '音量・照準・配色・キー', action: () => props.onNavigateMode('SETTINGS') },
        ].map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={btn.action}
            className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-left transition-colors hover:border-emerald-500/70 hover:bg-zinc-800/70"
          >
            <div className="font-display text-xs font-bold text-white">{btn.label}</div>
            <div className="mt-0.5 text-[11px] text-zinc-400">{btn.sub}</div>
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-red-900/50 bg-red-950/20 p-3 text-xs text-zinc-200 flex items-center justify-between gap-3">
        <div>
          <div className="font-display font-bold text-red-300">
            PICKUP: GAME 050 ― RUN (MONSTER ESCAPE)
          </div>
          <div className="mt-0.5 text-zinc-400">
            見下ろし2Dホラー脱出。鍵を集めて脱出せよ ― RULE ROMでモンスターを撃ち、爆破し、味方に引き入れろ！
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            props.onSelectGameRom('GAME_050');
            props.onNavigateMode('CPU_SETUP');
          }}
          className="shrink-0 rounded bg-red-700 px-3 py-2 text-xs font-bold text-white hover:bg-red-600"
        >
          RUNを遊ぶ
        </button>
      </div>
    </div>
  );
};

const RomPickerHelper: React.FC<{
  title: string;
  gameRomId: GameRomId;
  disabled: boolean;
  selectedRom: RomId;
  onSelect: (id: RomId) => void;
  onConfirm: (id: RomId) => void;
}> = ({ title, gameRomId, disabled, selectedRom, onSelect, onConfirm }) => {
  const [filter, setFilter] = useState<'ALL' | 'STD' | 'SPECIAL'>('ALL');
  const rom = ROM_MAP[selectedRom] ?? ROM_MODULES[0];
  const visible =
    filter === 'ALL'
      ? ROM_MODULES
      : filter === 'SPECIAL'
      ? ROM_MODULES.filter((r) => r.isSpecial)
      : ROM_MODULES.filter((r) => !r.isSpecial);
  const adapted = getCompatibleRuleSummary(gameRomId).find((entry) => entry.id === selectedRom);

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-medium text-zinc-300">{title}</div>
        <div className="flex gap-1">
          {(['ALL', 'STD', 'SPECIAL'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                filter === f ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5 max-h-[210px] overflow-y-auto pr-1">
        {visible.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(r.id)}
            className={`flex flex-col items-center rounded border p-1.5 text-center transition-colors ${
              selectedRom === r.id
                ? r.isSpecial
                  ? 'border-purple-400 bg-purple-950/60'
                  : 'border-emerald-500 bg-emerald-950/50'
                : r.isSpecial
                ? 'border-purple-900/50 bg-zinc-950/60 hover:border-purple-600'
                : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
            } disabled:opacity-50`}
          >
            <RomPixelIcon bitmap={r.iconBitmap} size={22} />
            <span className="mt-1 font-display text-[10px] font-bold">{r.shortName}</span>
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs space-y-1">
        <div className={`font-display font-bold ${rom.isSpecial ? 'text-purple-400' : 'text-emerald-400'}`}>
          #{rom.code} {rom.name} ({rom.category})
        </div>
        <p className="text-zinc-300">{rom.description}</p>
        {adapted && (
          <div className="text-sky-300">
            {GAME_ROM_MAP[gameRomId]?.name}での効果: {adapted.effect}
          </div>
        )}
        <div className="text-zinc-400">操作: {rom.controls}</div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onConfirm(selectedRom)}
        className="w-full rounded-md bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
      >
        {disabled ? '確定済み (相手を待機中...)' : `${rom.name} で決定`}
      </button>
    </div>
  );
};
