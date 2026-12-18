import React, { useState } from 'react';
import { fuseRoms } from '../game/fusion';
import { MAPS } from '../game/maps';
import { LCD_PALETTES, SHELL_THEMES } from '../game/palettes';
import { ROM_MAP, ROM_MODULES, getInteractionsForRom } from '../game/roms';
import { formatKeyCode } from '../game/settings';
import {
  CpuDifficulty,
  GameSettings,
  GameSnapshot,
  KeyBindings,
  MapId,
  PaletteId,
  RomId,
  ShellColorId,
  TouchSizeId,
} from '../game/types';
import type { OpenRoomSummary, RoomStatePayload } from '../server/roomManager';

// Pixel icon miniature rendered as sharp SVG blocks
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

interface SidePanelProps {
  mode: string;
  screen: string;
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onBackToTitle: () => void;
  // CPU & Local setup
  selectedMap: MapId;
  onSelectMap: (m: MapId) => void;
  cpuDifficulty: CpuDifficulty;
  onSelectCpuDiff: (d: CpuDifficulty) => void;
  onStartCpuMatch: () => void;
  onStartLocalMatch: () => void;
  // ROM Select / Change
  p1Rom: RomId;
  p2Rom: RomId;
  onPickRom: (slot: 1 | 2, romId: RomId) => void;
  onLockRom: () => void;
  // ROM Lab
  labHp: number;
  onChangeLabHp: (hp: number) => void;
  labHasCpu: boolean;
  onToggleLabCpu: () => void;
  labShowHitboxes: boolean;
  onToggleLabHitboxes: () => void;
  onResetLab: () => void;
  onStartLabPlay: () => void;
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
  onChangeOnlineMap: (m: MapId) => void;
  onChangeOnlineDiff: (d: CpuDifficulty) => void;
  onStartOnlineMatch: () => void;
  onOnlineRematch: () => void;
  onOnlineLobby: () => void;
  // Fullscreen
  onToggleFullscreen: () => void;
  // Navigation shortcuts from Title
  onNavigateMode: (screen: 'LINK_MENU' | 'CPU_SETUP' | 'LOCAL_SETUP' | 'ROM_LAB_SETUP' | 'ROM_LIBRARY' | 'SETTINGS') => void;
}

