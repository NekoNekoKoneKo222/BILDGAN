import React, { useState } from 'react';
import { ArrowLeft, Check, Play, ShieldAlert, Swords } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { STAGES_META, WEAPON_INFO } from '../data/catalog';
import { BossWeaponId, SaveData, StageId } from '../types/game';

interface StageSelectProps {
  save: SaveData;
  onSelectStage: (stageId: StageId) => void;
  onSelectWeapon: (weapon: BossWeaponId) => void;
  onBack: () => void;
}

const BossPortraitSvg: React.FC<{ stageId: StageId; color: string }> = ({ stageId, color }) => {
  return (
    <svg viewBox="0 0 48 48" className="w-14 h-14 shrink-0 bg-black/50 border border-white/15 p-1">
      <rect x="8" y="8" width="32" height="32" fill="#0f172a" stroke={color} strokeWidth="2.5" />
      {stageId === 'BROKEN_FACTORY' && (
        <>
          <rect x="13" y="15" width="8" height="6" fill={color} />
          <rect x="27" y="15" width="8" height="6" fill={color} />
          <rect x="14" y="28" width="20" height="5" fill="#ffffff" />
        </>
      )}
      {stageId === 'LAG_SERVER' && (
        <>
          <rect x="14" y="16" width="6" height="6" fill={color} />
          <rect x="28" y="18" width="6" height="6" fill="#ffffff" />
          <rect x="12" y="30" width="24" height="3" fill={color} />
        </>
      )}
      {stageId === 'PATCH_FACILITY' && (
        <>
          <polygon points="24,12 36,24 24,36 12,24" fill="none" stroke={color} strokeWidth="2.5" />
          <rect x="21" y="21" width="6" height="6" fill="#ffffff" />
        </>
      )}
      {stageId === 'ANTICHEAT_CORE' && (
        <>
          <circle cx="24" cy="24" r="10" fill="none" stroke="#f87171" strokeWidth="2.5" />
          <rect x="21" y="21" width="6" height="6" fill="#f87171" />
        </>
      )}
      {(stageId === 'TUTORIAL' || stageId === 'TRAINING') && (
        <>
          <rect x="16" y="16" width="16" height="16" fill="none" stroke={color} strokeWidth="2" />
          <rect x="22" y="22" width="4" height="4" fill="#ffffff" />
        </>
      )}
    </svg>
  );
};

