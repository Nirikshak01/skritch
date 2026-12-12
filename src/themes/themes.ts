export type ThemeId = 'light' | 'dark' | 'blueprint' | 'sketchbook';

export interface CanvasTheme {
  id: ThemeId;
  name: string;
  shortName: string;
  isDark: boolean;
  swatchBg: string;
  swatchInk: string;
  swatchAccent: string;
  canvas: {
    background: string;
    grid: string;
    gridDot: string;
    surface: string;
    surfaceAlt: string;
    surfaceHover: string;
    ink: string;
    mutedInk: string;
    subtleInk: string;
    accent: string;
    accentSoft: string;
    primaryBtnBg: string;
    primaryBtnHover: string;
    primaryBtnText: string;
    secondaryAccent: string;
    positive: string;
    warning: string;
    danger: string;
    chartPalette: string[];
    inputBg: string;
    tooltipBg: string;
    tooltipText: string;
  };
  chrome: {
    islandBg: string;
    islandBorder: string;
    islandShadow: string;
    pillBg: string;
    hoverBg: string;
    activeBg: string;
    activeText: string;
    activeBorder: string;
    text: string;
    mutedText: string;
    divider: string;
    primaryBg: string;
    primaryHover: string;
    primaryText: string;
    primaryBorder: string;
    inputBg: string;
    inputBorder: string;
    kbdBg: string;
    kbdBorder: string;
  };
}

