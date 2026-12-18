import { useCallback, useEffect, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { BugDatabase } from './components/BugDatabase';
import { CheatConsole } from './components/CheatConsole';
import { GameView } from './components/GameView';
import { ModManager } from './components/ModManager';
import { CreditsScreen, SettingsScreen } from './components/SettingsCreditsEnding';
import { StageSelect } from './components/StageSelect';
import { TitleScreen } from './components/TitleScreen';
import { MOD_CATALOG } from './data/catalog';
import {
  clearSaveData,
  hasExistingSave,
  loadSaveData,
  persistSaveData,
} from './storage/saveSystem';
import {
  BossWeaponId,
  CheatState,
  GameSettings,
  ModId,
  SaveData,
  ScreenId,
  StageId,
} from './types/game';

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [hasSave, setHasSave] = useState<boolean>(() => hasExistingSave());
  const [screen, setScreen] = useState<ScreenId>('TITLE');
  const [activeStage, setActiveStage] = useState<StageId>('TUTORIAL');

  const [cheats, setCheats] = useState<CheatState>({
    god: false,
    damage: 1,
    speedMultiplier: 1,
    noclip: false,
    timescale: 1,
    gravityInverted: false,
    devMode: false,
  });

  // Sync audio volumes and persist save
  useEffect(() => {
    soundEngine.setVolumes(save.settings.bgmVolume, save.settings.sfxVolume);
    persistSaveData(save);
    setHasSave(true);
  }, [save]);

  // Manage Menu BGM
  useEffect(() => {
    if (screen !== 'PLAYING') {
      soundEngine.startBgm('TITLE');
    }
  }, [screen]);

  const handleSaveUpdate = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => updater(prev));
  }, []);

  const handleNewGame = () => {
    const fresh = clearSaveData();
    setSave(fresh);
    setCheats({
      god: false,
      damage: 1,
      speedMultiplier: 1,
      noclip: false,
      timescale: 1,
      gravityInverted: false,
      devMode: false,
    });
    setActiveStage('TUTORIAL');
    setScreen('PLAYING');
  };

  const handleContinue = () => {
    setScreen('STAGE_SELECT');
  };

  const handleToggleEquipMod = (modId: ModId) => {
    handleSaveUpdate((prev) => {
      if (prev.equippedMods.includes(modId)) {
        return {
          ...prev,
          equippedMods: prev.equippedMods.filter((id) => id !== modId),
        };
      }
      const modDef = MOD_CATALOG.find((m) => m.id === modId);
      if (!modDef) return prev;
      const used = prev.equippedMods.reduce((sum, id) => {
        const d = MOD_CATALOG.find((m) => m.id === id);
        return sum + (d?.costCapacity ?? 0);
      }, 0);
      if (used + modDef.costCapacity > prev.modCapacity) return prev;
      return {
        ...prev,
        equippedMods: [...prev.equippedMods, modId],
      };
    });
  };

  const handleBuyMod = (modId: ModId, price: number) => {
    handleSaveUpdate((prev) => {
      if (prev.unlockedMods.includes(modId) || prev.errorBytes < price) return prev;
      return {
        ...prev,
        errorBytes: prev.errorBytes - price,
        unlockedMods: [...prev.unlockedMods, modId],
      };
    });
  };

  const handleUpgradeCapacity = (cost: number) => {
    handleSaveUpdate((prev) => {
      if (prev.modCapacity >= 10 || prev.errorBytes < cost) return prev;
      return {
        ...prev,
        errorBytes: prev.errorBytes - cost,
        modCapacity: prev.modCapacity + 1,
      };
    });
  };

  const handleUnlockCheat = (cmd: string, cost: number) => {
    handleSaveUpdate((prev) => {
      if (prev.unlockedCheats.includes(cmd) || prev.errorBytes < cost) return prev;
      return {
        ...prev,
        errorBytes: prev.errorBytes - cost,
        unlockedCheats: [...prev.unlockedCheats, cmd],
      };
    });
  };

  const handleSelectWeapon = (weapon: BossWeaponId) => {
    handleSaveUpdate((prev) => ({
      ...prev,
      equippedWeapon: weapon,
    }));
  };

  const handleUpdateSettings = (next: GameSettings) => {
    handleSaveUpdate((prev) => ({
      ...prev,
      settings: next,
    }));
  };

  const handleResetSave = () => {
    const fresh = clearSaveData();
    setSave(fresh);
    setHasSave(false);
  };

  // Global Cheat execution when outside active game screen
  const handleTitleCheatExec = (rawInput: string): { ok: boolean; output: string } => {
    const parts = rawInput.trim().split(/\s+/);
    const cmd = parts[0]?.toLowerCase();
    const arg1 = parts[1]?.toLowerCase();
    if (!cmd) return { ok: false, output: '' };
    if (cmd === 'help') {
      return {
        ok: true,
        output:
          'COMMANDS: god on|off, damage <1-999>, speed <0.5-5>, noclip on|off, timescale <0.25-2>, gravity normal|invert, devmode on|off',
      };
    }

    const bump = (amt: number) => {
      handleSaveUpdate((prev) => ({
        ...prev,
        usedAnyCheat: true,
        cheatDetection: Math.min(100, prev.cheatDetection + amt),
      }));
      soundEngine.playSfx('cheat');
    };

    if (cmd === 'god' && (arg1 === 'on' || arg1 === 'off')) {
      setCheats((c) => ({ ...c, god: arg1 === 'on' }));
      bump(arg1 === 'on' ? 18 : 2);
      return { ok: true, output: `OK: god = ${arg1}` };
    }
    if (cmd === 'damage') {
      const val = Number(arg1);
      if (!Number.isFinite(val) || val < 1 || val > 999) {
        return { ok: false, output: '範囲エラー: damage <1〜999>' };
      }
      setCheats((c) => ({ ...c, damage: Math.round(val) }));
      bump(12);
      return { ok: true, output: `OK: damage = ${Math.round(val)}` };
    }
    if (cmd === 'speed') {
      const val = Number(arg1);
      if (!Number.isFinite(val) || val < 0.5 || val > 5) {
        return { ok: false, output: '範囲エラー: speed <0.5〜5>' };
      }
      setCheats((c) => ({ ...c, speedMultiplier: val }));
      bump(10);
      return { ok: true, output: `OK: speedMultiplier = ${val}` };
    }
    if (cmd === 'noclip' && (arg1 === 'on' || arg1 === 'off')) {
      setCheats((c) => ({ ...c, noclip: arg1 === 'on' }));
      bump(arg1 === 'on' ? 22 : 2);
      return { ok: true, output: `OK: noclip = ${arg1}` };
    }
    if (cmd === 'timescale') {
      const val = Number(arg1);
      if (!Number.isFinite(val) || val < 0.25 || val > 2) {
        return { ok: false, output: '範囲エラー: timescale <0.25〜2>' };
      }
      setCheats((c) => ({ ...c, timescale: val }));
      bump(10);
      return { ok: true, output: `OK: timescale = ${val}` };
    }
    if (cmd === 'gravity' && (arg1 === 'normal' || arg1 === 'invert')) {
      setCheats((c) => ({ ...c, gravityInverted: arg1 === 'invert' }));
      bump(14);
      return { ok: true, output: `OK: gravity = ${arg1}` };
    }
    if (cmd === 'devmode' && (arg1 === 'on' || arg1 === 'off')) {
      setCheats((c) => ({ ...c, devMode: arg1 === 'on' }));
      bump(25);
      return { ok: true, output: `OK: devmode = ${arg1}` };
    }
    if (cmd === 'teleport' || cmd === 'purge') {
      return { ok: false, output: 'このコマンドはステージプレイ中に使用してください' };
    }
    return { ok: false, output: `不明なコマンド: "${cmd}" (help で一覧表示)` };
  };

  return (
    <main className="h-full w-full overflow-hidden bg-[#07070b]">
      {screen === 'TITLE' && (
        <TitleScreen
          save={save}
          hasSave={hasSave}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
          onNavigate={setScreen}
          onStartTraining={() => {
            setActiveStage('TRAINING');
            setScreen('PLAYING');
          }}
        />
      )}

      {screen === 'STAGE_SELECT' && (
        <StageSelect
          save={save}
          onSelectStage={(stageId) => {
            setActiveStage(stageId);
            setScreen('PLAYING');
          }}
          onSelectWeapon={handleSelectWeapon}
          onBack={() => setScreen('TITLE')}
        />
      )}

      {screen === 'MOD_MANAGER' && (
        <ModManager
          save={save}
          onToggleEquip={handleToggleEquipMod}
          onBuyMod={handleBuyMod}
          onUpgradeCapacity={handleUpgradeCapacity}
          onBack={() => setScreen('TITLE')}
        />
      )}

      {screen === 'BUG_DATABASE' && (
        <BugDatabase save={save} onBack={() => setScreen('TITLE')} />
      )}

      {screen === 'CHEAT_CONSOLE' && (
        <CheatConsole
          save={save}
          cheats={cheats}
          onExecute={handleTitleCheatExec}
          onUnlockCheat={handleUnlockCheat}
          onBack={() => setScreen('TITLE')}
        />
      )}

      {screen === 'SETTINGS' && (
        <SettingsScreen
          save={save}
          onUpdateSettings={handleUpdateSettings}
          onResetSave={handleResetSave}
          onBack={() => setScreen('TITLE')}
        />
      )}

      {screen === 'CREDITS' && <CreditsScreen onBack={() => setScreen('TITLE')} />}

      {screen === 'PLAYING' && (
        <GameView
          stageId={activeStage}
          save={save}
          cheats={cheats}
          onSaveUpdate={handleSaveUpdate}
          onCheatsSync={setCheats}
          onSwitchStage={(nextStage) => setActiveStage(nextStage)}
          onExitToStageSelect={() => setScreen('STAGE_SELECT')}
          onToggleEquipMod={handleToggleEquipMod}
          onBuyMod={handleBuyMod}
          onUpgradeCapacity={handleUpgradeCapacity}
          onUnlockCheat={handleUnlockCheat}
          onSelectWeapon={handleSelectWeapon}
        />
      )}
    </main>
  );
}
