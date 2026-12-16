export interface Theme {
  id: string;
  name: string;
  icon: string;
  isLight: boolean;
  bgGradient: string;
  cardBg: string;
  accent: string;
  accentText: string;
  /** 精確三層漸層色碼 [頂部, 中層, 底部] */
  previewColors: [string, string, string];
  accentHex: string;
  /** 陽光暖光強度 (0 ~ 1) */
  warmGlow: number;
}

export interface CustomThemeColors {
  enabled: boolean;
  bgFrom: string;
  bgVia: string;
  bgTo: string;
  accentHex: string;
  warmGlow: number; // 0 to 1
}

/** 使用者專屬精選 6 色暖陽色票 (YA! STUDIO Palette) */
export const STUDIO_SWATCHES = [
  { name: '溫柔蜜桃', hex: '#ECBDAD' },
  { name: '暖陽奶油', hex: '#EED3BE' },
  { name: '焦糖奶茶', hex: '#D2A48D' },
  { name: '燕麥拿鐵', hex: '#E6D3C2' },
  { name: '暖杏橘陽', hex: '#E6B08C' },
  { name: '蜂蜜奶霜', hex: '#EFCAB0' },
] as const;

export const DEFAULT_CUSTOM_COLORS: CustomThemeColors = {
  enabled: false,
  bgFrom: '#FDF5EE',
  bgVia: '#EED3BE',
  bgTo: '#EFCAB0',
  accentHex: '#D2A48D',
  warmGlow: 0.5,
};

/** 自動偵測色碼是否屬於淺色系（決定文字使用深可可棕或純白色） */
export function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58;
}

export const THEMES: Theme[] = [
  {
    id: 'sunlight',
    name: '暖陽奶油',
    icon: '☀️',
    isLight: true,
    bgGradient: 'from-[#FDF5EE] via-[#EED3BE] to-[#EFCAB0]',
    cardBg: 'bg-white/75 border-[#D2A48D]/40',
    accent: 'bg-[#D2A48D] hover:bg-[#c59279]',
    accentText: 'text-[#8C5A3C]',
    previewColors: ['#FDF5EE', '#EED3BE', '#EFCAB0'],
    accentHex: '#D2A48D',
    warmGlow: 0.55,
  },
  {
    id: 'sunset',
    name: '溫柔蜜桃',
    icon: '🍑',
    isLight: true,
    bgGradient: 'from-[#FDF4F0] via-[#ECBDAD] to-[#EFCAB0]',
    cardBg: 'bg-white/75 border-[#ECBDAD]/60',
    accent: 'bg-[#D2A48D] hover:bg-[#c59279]',
    accentText: 'text-[#9A5B47]',
    previewColors: ['#FDF4F0', '#ECBDAD', '#EFCAB0'],
    accentHex: '#E6B08C',
    warmGlow: 0.5,
  },
  {
    id: 'apricot',
    name: '暖杏日光',
    icon: '🍊',
    isLight: true,
    bgGradient: 'from-[#FEF7F0] via-[#EFCAB0] to-[#E6B08C]',
    cardBg: 'bg-white/75 border-[#E6B08C]/55',
    accent: 'bg-[#C9855C] hover:bg-[#b8734b]',
    accentText: 'text-[#9C5731]',
    previewColors: ['#FEF7F0', '#EFCAB0', '#E6B08C'],
    accentHex: '#E6B08C',
    warmGlow: 0.6,
  },
  {
    id: 'latte',
    name: '燕麥拿鐵',
    icon: '☕',
    isLight: true,
    bgGradient: 'from-[#FAF6F2] via-[#E6D3C2] to-[#D2A48D]',
    cardBg: 'bg-white/78 border-[#D2A48D]/45',
    accent: 'bg-[#B07D62] hover:bg-[#9c6a50]',
    accentText: 'text-[#6F4E37]',
    previewColors: ['#FAF6F2', '#E6D3C2', '#D2A48D'],
    accentHex: '#D2A48D',
    warmGlow: 0.4,
  },
  {
    id: 'midnight',
    name: '午夜黑膠',
    icon: '🌙',
    isLight: false,
    bgGradient: 'from-zinc-900 via-neutral-900 to-black',
    cardBg: 'bg-zinc-900/80 border-zinc-800',
    accent: 'bg-indigo-600 hover:bg-indigo-500',
    accentText: 'text-indigo-400',
    previewColors: ['#27272a', '#171717', '#000000'],
    accentHex: '#6366f1',
    warmGlow: 0.15,
  },
];
