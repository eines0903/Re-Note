import type { MoodId, MoodPalette } from '../types/diary';

export const MOOD_PALETTES: MoodPalette[] = [
  {
    id: 'healing',
    label: '療癒放鬆',
    icon: '🌿',
    colorHex: '#34d399',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    activeClass: 'bg-emerald-500/25 text-emerald-200 border-emerald-400 ring-2 ring-emerald-500/30',
    themeId: 'latte',
    warmQuote: '放慢呼吸，讓黑膠的旋律輕輕接住今天的疲憊。',
  },
  {
    id: 'focus',
    label: '專注讀書',
    icon: '📖',
    colorHex: '#60a5fa',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    activeClass: 'bg-sky-500/25 text-sky-200 border-sky-400 ring-2 ring-sky-500/30',
    themeId: 'midnight',
    warmQuote: '專心前行的每一分鐘，都有溫柔的音樂陪在角落。',
  },
  {
    id: 'midnight',
    label: '深夜獨白',
    icon: '🌙',
    colorHex: '#a78bfa',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    activeClass: 'bg-violet-500/25 text-violet-200 border-violet-400 ring-2 ring-violet-500/30',
    themeId: 'lavender',
    warmQuote: '夜深了，把說不出口的心情交給這張旋轉的黑膠吧。',
  },
  {
    id: 'warm',
    label: '溫暖陽光',
    icon: '☀️',
    colorHex: '#fbbf24',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    activeClass: 'bg-amber-500/25 text-amber-200 border-amber-400 ring-2 ring-amber-500/30',
    themeId: 'sunlight',
    warmQuote: '今天也辛苦了，留下一句小日記，記住此刻的微光。',
  },
  {
    id: 'nostalgia',
    label: '懷舊想念',
    icon: '🍂',
    colorHex: '#fb7185',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    activeClass: 'bg-rose-500/25 text-rose-200 border-rose-400 ring-2 ring-rose-500/30',
    themeId: 'latte',
    warmQuote: '音樂是時間的膠囊，總有一天這首歌會帶你回到此刻。',
  },
  {
    id: 'joy',
    label: '輕快雀躍',
    icon: '✨',
    colorHex: '#f472b6',
    badgeClass: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
    activeClass: 'bg-pink-500/25 text-pink-200 border-pink-400 ring-2 ring-pink-500/30',
    themeId: 'sunset',
    warmQuote: '好心情值得被收藏，把今天閃閃發光的瞬間寫下來吧！',
  },
];

export const getMoodPalette = (moodId: MoodId): MoodPalette => {
  return MOOD_PALETTES.find((m) => m.id === moodId) || MOOD_PALETTES[0];
};

export const MINI_PLAYER_WARM_QUOTES: string[] = [
  '🎵 音樂是人類帶有溫度的日記，今天過得還好嗎？',
  '☕ 寫報告辛苦了，記得喝口水、伸個懶腰喔。',
  '💿 零廣告的純淨時光，好好享受此刻的旋律吧。',
  '🌿 喜歡這首歌的話，別忘了幫它寫下一句今日心情。',
  '✨ 每一首反覆循環的歌，都藏著一段專屬的故事。',
];
