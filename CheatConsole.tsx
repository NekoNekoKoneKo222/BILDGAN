import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, CornerDownLeft, Lock, ShieldAlert, Terminal } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { CHEAT_COMMANDS } from '../data/catalog';
import { CheatState, SaveData } from '../types/game';

interface CheatConsoleProps {
  save: SaveData;
  cheats: CheatState;
  onExecute: (cmd: string) => { ok: boolean; output: string };
  onUnlockCheat: (cmd: string, cost: number) => void;
  onBack: () => void;
  isOverlay?: boolean;
}

export const CheatConsole: React.FC<CheatConsoleProps> = ({
  save,
  cheats,
  onExecute,
  onUnlockCheat,
  onBack,
  isOverlay = false,
}) => {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIndex, setHistIndex] = useState<number>(-1);
  const [logs, setLogs] = useState<Array<{ type: 'cmd' | 'ok' | 'err'; text: string }>>([
    { type: 'ok', text: 'BUG PLAYER CHEAT SHELL v1.0 ― "help" で使用可能コマンド一覧を表示' },
  ]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const suggestions = useMemo(() => {
    const q = input.trim().toLowerCase();
    if (!q) return [];
    return CHEAT_COMMANDS.filter((c) => c.command.startsWith(q.split(' ')[0])).slice(0, 5);
  }, [input]);

  const detectionColor =
    save.cheatDetection >= 80
      ? 'text-red-400'
      : save.cheatDetection >= 50
      ? 'text-amber-300'
      : 'text-green-400';

  const runCommand = (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    if (cmd.toLowerCase() === 'clear') {
      setLogs([]);
      setInput('');
      return;
    }

    const res = onExecute(cmd);
    setLogs((prev) => [
      ...prev.slice(-40),
      { type: 'cmd', text: `> ${cmd}` },
      { type: res.ok ? 'ok' : 'err', text: res.output },
    ]);
    setHistory((prev) => [cmd, ...prev.slice(0, 24)]);
    setHistIndex(-1);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runCommand(input);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length > 0) {
        const nextIdx = Math.min(history.length - 1, histIndex + 1);
        setHistIndex(nextIdx);
        setInput(history[nextIdx]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIndex > 0) {
        const nextIdx = histIndex - 1;
        setHistIndex(nextIdx);
        setInput(history[nextIdx]);
      } else {
        setHistIndex(-1);
        setInput('');
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setInput(`${suggestions[0].command} `);
      }
    }
  };

  return (
    <div
      className={`${
        isOverlay ? 'bg-black/92 border border-green-500/40 max-w-4xl w-full max-h-[88vh]' : 'h-full w-full bg-[#030504]'
      } text-green-300 flex flex-col overflow-y-auto modal-scroll p-5 md:p-7 font-code`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-green-500/30 pb-3 mb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              onBack();
            }}
            className="flex items-center gap-2 px-3 py-1.5 border border-green-500/40 text-xs text-green-200 hover:bg-green-950/50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isOverlay ? 'ゲームに戻る' : '戻る'}</span>
          </button>
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-green-400" />
            <h1 className="text-lg font-semibold text-green-400">CHEAT CONSOLE</h1>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <span>GOD: {cheats.god ? 'ON' : 'OFF'}</span>
          <span>ATK: {cheats.damage}</span>
          <span>SPD: x{cheats.speedMultiplier}</span>
          <span>NOCLIP: {cheats.noclip ? 'ON' : 'OFF'}</span>
          <span className={`font-semibold ${detectionColor}`}>
            DETECTION: {Math.round(save.cheatDetection)}%
          </span>
        </div>
      </div>

      {/* Warning Notice */}
      {save.cheatDetection >= 50 && (
        <div className="mb-4 px-3 py-2 border border-red-500/50 bg-red-950/30 text-red-300 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>
            アンチチート検知上昇中：100%でSYSTEM LOCKDOWN（監視ドローン出撃・一時封印）が発生します。ステージ内の「CLR」端末で低下可能。
          </span>
        </div>
      )}

      {/* Terminal Output Log */}
      <div
        onClick={() => inputRef.current?.focus()}
        className="bg-black border border-green-500/35 p-4 h-48 overflow-y-auto modal-scroll text-xs space-y-1.5 mb-3"
      >
        {logs.map((entry, i) => (
          <div
            key={i}
            className={
              entry.type === 'cmd'
                ? 'text-white'
                : entry.type === 'err'
                ? 'text-red-400'
                : 'text-green-400'
            }
          >
            {entry.text}
          </div>
        ))}
      </div>

      {/* Command Input Row */}
      <div className="flex items-center gap-2 mb-2">
        <div className="flex-1 flex items-center bg-black border border-green-400/60 px-3 py-2">
          <span className="text-green-500 mr-2 select-none">$</span>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="コマンド入力 (例: god on / damage 99 / noclip on)"
            className="w-full bg-transparent text-green-200 placeholder:text-green-800 text-sm focus:outline-none"
          />
        </div>
        <button
          onClick={() => runCommand(input)}
          className="px-4 py-2.5 bg-green-500 text-black font-semibold text-xs hover:bg-green-400 flex items-center gap-1.5 cursor-pointer"
        >
          <span>実行</span>
          <CornerDownLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Autocomplete Suggestions */}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4 text-xs">
          <span className="text-green-600">候補:</span>
          {suggestions.map((s) => (
            <button
              key={s.command}
              onClick={() => {
                setInput(`${s.command} `);
                inputRef.current?.focus();
              }}
              className="px-2 py-0.5 border border-green-500/40 text-green-300 hover:bg-green-950/60 cursor-pointer"
            >
              {s.syntax}
            </button>
          ))}
        </div>
      )}

      {/* Button-Selection Quick Commands (iPad / Mouse friendly) */}
      <div className="mt-2 space-y-3">
        <div className="flex items-center justify-between text-xs text-green-500">
          <span>クイック実行コマンド（タッチ・クリック操作対応）</span>
          <span>ERROR BYTE: {save.errorBytes}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {CHEAT_COMMANDS.map((def) => {
            const isUnlocked =
              def.tier === 'BASIC' ||
              save.unlockedCheats.includes(def.command) ||
              (def.tier === 'ADVANCED' && save.deaths >= 50) ||
              (def.tier === 'DEV' && save.deaths >= 100);
            const unlockPrice = def.tier === 'DEV' ? 220 : 120;

            return (
              <div
                key={def.command}
                className="border border-green-500/25 bg-[#050b07] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-green-300">{def.syntax}</span>
                  <span className="text-green-600">検知 +{def.detectionIncrease}%</span>
                </div>
                <p className="text-xs text-slate-300 font-sans">{def.description}</p>

                {isUnlocked ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {def.presets.map((preset) => (
                      <button
                        key={preset}
                        onClick={() => runCommand(preset)}
                        className="px-2.5 py-1 border border-green-400/50 bg-green-950/30 text-green-200 text-xs hover:bg-green-800/40 cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Lock className="w-3 h-3" /> {def.requiredDeathsOrUnlock}
                    </span>
                    <button
                      disabled={save.errorBytes < unlockPrice}
                      onClick={() => {
                        soundEngine.playSfx('cheat');
                        onUnlockCheat(def.command, unlockPrice);
                      }}
                      className={`px-2.5 py-1 border text-xs ${
                        save.errorBytes >= unlockPrice
                          ? 'border-green-400 text-green-300 hover:bg-green-900/40 cursor-pointer'
                          : 'border-white/10 text-slate-600 cursor-not-allowed'
                      }`}
                    >
                      解放 ({unlockPrice} BYTE)
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