export const THEMES: Record<ThemeId, CanvasTheme> = {
  light: {
    id: 'light',
    name: 'Skritch Paper',
    shortName: 'Light',
    isDark: false,
    swatchBg: '#FFFFFF',
    swatchInk: '#1B1B1F',
    swatchAccent: '#FFE599',
    canvas: {
      background: '#FFFFFF',
      grid: '#F4F2EC',
      gridDot: '#E3E0D6',
      surface: '#FFFFFF',
      surfaceAlt: '#FAF9F5',
      surfaceHover: '#FFF4D2',
      ink: '#1B1B1F',
      mutedInk: '#6B6A72',
      subtleInk: '#C4BFAF',
      accent: '#D99B1C',
      accentSoft: '#FFE599',
      primaryBtnBg: '#FFE599',
      primaryBtnHover: '#F7D774',
      primaryBtnText: '#1B1B1F',
      secondaryAccent: '#D97757',
      positive: '#2F9E44',
      warning: '#E5A92E',
      danger: '#E03131',
      chartPalette: ['#E5A92E', '#2F9E44', '#1971C2', '#D97757', '#D99B1C', '#846358'],
      inputBg: '#FDFCF9',
      tooltipBg: '#1B1B1F',
      tooltipText: '#FFFFFF',
    },
    chrome: {
      islandBg: '#FFFFFF',
      islandBorder: 'rgba(27, 27, 31, 0.1)',
      islandShadow: '0 1px 4px rgba(27, 27, 31, 0.07), 0 0 0 1px rgba(27, 27, 31, 0.08)',
      pillBg: '#F4F2EC',
      hoverBg: '#FFF4D2',
      activeBg: '#FFE599',
      activeText: '#1B1B1F',
      activeBorder: '#E5A92E',
      text: '#1B1B1F',
      mutedText: '#6E6D75',
      divider: 'rgba(27, 27, 31, 0.1)',
      primaryBg: '#FFE599',
      primaryHover: '#F7D774',
      primaryText: '#1B1B1F',
      primaryBorder: '#1B1B1F',
      inputBg: '#FAF9F5',
      inputBorder: 'rgba(27, 27, 31, 0.15)',
      kbdBg: '#F4F2EC',
      kbdBorder: 'rgba(27, 27, 31, 0.16)',
    },
  },
  dark: {
    id: 'dark',
    name: 'Matte Chalkboard',
    shortName: 'Dark',
    isDark: true,
    swatchBg: '#121212',
    swatchInk: '#F4F4F2',
    swatchAccent: '#FFE599',
    canvas: {
      background: '#121214',
      grid: '#222227',
      gridDot: '#2E2E35',
      surface: '#1A1A1F',
      surfaceAlt: '#222228',
      surfaceHover: '#2E2A1E',
      ink: '#F4F4F2',
      mutedInk: '#A3A3AE',
      subtleInk: '#555562',
      accent: '#FFE599',
      accentSoft: '#4A3D1C',
      primaryBtnBg: '#FFE599',
      primaryBtnHover: '#F7D774',
      primaryBtnText: '#1B1B1F',
      secondaryAccent: '#FF7B57',
      positive: '#51CF66',
      warning: '#FFE599',
      danger: '#FF5A52',
      chartPalette: ['#FFE599', '#FF7B57', '#51CF66', '#66D9E8', '#E5A92E', '#F7D774'],
      inputBg: '#16161B',
      tooltipBg: '#F4F4F2',
      tooltipText: '#121214',
    },
    chrome: {
      islandBg: '#222227',
      islandBorder: 'rgba(255, 255, 255, 0.1)',
      islandShadow: '0 2px 8px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.08)',
      pillBg: '#2C2C33',
      hoverBg: '#363124',
      activeBg: '#FFE599',
      activeText: '#1B1B1F',
      activeBorder: '#E5A92E',
      text: '#F4F4F2',
      mutedText: '#A0A0AC',
      divider: 'rgba(255, 255, 255, 0.1)',
      primaryBg: '#FFE599',
      primaryHover: '#F7D774',
      primaryText: '#1B1B1F',
      primaryBorder: '#1B1B1F',
      inputBg: '#17171C',
      inputBorder: 'rgba(255, 255, 255, 0.15)',
      kbdBg: '#2A2A32',
      kbdBorder: 'rgba(255, 255, 255, 0.16)',
    },
  },
  blueprint: {
    id: 'blueprint',
    name: 'Architect Blueprint',
    shortName: 'Blueprint',
    isDark: true,
    swatchBg: '#0A1628',
    swatchInk: '#E6F4FF',
    swatchAccent: '#38BDF8',
    canvas: {
      background: '#0A1628',
      grid: '#162B4D',
      gridDot: '#1F3B68',
      surface: '#0E1E36',
      surfaceAlt: '#132746',
      surfaceHover: '#193259',
      ink: '#E6F4FF',
      mutedInk: '#8DB6DB',
      subtleInk: '#3B5E8C',
      accent: '#38BDF8',
      accentSoft: '#16385C',
      primaryBtnBg: '#FFE599',
      primaryBtnHover: '#F7D774',
      primaryBtnText: '#1B1B1F',
      secondaryAccent: '#F59E0B',
      positive: '#34D399',
      warning: '#FFE599',
      danger: '#FB7185',
      chartPalette: ['#38BDF8', '#FFE599', '#34D399', '#FBBF24', '#7DD3FC', '#FB7185'],
      inputBg: '#0A182D',
      tooltipBg: '#E6F4FF',
      tooltipText: '#0A1628',
    },
    chrome: {
      islandBg: '#102038',
      islandBorder: 'rgba(56, 189, 248, 0.22)',
      islandShadow: '0 2px 10px rgba(3, 10, 22, 0.45), 0 0 0 1px rgba(56, 189, 248, 0.16)',
      pillBg: '#162B4D',
      hoverBg: '#1B355E',
      activeBg: '#1E4273',
      activeText: '#7DD3FC',
      activeBorder: '#38BDF8',
      text: '#E6F4FF',
      mutedText: '#84A9CC',
      divider: 'rgba(56, 189, 248, 0.18)',
      primaryBg: '#FFE599',
      primaryHover: '#F7D774',
      primaryText: '#1B1B1F',
      primaryBorder: '#1B1B1F',
      inputBg: '#0B182C',
      inputBorder: 'rgba(56, 189, 248, 0.28)',
      kbdBg: '#152B4A',
      kbdBorder: 'rgba(56, 189, 248, 0.28)',
    },
  },
  sketchbook: {
    id: 'sketchbook',
    name: 'Warm Sketchbook',
    shortName: 'Sketchbook',
    isDark: false,
    swatchBg: '#F4ECD8',
    swatchInk: '#2C241E',
    swatchAccent: '#E5A92E',
    canvas: {
      background: '#F4ECD8',
      grid: '#E6DAC0',
      gridDot: '#D6C6A5',
      surface: '#FAF4E6',
      surfaceAlt: '#EFE5CE',
      surfaceHover: '#FFF4D2',
      ink: '#1B1B1F',
      mutedInk: '#786858',
      subtleInk: '#B5A68E',
      accent: '#C2820A',
      accentSoft: '#FFE599',
      primaryBtnBg: '#FFE599',
      primaryBtnHover: '#F7D774',
      primaryBtnText: '#1B1B1F',
      secondaryAccent: '#4D7C59',
      positive: '#2E7D32',
      warning: '#C27803',
      danger: '#B91C1C',
      chartPalette: ['#E5A92E', '#4D7C59', '#7C5A3C', '#C27803', '#3F6280', '#9A3412'],
      inputBg: '#FCF8EE',
      tooltipBg: '#1B1B1F',
      tooltipText: '#FAF4E6',
    },
    chrome: {
      islandBg: '#FBF6EA',
      islandBorder: 'rgba(44, 36, 30, 0.12)',
      islandShadow: '0 1px 4px rgba(44, 36, 30, 0.08), 0 0 0 1px rgba(44, 36, 30, 0.08)',
      pillBg: '#ECE1C9',
      hoverBg: '#FFF4D2',
      activeBg: '#FFE599',
      activeText: '#1B1B1F',
      activeBorder: '#E5A92E',
      text: '#1B1B1F',
      mutedText: '#786858',
      divider: 'rgba(44, 36, 30, 0.12)',
      primaryBg: '#FFE599',
      primaryHover: '#F7D774',
      primaryText: '#1B1B1F',
      primaryBorder: '#1B1B1F',
      inputBg: '#F4ECD8',
      inputBorder: 'rgba(44, 36, 30, 0.18)',
      kbdBg: '#EFE5CE',
      kbdBorder: 'rgba(44, 36, 30, 0.18)',
    },
  },
};

export const THEME_LIST: CanvasTheme[] = [
  THEMES.light,
  THEMES.dark,
  THEMES.blueprint,
  THEMES.sketchbook,
];