export const SidePanels: React.FC<SidePanelProps> = (props) => {
  const [libFilter, setLibFilter] = useState<string>('ALL');
  const [libSelected, setLibSelected] = useState<RomId>('ROM_001');
  const [bindingTarget, setBindingTarget] = useState<keyof KeyBindings | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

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

  // 1. ROM LIBRARY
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
            <h2 className="font-display text-lg font-bold">ROM LIBRARY</h2>
            <p className="text-xs text-zinc-400">全20種類のROMカセット仕様と特殊相互作用</p>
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
          {['ALL', 'WEAPON', 'PHYSICS', 'FIELD', 'RULE', 'META'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setLibFilter(cat)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                libFilter === cat ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:col-span-7 max-h-[360px] overflow-y-auto pr-1">
            {filtered.map((rom) => (
              <button
                key={rom.id}
                type="button"
                onClick={() => setLibSelected(rom.id)}
                className={`flex items-center gap-2 rounded-lg border p-2 text-left transition-colors ${
                  libSelected === rom.id
                    ? 'border-emerald-500 bg-emerald-950/40'
                    : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-700'
                }`}
              >
                <RomPixelIcon bitmap={rom.iconBitmap} size={26} />
                <div className="min-w-0">
                  <div className="font-mono-num text-[10px] text-zinc-400">#{rom.code}</div>
                  <div className="truncate font-display text-xs font-bold">{rom.name}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 lg:col-span-5">
            <div className="flex items-center gap-3">
              <RomPixelIcon bitmap={activeRom.iconBitmap} size={40} />
              <div>
                <div className="font-mono-num text-xs text-emerald-400">
                  ROM {activeRom.code} · {activeRom.category}
                </div>
                <h3 className="font-display text-lg font-bold">{activeRom.name}</h3>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">{activeRom.description}</p>
            <div className="mt-3 border-t border-zinc-800 pt-2.5 text-xs text-zinc-400">
              <span className="font-bold text-zinc-200">操作方法: </span>
              {activeRom.controls}
            </div>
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
            <h3 className="text-xs font-bold text-zinc-300">サウンド & 演出</h3>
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

        {/* Key Config */}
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
              <p className="text-xs text-zinc-400">ワンタップ・クイックマッチ / 6桁コード対戦</p>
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

            {/* 1-Tap Quick Match */}
            <div className="rounded-lg border border-emerald-700/50 bg-emerald-950/25 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-display text-sm font-bold text-emerald-300">
                    クイックマッチ (1本勝負)
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-300">
                    コード入力なしで待機中の相手と即座に対戦開始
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

            {/* Open Public Rooms */}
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
                        <span className="font-mono-num text-emerald-400">{rm.roomCode}</span>
                        <span className="mx-1.5 text-zinc-500">·</span>
                        <span className="text-zinc-400">{rm.roundsToWin === 1 ? '1本勝負' : '3本先取'}</span>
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
                <p className="mt-1 text-xs text-zinc-400">6桁コード・招待URLで友達を招待します。</p>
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

    // Inside an online room
    const myParticipant = rs.participants[rs.mySlot];
    const otherSlot = rs.mySlot === 0 ? 1 : 0;
    const otherParticipant = rs.participants[otherSlot];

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
              {rs.roundsToWin === 1 ? '1本勝負' : '3本先取'} · {rs.isPublic ? '公開' : '限定'} · Ping: <span className="font-mono-num">{props.pingMs}ms</span>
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

        {/* Participants */}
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
                  {rs.phase === 'LOBBY' ? (p.ready ? 'READY' : 'NOT READY') : p.romLocked ? 'ROM確定' : 'ROM選択中'}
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
                    <span className="text-zinc-400">マップ選択</span>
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
                    </select>
                  </label>
                </div>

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
                  対戦開始 (ROM選択へ)
                </button>
              </>
            ) : (
              <div className="space-y-2">
                <div className="text-xs text-zinc-400">
                  マップ: {MAPS.find((m) => m.id === rs.mapId)?.name}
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

        {(rs.phase === 'ROM_SELECT' || rs.phase === 'ROM_CHANGE') && (
          <RomPickerHelper
            title={rs.phase === 'ROM_SELECT' ? 'あなたのROMを選択' : `ラウンド間ROM交換 (残り ${rs.romChangeTimer}秒)`}
            disabled={
              myParticipant?.romLocked ||
              (rs.phase === 'ROM_CHANGE' &&
                rs.romChangeEligible !== 'BOTH' &&
                rs.romChangeEligible !== rs.mySlot)
            }
            selectedRom={(myParticipant?.selectedRom as RomId) ?? 'ROM_001'}
            onSelect={(id) => props.onPickRom(rs.mySlot === 0 ? 1 : 2, id)}
            onConfirm={props.onLockRom}
          />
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

  // 4. ROM LAB SETUP / LIVE INSPECTOR
  if (props.screen === 'ROM_LAB_SETUP' || props.mode === 'LAB') {
    const fused = fuseRoms(props.p1Rom, props.p2Rom);
    const snap = props.snapshot;
    const objCount = snap
      ? snap.bullets.length +
        snap.bombs.length +
        snap.blocks.length +
        snap.portals.length +
        snap.clones.length +
        snap.coins.length
      : 0;

    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold">ROM LAB (合成実験室)</h2>
            <p className="text-xs text-zinc-400">2つのROMを自由に組み合わせて挙動を検証</p>
          </div>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            タイトルへ戻る
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="text-zinc-400">SLOT 1 ROM</span>
            <select
              value={props.p1Rom}
              onChange={(e) => props.onPickRom(1, e.target.value as RomId)}
              className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white"
            >
              {ROM_MODULES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}: {r.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="text-zinc-400">SLOT 2 ROM</span>
            <select
              value={props.p2Rom}
              onChange={(e) => props.onPickRom(2, e.target.value as RomId)}
              className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white"
            >
              {ROM_MODULES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}: {r.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs">
            <span className="text-zinc-400">ステージ</span>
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
        </div>

        {/* Fusion Preview */}
        <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
          <div className="font-bold text-emerald-400">合成ルールプレビュー</div>
          <div className="mt-1 space-y-0.5 text-zinc-300">
            {fused.summaryLines.map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
            {fused.specialNotes.map((n, idx) => (
              <div key={idx} className="text-amber-300">
                ★ {n}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={props.onStartLabPlay}
            className="rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            テストプレイ開始 / 更新
          </button>
          <button
            type="button"
            onClick={props.onToggleLabCpu}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs hover:bg-zinc-700"
          >
            CPU配置: {props.labHasCpu ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={props.onToggleLabHitboxes}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs hover:bg-zinc-700"
          >
            当たり判定: {props.labShowHitboxes ? '表示' : '非表示'}
          </button>
          <button
            type="button"
            onClick={props.onResetLab}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs hover:bg-zinc-700"
          >
            リセット
          </button>
        </div>

        {snap && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-zinc-800 pt-2.5 font-mono-num text-[11px] text-zinc-400">
            <span>OBJECTS: {objCount}</span>
            <span>BULLETS: {snap.bullets.length}</span>
            <span>BOMBS: {snap.bombs.length}</span>
            <span>BLOCKS: {snap.blocks.length}</span>
            <span>PORTALS: {snap.portals.length}</span>
            <span>CLONES: {snap.clones.length}</span>
          </div>
        )}
      </div>
    );
  }

  // 5. CPU SETUP / LOCAL SETUP
  if (props.screen === 'CPU_SETUP' || props.screen === 'LOCAL_SETUP') {
    const isCpu = props.screen === 'CPU_SETUP';
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-bold">
              {isCpu ? 'CPU BATTLE' : 'LOCAL BATTLE (2P)'}
            </h2>
            <p className="text-xs text-zinc-400">
              {isCpu
                ? 'ROMルールを理解するCPUと対戦します'
                : '1台のキーボードで2人同時対戦します'}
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

        <div className="mt-4 space-y-4">
          {isCpu && (
            <div>
              <div className="mb-1.5 text-xs text-zinc-400">CPU 難易度</div>
              <div className="grid grid-cols-3 gap-2">
                {(['EASY', 'NORMAL', 'HARD'] as CpuDifficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => props.onSelectCpuDiff(d)}
                    className={`rounded-md border py-2 text-xs font-bold ${
                      props.cpuDifficulty === d
                        ? 'border-emerald-500 bg-emerald-950/50 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-950/60 text-zinc-300'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1.5 text-xs text-zinc-400">ステージ選択</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {MAPS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => props.onSelectMap(m.id)}
                  className={`rounded-lg border p-2.5 text-left ${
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
            ROM選択へ進む
          </button>
        </div>
      </div>
    );
  }

  // 6. LOCAL / CPU ROM SELECT & ROM CHANGE HELPER
  if (props.screen === 'ROM_SELECT' || props.screen === 'ROM_CHANGE') {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h2 className="font-display text-lg font-bold">
            {props.screen === 'ROM_SELECT' ? 'ROM カセット選択' : '敗者ROM交換 (10秒)'}
          </h2>
          <button
            type="button"
            onClick={props.onBackToTitle}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            中止して戻る
          </button>
        </div>
        <RomPickerHelper
          title="効果を確認してROMを決定 (ゲーム機本体のAボタンでも決定できます)"
          disabled={false}
          selectedRom={props.p1Rom}
          onSelect={(id) => props.onPickRom(1, id)}
          onConfirm={props.onLockRom}
        />
      </div>
    );
  }

  // 7. ACTIVE BATTLE HUD / CONTROLS GUIDE OR TITLE COMPANION
  if (props.screen === 'BATTLE' || props.screen === 'COUNTDOWN' || props.screen === 'FUSION' || props.screen === 'ROUND_RESULT' || props.screen === 'MATCH_RESULT') {
    const snap = props.snapshot;
    const fused = snap ? snap.rules : fuseRoms(props.p1Rom, props.p2Rom);

    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="font-display text-base font-bold">
              {ROM_MAP[fused.slot1]?.name} × {ROM_MAP[fused.slot2]?.name}
            </h2>
            <p className="text-xs text-zinc-400">
              {MAPS.find((m) => m.id === (snap?.mapId ?? props.selectedMap))?.name} · 3ラウンド先取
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

        <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5 text-xs space-y-1.5">
          <div className="font-bold text-emerald-400">現在の合成ルール</div>
          {fused.summaryLines.map((l, i) => (
            <div key={i} className="text-zinc-200">{l}</div>
          ))}
          {fused.specialNotes.map((n, i) => (
            <div key={i} className="text-amber-300">★ {n}</div>
          ))}
        </div>

        <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3.5 text-xs space-y-1 text-zinc-300">
          <div className="font-bold text-white">操作ガイド</div>
          <div>移動: WASD / 矢印キー (上: ジャンプ)</div>
          <div>Aボタン ({formatKeyCode(props.settings.keyBindings.a)}): 選択中のROMアクション</div>
          <div>Bボタン ({formatKeyCode(props.settings.keyBindings.b)}): 体当たり攻撃 / 回避</div>
          <div>SELECT ({formatKeyCode(props.settings.keyBindings.select)}): ROMアクション切替</div>
        </div>
      </div>
    );
  }

  // Default: Title Screen Companion Guide & Quick Launch
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/95 p-5 text-zinc-100 space-y-4">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div>
          <h2 className="font-display text-lg font-bold">ROM MIX 対戦ガイド</h2>
          <p className="text-xs text-zinc-400">
            2本のROMを合成し、ルールの抜け穴を突いて勝利せよ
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
          { label: 'LINK BATTLE', sub: 'オンライン対戦', target: 'LINK_MENU' as const },
          { label: 'CPU BATTLE', sub: 'AIと3本勝負', target: 'CPU_SETUP' as const },
          { label: 'LOCAL BATTLE', sub: '1台で2人対戦', target: 'LOCAL_SETUP' as const },
          { label: 'ROM LAB', sub: '自由合成テスト', target: 'ROM_LAB_SETUP' as const },
          { label: 'ROM LIBRARY', sub: '全20ROM図鑑', target: 'ROM_LIBRARY' as const },
          { label: 'SETTINGS', sub: '音量・配色・キー', target: 'SETTINGS' as const },
        ].map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={() => props.onNavigateMode(btn.target)}
            className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-left transition-colors hover:border-emerald-500/70 hover:bg-zinc-800/70"
          >
            <div className="font-display text-xs font-bold text-white">{btn.label}</div>
            <div className="mt-0.5 text-[11px] text-zinc-400">{btn.sub}</div>
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-950/50 p-3.5 text-xs text-zinc-300 space-y-1.5">
        <div className="font-bold text-emerald-400">基本ルール</div>
        <div>・対戦前に両者が1本ずつROMを秘密裏に選択し、同時公開でルールを合成します。</div>
        <div>・合成されたルールは両プレイヤーに平等に適用されます。</div>
        <div>・ラウンド敗者のみ次のラウンド前に自分のROMを交換可能です（10秒）。</div>
      </div>
    </div>
  );
};

const RomPickerHelper: React.FC<{
  title: string;
  disabled: boolean;
  selectedRom: RomId;
  onSelect: (id: RomId) => void;
  onConfirm: () => void;
}> = ({ title, disabled, selectedRom, onSelect, onConfirm }) => {
  const rom = ROM_MAP[selectedRom];
  return (
    <div className="mt-3 space-y-3">
      <div className="text-xs font-medium text-zinc-300">{title}</div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5 max-h-[210px] overflow-y-auto pr-1">
        {ROM_MODULES.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(r.id)}
            className={`flex flex-col items-center rounded border p-1.5 text-center transition-colors ${
              selectedRom === r.id
                ? 'border-emerald-500 bg-emerald-950/50'
                : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
            } disabled:opacity-50`}
          >
            <RomPixelIcon bitmap={r.iconBitmap} size={22} />
            <span className="mt-1 font-display text-[10px] font-bold">{r.shortName}</span>
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs">
        <div className="font-display font-bold text-emerald-400">
          #{rom.code} {rom.name} ({rom.category})
        </div>
        <p className="mt-1 text-zinc-300">{rom.description}</p>
        <div className="mt-1 text-zinc-400">操作: {rom.controls}</div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={onConfirm}
        className="w-full rounded-md bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
      >
        {disabled ? '確定済み (相手を待機中...)' : `${rom.name} で決定`}
      </button>
    </div>
  );
};
