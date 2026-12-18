import React from 'react';
import { ArrowLeft, Check, Cpu, Lock, Plus, ShoppingCart } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { MOD_CATALOG } from '../data/catalog';
import { ModId, SaveData } from '../types/game';

interface ModManagerProps {
  save: SaveData;
  onToggleEquip: (modId: ModId) => void;
  onBuyMod: (modId: ModId, price: number) => void;
  onUpgradeCapacity: (cost: number) => void;
  onBack: () => void;
}

export const ModManager: React.FC<ModManagerProps> = ({
  save,
  onToggleEquip,
  onBuyMod,
  onUpgradeCapacity,
  onBack,
}) => {
  const usedCapacity = save.equippedMods.reduce((sum, id) => {
    const def = MOD_CATALOG.find((m) => m.id === id);
    return sum + (def?.costCapacity ?? 0);
  }, 0);

  const capacityUpgradeCost = 80 + (save.modCapacity - 2) * 55;
  const discountRate = save.deaths >= 5 ? 0.8 : 1.0;

  return (
    <div className="h-full w-full bg-[#07070b] text-[#f4f4f8] flex flex-col overflow-y-auto modal-scroll p-5 md:p-8">
      <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 border-b border-blue-500/30 pb-4 mb-6">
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
            <h1 className="font-pixel text-2xl text-blue-400">MOD MANAGER</h1>
            <p className="text-xs text-slate-400">
              安全な改造能力。アンチチート検知率を上昇させません。
            </p>
          </div>
        </div>

        <div className="flex items-center gap-5 font-code text-sm">
          <span className="text-blue-300">
            CAPACITY: {usedCapacity} / {save.modCapacity}
          </span>
          <span className="text-white">ERROR BYTE: {save.errorBytes}</span>
        </div>
      </div>

      <div className="max-w-5xl w-full mx-auto space-y-6">
        {/* Capacity Bar & Expansion */}
        <div className="border border-blue-500/30 bg-[#0b101d] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 flex-1 min-w-[220px]">
            <div className="flex items-center justify-between text-xs font-code text-blue-300">
              <span>装備枠スロット使用状況</span>
              <span>
                {usedCapacity} / {save.modCapacity} CAP
              </span>
            </div>
            <div className="h-3 bg-slate-900 border border-blue-500/30 flex gap-1 p-0.5">
              {Array.from({ length: save.modCapacity }).map((_, idx) => (
                <div
                  key={idx}
                  className={`flex-1 ${idx < usedCapacity ? 'bg-blue-400' : 'bg-slate-800'}`}
                />
              ))}
            </div>
          </div>

          <button
            disabled={save.modCapacity >= 10 || save.errorBytes < capacityUpgradeCost}
            onClick={() => {
              soundEngine.playSfx('mod');
              onUpgradeCapacity(capacityUpgradeCost);
            }}
            className={`px-4 py-2.5 border font-code text-xs flex items-center gap-2 ${
              save.modCapacity >= 10
                ? 'border-white/10 text-slate-500 cursor-not-allowed'
                : save.errorBytes >= capacityUpgradeCost
                ? 'border-blue-400 bg-blue-950/40 text-blue-200 hover:bg-blue-900/50 cursor-pointer'
                : 'border-white/15 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>
              {save.modCapacity >= 10
                ? '容量上限到達'
                : `装備枠 +1 拡張 (${capacityUpgradeCost} BYTE)`}
            </span>
          </button>
        </div>

        {/* MOD Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {MOD_CATALOG.map((mod) => {
            const unlocked = save.unlockedMods.includes(mod.id);
            const equipped = save.equippedMods.includes(mod.id);
            const price = Math.round(mod.priceBytes * discountRate);
            const canEquip = unlocked && (equipped || usedCapacity + mod.costCapacity <= save.modCapacity);
            const canBuy = !unlocked && save.errorBytes >= price;

            return (
              <div
                key={mod.id}
                className={`border p-4 flex flex-col justify-between gap-4 transition-colors ${
                  equipped
                    ? 'border-blue-400 bg-blue-950/25'
                    : unlocked
                    ? 'border-white/20 bg-[#0d1018]'
                    : 'border-white/10 bg-[#090a10]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Cpu className={`w-4 h-4 ${unlocked ? 'text-blue-400' : 'text-slate-500'}`} />
                      <h2 className="font-code text-base font-semibold text-white">{mod.name}</h2>
                    </div>
                    <span className="font-code text-xs text-blue-300">
                      COST {mod.costCapacity} · {mod.isActiveAbility ? 'Q発動' : 'パッシブ'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">{mod.description}</p>
                  <p className="text-xs text-slate-400">解放: {mod.unlockCondition}</p>
                </div>

                <div className="flex items-center justify-end">
                  {unlocked ? (
                    <button
                      disabled={!canEquip}
                      onClick={() => {
                        soundEngine.playSfx('mod');
                        onToggleEquip(mod.id);
                      }}
                      className={`px-4 py-2 font-code text-xs flex items-center gap-2 border ${
                        equipped
                          ? 'border-blue-300 bg-blue-500 text-black font-semibold hover:bg-blue-400 cursor-pointer'
                          : canEquip
                          ? 'border-blue-400/60 text-blue-200 hover:bg-blue-900/40 cursor-pointer'
                          : 'border-white/10 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> 装備中（解除）
                        </>
                      ) : canEquip ? (
                        '装備する'
                      ) : (
                        '容量不足'
                      )}
                    </button>
                  ) : (
                    <button
                      disabled={!canBuy}
                      onClick={() => {
                        soundEngine.playSfx('pickup');
                        onBuyMod(mod.id, price);
                      }}
                      className={`px-4 py-2 font-code text-xs flex items-center gap-2 border ${
                        canBuy
                          ? 'border-blue-400 bg-blue-950/40 text-blue-200 hover:bg-blue-900/50 cursor-pointer'
                          : 'border-white/10 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {canBuy ? <ShoppingCart className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>購入 ({price} BYTE)</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
