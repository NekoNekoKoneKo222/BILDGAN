import React, { useState } from 'react';
import {
  Bug,
  Cpu,
  Dumbbell,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  Terminal,
  Trophy,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { SaveData, ScreenId } from '../types/game';

interface TitleScreenProps {
  save: SaveData;
  hasSave: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onNavigate: (screen: ScreenId) => void;
  onStartTraining: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  hasSave,
  onNewGame,
  onContinue,
  onNavigate,
  onStartTraining,
}) => {
  const [confirmNew, setConfirmNew] = useState(false);

  const handleNav = (fn: () => void) => {
    soundEngine.unlock();
    soundEngine.playSfx('menu');
    fn();
  };

  return (
    <div className="relative h-full w-full bg-[#07070b] text-[#f4f4f8] flex flex-col justify-between overflow-y-auto modal-scroll p-6 md:p-10">
      <div className="scanlines fixed inset-0 z-10 pointer-events-none" />

      {/* Top System Error Header */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3 font-code text-xs text-slate-400">
          <span className="text-purple-400 font-semibold">BUG PLAYER</span>
          <span aria-hidden="true">/</span>
          <span>v1.0 FIRST GLITCH</span>
          <span aria-hidden="true">/</span>
          <span>LOCAL SAVE ACTIVE</span>
        </div>
        <div className="flex items-center gap-4 font-code text-xs text-slate-400">
          <span>DEATHS: {save.deaths}</span>
          <span aria-hidden="true">·</span>
          <span className="text-blue-400">ERROR BYTE: {save.errorBytes}</span>
          <span aria-hidden="true">·</span>
          <span className="text-purple-400">BUGS: {save.discoveredBugs.length}/8</span>
          <span aria-hidden="true">·</span>
          <span className="text-green-400">ENDINGS: {save.achievedEndings.length}/3</span>
        </div>
      </div>

      {/* Main Hero & Menu Grid */}
      <div className="relative z-20 my-auto py-8 max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Broken System Title Block */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <p className="font-code text-xs tracking-wider text-purple-400">
              FATAL_DIFFICULTY_DETECTED · EXPLOIT_AUTHORIZED
            </p>
            <h1 className="font-pixel text-5xl sm:text-6xl font-bold tracking-tight text-white glitch-title leading-none">
              BUG PLAYER
            </h1>
            <p className="font-code text-lg sm:text-xl text-green-400 font-semibold">
              v1.0 ― FIRST GLITCH
            </p>
          </div>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
            初期HP1、即死トラップだらけの理不尽な鬼畜アクションを、MOD導入・バグ悪用・チート改変で内側から破壊せよ。
          </p>

          {/* Terminal Boot Log */}
          <div className="bg-[#0d0e16] border border-white/15 p-4 font-code text-xs space-y-1.5 text-slate-300">
            <div className="text-purple-400">ERR_STAGE_COLLISION: 正常な攻略は推奨されません</div>
            <div className="text-blue-400">MOD_LOADER: {save.unlockedMods.length} モジュール待機中</div>
            <div className="text-green-400">CHEAT_SHELL: コマンド権限スタンバイ</div>
            <div className="text-slate-400">PLAYER: BEGINNER (HP 1 / ATK 1 / CONTINUE ∞)</div>
          </div>
        </div>

        {/* Right: 9 Required Title Menu Buttons */}
        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={() =>
              handleNav(() => {
                if (hasSave && save.deaths > 0) {
                  setConfirmNew(true);
                } else {
                  onNewGame();
                }
              })
            }
            className="flex items-center justify-between px-4 py-3.5 bg-white text-black font-semibold hover:bg-purple-200 transition-colors text-left cursor-pointer"
          >
            <span className="font-code text-sm tracking-wide">NEW GAME</span>
            <Play className="w-4 h-4 shrink-0" />
          </button>

          <button
            disabled={!hasSave}
            onClick={() => handleNav(onContinue)}
            className={`flex items-center justify-between px-4 py-3.5 border text-left transition-colors ${
              hasSave
                ? 'border-purple-400/60 bg-purple-950/30 text-white hover:bg-purple-900/40 cursor-pointer'
                : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
            }`}
          >
            <span className="font-code text-sm tracking-wide">CONTINUE</span>
            <RotateCcw className="w-4 h-4 shrink-0" />
          </button>

          <button
            onClick={() => handleNav(() => onNavigate('STAGE_SELECT'))}
            className="flex items-center justify-between px-4 py-3.5 border border-white/20 bg-[#0e1019] text-white hover:border-white/50 hover:bg-white/10 transition-colors text-left cursor-pointer"
          >
            <span className="font-code text-sm tracking-wide">STAGE SELECT</span>
            <ShieldAlert className="w-4 h-4 shrink-0 text-slate-300" />
          </button>

          <button
            onClick={() => handleNav(() => onNavigate('MOD_MANAGER'))}
            className="flex items-center justify-between px-4 py-3.5 border border-blue-400/40 bg-blue-950/20 text-blue-100 hover:bg-blue-900/35 transition-colors text-left cursor-pointer"
          >
            <span className="font-code text-sm tracking-wide">MOD MANAGER</span>
            <Cpu className="w-4 h-4 shrink-0 text-blue-400" />
          </button>

          <button
            onClick={() => handleNav(() => onNavigate('BUG_DATABASE'))}
            className="flex items-center justify-between px-4 py-3.5 border border-purple-400/40 bg-purple-950/20 text-purple-100 hover:bg-purple-900/35 transition-colors text-left cursor-pointer"
          >
            <span className="font-code text-sm tracking-wide">BUG DATABASE</span>
            <Bug className="w-4 h-4 shrink-0 text-purple-400" />
          </button>

          <button
            onClick={() => handleNav(() => onNavigate('CHEAT_CONSOLE'))}
            className="flex items-center justify-between px-4 py-3.5 border border-green-400/40 bg-green-950/20 text-green-100 hover:bg-green-900/35 transition-colors text-left cursor-pointer"
          >
            <span className="font-code text-sm tracking-wide">CHEAT CONSOLE</span>
            <Terminal className="w-4 h-4 shrink-0 text-green-400" />
          </button>

          <button
            onClick={() => handleNav(onStartTraining)}
            className="flex items-center justify-between px-4 py-3.5 border border-white/20 bg-[#0e1019] text-white hover:border-white/50 hover:bg-white/10 transition-colors text-left cursor-pointer"
          >
            <span className="font-code text-sm tracking-wide">TRAINING</span>
            <Dumbbell className="w-4 h-4 shrink-0 text-slate-300" />
          </button>

          <button
            onClick={() => handleNav(() => onNavigate('SETTINGS'))}
            className="flex items-center justify-between px-4 py-3.5 border border-white/20 bg-[#0e1019] text-white hover:border-white/50 hover:bg-white/10 transition-colors text-left cursor-pointer"
          >
            <span className="font-code text-sm tracking-wide">SETTINGS</span>
            <Settings className="w-4 h-4 shrink-0 text-slate-300" />
          </button>

          <button
            onClick={() => handleNav(() => onNavigate('CREDITS'))}
            className="sm:col-span-2 flex items-center justify-between px-4 py-3 border border-white/15 bg-[#0a0b12] text-slate-300 hover:text-white hover:border-white/40 transition-colors text-left cursor-pointer"
          >
            <span className="font-code text-sm tracking-wide">CREDITS</span>
            <Trophy className="w-4 h-4 shrink-0 text-slate-400" />
          </button>
        </div>
      </div>

      {/* Footer Controls Hint */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-slate-400 font-code">
        <span>PC: A/D 移動 · SPACE ジャンプ · J 攻撃 · K 特殊 · SHIFT ダッシュ · Q MOD · E BUG · C コンソール</span>
        <span>iPad / Touch対応</span>
      </div>

      {/* New Game Confirmation Modal */}
      {confirmNew && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0e1018] border border-purple-400/50 max-w-md w-full p-6 space-y-4">
            <h2 className="font-pixel text-xl text-white">新規データを開始しますか？</h2>
            <p className="text-sm text-slate-300">
              現在の進行状況を初期化してチュートリアルから開始します。継続する場合は「キャンセル」を選択してください。
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setConfirmNew(false)}
                className="px-4 py-2 border border-white/25 text-sm text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                キャンセル
              </button>
              <button
                onClick={() => {
                  setConfirmNew(false);
                  onNewGame();
                }}
                className="px-4 py-2 bg-purple-600 text-white text-sm font-semibold hover:bg-purple-500 cursor-pointer"
              >
                初期化して開始
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
