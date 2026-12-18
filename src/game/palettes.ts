import { PaletteId, ShellColorId } from './types';

export interface LcdPalette {
  id: PaletteId;
  name: string;
  // 4 monochrome tones from lightest (0) to darkest (3)
  colors: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]];
}

export const LCD_PALETTES: Record<PaletteId, LcdPalette> = {
  DMG_GREEN: {
    id: 'DMG_GREEN',
    name: 'CLASSIC GREEN',
    colors: [
      [155, 188, 15],  // #9BBC0F
      [139, 172, 15],  // #8BAC0F
      [48, 98, 48],    // #306230
      [15, 56, 15],    // #0F380F
    ],
  },
  POCKET_OLIVE: {
    id: 'POCKET_OLIVE',
    name: 'POCKET OLIVE',
    colors: [
      [196, 207, 161],
      [139, 149, 109],
      [77, 83, 60],
      [31, 31, 31],
    ],
  },
  LIGHT_CYAN: {
    id: 'LIGHT_CYAN',
    name: 'BACKLIT TEAL',
    colors: [
      [182, 227, 212],
      [118, 186, 166],
      [44, 106, 98],
      [12, 42, 44],
    ],
  },
  HIGH_CONTRAST: {
    id: 'HIGH_CONTRAST',
    name: 'HIGH CONTRAST',
    colors: [
      [226, 236, 204],
      [158, 176, 128],
      [66, 84, 52],
      [12, 22, 12],
    ],
  },
};

export interface ShellTheme {
  id: ShellColorId;
  name: string;
  bodyBg: string;
  bodyBorder: string;
  bezelBg: string;
  accentBtn: string;
  dpadBg: string;
  textMuted: string;
}

export const SHELL_THEMES: Record<ShellColorId, ShellTheme> = {
  CLASSIC_GRAY: {
    id: 'CLASSIC_GRAY',
    name: 'DMG GRAY',
    bodyBg: '#d4d0c8',
    bodyBorder: '#9b968c',
    bezelBg: '#50545c',
    accentBtn: '#8f2447',
    dpadBg: '#23262b',
    textMuted: '#3b4252',
  },
  ATOMIC_PURPLE: {
    id: 'ATOMIC_PURPLE',
    name: 'CLEAR PURPLE',
    bodyBg: '#4c3b73',
    bodyBorder: '#312352',
    bezelBg: '#1e1c29',
    accentBtn: '#2d3142',
    dpadBg: '#181a24',
    textMuted: '#d6cff0',
  },
  MIDNIGHT_BLACK: {
    id: 'MIDNIGHT_BLACK',
    name: 'ONYX BLACK',
    bodyBg: '#262930',
    bodyBorder: '#15171c',
    bezelBg: '#121417',
    accentBtn: '#a3283d',
    dpadBg: '#383d47',
    textMuted: '#9ca3af',
  },
  FOREST_GREEN: {
    id: 'FOREST_GREEN',
    name: 'RETRO GREEN',
    bodyBg: '#315946',
    bodyBorder: '#1e3a2d',
    bezelBg: '#1d2421',
    accentBtn: '#b34733',
    dpadBg: '#1d2420',
    textMuted: '#cfe6d8',
  },
  SUNSET_YELLOW: {
    id: 'SUNSET_YELLOW',
    name: 'PLAY YELLOW',
    bodyBg: '#d9a426',
    bodyBorder: '#9c7112',
    bezelBg: '#363636',
    accentBtn: '#242424',
    dpadBg: '#222222',
    textMuted: '#332707',
  },
};
