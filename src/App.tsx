import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { HandheldConsole, VirtualPadState } from './components/HandheldConsole';
import { SidePanels } from './components/SidePanels';
import { CpuController } from './game/cpuAi';
import { GameEngine, createEmptyInput } from './game/engine';
import { PixelRenderer, LcdMenuState } from './game/renderer';
import { ROM_MODULES } from './game/roms';
import { loadSettings, saveSettings } from './game/settings';
import {
  CpuDifficulty,
  FIXED_DT,
  GameSettings,
  GameSnapshot,
  MapId,
  PlayerInput,
  ROUNDS_TO_WIN,
  ROM_CHANGE_DURATION_SEC,
  RomId,
} from './game/types';
import { socketClient } from './network/socketClient';
import type { OpenRoomSummary, RoomStatePayload } from './server/roomManager';

type PlayMode = 'NONE' | 'CPU' | 'LOCAL' | 'LAB' | 'LINK';

const TITLE_ITEMS = [
  'LINK BATTLE',
  'CPU BATTLE',
  'LOCAL BATTLE',
  'ROM LAB',
  'ROM LIBRARY',
  'SETTINGS',
];

const EMPTY_PAD: VirtualPadState = {
  left: false,
  right: false,
  up: false,
  down: false,
  a: false,
  b: false,
  select: false,
  start: false,
};

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [mode, setMode] = useState<PlayMode>('NONE');
  const [selectedMap, setSelectedMap] = useState<MapId>('CLASSIC_ARENA');
  const [cpuDifficulty, setCpuDifficulty] = useState<CpuDifficulty>('NORMAL');

  // Local/CPU/Lab ROM selection state
  const [p1Rom, setP1Rom] = useState<RomId>('ROM_001');
  const [p2Rom, setP2Rom] = useState<RomId>('ROM_002');
  const [localSelectTurn, setLocalSelectTurn] = useState<1 | 2>(1);

  // ROM Lab state
  const [labHp, setLabHp] = useState<number>(3);
  const [labHasCpu, setLabHasCpu] = useState<boolean>(true);
  const [labShowHitboxes, setLabShowHitboxes] = useState<boolean>(false);

  // Online Link Battle state
  const [playerName, setPlayerName] = useState<string>('PLAYER');
  const [roomInput, setRoomInput] = useState<string>('');
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [openRooms, setOpenRooms] = useState<OpenRoomSummary[]>([]);
  const [linkConnected, setLinkConnected] = useState<boolean>(false);
  const [pingMs, setPingMs] = useState<number>(0);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState<boolean>(false);
  const pendingInviteRoomRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? (() => {
          const code = new URLSearchParams(window.location.search).get('room');
          return code && /^\d{6}$/.test(code) ? code : null;
        })()
      : null
  );

  // UI Sync Snapshot for side panels
  const [uiSnapshot, setUiSnapshot] = useState<GameSnapshot | null>(null);
  const [padState, setPadState] = useState<VirtualPadState>(EMPTY_PAD);

  // Screen State
  const [menuScreen, setMenuScreen] = useState<LcdMenuState['screen']>('BOOT');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const consoleContainerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<PixelRenderer>(new PixelRenderer());
  const localEngineRef = useRef<GameEngine | null>(null);
  const cpuAiRef = useRef<CpuController>(new CpuController());
  const remoteSnapshotRef = useRef<GameSnapshot | null>(null);
  const prevRemoteSnapshotRef = useRef<GameSnapshot | null>(null);
  const lastSnapTimeRef = useRef<number>(performance.now());

  // Live mutable refs for 60fps loop
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;

  const lcdMenuRef = useRef<LcdMenuState>({
    screen: 'BOOT',
    bootProgress: 0,
    cursor: 0,
    subCursor: 0,
    titleItems: TITLE_ITEMS,
    romCursor: 0,
    selectedSlot1: 'ROM_001',
    selectedSlot2: 'ROM_002',
    slot1Locked: false,
    slot2Locked: false,
    countdownNum: 3,
    fusionProgress: 0,
    romChangeTimer: ROM_CHANGE_DURATION_SEC,
    romChangeTargetPlayer: null,
    isLocalSplitMode: false,
    viewerId: 0,
    showHitboxes: false,
  });

  // Inputs (Keyboard + Touch Pad)
  const keyDownSet = useRef<Set<string>>(new Set());
  const touchPadRef = useRef<VirtualPadState>(EMPTY_PAD);
  const prevCombinedRef = useRef<VirtualPadState>(EMPTY_PAD);
  const inputSeqRef = useRef<number>(0);

  // Phase timers for offline modes (CPU/LOCAL/LAB)
  const offlinePhaseTimerRef = useRef<number>(0);
  const romChangeLoserRef = useRef<0 | 1 | 'BOTH' | null>(null);

  const updateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    soundEngine.setVolumes(next.bgmVolume, next.seVolume);
  }, []);

  useEffect(() => {
    soundEngine.setVolumes(settings.bgmVolume, settings.seVolume);
  }, [settings.bgmVolume, settings.seVolume]);

  // Boot sequence timer
  useEffect(() => {
    let start = performance.now();
    let chimed = false;
    const id = window.setInterval(() => {
      const elapsed = (performance.now() - start) / 1400;
      if (elapsed >= 0.65 && !chimed) {
        chimed = true;
        // Sound unlocks on first interaction; safe attempt
        soundEngine.playBootChime();
      }
      if (elapsed >= 1) {
        lcdMenuRef.current.bootProgress = 1;
        lcdMenuRef.current.screen = 'TITLE';
        setMenuScreen('TITLE');
        window.clearInterval(id);
      } else {
        lcdMenuRef.current.bootProgress = elapsed;
      }
    }, 33);
    return () => window.clearInterval(id);
  }, []);

  // Connect Socket.IO once for LINK BATTLE
  useEffect(() => {
    socketClient.connect({
      onConnect: () => {
        setLinkConnected(true);
        setReconnecting(false);
        setLinkError(null);
        if (pendingInviteRoomRef.current) {
          const code = pendingInviteRoomRef.current;
          pendingInviteRoomRef.current = null;
          setMode('LINK');
          lcdMenuRef.current.screen = 'LINK_MENU';
          setMenuScreen('LINK_MENU');
          socketClient.joinRoom(code, playerName);
        }
      },
      onDisconnect: () => {
        setLinkConnected(false);
        if (roomStateRef.current) {
          setReconnecting(true);
        }
      },
      onOpenRooms: (rooms) => {
        setOpenRooms(rooms);
      },
      onRoomJoined: () => {
        setLinkError(null);
      },
      onRoomError: (msg) => {
        setLinkError(msg);
      },
      onRoomLeft: () => {
        setRoomState(null);
        setReconnecting(false);
        remoteSnapshotRef.current = null;
        if (modeRef.current === 'LINK') {
          setMode('NONE');
          lcdMenuRef.current.screen = 'TITLE';
          setMenuScreen('TITLE');
          soundEngine.startBgm('TITLE');
        }
      },
      onRoomState: (state) => {
        setRoomState(state);
        setMode('LINK');
        const m = lcdMenuRef.current;
        m.viewerId = state.mySlot;
        m.roomCode = state.roomCode;
        m.selectedSlot1 = state.participants[0]?.selectedRom ?? null;
        m.selectedSlot2 = state.participants[1]?.selectedRom ?? null;
        m.slot1Locked = state.participants[0]?.romLocked ?? false;
        m.slot2Locked = state.participants[1]?.romLocked ?? false;
        m.countdownNum = state.countdownSec;
        m.romChangeTimer = state.romChangeTimer;
        m.romChangeTargetPlayer = state.romChangeEligible;
        m.isLocalSplitMode = false;

        if (state.phase === 'LOBBY') {
          m.screen = 'LINK_MENU';
          setMenuScreen('LINK_MENU');
          soundEngine.startBgm('TITLE');
        } else if (state.phase === 'ROM_SELECT') {
          m.screen = 'ROM_SELECT';
          setMenuScreen('ROM_SELECT');
        } else if (state.phase === 'FUSION') {
          m.screen = 'FUSION';
          m.fusionProgress = 0;
          setMenuScreen('FUSION');
          soundEngine.playFusionComplete();
        } else if (state.phase === 'COUNTDOWN') {
          m.screen = 'COUNTDOWN';
          setMenuScreen('COUNTDOWN');
        } else if (state.phase === 'BATTLE') {
          m.screen = 'BATTLE';
          setMenuScreen('BATTLE');
          soundEngine.startBgm('BATTLE');
        } else if (state.phase === 'ROUND_RESULT') {
          m.screen = 'ROUND_RESULT';
          setMenuScreen('ROUND_RESULT');
        } else if (state.phase === 'ROM_CHANGE') {
          m.screen = 'ROM_CHANGE';
          setMenuScreen('ROM_CHANGE');
        } else if (state.phase === 'MATCH_RESULT') {
          m.screen = 'MATCH_RESULT';
          setMenuScreen('MATCH_RESULT');
          soundEngine.startBgm('TITLE');
        }
      },
      onSnapshot: ({ snapshot }) => {
        prevRemoteSnapshotRef.current = remoteSnapshotRef.current;
        remoteSnapshotRef.current = snapshot;
        lastSnapTimeRef.current = performance.now();
        setUiSnapshot(snapshot);
        for (const ev of snapshot.events) {
          soundEngine.playEvent(ev.type);
        }
      },
      onPing: (ms) => {
        setPingMs(ms);
      },
    });
    return () => socketClient.disconnect();
  }, []);

  const navigateScreen = useCallback((scr: LcdMenuState['screen']) => {
    lcdMenuRef.current.screen = scr;
    setMenuScreen(scr);
  }, []);

  const backToTitle = useCallback(() => {
    if (modeRef.current === 'LINK' && roomStateRef.current) {
      socketClient.leaveRoom();
      setRoomState(null);
    }
    localEngineRef.current = null;
    remoteSnapshotRef.current = null;
    setUiSnapshot(null);
    setMode('NONE');
    lcdMenuRef.current.slot1Locked = false;
    lcdMenuRef.current.slot2Locked = false;
    lcdMenuRef.current.isLocalSplitMode = false;
    lcdMenuRef.current.viewerId = 0;
    navigateScreen('TITLE');
    soundEngine.startBgm('TITLE');
  }, [navigateScreen]);

  const startOfflineFusion = useCallback(
    (slot1: RomId, slot2: RomId, targetMode: 'CPU' | 'LOCAL' | 'LAB', round = 1, roundsWon: [number, number] = [0, 0]) => {
      if (!localEngineRef.current || round === 1) {
        localEngineRef.current = new GameEngine({
          mapId: selectedMap,
          slot1,
          slot2,
          round,
          roundsWon,
          p1Name: 'P1',
          p2Name: targetMode === 'CPU' ? `CPU-${cpuDifficulty}` : targetMode === 'LAB' ? (labHasCpu ? 'CPU-LAB' : 'DUMMY') : 'P2',
          p1Cpu: false,
          p2Cpu: targetMode === 'CPU' || (targetMode === 'LAB' && labHasCpu),
          seed: Date.now() & 0x7fffffff,
          overrideMaxHp: targetMode === 'LAB' ? labHp : undefined,
        });
      } else {
        localEngineRef.current.round = round;
        localEngineRef.current.roundsWon = roundsWon;
        localEngineRef.current.resetForNextRound(slot1, slot2);
      }

      const m = lcdMenuRef.current;
      m.selectedSlot1 = slot1;
      m.selectedSlot2 = slot2;
      m.slot1Locked = true;
      m.slot2Locked = true;
      m.isLocalSplitMode = targetMode === 'LOCAL';
      m.showHitboxes = targetMode === 'LAB' ? labShowHitboxes : false;
      m.fusionProgress = 0;

      if (targetMode === 'LAB') {
        m.screen = 'BATTLE';
        setMenuScreen('BATTLE');
        setUiSnapshot(localEngineRef.current.getSnapshot());
        soundEngine.playFusionComplete();
        soundEngine.startBgm('BATTLE');
      } else {
        offlinePhaseTimerRef.current = 2.0;
        m.screen = 'FUSION';
        setMenuScreen('FUSION');
        soundEngine.playFusionComplete();
      }
    },
    [cpuDifficulty, labHasCpu, labHp, labShowHitboxes, selectedMap]
  );

  const lockCurrentRomSelection = useCallback(() => {
    const curMode = modeRef.current;
    const m = lcdMenuRef.current;
    const chosen = ROM_MODULES[m.romCursor]?.id ?? p1Rom;

    if (curMode === 'LINK') {
      socketClient.selectRom(chosen, true);
      return;
    }

    if (m.screen === 'ROM_SELECT') {
      if (curMode === 'CPU') {
        const cpuPick = ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
        setP1Rom(chosen);
        setP2Rom(cpuPick);
        startOfflineFusion(chosen, cpuPick, 'CPU', 1, [0, 0]);
      } else if (curMode === 'LOCAL') {
        if (localSelectTurn === 1) {
          setP1Rom(chosen);
          m.selectedSlot1 = chosen;
          m.slot1Locked = true;
          setLocalSelectTurn(2);
          soundEngine.playEvent('select');
        } else {
          setP2Rom(chosen);
          m.selectedSlot2 = chosen;
          m.slot2Locked = true;
          setLocalSelectTurn(1);
          startOfflineFusion(p1Rom, chosen, 'LOCAL', 1, [0, 0]);
        }
      }
    } else if (m.screen === 'ROM_CHANGE') {
      const loser = romChangeLoserRef.current;
      let next1 = p1Rom;
      let next2 = p2Rom;
      if (loser === 0) {
        next1 = chosen;
        setP1Rom(chosen);
      } else if (loser === 1) {
        next2 = chosen;
        setP2Rom(chosen);
      } else if (loser === 'BOTH') {
        if (curMode === 'LOCAL' && localSelectTurn === 1) {
          setP1Rom(chosen);
          m.selectedSlot1 = chosen;
          m.slot1Locked = true;
          setLocalSelectTurn(2);
          return;
        }
        next1 = curMode === 'LOCAL' ? p1Rom : chosen;
        next2 = curMode === 'LOCAL' ? chosen : ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
        setP1Rom(next1);
        setP2Rom(next2);
        setLocalSelectTurn(1);
      }
      const nextRound = (localEngineRef.current?.round ?? 1) + 1;
      const rw = localEngineRef.current?.roundsWon ?? [0, 0];
      startOfflineFusion(next1, next2, curMode === 'LOCAL' ? 'LOCAL' : 'CPU', nextRound, rw);
    }
  }, [localSelectTurn, p1Rom, p2Rom, startOfflineFusion]);

  // Menu navigation handler for D-pad / A / B / START
  const handleMenuInput = useCallback(
    (pressed: VirtualPadState) => {
      const m = lcdMenuRef.current;

      if (m.screen === 'TITLE') {
        if (pressed.up) {
          m.cursor = (m.cursor - 1 + TITLE_ITEMS.length) % TITLE_ITEMS.length;
          soundEngine.playEvent('select');
        }
        if (pressed.down) {
          m.cursor = (m.cursor + 1) % TITLE_ITEMS.length;
          soundEngine.playEvent('select');
        }
        if (pressed.a || pressed.start) {
          soundEngine.unlock();
          soundEngine.startBgm('TITLE');
          soundEngine.playEvent('select');
          const choice = TITLE_ITEMS[m.cursor];
          if (choice === 'LINK BATTLE') {
            setMode('LINK');
            navigateScreen('LINK_MENU');
          } else if (choice === 'CPU BATTLE') {
            setMode('CPU');
            navigateScreen('CPU_SETUP');
          } else if (choice === 'LOCAL BATTLE') {
            setMode('LOCAL');
            navigateScreen('LOCAL_SETUP');
          } else if (choice === 'ROM LAB') {
            setMode('LAB');
            navigateScreen('ROM_LAB_SETUP');
          } else if (choice === 'ROM LIBRARY') {
            navigateScreen('ROM_LIBRARY');
          } else if (choice === 'SETTINGS') {
            navigateScreen('SETTINGS');
          }
        }
        return;
      }

      if (m.screen === 'ROM_SELECT' || m.screen === 'ROM_CHANGE') {
        if (pressed.left) {
          m.romCursor = (m.romCursor - 1 + ROM_MODULES.length) % ROM_MODULES.length;
          soundEngine.playEvent('select');
        }
        if (pressed.right) {
          m.romCursor = (m.romCursor + 1) % ROM_MODULES.length;
          soundEngine.playEvent('select');
        }
        if (pressed.up) {
          m.romCursor = (m.romCursor - 5 + ROM_MODULES.length) % ROM_MODULES.length;
          soundEngine.playEvent('select');
        }
        if (pressed.down) {
          m.romCursor = (m.romCursor + 5) % ROM_MODULES.length;
          soundEngine.playEvent('select');
        }
        const picked = ROM_MODULES[m.romCursor];
        if (picked) {
          if (modeRef.current === 'LINK') {
            const slot = roomStateRef.current?.mySlot ?? 0;
            if (slot === 0) m.selectedSlot1 = picked.id;
            else m.selectedSlot2 = picked.id;
          } else if (m.screen === 'ROM_SELECT') {
            if (modeRef.current === 'LOCAL' && localSelectTurn === 2) {
              setP2Rom(picked.id);
              m.selectedSlot2 = picked.id;
            } else {
              setP1Rom(picked.id);
              m.selectedSlot1 = picked.id;
            }
          }
        }
        if (pressed.a || pressed.start) {
          lockCurrentRomSelection();
        }
        if (pressed.b && m.screen === 'ROM_SELECT' && modeRef.current !== 'LINK') {
          backToTitle();
        }
        return;
      }

      if (m.screen === 'MATCH_RESULT') {
        if (pressed.a || pressed.start) {
          if (modeRef.current === 'LINK') {
            socketClient.rematch();
          } else if (modeRef.current === 'CPU' || modeRef.current === 'LOCAL') {
            m.slot1Locked = false;
            m.slot2Locked = false;
            setLocalSelectTurn(1);
            navigateScreen('ROM_SELECT');
          }
        } else if (pressed.b) {
          backToTitle();
        }
        return;
      }

      if (pressed.b && (m.screen === 'CPU_SETUP' || m.screen === 'LOCAL_SETUP' || m.screen === 'ROM_LAB_SETUP' || m.screen === 'ROM_LIBRARY' || m.screen === 'SETTINGS' || (m.screen === 'LINK_MENU' && !roomStateRef.current))) {
        backToTitle();
      }
    },
    [backToTitle, localSelectTurn, lockCurrentRomSelection, navigateScreen]
  );

  // Keyboard Listeners + Safe blur clearing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      soundEngine.unlock();
      keyDownSet.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keyDownSet.current.delete(e.code);
    };

    const onBlur = () => {
      keyDownSet.current.clear();
      touchPadRef.current = EMPTY_PAD;
      setPadState(EMPTY_PAD);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Main 30Hz Simulation + 60FPS Pixel Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let ecoSkip = false;

    const getCombinedP1Pad = (): VirtualPadState => {
      const k = keyDownSet.current;
      const kb = settingsRef.current.keyBindings;
      const tp = touchPadRef.current;

      if (modeRef.current === 'LOCAL' && lcdMenuRef.current.screen === 'BATTLE') {
        // Strict P1 separated keys in LOCAL BATTLE: WASD + F/G + R
        return {
          left: k.has('KeyA') || tp.left,
          right: k.has('KeyD') || tp.right,
          up: k.has('KeyW') || tp.up,
          down: k.has('KeyS') || tp.down,
          a: k.has('KeyF') || tp.a,
          b: k.has('KeyG') || tp.b,
          select: k.has('KeyR') || tp.select,
          start: k.has(kb.start) || tp.start,
        };
      }

      // Standard solo / online / menu keys (WASD + Arrow fallback + custom bindings)
      return {
        left: k.has(kb.left) || k.has('KeyA') || tp.left,
        right: k.has(kb.right) || k.has('KeyD') || tp.right,
        up: k.has(kb.up) || k.has('KeyW') || tp.up,
        down: k.has(kb.down) || k.has('KeyS') || tp.down,
        a: k.has(kb.a) || tp.a,
        b: k.has(kb.b) || tp.b,
        select: k.has(kb.select) || k.has('ShiftRight') || tp.select,
        start: k.has(kb.start) || tp.start,
      };
    };

    const getLocalP2Input = (seq: number): PlayerInput => {
      const k = keyDownSet.current;
      return {
        seq,
        left: k.has('ArrowLeft'),
        right: k.has('ArrowRight'),
        up: k.has('ArrowUp'),
        down: k.has('ArrowDown'),
        a: k.has('KeyK'),
        b: k.has('KeyL'),
        select: k.has('ShiftRight'),
      };
    };

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (settingsRef.current.renderQuality === 'ECO') {
        ecoSkip = !ecoSkip;
        if (ecoSkip) return;
      }

      const curPad = getCombinedP1Pad();
      const prevPad = prevCombinedRef.current;
      const rising: VirtualPadState = {
        left: curPad.left && !prevPad.left,
        right: curPad.right && !prevPad.right,
        up: curPad.up && !prevPad.up,
        down: curPad.down && !prevPad.down,
        a: curPad.a && !prevPad.a,
        b: curPad.b && !prevPad.b,
        select: curPad.select && !prevPad.select,
        start: curPad.start && !prevPad.start,
      };
      prevCombinedRef.current = curPad;

      const m = lcdMenuRef.current;
      if (m.screen !== 'BATTLE' && m.screen !== 'BOOT') {
        if (rising.left || rising.right || rising.up || rising.down || rising.a || rising.b || rising.start) {
          handleMenuInput(rising);
        }
      }

      // Offline FUSION / COUNTDOWN / ROUND_RESULT / ROM_CHANGE state progression
      if (modeRef.current === 'CPU' || modeRef.current === 'LOCAL' || modeRef.current === 'LAB') {
        if (m.screen === 'FUSION') {
          offlinePhaseTimerRef.current -= dt;
          m.fusionProgress = Math.min(1, 1 - offlinePhaseTimerRef.current / 2.0);
          if (offlinePhaseTimerRef.current <= 0) {
            m.screen = 'COUNTDOWN';
            setMenuScreen('COUNTDOWN');
            offlinePhaseTimerRef.current = 2.4;
            m.countdownNum = 3;
          }
        } else if (m.screen === 'COUNTDOWN') {
          offlinePhaseTimerRef.current -= dt;
          m.countdownNum = Math.max(0, Math.ceil(offlinePhaseTimerRef.current / 0.8));
          if (offlinePhaseTimerRef.current <= 0) {
            m.screen = 'BATTLE';
            setMenuScreen('BATTLE');
            soundEngine.startBgm('BATTLE');
          }
        } else if (m.screen === 'ROUND_RESULT') {
          offlinePhaseTimerRef.current -= dt;
          if (offlinePhaseTimerRef.current <= 0) {
            const eng = localEngineRef.current;
            if (eng) {
              const rw = eng.roundsWon;
              if (rw[0] >= ROUNDS_TO_WIN || rw[1] >= ROUNDS_TO_WIN || eng.matchTimeLeft <= 0) {
                m.screen = 'MATCH_RESULT';
                setMenuScreen('MATCH_RESULT');
                soundEngine.startBgm('TITLE');
              } else {
                // Loser changes ROM (or CPU auto picks if CPU lost)
                if (eng.roundWinner === 0 && modeRef.current === 'CPU') {
                  // CPU lost -> CPU switches ROM automatically and starts next round
                  const cpuNext = ROM_MODULES[Math.floor(Math.random() * ROM_MODULES.length)].id;
                  setP2Rom(cpuNext);
                  startOfflineFusion(p1Rom, cpuNext, 'CPU', eng.round + 1, rw);
                } else {
                  romChangeLoserRef.current = eng.roundWinner === 1 ? 0 : eng.roundWinner === 0 ? 1 : 'BOTH';
                  m.romChangeTimer = ROM_CHANGE_DURATION_SEC;
                  m.slot1Locked = eng.roundWinner === 0;
                  m.slot2Locked = eng.roundWinner === 1;
                  setLocalSelectTurn(eng.roundWinner === 0 ? 2 : 1);
                  m.screen = 'ROM_CHANGE';
                  setMenuScreen('ROM_CHANGE');
                }
              }
            }
          }
        } else if (m.screen === 'ROM_CHANGE') {
          m.romChangeTimer = Math.max(0, m.romChangeTimer - dt);
          if (m.romChangeTimer <= 0) {
            lockCurrentRomSelection();
          }
        }
      } else if (modeRef.current === 'LINK' && m.screen === 'FUSION') {
        m.fusionProgress = Math.min(1, m.fusionProgress + dt / 2.0);
      }

      // 30Hz Physics Step
      accumulator += dt;
      while (accumulator >= FIXED_DT) {
        accumulator -= FIXED_DT;
        inputSeqRef.current++;
        const p1Inp: PlayerInput = {
          seq: inputSeqRef.current,
          left: curPad.left,
          right: curPad.right,
          up: curPad.up,
          down: curPad.down,
          a: curPad.a,
          b: curPad.b,
          select: curPad.select,
        };

        if (modeRef.current === 'LINK' && m.screen === 'BATTLE') {
          socketClient.sendInput(p1Inp);
        } else if (
          (modeRef.current === 'CPU' || modeRef.current === 'LOCAL' || modeRef.current === 'LAB') &&
          m.screen === 'BATTLE' &&
          localEngineRef.current
        ) {
          const eng = localEngineRef.current;
          const snap = eng.getSnapshot();
          let p2Inp = createEmptyInput(inputSeqRef.current);
          if (modeRef.current === 'LOCAL') {
            p2Inp = getLocalP2Input(inputSeqRef.current);
          } else if (modeRef.current === 'CPU' || (modeRef.current === 'LAB' && eng.players[1].isCpu)) {
            p2Inp = cpuAiRef.current.computeInput(snap, 1, cpuDifficulty, FIXED_DT);
          }
          eng.step([p1Inp, p2Inp], FIXED_DT);
          for (const ev of eng.events) {
            soundEngine.playEvent(ev.type);
          }
          const afterSnap = eng.getSnapshot();
          setUiSnapshot(afterSnap);

          if (eng.roundWinner !== null) {
            if (modeRef.current === 'LAB') {
              // Auto-reset in LAB after short pause or stay playable
              eng.resetForNextRound();
            } else {
              m.screen = 'ROUND_RESULT';
              setMenuScreen('ROUND_RESULT');
              offlinePhaseTimerRef.current = 2.2;
            }
          }
        }
      }

      // Render 160x144 LCD Frame
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          let snapToDraw: GameSnapshot | null = null;
          if (modeRef.current === 'LINK') {
            snapToDraw = remoteSnapshotRef.current;
            if (snapToDraw && prevRemoteSnapshotRef.current) {
              // Subtle entity interpolation between 30Hz server snapshots
              const alpha = Math.min(1, (now - lastSnapTimeRef.current) / 33.3);
              const prev = prevRemoteSnapshotRef.current;
              snapToDraw = {
                ...snapToDraw,
                players: [
                  {
                    ...snapToDraw.players[0],
                    x: prev.players[0].x + (snapToDraw.players[0].x - prev.players[0].x) * alpha,
                    y: prev.players[0].y + (snapToDraw.players[0].y - prev.players[0].y) * alpha,
                  },
                  {
                    ...snapToDraw.players[1],
                    x: prev.players[1].x + (snapToDraw.players[1].x - prev.players[1].x) * alpha,
                    y: prev.players[1].y + (snapToDraw.players[1].y - prev.players[1].y) * alpha,
                  },
                ],
              };
            }
          } else if (localEngineRef.current) {
            snapToDraw = localEngineRef.current.getSnapshot();
          }

          m.reconnecting = reconnecting;
          m.networkStatusLabel =
            modeRef.current === 'LINK' && settingsRef.current.showNetworkInfo
              ? `${pingMs}MS`
              : undefined;

          rendererRef.current.renderFrame(
            ctx,
            settingsRef.current.palette,
            settingsRef.current.lcdGhosting,
            m,
            snapToDraw,
            settingsRef.current.screenShake,
            settingsRef.current.screenFlash
          );
        }
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [cpuDifficulty, handleMenuInput, lockCurrentRomSelection, p1Rom, pingMs, reconnecting, startOfflineFusion]);

  const handleVirtualPadChange = useCallback((next: VirtualPadState) => {
    soundEngine.unlock();
    touchPadRef.current = next;
    setPadState(next);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = consoleContainerRef.current ?? document.documentElement;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  }, []);

  const m = lcdMenuRef.current;

  return (
    <div className="min-h-screen bg-[#16181c] text-zinc-100">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-8 px-4 py-6 lg:flex-row lg:items-start lg:justify-center lg:py-10">
        {/* Left / Center Anchor: Tactile Handheld Console */}
        <div className="w-full max-w-[440px] shrink-0">
          <HandheldConsole
            canvasRef={canvasRef}
            consoleContainerRef={consoleContainerRef}
            settings={settings}
            poweredOn={menuScreen !== 'BOOT'}
            linkConnected={linkConnected}
            linkActive={mode === 'LINK'}
            slot1Rom={m.selectedSlot1}
            slot2Rom={m.selectedSlot2}
            slot1Hidden={
              mode === 'LINK' &&
              roomState?.phase === 'ROM_SELECT' &&
              roomState.mySlot === 1 &&
              !(roomState.participants[0]?.romLocked && roomState.participants[1]?.romLocked)
            }
            slot2Hidden={
              mode === 'LINK' &&
              roomState?.phase === 'ROM_SELECT' &&
              roomState.mySlot === 0 &&
              !(roomState.participants[0]?.romLocked && roomState.participants[1]?.romLocked)
            }
            slot1Inserted={m.slot1Locked || menuScreen === 'BATTLE' || menuScreen === 'FUSION'}
            slot2Inserted={m.slot2Locked || menuScreen === 'BATTLE' || menuScreen === 'FUSION'}
            padState={padState}
            onPadChange={handleVirtualPadChange}
          />
        </div>

        {/* Right Companion Workspace: Setup, ROM Library, Rules, Settings */}
        <div className="w-full max-w-[600px] flex-1">
          <SidePanels
            mode={mode}
            screen={menuScreen}
            settings={settings}
            onUpdateSettings={updateSettings}
            onBackToTitle={backToTitle}
            selectedMap={selectedMap}
            onSelectMap={(mapId) => {
              setSelectedMap(mapId);
              if (mode === 'LAB' && localEngineRef.current) {
                startOfflineFusion(p1Rom, p2Rom, 'LAB');
              }
            }}
            cpuDifficulty={cpuDifficulty}
            onSelectCpuDiff={setCpuDifficulty}
            onStartCpuMatch={() => {
              setMode('CPU');
              lcdMenuRef.current.slot1Locked = false;
              lcdMenuRef.current.slot2Locked = false;
              navigateScreen('ROM_SELECT');
            }}
            onStartLocalMatch={() => {
              setMode('LOCAL');
              setLocalSelectTurn(1);
              lcdMenuRef.current.slot1Locked = false;
              lcdMenuRef.current.slot2Locked = false;
              navigateScreen('ROM_SELECT');
            }}
            p1Rom={p1Rom}
            p2Rom={p2Rom}
            onPickRom={(slot, romId) => {
              if (mode === 'LINK') {
                socketClient.selectRom(romId, false);
                if (roomState?.mySlot === 0) lcdMenuRef.current.selectedSlot1 = romId;
                else lcdMenuRef.current.selectedSlot2 = romId;
              } else if (slot === 1) {
                setP1Rom(romId);
                lcdMenuRef.current.selectedSlot1 = romId;
              } else {
                setP2Rom(romId);
                lcdMenuRef.current.selectedSlot2 = romId;
              }
            }}
            onLockRom={lockCurrentRomSelection}
            labHp={labHp}
            onChangeLabHp={setLabHp}
            labHasCpu={labHasCpu}
            onToggleLabCpu={() => {
              setLabHasCpu((v) => !v);
              if (localEngineRef.current) {
                localEngineRef.current.players[1].isCpu = !labHasCpu;
              }
            }}
            labShowHitboxes={labShowHitboxes}
            onToggleLabHitboxes={() => {
              setLabShowHitboxes((v) => {
                lcdMenuRef.current.showHitboxes = !v;
                return !v;
              });
            }}
            onResetLab={() => {
              localEngineRef.current = null;
              startOfflineFusion(p1Rom, p2Rom, 'LAB');
            }}
            onStartLabPlay={() => {
              setMode('LAB');
              localEngineRef.current = null;
              startOfflineFusion(p1Rom, p2Rom, 'LAB');
            }}
            snapshot={uiSnapshot}
            playerName={playerName}
            onChangePlayerName={setPlayerName}
            roomInput={roomInput}
            onChangeRoomInput={setRoomInput}
            roomState={roomState}
            openRooms={openRooms}
            linkConnected={linkConnected}
            pingMs={pingMs}
            linkError={linkError}
            onQuickMatch={() => socketClient.quickMatch(playerName)}
            onRefreshOpenRooms={() => socketClient.requestOpenRooms()}
            onJoinOpenRoom={(code) => socketClient.joinRoom(code, playerName)}
            onCreateRoom={() => socketClient.createRoom(playerName)}
            onJoinRoom={() => socketClient.joinRoom(roomInput, playerName)}
            onLeaveRoom={() => socketClient.leaveRoom()}
            onToggleReady={() => {
              const me = roomState?.participants[roomState.mySlot];
              socketClient.setReady(!me?.ready);
            }}
            onTogglePublic={() => {
              if (!roomState) return;
              socketClient.updateConfig({ isPublic: !roomState.isPublic });
            }}
            onToggleRounds={() => {
              if (!roomState) return;
              socketClient.updateConfig({ roundsToWin: roomState.roundsToWin === 1 ? 3 : 1 });
            }}
            onToggleCpuFill={() => {
              if (!roomState) return;
              socketClient.updateConfig({ cpuFillEnabled: !roomState.cpuFillEnabled });
            }}
            onAddCpu={() => socketClient.addCpu()}
            onRemoveCpu={() => socketClient.removeCpu()}
            onChangeOnlineMap={(mapId) => socketClient.updateConfig({ mapId })}
            onChangeOnlineDiff={(cpuDifficulty) => socketClient.updateConfig({ cpuDifficulty })}
            onStartOnlineMatch={() => socketClient.startMatch()}
            onOnlineRematch={() => socketClient.rematch()}
            onOnlineLobby={() => socketClient.returnToLobby()}
            onToggleFullscreen={toggleFullscreen}
            onNavigateMode={(target) => {
              soundEngine.unlock();
              soundEngine.startBgm('TITLE');
              if (target === 'LINK_MENU') setMode('LINK');
              else if (target === 'CPU_SETUP') setMode('CPU');
              else if (target === 'LOCAL_SETUP') setMode('LOCAL');
              else if (target === 'ROM_LAB_SETUP') setMode('LAB');
              navigateScreen(target);
            }}
          />
        </div>
      </div>
    </div>
  );
}