export const StageSelect: React.FC<StageSelectProps> = ({
  save,
  onSelectStage,
  onSelectWeapon,
  onBack,
}) => {
  const [focusedStage, setFocusedStage] = useState<StageId>('BROKEN_FACTORY');
  const activeMeta = STAGES_META.find((s) => s.id === focusedStage) ?? STAGES_META[0];

  const canEnterAnticheat =
    save.cheatDetection >= 80 ||
    save.clearedStages.includes('ANTICHEAT_CORE') ||
    save.clearedStages.length >= 3;

  return (
    <div className="h-full w-full bg-[#07070b] text-[#f4f4f8] flex flex-col overflow-y-auto modal-scroll p-5 md:p-8">
      {/* Top Bar */}
      <div className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4 mb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              onBack();
            }}
            className="flex items-center gap-2 px-3 py-2 border border-white/20 text-sm hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>タイトルへ</span>
          </button>
          <h1 className="font-pixel text-2xl text-white">STAGE SELECT</h1>
        </div>
        <div className="flex items-center gap-4 font-code text-xs text-slate-300">
          <span className="text-blue-400">BYTE: {save.errorBytes}</span>
          <span aria-hidden="true">·</span>
          <span>CLEARED: {save.clearedStages.length}</span>
          <span aria-hidden="true">·</span>
          <span className={save.cheatDetection >= 80 ? 'text-red-400' : 'text-green-400'}>
            DETECTION: {Math.round(save.cheatDetection)}%
          </span>
        </div>
      </div>

      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
        {/* Left: Mega Man style Stage Matrix */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
          {STAGES_META.map((stage) => {
            const isCleared = save.clearedStages.includes(stage.id);
            const isSelected = focusedStage === stage.id;
            const locked = stage.id === 'ANTICHEAT_CORE' && !canEnterAnticheat;

            return (
              <button
                key={stage.id}
                disabled={locked}
                onClick={() => {
                  soundEngine.playSfx('menu');
                  setFocusedStage(stage.id);
                }}
                className={`p-4 border text-left transition-colors flex items-center gap-4 ${
                  locked
                    ? 'border-red-900/40 bg-red-950/10 opacity-55 cursor-not-allowed'
                    : isSelected
                    ? 'border-white bg-[#141624] cursor-pointer'
                    : 'border-white/15 bg-[#0c0d14] hover:border-white/40 cursor-pointer'
                }`}
              >
                <BossPortraitSvg stageId={stage.id} color={stage.accentColor} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 font-code text-xs text-slate-400">
                    <span>{stage.code}</span>
                    {isCleared && (
                      <span className="flex items-center gap-1 text-green-400">
                        <Check className="w-3.5 h-3.5" /> CLEAR
                      </span>
                    )}
                  </div>
                  <div className="font-pixel text-base text-white truncate mt-0.5">
                    {stage.name}
                  </div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    BOSS: {locked ? '検知率80%以上で開放' : stage.bossName}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Weapon Equip Bar */}
          <div className="sm:col-span-2 border border-white/15 bg-[#0c0d14] p-4 mt-2 space-y-3">
            <div className="flex items-center gap-2 text-xs font-code text-slate-300">
              <Swords className="w-4 h-4 text-blue-400" />
              <span>特殊武器装備 (Kキー発動)</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['BUSTER', 'HITBOX_EDITOR', 'TIME_CONTROLLER', 'PATCH_BLOCKER'] as BossWeaponId[]).map(
                (wId) => {
                  const unlocked = save.unlockedWeapons.includes(wId);
                  const equipped = save.equippedWeapon === wId;
                  const info = WEAPON_INFO[wId];
                  return (
                    <button
                      key={wId}
                      disabled={!unlocked}
                      onClick={() => {
                        soundEngine.playSfx('menu');
                        onSelectWeapon(wId);
                      }}
                      className={`px-3 py-2 border text-xs font-code text-left transition-colors ${
                        !unlocked
                          ? 'border-white/10 text-slate-600 cursor-not-allowed'
                          : equipped
                          ? 'border-blue-400 bg-blue-950/40 text-white cursor-pointer'
                          : 'border-white/20 text-slate-300 hover:bg-white/10 cursor-pointer'
                      }`}
                    >
                      <div className="truncate">{unlocked ? info.name : 'LOCKED'}</div>
                    </button>
                  );
                }
              )}
            </div>
            <p className="text-xs text-slate-400">
              {WEAPON_INFO[save.equippedWeapon].desc}
            </p>
          </div>
        </div>

        {/* Right: Stage Briefing & Multiple Routes */}
        <div className="lg:col-span-5 border border-white/20 bg-[#0d0f18] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-code text-xs text-slate-400">
                  {activeMeta.code} · {activeMeta.difficulty}
                </div>
                <h2 className="font-pixel text-2xl text-white mt-1">{activeMeta.name}</h2>
                <p className="text-sm text-slate-300 mt-1">{activeMeta.subtitle}</p>
              </div>
              <BossPortraitSvg stageId={activeMeta.id} color={activeMeta.accentColor} />
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{activeMeta.description}</p>

            <div className="border-t border-white/10 pt-3 space-y-2 text-xs">
              <div className="font-code text-slate-400">確認済み攻略ルート例</div>
              <div className="space-y-1.5 text-slate-300">
                <div>
                  <span className="text-white font-semibold">通常: </span>
                  {activeMeta.routes.normal}
                </div>
                <div>
                  <span className="text-blue-400 font-semibold">MOD: </span>
                  {activeMeta.routes.mod}
                </div>
                <div>
                  <span className="text-purple-400 font-semibold">BUG: </span>
                  {activeMeta.routes.bug}
                </div>
                <div>
                  <span className="text-green-400 font-semibold">CHEAT: </span>
                  {activeMeta.routes.cheat}
                </div>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3 flex items-center justify-between text-xs font-code">
              <span className="text-slate-400">撃破報酬</span>
              <span className="text-blue-300">{activeMeta.rewardName}</span>
            </div>
          </div>

          <button
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playSfx('cheat');
              onSelectStage(activeMeta.id);
            }}
            className="w-full py-3.5 px-5 bg-white text-black font-semibold hover:bg-purple-200 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>
              {save.clearedStages.includes(activeMeta.id) ? 'ステージ再挑戦 / ボス再戦' : '出撃する'}
            </span>
          </button>

          {activeMeta.id === 'ANTICHEAT_CORE' && !canEnterAnticheat && (
            <div className="flex items-center gap-2 text-xs text-red-400 font-code">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>解放条件: 検知率80%以上 または メイン3ステージクリア</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
