import React, { useState, useMemo, useEffect } from 'react';
import type { SongItem } from '../types/song';
import type { MoodId, MusicDiaryEntry } from '../types/diary';
import { MOOD_PALETTES, getMoodPalette } from '../constants/moods';
import { exportDiariesToCSV, exportDiariesToMarkdown } from '../utils/memoryCardExport';

interface MusicDiaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSong: SongItem | null;
  allSongs: SongItem[];
  diaries: MusicDiaryEntry[];
  onSaveDiary: (entry: MusicDiaryEntry, applyMoodTheme?: string) => Promise<void>;
  onDeleteDiary: (id: string) => Promise<void>;
  onPlaySongById: (songId: string) => void;
  initialTab?: 'write' | 'calendar' | 'list';
}

const getTodayKey = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const MusicDiaryModal: React.FC<MusicDiaryModalProps> = ({
  isOpen,
  onClose,
  currentSong,
  allSongs,
  diaries,
  onSaveDiary,
  onDeleteDiary,
  onPlaySongById,
  initialTab = 'write',
}) => {
  const [activeTab, setActiveTab] = useState<'write' | 'calendar' | 'list'>(initialTab);
  const [selectedMood, setSelectedMood] = useState<MoodId>('warm');
  const [note, setNote] = useState('');
  const [dateKey, setDateKey] = useState<string>(getTodayKey);
  const [syncMoodTheme, setSyncMoodTheme] = useState<boolean>(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saveToast, setSaveToast] = useState<string>('');
  const [isClosing, setIsClosing] = useState(false);

  // 日曆視角狀態
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(getTodayKey);

  // 回憶清單篩選狀態
  const [filterMood, setFilterMood] = useState<MoodId | 'all'>('all');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setSaveToast('');
      setIsClosing(false);
    }
  }, [isOpen, initialTab]);

  const handleCloseBook = () => {
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 260);
  };

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) handleCloseBook();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen]);

  // 依日期分組的日記 Map
  const diariesByDate = useMemo(() => {
    const map = new Map<string, MusicDiaryEntry[]>();
    for (const d of diaries) {
      const list = map.get(d.dateKey) || [];
      list.push(d);
      map.set(d.dateKey, list);
    }
    return map;
  }, [diaries]);

  // 當月日曆格線
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dateKey: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ dateKey: null, dayNum: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({ dateKey: key, dayNum: day });
    }
    return cells;
  }, [calendarMonth]);

  const filteredDiaries = useMemo(() => {
    if (filterMood === 'all') return diaries;
    return diaries.filter((d) => d.mood === filterMood);
  }, [diaries, filterMood]);

  const selectedDayEntries = diariesByDate.get(selectedCalendarDate) || [];
  const songIdSet = useMemo(() => new Set(allSongs.map((s) => s.id)), [allSongs]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) {
      alert('請寫下一句今天的心情或聽歌感受喔！');
      return;
    }

    const now = Date.now();
    const existing = editingId ? diaries.find((d) => d.id === editingId) : null;
    const moodPalette = getMoodPalette(selectedMood);

    const entry: MusicDiaryEntry = {
      id: existing?.id || `diary_${now}_${Math.random().toString(36).slice(2, 7)}`,
      dateKey,
      monthKey: dateKey.slice(0, 7),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      songId: existing?.songId || currentSong?.id || '',
      songTitle: existing?.songTitle || currentSong?.title || '今日靜謐時光',
      songArtist: existing?.songArtist || currentSong?.artist || 'Re:Note',
      songCoverUrl: existing?.songCoverUrl || currentSong?.coverUrl || '',
      mood: selectedMood,
      note: note.trim(),
    };

    await onSaveDiary(entry, syncMoodTheme ? moodPalette.themeId : undefined);
    setNote('');
    setEditingId(null);
    setSelectedCalendarDate(dateKey);
    setSaveToast(
      syncMoodTheme
        ? `✨ 已寫進這一頁日記，並為您換上「${moodPalette.label}」氛圍色調！`
        : '✨ 已將這頁心情好好夾進日記本裡！'
    );
    setTimeout(() => setSaveToast(''), 3500);
  };

  const handleEditEntry = (entry: MusicDiaryEntry) => {
    setEditingId(entry.id);
    setDateKey(entry.dateKey);
    setSelectedMood(entry.mood);
    setNote(entry.note);
    setActiveTab('write');
  };

  const calendarTitle = `${calendarMonth.getFullYear()} 年 ${calendarMonth.getMonth() + 1} 月`;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-3 sm:p-6 bg-[#24160d]/70 backdrop-blur-md select-none diary-stage"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseBook();
      }}
    >
      {/* 頂部木質小書架裝飾（營造「剛從書架上取下日記本」的視覺故事感） */}
      <div className="hidden sm:flex items-end justify-center gap-1.5 mb-2 opacity-90 pointer-events-none">
        <div className="w-4 h-7 rounded-t-sm bg-[#ECBDAD] border border-[#8E5B42]/40 shadow" />
        <div className="w-5 h-9 rounded-t-sm bg-[#E6D3C2] border border-[#8E5B42]/40 shadow" />
        <div className="w-4 h-8 rounded-t-sm bg-[#E6B08C] border border-[#8E5B42]/40 shadow" />
        <div className="w-6 h-8 rounded-t-sm border-2 border-dashed border-[#F6DFC2]/50 bg-black/15 flex items-center justify-center text-[9px] text-[#F6DFC2]">
          ↑
        </div>
        <div className="w-5 h-9 rounded-t-sm bg-[#D2A48D] border border-[#8E5B42]/40 shadow" />
        <div className="w-4 h-7 rounded-t-sm bg-[#EED3BE] border border-[#8E5B42]/40 shadow" />
      </div>
      <div className="hidden sm:block w-56 h-1.5 rounded-full bg-gradient-to-r from-[#6B4226] via-[#8E5B42] to-[#6B4226] shadow-lg mb-3 pointer-events-none" />

      {/* 真實精裝日記本主體（帶從書架滑下動畫） */}
      <div
        className={`relative w-full max-w-4xl max-h-[84vh] rounded-[26px] p-2.5 sm:p-3.5 bg-gradient-to-br from-[#9E6A4F] via-[#86543C] to-[#6B402C] shadow-[0_28px_70px_rgba(24,12,5,0.65)] border-2 border-[#B9856A]/60 flex flex-col transition-all duration-300 ${
          isClosing
            ? 'opacity-0 -translate-y-24 scale-75'
            : 'diary-book-enter'
        }`}
      >
        {/* 絲質書籤緞帶 */}
        <div
          className="absolute -top-2 right-12 w-5 h-12 bg-gradient-to-b from-[#C8644B] to-[#9E4530] shadow-md z-30 pointer-events-none"
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)' }}
        />

        {/* 3D 翻開精裝封面覆蓋層（開啟時自動向左翻開消失） */}
        <div className="diary-cover-overlay absolute inset-2.5 sm:inset-3.5 z-40 rounded-2xl bg-gradient-to-br from-[#C48B6E] via-[#A97156] to-[#8C573E] border-2 border-[#F3D9BE]/60 shadow-2xl flex flex-col items-center justify-center p-8 text-center">
          <div className="w-full h-full border border-[#F3D9BE]/50 rounded-xl flex flex-col items-center justify-center gap-3 p-6">
            <span className="text-4xl drop-shadow">📔</span>
            <p className="text-xs tracking-[0.35em] uppercase text-[#FCE9D5] font-semibold">
              MUSIC DIARY
            </p>
            <h2 className="text-2xl sm:text-3xl font-black tracking-widest text-[#FFF8F0] drop-shadow">
              Re:Note 音樂日記本
            </h2>
            <p className="text-xs text-[#F5DEC6] mt-1">
              把每一天的旋律與心情，溫柔收藏在紙頁裡
            </p>
          </div>
        </div>

        {/* 攤開的真實雙頁奶油紙張 */}
        <div className="diary-pages-reveal relative flex-1 min-h-0 rounded-2xl bg-[#FBF6EE] text-[#2C1D13] shadow-inner overflow-hidden flex flex-col border border-[#D8B89E]">
          {/* 書本頂部頁籤列 */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[#F3E6D8] border-b border-[#DEC2AA]">
            <div className="flex items-center gap-2">
              <span className="text-lg">📔</span>
              <div>
                <h2 className="text-sm sm:text-base font-black text-[#2C1D13] tracking-wide">
                  Re:Note 音樂日記本
                </h2>
                <p className="text-[11px] text-[#6E503B]">
                  已收藏 {diaries.length} 篇有溫度的聲音回憶
                </p>
              </div>
            </div>

            {/* 紙本索引分頁書籤 */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('write')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                  activeTab === 'write'
                    ? 'bg-[#8E5B42] text-[#FFF9F2] border-[#754832] shadow-sm'
                    : 'bg-[#FAF2E8] text-[#5C402D] border-[#D7B99F] hover:bg-[#EFE0CE]'
                }`}
              >
                ✍️ {editingId ? '編輯這頁' : '寫今日心情'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                  activeTab === 'calendar'
                    ? 'bg-[#8E5B42] text-[#FFF9F2] border-[#754832] shadow-sm'
                    : 'bg-[#FAF2E8] text-[#5C402D] border-[#D7B99F] hover:bg-[#EFE0CE]'
                }`}
              >
                📅 音樂日曆
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                  activeTab === 'list'
                    ? 'bg-[#8E5B42] text-[#FFF9F2] border-[#754832] shadow-sm'
                    : 'bg-[#FAF2E8] text-[#5C402D] border-[#D7B99F] hover:bg-[#EFE0CE]'
                }`}
              >
                📖 回憶手記
              </button>
            </div>
          </div>

          {/* 書頁中縫陰影 (桌面雙頁模式) */}
          <div className="relative flex-1 overflow-y-auto">
            {activeTab === 'write' && (
              <form
                onSubmit={handleSubmit}
                className="grid grid-cols-1 md:grid-cols-12 min-h-[430px] relative"
              >
                {/* 中央書脊立體陰影 */}
                <div className="hidden md:block pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-10 diary-spine-shadow z-10" />

                {/* 左頁：拍立得單曲快照 ＋ 情緒色票貼紙 */}
                <div className="md:col-span-5 p-5 sm:p-6 bg-[#FAF2E6] border-b md:border-b-0 md:border-r border-[#E2C8B2] flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold tracking-widest uppercase text-[#8C5A3C]">
                        PAGE · 今日配樂
                      </span>
                      <input
                        type="date"
                        value={dateKey}
                        onChange={(e) => setDateKey(e.target.value)}
                        className="bg-white/90 border border-[#D2A48D] rounded-lg px-2 py-1 text-xs font-semibold text-[#3B2618] outline-none focus:border-[#8E5B42]"
                      />
                    </div>

                    {/* 拍立得相框卡片 */}
                    <div className="bg-white p-3 pb-4 rounded-xl shadow-md border border-[#E6D3C2] rotate-[-1deg] hover:rotate-0 transition-transform">
                      <div className="flex items-center gap-3">
                        {currentSong?.coverUrl ? (
                          <img
                            src={currentSong.coverUrl}
                            alt=""
                            className="w-16 h-16 rounded-lg object-cover border border-[#E6D3C2] shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-lg bg-[#EED3BE] flex items-center justify-center text-2xl shrink-0">
                            💿
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold text-[#9C5731]">
                            {editingId ? '正在修改這段回憶' : '此刻轉動中的黑膠'}
                          </p>
                          <p className="text-sm font-black text-[#2C1D13] truncate">
                            {currentSong?.title || '今日靜謐時光'}
                          </p>
                          <p className="text-xs text-[#6E503B] truncate">
                            {currentSong?.artist || 'Re:Note'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* 情緒色票貼紙區 */}
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-[#4A3222]">
                        貼上今天的心情色票：
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {MOOD_PALETTES.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSelectedMood(m.id)}
                            className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
                              selectedMood === m.id
                                ? 'bg-[#8E5B42] text-[#FFF8F0] border-[#70442F] shadow-sm'
                                : 'bg-white/80 border-[#D9BFA8] text-[#4A3222] hover:bg-[#F3E4D5]'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                              style={{ backgroundColor: m.colorHex }}
                            />
                            <span>{m.icon}</span>
                            <span>{m.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 心情換主題開關 */}
                  <label className="flex items-center gap-2 text-xs font-medium text-[#5A3E2B] bg-[#F1E2D2] px-3 py-2 rounded-xl border border-[#DFC3AB] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncMoodTheme}
                      onChange={(e) => setSyncMoodTheme(e.target.checked)}
                      className="accent-[#8E5B42]"
                    />
                    <span>🎨 寫完後同步切換為此心情色系</span>
                  </label>
                </div>

                {/* 右頁：真實橫線日記紙書寫區 */}
                <div className="md:col-span-7 p-5 sm:p-7 diary-ruled-paper flex flex-col justify-between gap-4">
                  <div className="space-y-2 flex-1 flex flex-col">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#6E4932]">
                        Dear Re:Note · {dateKey}
                      </span>
                      <span className="text-[11px] font-semibold text-[#8A5A3B]">
                        {getMoodPalette(selectedMood).icon} {getMoodPalette(selectedMood).label}
                      </span>
                    </div>

                    <textarea
                      rows={7}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={500}
                      placeholder={`寫下今天發生的事，或這首歌帶給你的感受...\n\n💡 ${getMoodPalette(selectedMood).warmQuote}`}
                      className="w-full flex-1 bg-transparent text-[#24160D] placeholder-[#8E705B] text-sm font-medium leading-[32px] focus:outline-none resize-none pt-1"
                    />
                  </div>

                  {saveToast && (
                    <div className="p-2.5 rounded-xl bg-[#E4F2EA] border border-[#7DB896] text-[#1A5639] text-xs font-bold text-center">
                      {saveToast}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2C9B3]">
                    <span className="text-[11px] text-[#7A5B47]">
                      {note.length} / 500 字 · 本機＋雲端自動保存
                    </span>
                    <div className="flex items-center gap-2">
                      {editingId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setNote('');
                          }}
                          className="px-3 py-2 rounded-xl bg-[#EAD8C7] hover:bg-[#DEC6B0] text-[#4A3222] text-xs font-bold transition"
                        >
                          取消
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-xl bg-[#8E5B42] hover:bg-[#774A34] text-[#FFF9F2] text-xs font-bold shadow-md transition flex items-center gap-1.5"
                      >
                        <span>✨</span>
                        <span>{editingId ? '更新這頁日記' : '把這頁收進日記本'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {activeTab === 'calendar' && (
              <div className="grid grid-cols-1 md:grid-cols-12 min-h-[430px] relative">
                <div className="hidden md:block pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-10 diary-spine-shadow z-10" />

                {/* 左頁：月份音樂日曆 */}
                <div className="md:col-span-6 p-5 sm:p-6 bg-[#FAF2E6] border-b md:border-b-0 md:border-r border-[#E2C8B2] space-y-3">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth(
                          (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#D8BC9F] hover:bg-[#F1E2D2] text-xs font-bold text-[#4A3222]"
                    >
                      ◀ 上月
                    </button>
                    <span className="text-sm font-black text-[#3B2416]">{calendarTitle}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCalendarMonth(
                          (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#D8BC9F] hover:bg-[#F1E2D2] text-xs font-bold text-[#4A3222]"
                    >
                      下月 ▶
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#7D5E49]">
                    {['日', '一', '二', '三', '四', '五', '六'].map((w) => (
                      <div key={w}>{w}</div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {calendarDays.map((cell, idx) => {
                      if (!cell.dateKey) return <div key={`empty-${idx}`} className="h-11" />;
                      const dayEntries = diariesByDate.get(cell.dateKey) || [];
                      const isSelected = cell.dateKey === selectedCalendarDate;
                      const isToday = cell.dateKey === getTodayKey();

                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          onClick={() => setSelectedCalendarDate(cell.dateKey!)}
                          className={`h-11 rounded-xl border flex flex-col items-center justify-center gap-1 transition ${
                            isSelected
                              ? 'bg-[#8E5B42] border-[#6E432D] text-[#FFF8F0] font-black shadow'
                              : dayEntries.length > 0
                              ? 'bg-white border-[#D2A48D] text-[#2C1D13] font-bold hover:bg-[#F3E3D3]'
                              : 'bg-white/50 border-[#E8D5C4] text-[#7D614D] hover:bg-white'
                          }`}
                        >
                          <span className={`text-xs ${isToday ? 'underline' : ''}`}>
                            {cell.dayNum}
                          </span>
                          {dayEntries.length > 0 && (
                            <div className="flex items-center gap-0.5">
                              {dayEntries.slice(0, 3).map((e) => (
                                <span
                                  key={e.id}
                                  className="w-1.5 h-1.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: getMoodPalette(e.mood).colorHex }}
                                />
                              ))}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 右頁：那天的音樂日記 */}
                <div className="md:col-span-6 p-5 sm:p-6 diary-ruled-paper flex flex-col space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-[#4A3222]">
                      📅 {selectedCalendarDate} 的聽歌記憶
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setDateKey(selectedCalendarDate);
                        setEditingId(null);
                        setActiveTab('write');
                      }}
                      className="text-xs px-2.5 py-1 bg-[#8E5B42] hover:bg-[#754832] text-[#FFF9F2] rounded-lg font-bold transition"
                    >
                      + 寫這一天
                    </button>
                  </div>

                  {selectedDayEntries.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-[#D2A48D] rounded-2xl bg-white/55 text-[#6E503B] text-xs space-y-2">
                      <span className="text-2xl">🌤️</span>
                      <p className="font-bold">這一天還沒有留白以外的紀錄</p>
                      <p className="text-[11px]">點右上角「+ 寫這一天」補記那天的旋律與心情</p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                      {selectedDayEntries.map((entry) => {
                        const mood = getMoodPalette(entry.mood);
                        const canPlay = Boolean(entry.songId && songIdSet.has(entry.songId));
                        return (
                          <div
                            key={entry.id}
                            className="p-3.5 rounded-2xl bg-white/90 border border-[#D8BC9F] shadow-sm space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F5E7D9] text-[#4A3222] border border-[#D2A48D]">
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: mood.colorHex }}
                                />
                                {mood.icon} {mood.label}
                              </span>
                              <div className="flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => handleEditEntry(entry)}
                                  className="text-[#7A543B] hover:text-[#2C1D13]"
                                  title="編輯"
                                >
                                  ✏️
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm('確定要撕掉這篇日記嗎？')) {
                                      onDeleteDiary(entry.id);
                                    }
                                  }}
                                  className="text-[#9E4530] hover:text-red-700 font-bold"
                                  title="刪除"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-black text-[#2C1D13] truncate">
                                🎵 {entry.songTitle}
                              </span>
                              {canPlay && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onPlaySongById(entry.songId);
                                    handleCloseBook();
                                  }}
                                  className="px-2.5 py-0.5 bg-[#8E5B42] hover:bg-[#754832] text-[#FFF9F2] rounded-lg text-[10px] font-bold shrink-0"
                                >
                                  ▶ 重溫這首歌
                                </button>
                              )}
                            </div>

                            <p className="text-xs text-[#3A271A] leading-relaxed whitespace-pre-wrap">
                              {entry.note}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'list' && (
              <div className="p-5 sm:p-6 bg-[#FBF6EE] space-y-4 min-h-[430px]">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2C8B2]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFilterMood('all')}
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                        filterMood === 'all'
                          ? 'bg-[#8E5B42] text-[#FFF8F0] border-[#70442F]'
                          : 'bg-white text-[#4A3222] border-[#D8BC9F] hover:bg-[#F2E3D4]'
                      }`}
                    >
                      全部 ({diaries.length})
                    </button>
                    {MOOD_PALETTES.map((m) => {
                      const count = diaries.filter((d) => d.mood === m.id).length;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setFilterMood(m.id)}
                          className={`px-2.5 py-1 rounded-full text-xs font-bold border transition ${
                            filterMood === m.id
                              ? 'bg-[#8E5B42] text-[#FFF8F0] border-[#70442F]'
                              : 'bg-white text-[#4A3222] border-[#D8BC9F] hover:bg-[#F2E3D4]'
                          }`}
                        >
                          {m.icon} {m.label} ({count})
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => exportDiariesToMarkdown(filteredDiaries)}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#F2E3D4] border border-[#D2A48D] text-xs font-bold text-[#4A3222]"
                    >
                      📄 匯出手札 (.md)
                    </button>
                    <button
                      type="button"
                      onClick={() => exportDiariesToCSV(filteredDiaries)}
                      className="px-3 py-1.5 rounded-xl bg-[#8E5B42] hover:bg-[#754832] text-xs font-bold text-[#FFF9F2]"
                    >
                      📊 匯出試算表 (.csv)
                    </button>
                  </div>
                </div>

                {filteredDiaries.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-[#D2A48D] rounded-2xl bg-white/60 text-[#6E503B] text-xs space-y-2">
                    <p className="text-3xl">📔</p>
                    <p className="font-bold">還沒有符合此心情的日記</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('write')}
                      className="px-4 py-1.5 bg-[#8E5B42] hover:bg-[#754832] text-[#FFF9F2] font-bold rounded-xl text-xs"
                    >
                      ✍️ 寫下第一篇心情日記
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                    {filteredDiaries.map((entry) => {
                      const mood = getMoodPalette(entry.mood);
                      const canPlay = Boolean(entry.songId && songIdSet.has(entry.songId));
                      return (
                        <div
                          key={entry.id}
                          className="p-4 rounded-2xl bg-white/90 border border-[#DFC5AE] shadow-sm flex gap-3.5"
                        >
                          {entry.songCoverUrl ? (
                            <img
                              src={entry.songCoverUrl}
                              alt=""
                              className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#DFC5AE]"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-[#EED3BE] flex items-center justify-center shrink-0">
                              💿
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F5E7D9] text-[#4A3222] border border-[#D2A48D] shrink-0">
                                  <span
                                    className="w-2 h-2 rounded-full"
                                    style={{ backgroundColor: mood.colorHex }}
                                  />
                                  {mood.icon} {mood.label}
                                </span>
                                <span className="text-xs font-black text-[#2C1D13] truncate">
                                  {entry.songTitle}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono text-[11px] text-[#7A5B47]">
                                  {entry.dateKey}
                                </span>
                                {canPlay && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onPlaySongById(entry.songId);
                                      handleCloseBook();
                                    }}
                                    className="px-2 py-0.5 bg-[#8E5B42] text-[#FFF9F2] rounded-lg text-[10px] font-bold"
                                  >
                                    ▶ 播放
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleEditEntry(entry)}
                                  className="text-[#7A543B] hover:text-[#2C1D13]"
                                >
                                  ✏️
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm('確定要刪除這篇日記嗎？')) {
                                      onDeleteDiary(entry.id);
                                    }
                                  }}
                                  className="text-[#9E4530] hover:text-red-700 font-bold"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                            <p className="text-xs text-[#3A271A] leading-relaxed whitespace-pre-wrap">
                              {entry.note}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 底部闔上放回書架列 */}
          <div className="px-5 py-2.5 bg-[#F3E6D8] border-t border-[#DEC2AA] flex items-center justify-between text-[11px] text-[#6E503B]">
            <span>✨ 每一首反覆循環的歌，都藏著一段有溫度的日常</span>
            <button
              type="button"
              onClick={handleCloseBook}
              className="px-3.5 py-1.5 rounded-xl bg-[#8E5B42] hover:bg-[#754832] text-[#FFF9F2] font-bold text-xs shadow-sm transition flex items-center gap-1.5"
            >
              <span>📚</span>
              <span>闔上並放回書架</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
