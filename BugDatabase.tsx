import React, { useState } from 'react';
import { ArrowLeft, Bug, Layers, Skull } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { BUG_CATALOG, COMBO_CATALOG, TRAP_CATALOG } from '../data/catalog';
import { getDeathMilestonesText } from '../storage/saveSystem';
import { SaveData } from '../types/game';

interface BugDatabaseProps {
  save: SaveData;
  onBack: () => void;
}

export const BugDatabase: React.FC<BugDatabaseProps> = ({ save, onBack }) => {
  const [tab, setTab] = useState<'BUGS' | 'COMBOS' | 'TRAPS'>('BUGS');
  const milestones = getDeathMilestonesText(save.deaths);

  return (
    <div className="h-full w-full bg-[#07070b] text-[#f4f4f8] flex flex-col overflow-y-auto modal-scroll p-5 md:p-8">
      <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 border-b border-purple-500/30 pb-4 mb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              onBack();
            }}
            className="flex items-center gap-2 px-3 py-2 border border-white/20 text-sm hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>戻る</span>
          </button>
          <div>
            <h1 className="font-pixel text-2xl text-purple-400">BUG DATABASE</h1>
            <p className="text-xs text-slate-400">
              発見したバグ・コンビネーション・トラップ情報を記録。
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 font-code text-xs text-purple-300">
          <span>BUGS: {save.discoveredBugs.length}/8</span>
          <span aria-hidden="true">·</span>
          <span>COMBOS: {save.discoveredCombos.length}/6</span>
          <span aria-hidden="true">·</span>
          <span>DEATHS: {save.deaths}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="max-w-5xl w-full mx-auto flex flex-wrap gap-2 mb-6">
        <button
          onClick={() => {
            soundEngine.playSfx('menu');
            setTab('BUGS');
          }}
          className={`px-4 py-2 font-code text-xs flex items-center gap-2 border cursor-pointer ${
            tab === 'BUGS'
              ? 'border-purple-400 bg-purple-950/40 text-white'
              : 'border-white/15 text-slate-400 hover:text-white'
          }`}
        >
          <Bug className="w-4 h-4" /> バグ一覧 ({save.discoveredBugs.length}/8)
        </button>

        <button
          onClick={() => {
            soundEngine.playSfx('menu');
            setTab('COMBOS');
          }}
          className={`px-4 py-2 font-code text-xs flex items-center gap-2 border cursor-pointer ${
            tab === 'COMBOS'
              ? 'border-purple-400 bg-purple-950/40 text-white'
              : 'border-white/15 text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" /> コンビネーション ({save.discoveredCombos.length}/6)
        </button>

        <button
          onClick={() => {
            soundEngine.playSfx('menu');
            setTab('TRAPS');
          }}
          className={`px-4 py-2 font-code text-xs flex items-center gap-2 border cursor-pointer ${
            tab === 'TRAPS'
              ? 'border-purple-400 bg-purple-950/40 text-white'
              : 'border-white/15 text-slate-400 hover:text-white'
          }`}
        >
          <Skull className="w-4 h-4" /> 罠記録 & 死亡マイルストーン
        </button>
      </div>

      <div className="max-w-5xl w-full mx-auto">
        {tab === 'BUGS' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {BUG_CATALOG.map((bug) => {
              const found = save.discoveredBugs.includes(bug.id);
              const showHint = save.deaths >= 10;
              return (
                <div
                  key={bug.id}
                  className={`border p-4 space-y-2 ${
                    found
                      ? 'border-purple-400/50 bg-purple-950/20'
                      : 'border-white/10 bg-[#0b0b12]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-code text-base font-semibold text-white">
                      {found ? bug.name : showHint ? `${bug.name} (未発見)` : '??? (未発見)'}
                    </h2>
                    <span className={`font-code text-xs ${found ? 'text-purple-300' : 'text-slate-500'}`}>
                      {found ? 'REGISTERED' : 'UNREGISTERED'}
                    </span>
                  </div>
                  {found ? (
                    <div className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
                      <div>
                        <span className="text-purple-300 font-semibold">発動条件: </span>
                        {bug.trigger}
                      </div>
                      <div>
                        <span className="text-white font-semibold">効果: </span>
                        {bug.effect}
                      </div>
                      <div>
                        <span className="text-red-300 font-semibold">危険性: </span>
                        {bug.hazard}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      {showHint
                        ? `ヒント: ${bug.trigger}`
                        : 'ステージ内で意図的に異常な操作を試すことで発見・登録されます（死亡10回でヒント開示）。'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'COMBOS' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {COMBO_CATALOG.map((combo) => {
              const found = save.discoveredCombos.includes(combo.id);
              return (
                <div
                  key={combo.id}
                  className={`border p-4 space-y-2 ${
                    found
                      ? 'border-purple-400/60 bg-purple-950/25'
                      : 'border-white/10 bg-[#0b0b12]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-code text-base font-semibold text-white">
                      {found ? combo.name : 'GLITCH COMBO ???'}
                    </h2>
                    <span className="font-code text-xs text-blue-300">
                      +{combo.rewardBytes} BYTE
                    </span>
                  </div>
                  {found ? (
                    <>
                      <div className="font-code text-xs text-purple-300">
                        {combo.parts.join(' + ')}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{combo.description}</p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400">
                      MOD・BUG・CHEATを組み合わせて発動すると「GLITCH DISCOVERED」として登録されます。
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'TRAPS' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {TRAP_CATALOG.map((trap) => {
                const seen = save.discoveredTraps.includes(trap.id);
                return (
                  <div
                    key={trap.id}
                    className={`border p-4 space-y-1.5 ${
                      seen ? 'border-red-400/40 bg-red-950/15' : 'border-white/10 bg-[#0b0b12]'
                    }`}
                  >
                    <div className="font-code text-xs text-slate-400">{trap.stageId}</div>
                    <div className="text-sm font-semibold text-white">
                      {seen ? trap.title : '未遭遇のトラップ'}
                    </div>
                    <p className="text-xs text-slate-300">
                      {seen ? trap.hint : '死亡して記録されると対策情報が表示されます。'}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="border border-white/15 bg-[#0c0d14] p-4 space-y-3">
              <h3 className="font-code text-sm text-white">死亡回数解放マイルストーン (現在: {save.deaths}回)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-code">
                {milestones.map((m) => (
                  <div
                    key={m.threshold}
                    className={`flex items-center justify-between px-3 py-2 border ${
                      m.unlocked
                        ? 'border-purple-400/40 bg-purple-950/20 text-purple-200'
                        : 'border-white/10 text-slate-500'
                    }`}
                  >
                    <span>
                      {m.threshold} DEATHS · {m.label}
                    </span>
                    <span>{m.unlocked ? 'UNLOCKED' : 'LOCKED'}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
