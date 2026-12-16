import React, { useMemo } from 'react';
import type { MusicDiaryEntry } from '../types/diary';

interface DiaryBookshelfCardProps {
  diaries: MusicDiaryEntry[];
  onOpenDiary: (tab?: 'write' | 'calendar' | 'list') => void;
}

interface MonthBook {
  key: string;
  year: string;
  month: string;
  count: number;
  spineColor: string;
  bandColor: string;
  tilted?: boolean;
}

const BOOK_PALETTES = [
  { spine: 'linear-gradient(180deg, #F6E6D4 0%, #E7CEB5 100%)', band: '#B97B57' },
  { spine: 'linear-gradient(180deg, #F2D8C7 0%, #E2BEA6 100%)', band: '#A66A4A' },
  { spine: 'linear-gradient(180deg, #EFE2D2 0%, #DDC4AB 100%)', band: '#9E6B4B' },
  { spine: 'linear-gradient(180deg, #F4DEC8 0%, #E4C3A3 100%)', band: '#B5784A' },
  { spine: 'linear-gradient(180deg, #E8D5C4 0%, #D5B8A0 100%)', band: '#8E5B42' },
];

export const DiaryBookshelfCard: React.FC<DiaryBookshelfCardProps> = ({
  diaries,
  onOpenDiary,
}) => {
  // 僅依「實際有填寫日記的年/月」動態產生書架上的精裝日記本（依最新月份排到最舊）
  const monthBooks = useMemo<MonthBook[]>(() => {
    const countsByMonth = new Map<string, number>();
    diaries.forEach((entry) => {
      const ym = entry.dateKey?.slice(0, 7);
      if (ym && /^\d{4}-\d{2}$/.test(ym)) {
        countsByMonth.set(ym, (countsByMonth.get(ym) || 0) + 1);
      }
    });

    const sortedMonths = Array.from(countsByMonth.entries()).sort((a, b) =>
      b[0].localeCompare(a[0])
    );

    return sortedMonths.map(([key, count], idx) => {
      const [year, month] = key.split('-');
      const palette = BOOK_PALETTES[idx % BOOK_PALETTES.length];
      return {
        key,
        year,
        month,
        count,
        spineColor: palette.spine,
        bandColor: palette.band,
        tilted: sortedMonths.length >= 3 && idx === sortedMonths.length - 1,
      };
    });
  }, [diaries]);

  return (
    <section className="w-full rounded-3xl bg-zinc-900/90 border border-zinc-800/80 backdrop-blur-xl p-4 sm:p-5 shadow-xl relative overflow-hidden">
      {/* 頂部標題列：📖 音樂日記 › ＋ 快速寫下今天 */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <button
          type="button"
          onClick={() => onOpenDiary('calendar')}
          className="group flex items-center gap-2 text-left transition"
          title="打開完整音樂日記本"
        >
          <span className="text-lg">📖</span>
          <h2 className="text-sm sm:text-base font-bold tracking-wide text-white group-hover:text-amber-400 transition flex items-center gap-1">
            <span>音樂日記</span>
            <span className="text-xs opacity-70 group-hover:translate-x-0.5 transition-transform">
              ›
            </span>
          </h2>
          {monthBooks.length > 0 && (
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
              {monthBooks.length} 本・共 {diaries.length} 篇
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onOpenDiary('write')}
          className="munote-tab-active px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#B97B57] text-white shadow-sm hover:opacity-90 transition active:scale-95 flex items-center gap-1"
        >
          <span>✍️</span>
          <span>寫今天的心情</span>
        </button>
      </div>

      {/* 手繪質感木頭書架區：小盆栽 ＋ 實際有寫日記的月份精裝書脊 ＋ 香水瓶 ＋ 暖光蘑菇檯燈 */}
      <div className="relative pt-3 pb-2 px-2 sm:px-4">
        <div className="flex items-end justify-between gap-3 sm:gap-4 min-h-[126px]">
          {/* 左側裝飾：暖心小盆栽 */}
          <div className="hidden sm:flex flex-col items-center shrink-0 mb-0.5" aria-hidden="true">
            <svg className="w-12 h-16" viewBox="0 0 64 84" fill="none">
              <path
                d="M32 42 C32 28, 20 22, 18 14 C28 14, 34 22, 33 34"
                fill="#7AA874"
                stroke="#4D6E48"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M33 42 C33 26, 46 20, 48 12 C38 12, 32 20, 33 34"
                fill="#92BE8B"
                stroke="#4D6E48"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <rect
                x="16"
                y="42"
                width="32"
                height="9"
                rx="3.5"
                fill="#D49A79"
                stroke="#7B4E37"
                strokeWidth="2"
              />
              <path
                d="M19 51 L45 51 L41 78 C40.7 80 39 81 37 81 L27 81 C25 81 23.3 80 23 78 Z"
                fill="#C48563"
                stroke="#7B4E37"
                strokeWidth="2"
              />
              <circle cx="32" cy="65" r="3.5" fill="#F6E5D4" opacity="0.85" />
            </svg>
          </div>

          {/* 中央主角：僅擺放實際有填寫日記的年/月精裝日記本 */}
          <div className="flex items-end justify-center gap-2 sm:gap-2.5 flex-1 overflow-x-auto no-scrollbar py-1 px-2">
            {monthBooks.length > 0 ? (
              monthBooks.map((book) => (
                <button
                  key={book.key}
                  type="button"
                  onClick={() => onOpenDiary('calendar')}
                  className={`group/book relative flex flex-col items-center justify-between w-12 sm:w-[54px] h-[112px] sm:h-[118px] shrink-0 rounded-t-lg rounded-b-[3px] border border-[#8D6247]/70 shadow-md transition-all duration-300 hover:-translate-y-2.5 hover:shadow-xl active:scale-95 ${
                    book.tilted ? 'origin-bottom rotate-[13deg] ml-2 hover:rotate-[5deg]' : ''
                  }`}
                  style={{ background: book.spineColor }}
                  title={`點擊從書架取下 ${book.year} 年 ${book.month} 月音樂日記（共 ${book.count} 篇）`}
                >
                  {/* 書脊上緣雙線壓紋 */}
                  <div className="w-full pt-2 px-1.5 space-y-1">
                    <div
                      className="w-full h-[2px] rounded-full opacity-75"
                      style={{ backgroundColor: book.bandColor }}
                    />
                    <div
                      className="w-3/4 mx-auto h-[1.5px] rounded-full opacity-50"
                      style={{ backgroundColor: book.bandColor }}
                    />
                  </div>

                  {/* 高對比年/月與篇數標示 */}
                  <div className="flex flex-col items-center leading-tight px-1">
                    <span
                      className="text-[10px] font-mono font-bold tracking-tight"
                      style={{ color: '#5A3622' }}
                    >
                      {book.year}
                    </span>
                    <span
                      className="text-[13px] font-black font-mono"
                      style={{ color: '#2B160B' }}
                    >
                      {book.month}月
                    </span>
                    <span
                      className="mt-1 px-1.5 py-[1px] rounded-full text-[9px] font-bold shadow-sm"
                      style={{ backgroundColor: '#7E4B32', color: '#FFF9F2' }}
                    >
                      {book.count} 篇
                    </span>
                  </div>

                  {/* 書脊下緣壓紋 */}
                  <div className="w-full pb-2 px-1.5 space-y-1">
                    <div
                      className="w-3/4 mx-auto h-[1.5px] rounded-full opacity-50"
                      style={{ backgroundColor: book.bandColor }}
                    />
                    <div
                      className="w-full h-[2px] rounded-full opacity-75"
                      style={{ backgroundColor: book.bandColor }}
                    />
                  </div>
                </button>
              ))
            ) : (
              /* 尚未填寫任何日記時的暖心空書架提示 */
              <div className="flex flex-col items-center justify-center text-center py-3 px-4 gap-2">
                <p className="text-xs sm:text-sm font-semibold text-zinc-200">
                  書架目前空空的，等你放上第一本月份音樂日記 ✨
                </p>
                <p className="text-[11px] text-zinc-400">
                  每寫下一篇心情日記，就會在書架上自動收藏該年／月的專屬精裝本
                </p>
                <button
                  type="button"
                  onClick={() => onOpenDiary('write')}
                  className="mt-0.5 px-3.5 py-1.5 rounded-full text-xs font-bold border border-[#C88C68]/60 bg-[#B97B57]/15 hover:bg-[#B97B57]/25 text-amber-300 transition active:scale-95"
                >
                  + 寫下第一篇音樂日記
                </button>
              </div>
            )}
          </div>

          {/* 右側裝飾：復古香水瓶 ＋ 暖光蘑菇桌燈 */}
          <div className="hidden sm:flex items-end gap-2 shrink-0 mb-0.5" aria-hidden="true">
            <svg className="w-10 h-14" viewBox="0 0 48 68" fill="none">
              <rect
                x="18"
                y="6"
                width="12"
                height="9"
                rx="2"
                fill="#D4B499"
                stroke="#75503A"
                strokeWidth="1.8"
              />
              <rect
                x="21"
                y="15"
                width="6"
                height="5"
                fill="#E8D2BE"
                stroke="#75503A"
                strokeWidth="1.6"
              />
              <rect
                x="9"
                y="20"
                width="30"
                height="44"
                rx="6"
                fill="#FFF8F0"
                fillOpacity="0.92"
                stroke="#75503A"
                strokeWidth="1.8"
              />
              <rect
                x="15"
                y="32"
                width="18"
                height="18"
                rx="2"
                fill="#F2D8C2"
                stroke="#A87455"
                strokeWidth="1.2"
              />
              <path
                d="M19 39 H29 M21 44 H27"
                stroke="#75503A"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </svg>

            <div className="relative">
              <div
                className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 w-14 h-14 rounded-full blur-md opacity-45"
                style={{ background: 'radial-gradient(circle, #FDE68A 0%, transparent 72%)' }}
              />
              <svg className="w-12 h-16 relative z-10" viewBox="0 0 60 80" fill="none">
                <path
                  d="M10 38 C10 18, 50 18, 50 38 Z"
                  fill="#F7DEC4"
                  stroke="#75503A"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <rect
                  x="25"
                  y="38"
                  width="10"
                  height="30"
                  rx="3"
                  fill="#E8C6A8"
                  stroke="#75503A"
                  strokeWidth="2"
                />
                <path
                  d="M17 68 H43 C44.5 68 45 72 43 74 H17 C15 72 15.5 68 17 68 Z"
                  fill="#D2A48D"
                  stroke="#75503A"
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* 溫潤木質書架層板 */}
        <div
          className="w-full h-3 rounded-full shadow-md border border-[#8A5A3E]/50"
          style={{
            background: 'linear-gradient(180deg, #C79673 0%, #9E6B4B 100%)',
          }}
        />
      </div>
    </section>
  );
};
