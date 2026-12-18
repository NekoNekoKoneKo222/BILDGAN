import { GameSettings } from './types';

const STORAGE_KEY = 'rommix_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  bgmVolume: 40,
  seVolume: 70,
  screenShake: true,
  screenFlash: true,
  lcdGhosting: true,
  palette: 'DMG_GREEN',
  shellColor: 'CLASSIC_GRAY',
  touchSize: 'MEDIUM',
  renderQuality: 'HIGH',
  showNetworkInfo: true,
  shooterAimMode: 'MOVE_DIR',
  keyBindings: {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    up: 'ArrowUp',
    down: 'ArrowDown',
    a: 'KeyZ',
    b: 'KeyX',
    select: 'ShiftLeft',
    start: 'Enter',
  },
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      keyBindings: {
        ...DEFAULT_SETTINGS.keyBindings,
        ...(parsed.keyBindings ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ArrowLeft') return 'LEFT';
  if (code === 'ArrowRight') return 'RIGHT';
  if (code === 'ArrowUp') return 'UP';
  if (code === 'ArrowDown') return 'DOWN';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'SHIFT';
  if (code === 'Space') return 'SPACE';
  return code.toUpperCase();
}
