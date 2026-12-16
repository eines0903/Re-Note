import React, { useState, useRef, useEffect } from 'react';
import type { Playlist } from '../types/song';

export type SidebarTabId = 'home' | 'playlist' | 'diary' | 'recap' | 'theme' | 'settings';

interface LeatherSidebarProps {
  activeTab: SidebarTabId;
  playlists: Playlist[];
  activePlaylistId: string;
  onSelectHome: () => void;
  onSelectPlaylistItem: (playlistId: string) => void;
  onCreatePlaylist?: (name: string) => Promise<void>;
  onSelectDiary: () => void;
  onSelectRecap: () => void;
  onSelectTheme: () => void;
  onOpenButtonSettings: () => void;
  onOpenAuth: () => void;
  onOpenFeedback: () => void;
  onOpenGuide: () => void;
}

export const LeatherSidebar: React.FC<LeatherSidebarProps> = ({
  activeTab,
  playlists,
  activePlaylistId,
  onSelectHome,
  onSelectPlaylistItem,
  onCreatePlaylist,
  onSelectDiary,
  onSelectRecap,
  onSelectTheme,
  onOpenButtonSettings,
  onOpenAuth,
  onOpenFeedback,
  onOpenGuide,
}) => {
  const [openMenu, setOpenMenu] = useState<'none' | 'playlist' | 'settings'>('none');
  const [isCreatingList, setIsCreatingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const sidebarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openMenu === 'none') return;
    const handleOutside = (e: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
        setIsCreatingList(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenu]);

  const handleQuickCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed || !onCreatePlaylist) return;
    await onCreatePlaylist(trimmed);
    setNewListName('');
    setIsCreatingList(false);
    setOpenMenu('none');
  };

  const navItems: {
    id: SidebarTabId;
    label: string;
    onClick: () => void;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'home',
      label: '首頁',
      onClick: () => {
        setOpenMenu('none');
        onSelectHome();
      },
      icon: (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 3.2L3.6 10.4a1 1 0 00.65 1.76H6v7.04a1 1 0 001 1h3.6v-5.2a1.4 1.4 0 012.8 0v5.2H17a1 1 0 001-1v-7.04h1.75a1 1 0 00.65-1.76L12 3.2z" />
        </svg>
      ),
    },
    {
      id: 'playlist',
      label: '播放清單',
      onClick: () => {
        setIsCreatingList(false);
        setOpenMenu((prev) => (prev === 'playlist' ? 'none' : 'playlist'));
      },
      icon: (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19 3.5a1 1 0 00-1.15-.99l-9 1.35A1 1 0 008 4.85v9.84a3.2 3.2 0 101.8 2.88V9.2l7.4-1.11v5.6a3.2 3.2 0 101.8 2.88V3.5z" />
        </svg>
      ),
    },
    {
      id: 'diary',
      label: '音樂日記',
      onClick: () => {
        setOpenMenu('none');
        onSelectDiary();
      },
      icon: (
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 5.5A2.5 2.5 0 015 3h5a2.5 2.5 0 012 1 2.5 2.5 0 012-1h5a2.5 2.5 0 012.5 2.5v13a1.5 1.5 0 01-1.5 1.5H14a2 2 0 00-2 1 2 2 0 00-2-1H4a1.5 1.5 0 01-1.5-1.5v-13z" />
          <path d="M12 4v17" />
        </svg>
      ),
    },
    {
      id: 'recap',
      label: '回顧',
      onClick: () => {
        setOpenMenu('none');
        onSelectRecap();
      },
      icon: (
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 12a9 9 0 103-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      ),
    },
    {
      id: 'theme',
      label: '主題',
      onClick: () => {
        setOpenMenu('none');
        onSelectTheme();
      },
      icon: (
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3a9 9 0 000 18h1.4a2.1 2.1 0 001.5-3.6 1.9 1.9 0 011.4-3.2H18a3 3 0 003-3 8.2 8.2 0 00-9-8.2z" />
          <circle cx="8" cy="10.5" r="1.1" fill="currentColor" />
          <circle cx="11.5" cy="7.8" r="1.1" fill="currentColor" />
          <circle cx="15.5" cy="9.2" r="1.1" fill="currentColor" />
          <circle cx="8.5" cy="15" r="1.1" fill="currentColor" />
        </svg>
      ),
    },
    {
      id: 'settings',
      label: '設定',
      onClick: () => setOpenMenu((prev) => (prev === 'settings' ? 'none' : 'settings')),
      icon: (
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
      ),
    },
  ];

  // 播放清單索引選單內容（桌面側邊與手機底部共用）
  const renderPlaylistIndexContent = () => (
    <div className="space-y-1">
      <p className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider opacity-75">
        快速切換播放清單
      </p>

      <button
        type="button"
        onClick={() => {
          onSelectPlaylistItem('all');
          setOpenMenu('none');
        }}
        className={`leather-pop-btn w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition ${
          activePlaylistId === 'all' ? 'bg-white/15 font-bold' : ''
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          <span>💿</span>
          <span className="truncate">全部曲庫</span>
        </span>
        {activePlaylistId === 'all' && <span className="text-[11px]">✓</span>}
      </button>

      <button
        type="button"
        onClick={() => {
          onSelectPlaylistItem('monthly-favorites');
          setOpenMenu('none');
        }}
        className={`leather-pop-btn w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition ${
          activePlaylistId === 'monthly-favorites' ? 'bg-white/15 font-bold' : ''
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          <span>🌟</span>
          <span className="truncate">最近一個月最愛</span>
        </span>
        {activePlaylistId === 'monthly-favorites' && <span className="text-[11px]">✓</span>}
      </button>

      {playlists.length > 0 && (
        <div className="pt-1 mt-1 border-t border-white/15 space-y-1 max-h-48 overflow-y-auto no-scrollbar">
          {playlists.map((pl) => {
            const isSelected = activePlaylistId === pl.id;
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  onSelectPlaylistItem(pl.id);
                  setOpenMenu('none');
                }}
                className={`leather-pop-btn w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition ${
                  isSelected ? 'bg-white/15 font-bold' : ''
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span>🎵</span>
                  <span className="truncate">{pl.name}</span>
                </span>
                {isSelected && <span className="text-[11px]">✓</span>}
              </button>
            );
          })}
        </div>
      )}

      {onCreatePlaylist && (
        <div className="pt-1.5 mt-1 border-t border-white/15">
          {!isCreatingList ? (
            <button
              type="button"
              onClick={() => setIsCreatingList(true)}
              className="leather-pop-btn w-full text-left px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition opacity-90 hover:opacity-100"
            >
              <span>＋</span>
              <span>建立新播放清單</span>
            </button>
          ) : (
            <form onSubmit={handleQuickCreatePlaylist} className="flex items-center gap-1.5 px-1 py-1">
              <input
                type="text"
                autoFocus
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="輸入清單名稱..."
                className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg bg-black/25 border border-white/25 focus:outline-none"
                style={{ color: '#FFF9F2' }}
              />
              <button
                type="submit"
                className="px-2 py-1 rounded-lg text-[11px] font-bold shrink-0"
                style={{ backgroundColor: '#E6B08C', color: '#2B180E' }}
              >
                建立
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div ref={sidebarRef} className="shrink-0">
      {/* 桌面版：左側縫線皮革筆記本索引列 */}
      <aside
        aria-label="Re:Note 側邊索引列"
        className="munote-leather-sidebar hidden md:flex flex-col items-center justify-center relative w-[92px] rounded-l-[24px] rounded-r-[14px] py-6 px-2.5 select-none sticky top-5 self-start min-h-[580px] z-30"
      >
        {/* 左側皮革書脊壓痕 */}
        <div
          className="pointer-events-none absolute top-3 bottom-3 left-[7px] w-[1.5px] rounded-full opacity-35"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, rgba(25,12,6,0.7) 10%, rgba(25,12,6,0.7) 90%, transparent 100%)',
          }}
        />
        {/* 右側精緻虛線縫線 */}
        <div
          className="pointer-events-none absolute top-2.5 bottom-2.5 right-[5px] left-[12px] rounded-l-[16px] rounded-r-[10px] border-r-[1.5px] border-t-[1px] border-b-[1px] border-dashed"
          style={{ borderColor: 'rgba(218, 179, 144, 0.45)' }}
        />

        {/* 六大索引項目（簡潔乾淨，不顯示數字徽章） */}
        <nav className="relative z-10 flex flex-col items-center gap-3.5 w-full">
          {navItems.map((item) => {
            const isActive =
              item.id === 'settings'
                ? openMenu === 'settings' || activeTab === 'settings'
                : item.id === 'playlist'
                ? openMenu === 'playlist' || activeTab === 'playlist'
                : activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`leather-nav-item relative w-full py-2.5 px-1.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 transition-all duration-200 active:scale-95 ${
                  isActive ? 'leather-nav-active shadow-md' : 'leather-nav-idle'
                }`}
                title={item.id === 'playlist' ? '點擊展開播放清單索引' : item.label}
              >
                {item.icon}
                <span className="text-[11px] font-semibold tracking-wide leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* 「播放清單」彈出式索引選單（緊貼索引列右側） */}
        {openMenu === 'playlist' && (
          <div className="munote-leather-popover absolute left-[100px] top-20 w-56 rounded-2xl p-2 shadow-2xl z-40 animate-fade-in">
            {renderPlaylistIndexContent()}
          </div>
        )}

        {/* 「設定」彈出式快捷子選單（緊貼索引列右側） */}
        {openMenu === 'settings' && (
          <div className="munote-leather-popover absolute left-[100px] bottom-4 w-52 rounded-2xl p-2 shadow-2xl z-40 animate-fade-in">
            <p className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider opacity-70 uppercase">
              Re:Note 設定與工具
            </p>
            <button
              type="button"
              onClick={() => {
                setOpenMenu('none');
                onOpenButtonSettings();
              }}
              className="leather-pop-btn w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition"
            >
              <span>🎛️</span>
              <span>按鍵與快捷鍵設定</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu('none');
                onOpenAuth();
              }}
              className="leather-pop-btn w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition"
            >
              <span>☁️</span>
              <span>雲端帳號與同步狀態</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu('none');
                onOpenFeedback();
              }}
              className="leather-pop-btn w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition"
            >
              <span>💬</span>
              <span>問題回饋與每月報表</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu('none');
                onOpenGuide();
              }}
              className="leather-pop-btn w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition"
            >
              <span>✨</span>
              <span>使用小技巧導覽</span>
            </button>
          </div>
        )}
      </aside>

      {/* 手機／窄螢幕版：底部縫線皮革索引列 ＋ 彈出式清單索引 */}
      {openMenu === 'playlist' && (
        <div className="munote-leather-popover md:hidden fixed bottom-[72px] left-3 right-3 rounded-2xl p-2.5 shadow-2xl z-40 animate-fade-in">
          {renderPlaylistIndexContent()}
        </div>
      )}

      <nav
        aria-label="Re:Note 行動版索引列"
        className="munote-leather-sidebar md:hidden fixed bottom-2.5 left-2.5 right-2.5 z-40 rounded-2xl px-2 py-1.5 flex items-center justify-around shadow-2xl"
      >
        {navItems.map((item) => {
          const isActive =
            item.id === 'playlist'
              ? openMenu === 'playlist' || activeTab === 'playlist'
              : activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.id === 'settings' ? onOpenButtonSettings : item.onClick}
              className={`leather-nav-item relative px-2.5 py-1.5 rounded-xl flex flex-col items-center gap-0.5 transition active:scale-95 ${
                isActive ? 'leather-nav-active' : 'leather-nav-idle'
              }`}
            >
              <span className="scale-90">{item.icon}</span>
              <span className="text-[10px] font-semibold leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
