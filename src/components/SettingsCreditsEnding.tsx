import React, { useState } from 'react';
import { ArrowLeft, Check, RotateCcw, Trash2 } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  EndingId,
  GameSettings,
  GraphicsQuality,
  SaveData,
  TouchMode,
} from '../types/game';

interface SettingsModalProps {
  save: SaveData;
  onUpdateSettings: (next: GameSettings) => void;
  onResetSave: () => void;
  onBack: () => void;
}

export const SettingsScreen: React.FC<SettingsModalProps> = ({
  save,
  onUpdateSettings,
  onResetSave,
  onBack,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const s = save.settings;

  const update = (patch: Partial<GameSettings>) => {
    onUpdateSettings({ ...s, ...patch });
  };

  return (
    <div className="h-full w-full bg-[#07070b] text-[#f4f4f8] flex flex-col overflow-y-auto modal-scroll p-5 md:p-8">
      <div className="max-w-3xl w-full mx-auto space-y-6">
        <div className="flex items-center gap-4 border-b border-white/15 pb-4">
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
          <h1 className="font-pixel text-2xl text-white">SETTINGS</h1>
        </div>

        {/* Audio */}
        <div className="border border-white/15 bg-[#0c0d14] p-5 space-y-4">
          <h2 className="font-code text-sm text-blue-300">サウンド設定</h2>
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-code">
              <span>BGM音量</span>
              <span>{Math.round(s.bgmVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.bgmVolume}
              onChange={(e) => update({ bgmVolume: Number(e.target.value) })}
              className="w-full accent-blue-400"
            />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-code">
              <span>効果音 (SFX) 音量</span>
              <span>{Math.round(s.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.sfxVolume}
              onChange={(e) => update({ sfxVolume: Number(e.target.value) })}
              className="w-full accent-purple-400"
            />
          </div>
        </div>

        {/* Graphics & Accessibility */}
        <div className="border border-white/15 bg-[#0c0d14] p-5 space-y-4">
          <h2 className="font-code text-sm text-purple-300">グラフィック・快適性設定</h2>

          <div className="space-y-2">
            <div className="text-xs font-code text-slate-300">描画品質（パーティクル・背景負荷）</div>
            <div className="grid grid-cols-3 gap-2">
              {(['LOW', 'MEDIUM', 'HIGH'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  onClick={() => update({ graphicsQuality: q })}
                  className={`py-2 border text-xs font-code cursor-pointer ${
                    s.graphicsQuality === q
                      ? 'border-white bg-white text-black font-semibold'
                      : 'border-white/20 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {q === 'LOW' ? '低 (軽量)' : q === 'MEDIUM' ? '中' : '高'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2">
            <div>
              <div className="text-sm text-white">点滅・画面揺れ・グリッチ演出を軽減</div>
              <div className="text-xs text-slate-400">
                激しいフラッシュや振動を抑えて目に優しい表示にします。
              </div>
            </div>
            <button
              onClick={() => update({ reduceGlitch: !s.reduceGlitch })}
              className={`px-4 py-2 border text-xs font-code cursor-pointer shrink-0 ${
                s.reduceGlitch
                  ? 'border-green-400 bg-green-950/40 text-green-300'
                  : 'border-white/20 text-slate-300'
              }`}
            >
              {s.reduceGlitch ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="space-y-2 pt-2">
            <div className="text-xs font-code text-slate-300">タッチ操作UI（iPad / スマートフォン）</div>
            <div className="grid grid-cols-3 gap-2">
              {(['AUTO', 'ALWAYS', 'OFF'] as TouchMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => update({ touchMode: mode })}
                  className={`py-2 border text-xs font-code cursor-pointer ${
                    s.touchMode === mode
                      ? 'border-blue-400 bg-blue-950/50 text-white'
                      : 'border-white/20 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {mode === 'AUTO' ? '自動検出' : mode === 'ALWAYS' ? '常時表示' : '非表示'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Save Data Management */}
        <div className="border border-red-500/30 bg-red-950/10 p-5 space-y-3">
          <h2 className="font-code text-sm text-red-300">セーブデータ管理 (v{save.version})</h2>
          <p className="text-xs text-slate-300">
            セーブデータはブラウザの localStorage に保存されます。初期化すると全進行度が失われます。
          </p>
          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="px-4 py-2 border border-red-500/50 text-red-300 text-xs font-code hover:bg-red-950/50 flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" /> セーブデータを初期化する
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="text-xs text-red-300 font-semibold">本当に初期化しますか？</span>
              <button
                onClick={() => {
                  onResetSave();
                  setConfirmReset(false);
                }}
                className="px-4 py-2 bg-red-600 text-white text-xs font-semibold hover:bg-red-500 cursor-pointer"
              >
                完全に消去する
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="px-4 py-2 border border-white/20 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                キャンセル
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const CreditsScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  return (
    <div className="h-full w-full bg-[#07070b] text-[#f4f4f8] flex flex-col overflow-y-auto modal-scroll p-6 md:p-10">
      <div className="max-w-2xl w-full mx-auto my-auto space-y-6 border border-white/15 bg-[#0c0d14] p-8">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h1 className="font-pixel text-2xl text-white">CREDITS</h1>
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              onBack();
            }}
            className="px-3 py-1.5 border border-white/20 text-xs hover:bg-white/10 cursor-pointer"
          >
            閉じる
          </button>
        </div>

        <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
          <div>
            <div className="font-code text-xs text-purple-400">TITLE</div>
            <div className="font-pixel text-lg text-white">BUG PLAYER v1.0 ― FIRST GLITCH</div>
          </div>
          <div>
            <div className="font-code text-xs text-blue-400">GAME DESIGN / ENGINE / PIXEL RENDERING</div>
            <div>Original Indie Action Engine (Canvas 2D · Fixed 60Hz Physics)</div>
          </div>
          <div>
            <div className="font-code text-xs text-green-400">AUDIO SYNTHESIS</div>
            <div>Web Audio API Procedural Chiptune & Glitch Sound Generator</div>
          </div>
          <div>
            <div className="font-code text-xs text-slate-400">SPECIAL THANKS</div>
            <div>理不尽なゲームを仕様の穴で突破するすべてのプレイヤーへ</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const EndingModal: React.FC<{
  ending: EndingId | null;
  stageName: string;
  bytesEarned: number;
  deaths: number;
  onContinuePlaying: () => void;
  onReplayStage: () => void;
}> = ({ ending, stageName, bytesEarned, deaths, onContinuePlaying, onReplayStage }) => {
  const details: Record<
    EndingId,
    { title: string; subtitle: string; body: string; color: string }
  > = {
    NORMAL_END: {
      title: 'NORMAL END ― PURE BREAKER',
      subtitle: 'チート不使用で全ボス完全制覇',
      body: 'BEGINNERはチートコンソールに頼ることなく、自らの腕とMOD・観察眼だけで理不尽な3大ボスを打ち破った。システムは静かに「CLEAR」を承認した。',
      color: 'text-blue-300 border-blue-400',
    },
    GLITCH_END: {
      title: 'GLITCH END ― OUTSIDE THE BOUNDS',
      subtitle: 'バグによる隠しゴール到達',
      body: '正規ルートもボス戦も飛び越え、座標の狭間に隠された裏ゴールへ到達した。開発者の想定を完全に破壊した見事なグリッチ攻略だった。',
      color: 'text-purple-300 border-purple-400',
    },
    CHEAT_END: {
      title: 'CHEAT END ― SYSTEM OVERRIDE',
      subtitle: 'アンチチート中枢核 撃破',
      body: '監視ドローンも封印プロトコルもねじ伏せ、SYSTEM GUARDIANそのものを破壊した。このゲームのルールを書き換えるのは、もはやあなた自身だ。',
      color: 'text-green-300 border-green-400',
    },
  };

  const info = ending ? details[ending] : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div
        className={`bg-[#0b0c14] border max-w-lg w-full p-6 space-y-5 ${
          info ? info.color.split(' ')[1] : 'border-white/30'
        }`}
      >
        <div className="space-y-1">
          <div className="font-code text-xs text-slate-400">
            {ending ? 'ENDING REACHED' : 'STAGE CLEAR'} · {stageName}
          </div>
          <h2 className={`font-pixel text-2xl ${info ? info.color.split(' ')[0] : 'text-white'}`}>
            {info ? info.title : 'STAGE CLEARED'}
          </h2>
          {info && <div className="text-sm font-semibold text-white">{info.subtitle}</div>}
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          {info
            ? info.body
            : 'ステージを突破しました。獲得したERROR BYTEで新しいMODや能力を解放しましょう。'}
        </p>

        <div className="grid grid-cols-2 gap-3 border-y border-white/10 py-3 font-code text-xs">
          <div>
            <span className="text-slate-400">獲得 ERROR BYTE: </span>
            <span className="text-blue-300">+{bytesEarned}</span>
          </div>
          <div>
            <span className="text-slate-400">累計死亡回数: </span>
            <span className="text-white">{deaths}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              onReplayStage();
            }}
            className="px-4 py-2.5 border border-white/25 text-xs font-code text-white hover:bg-white/10 flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> 再戦する
          </button>
          <button
            onClick={() => {
              soundEngine.playSfx('menu');
              onContinuePlaying();
            }}
            className="px-5 py-2.5 bg-white text-black text-xs font-semibold hover:bg-purple-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" /> ステージ選択へ
          </button>
        </div>
      </div>
    </div>
  );
};
