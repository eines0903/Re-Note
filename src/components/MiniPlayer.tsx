import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { SongItem, PlaybackMode } from '../types/song';
import { formatTime } from '../utils/formatTime';
import { MINI_PLAYER_WARM_QUOTES } from '../constants/moods';

type MiniMode = 'island' | 'bubble' | 'card';

interface MiniPlayerProps {
  isOpen: boolean;
  isWindowShrunk?: boolean;
  playerName?: string;
  currentSong: SongItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackMode: PlaybackMode;
  warmNote?: string;
  autoMiniOnShrink?: boolean;
  onToggleAutoMiniOnShrink?: () => void;
  openPipRef?: React.MutableRefObject<
    ((preferredMode?: MiniMode, silent?: boolean) => Promise<boolean>) | null
  >;
  onOpenDiary?: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek?: (time: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onTogglePlaybackMode: () => void;
  onExpand: () => void;
}

const EQ_BARS = [
  { delay: '0s', duration: '0.78s', restHeight: '35%', color: '#ECBDAD' },
  { delay: '0.18s', duration: '0.62s', restHeight: '60%', color: '#E6B08C' },
  { delay: '0.32s', duration: '0.86s', restHeight: '45%', color: '#F3C6A5' },
  { delay: '0.12s', duration: '0.7s', restHeight: '30%', color: '#EED3BE' },
];

export const MiniPlayer: React.FC<MiniPlayerProps> = ({
  isOpen,
  isWindowShrunk = false,
  playerName = 'Re:Note',
  currentSong,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  playbackMode,
  warmNote,
  autoMiniOnShrink = true,
  onToggleAutoMiniOnShrink,
  openPipRef,
  onOpenDiary,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onTogglePlaybackMode,
  onExpand,
}) => {
  // 1. 視窗位置 (支援持久化記憶，供泡泡與經典卡片自由拖曳使用)
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    try {
      const saved = localStorage.getItem('vinyl_mini_pos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          return {
            x: Math.min(Math.max(10, parsed.x), window.innerWidth - 100),
            y: Math.min(Math.max(10, parsed.y), window.innerHeight - 100),
          };
        }
      }
    } catch {
      // ignore
    }
    const initialX = Math.max(20, window.innerWidth - 330);
    const initialY = Math.max(20, window.innerHeight - 240);
    return { x: initialX, y: initialY };
  });

  // 2. 經典卡片寬度自由調整 (210px ~ 480px，支援記憶)
  const [width, setWidth] = useState<number>(() => {
    const saved = localStorage.getItem('vinyl_mini_width');
    const parsed = saved ? parseInt(saved, 10) : 290;
    return isNaN(parsed) ? 290 : Math.min(Math.max(210, parsed), 480);
  });

  // 3. 三種迷你模式切換：🫧 迷你播放泡泡 (預設) / 🏝️ 動態島 / 🎛️ 經典卡片
  const [miniMode, setMiniMode] = useState<MiniMode>(() => {
    const saved = localStorage.getItem('munote_mini_mode_v2');
    if (saved === 'island' || saved === 'bubble' || saved === 'card') return saved;
    return 'bubble';
  });

  // 4. 動態島互動狀態：滑鼠移入自動展開、可釘選展開、切歌時微彈提示
  const [isIslandHovered, setIsIslandHovered] = useState(false);
  const [isIslandPinned, setIsIslandPinned] = useState(false);
  const [trackPopKey, setTrackPopKey] = useState(0);
  const hoverCloseTimerRef = useRef<number | null>(null);

  // 5. 原生桌面 Picture-in-Picture 視窗實例 (真·飄在所有分頁與 Windows 桌面上)
  const [pipWindow, setPipWindow] = useState<Window | null>(null);

  // 拖曳位置邏輯
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ startX: number; startY: number; posX: number; posY: number }>({
    startX: 0,
    startY: 0,
    posX: 0,
    posY: 0,
  });

  // 縮放大小邏輯
  const [isResizing, setIsResizing] = useState(false);
  const resizeStartRef = useRef<{ startX: number; startWidth: number }>({
    startX: 0,
    startWidth: 290,
  });

  // 切歌時讓動態島微彈一下提示新曲目
  useEffect(() => {
    if (currentSong?.id) {
      setTrackPopKey((prev) => prev + 1);
    }
  }, [currentSong?.id]);

  // 清除滑鼠延遲收合的計時器
  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current) {
        window.clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, []);

  // 拖曳／縮放結束後才寫入 localStorage（避免拖曳過程中每秒同步寫入 60 次導致卡頓）
  useEffect(() => {
    if (!isDragging) {
      localStorage.setItem('vinyl_mini_pos', JSON.stringify(position));
    }
  }, [position, isDragging]);

  useEffect(() => {
    if (!isResizing) {
      localStorage.setItem('vinyl_mini_width', width.toString());
    }
  }, [width, isResizing]);

  // 持久化記憶目前迷你模式
  useEffect(() => {
    localStorage.setItem('munote_mini_mode_v2', miniMode);
  }, [miniMode]);

  // 動態島滑鼠進出防抖（避免滑鼠稍微移出邊緣就立刻縮回造成誤觸）
  const handleIslandMouseEnter = () => {
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setIsIslandHovered(true);
  };

  const handleIslandMouseLeave = () => {
    if (isIslandPinned) return;
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setIsIslandHovered(false);
    }, 220);
  };

  // 拖曳移動視窗（泡泡與經典卡片模式）
  const handleMouseDownDrag = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, input, .resize-handle, .seek-bar')) return;
    setIsDragging(true);
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      posX: position.x,
      posY: position.y,
    };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        const dx = e.clientX - dragStartRef.current.startX;
        const dy = e.clientY - dragStartRef.current.startY;
        const maxX = window.innerWidth - (miniMode === 'bubble' ? 68 : width);
        const maxY = window.innerHeight - (miniMode === 'bubble' ? 68 : 160);
        const newX = Math.min(Math.max(10, dragStartRef.current.posX + dx), Math.max(10, maxX));
        const newY = Math.min(Math.max(10, dragStartRef.current.posY + dy), Math.max(10, maxY));
        setPosition({ x: newX, y: newY });
      }

      if (isResizing) {
        const dx = e.clientX - resizeStartRef.current.startX;
        const newWidth = Math.min(Math.max(210, resizeStartRef.current.startWidth + dx), 480);
        setWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setIsResizing(false);
    };

    if (isDragging || isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isResizing, width, miniMode]);

  // 啟動自由拖曳縮放大小
  const handleMouseDownResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setIsResizing(true);
    resizeStartRef.current = {
      startX: e.clientX,
      startWidth: width,
    };
  };

  // 尺寸規格快捷切換
  const handleSetPresetWidth = (targetWidth: number) => {
    setWidth(targetWidth);
  };

  // 進度條自由拖曳 / 點擊快轉倒轉（支援所有迷你型態：泡泡、動態島收合/展開、經典卡片與桌面 PiP）
  const handleSeekInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!duration || !onSeek) return;
    const nextTime = parseFloat(e.target.value);
    if (!isNaN(nextTime)) {
      onSeek(Math.min(Math.max(0, nextTime), duration));
    }
  };

  // 通用可拖曳進度條渲染（底軌＋即時進度漸層＋原生流暢拖曳滑桿）
  const renderSeekSlider = (variant: 'island-pill' | 'island' | 'bubble' | 'card') => {
    const isCard = variant === 'card';
    const isPill = variant === 'island-pill';
    const trackHeight = isPill ? 'h-[3px]' : 'h-1.5';
    const fillGradient = isCard
      ? 'from-indigo-500 to-amber-400'
      : 'from-[#ECBDAD] via-[#E6B08C] to-[#F3C6A5]';
    const trackClass = isCard ? 'bg-zinc-800' : 'island-progress-track';

    return (
      <div
        className={`seek-bar relative w-full flex items-center ${isPill ? 'h-3 mt-0.5' : 'h-4'}`}
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* 視覺漸層軌道 */}
        <div
          className={`w-full ${trackHeight} rounded-full overflow-hidden pointer-events-none ${trackClass}`}
        >
          <div
            className={`h-full rounded-full bg-gradient-to-r ${fillGradient} transition-[width] duration-100`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        {/* 透明可拖曳 range input 覆蓋層 */}
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 100}
          step={0.1}
          value={duration > 0 ? Math.min(currentTime, duration) : 0}
          disabled={!duration || !onSeek}
          onChange={handleSeekInput}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="munote-mini-seek absolute inset-0 w-full h-full m-0 opacity-95 disabled:opacity-40"
          aria-label="歌曲播放進度"
          title="左右拖曳或點擊調整歌曲進度"
        />
      </div>
    );
  };

  // 切換三種模式，若正在桌面 PiP 置頂視窗內，也同步平滑調整視窗尺寸
  const handleSwitchMode = (nextMode: MiniMode) => {
    setMiniMode(nextMode);
    if (pipWindow) {
      try {
        if (nextMode === 'island') {
          pipWindow.resizeTo(388, 228);
        } else if (nextMode === 'bubble') {
          pipWindow.resizeTo(208, 242);
        } else {
          pipWindow.resizeTo(340, 255);
        }
      } catch {
        // 部分瀏覽器限制 resizeTo 時靜默忽略
      }
    }
  };

  // 🖥️ 開啟原生桌面 Picture-in-Picture 置頂視窗（支援手動切換與縮小/切換分頁時自動彈出）
  const openDesktopPip = async (
    targetMode: MiniMode = miniMode,
    silent: boolean = false
  ): Promise<boolean> => {
    if (pipWindow) {
      if (targetMode !== miniMode) {
        handleSwitchMode(targetMode);
      }
      return true;
    }

    if ('documentPictureInPicture' in window) {
      try {
        const pipWidth =
          targetMode === 'island' ? 388 : targetMode === 'bubble' ? 208 : Math.min(width, 360);
        const pipHeight =
          targetMode === 'island' ? 224 : targetMode === 'bubble' ? 238 : width < 260 ? 140 : 235;
        const pip = await (window as any).documentPictureInPicture.requestWindow({
          width: pipWidth,
          height: pipHeight,
        });

        // 複製主視窗所有 CSS 樣式與 Tailwind 配置
        [...document.styleSheets].forEach((styleSheet) => {
          try {
            const cssRules = [...styleSheet.cssRules].map((rule) => rule.cssText).join('');
            const style = pip.document.createElement('style');
            style.textContent = cssRules;
            pip.document.head.appendChild(style);
          } catch {
            const link = pip.document.createElement('link');
            if (styleSheet.href) {
              link.rel = 'stylesheet';
              link.type = styleSheet.type;
              link.media = styleSheet.media;
              link.href = styleSheet.href;
              pip.document.head.appendChild(link);
            }
          }
        });

        pip.document.body.style.background =
          'linear-gradient(135deg, #FDF5EE 0%, #EED3BE 55%, #EFCAB0 100%)';
        pip.document.body.className =
          'munote-light select-none overflow-hidden m-0 p-2 flex items-center justify-center min-h-screen font-sans';
        pip.document.title = `${playerName} · 桌面懸浮黑膠泡泡`;

        pip.addEventListener('pagehide', () => {
          setPipWindow(null);
        });

        setMiniMode(targetMode);
        setPipWindow(pip);
        return true;
      } catch (err) {
        if (!silent) {
          console.warn('開啟桌面 Picture-in-Picture 失敗:', err);
          alert('未能開啟桌面置頂視窗，將維持在瀏覽器內漂浮。');
        }
        return false;
      }
    } else if (!silent) {
      alert(
        '💡 您的瀏覽器尚未原生支援 Document Picture-in-Picture API。\n建議使用最新版 Google Chrome 或 Microsoft Edge，即可一鍵將 Re:Note 播放泡泡獨立飄在所有分頁與 Windows 桌面上！'
      );
    }
    return false;
  };

  const handleTogglePip = async (targetMode: MiniMode = miniMode) => {
    if (pipWindow) {
      pipWindow.close();
      setPipWindow(null);
      return;
    }
    await openDesktopPip(targetMode, false);
  };

  // 將同步觸發桌面 PiP 的方法暴露給 App（供一鍵彈出、Chrome 自動子母畫面與縮小視窗偵測呼叫）
  useEffect(() => {
    if (!openPipRef) return;
    openPipRef.current = async (preferredMode?: MiniMode, silent = true) => {
      return await openDesktopPip(preferredMode || miniMode, silent);
    };
    return () => {
      openPipRef.current = null;
    };
  });

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const isCompact = width < 250;
  const isExpanded = width >= 340;
  const activeQuote =
    warmNote ||
    MINI_PLAYER_WARM_QUOTES[(currentSong?.title?.length || 0) % MINI_PLAYER_WARM_QUOTES.length];

  // 即時 4 柱暖金音頻律動波形
  const renderEqBars = (size: 'sm' | 'md' = 'sm') => (
    <div
      className={`flex items-end gap-[2.5px] shrink-0 ${size === 'sm' ? 'h-3.5' : 'h-4'}`}
      aria-hidden="true"
    >
      {EQ_BARS.map((bar, idx) => (
        <span
          key={idx}
          className={`w-[2.5px] rounded-full transition-all ${isPlaying ? 'island-eq-bar' : ''}`}
          style={{
            height: isPlaying ? '100%' : bar.restHeight,
            backgroundColor: bar.color,
            animationDelay: isPlaying ? bar.delay : undefined,
            animationDuration: isPlaying ? bar.duration : undefined,
            opacity: isPlaying ? 0.95 : 0.45,
          }}
        />
      ))}
    </div>
  );

  // ============================================================================
  // 🏝️ 模式一：動態島黑膠 (Dynamic Island)
  // 平常收成頂部流線黑膠膠囊（封面 + 歌名 + 動態波形），滑鼠移入或釘選時平滑彈開控制列
  // ============================================================================
  const renderDynamicIslandContent = (inPip: boolean = false) => {
    const islandOpen = inPip || isWindowShrunk || isIslandHovered || isIslandPinned;

    return (
      <div
        key={trackPopKey}
        onMouseEnter={!inPip ? handleIslandMouseEnter : undefined}
        onMouseLeave={!inPip ? handleIslandMouseLeave : undefined}
        className={`munote-island-shell island-morph animate-island-pop select-none backdrop-blur-2xl overflow-hidden ${
          inPip
            ? 'w-full rounded-[26px] p-3'
            : islandOpen
            ? 'w-[368px] max-w-[94vw] rounded-[28px] p-3.5'
            : 'w-[244px] rounded-full px-2.5 py-1.5 cursor-pointer'
        }`}
      >
        {!islandOpen ? (
          /* 收合膠囊態：極簡不擋視線，滑鼠一移入就展開 */
          <div className="flex items-center justify-between gap-2.5">
            {/* 左：迷你旋轉黑膠（點一下可直接播放/暫停） */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePlay();
              }}
              className="relative w-7 h-7 rounded-full shrink-0 p-[2px] border border-[#E6B08C]/60 bg-black flex items-center justify-center group"
              title="點擊播放/暫停（移入展開動態島）"
            >
              <div
                className={`w-full h-full rounded-full overflow-hidden flex items-center justify-center ${
                  isPlaying ? 'animate-spin-slow' : ''
                }`}
                style={{ animationDuration: '4s' }}
              >
                {currentSong?.coverUrl ? (
                  <img
                    src={currentSong.coverUrl}
                    alt={currentSong.title}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <span className="text-[11px]">🎵</span>
                )}
              </div>
              <span className="absolute w-1.5 h-1.5 rounded-full bg-[#1a120e] border border-[#E6B08C]/60" />
            </button>

            {/* 中：歌曲名稱 + 可拖曳微型進度條 */}
            <div className="min-w-0 flex-1">
              <p className="island-title text-[11px] font-bold truncate leading-tight">
                {currentSong?.title || 'Re:Note 動態島'}
              </p>
              {renderSeekSlider('island-pill')}
            </div>

            {/* 右：4 柱暖金動態音頻波形 */}
            {renderEqBars('sm')}
          </div>
        ) : (
          /* 展開動態島態：完整黑膠、進度條、播放控制、音量、暖心小語與模式切換 */
          <div className="space-y-2.5">
            {/* 頂部列：黑膠封面 + 歌名歌手 + 波形 + 模式工具列 */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {/* 旋轉黑膠唱片 */}
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="relative w-12 h-12 rounded-full shrink-0 p-[3px] border-2 border-[#E6B08C]/55 bg-black shadow-lg flex items-center justify-center group"
                  title="點擊播放/暫停"
                >
                  <div
                    className={`w-full h-full rounded-full overflow-hidden flex items-center justify-center ${
                      isPlaying ? 'animate-spin-slow' : ''
                    }`}
                    style={{ animationDuration: '4s' }}
                  >
                    {currentSong?.coverUrl ? (
                      <img
                        src={currentSong.coverUrl}
                        alt={currentSong.title}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <span className="text-base">🎵</span>
                    )}
                  </div>
                  <span className="absolute w-2.5 h-2.5 rounded-full bg-[#1a120e] border border-[#E6B08C]/70" />
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p
                      className="island-title text-xs font-bold truncate"
                      title={currentSong?.title || '尚未選擇歌曲'}
                    >
                      {currentSong?.title || '尚未選擇歌曲'}
                    </p>
                    {renderEqBars('sm')}
                  </div>
                  <p className="island-sub text-[10px] truncate mt-0.5">
                    {currentSong?.artist || playerName}
                  </p>
                </div>
              </div>

              {/* 右上角快捷切換列 */}
              <div className="flex items-center gap-0.5 shrink-0">
                {!inPip && (
                  <button
                    type="button"
                    onClick={() => setIsIslandPinned((prev) => !prev)}
                    className={`island-btn p-1 rounded-lg text-[11px] transition ${
                      isIslandPinned ? 'bg-[#E6B08C]/25' : ''
                    }`}
                    title={isIslandPinned ? '取消釘選（滑鼠移開自動收合成膠囊）' : '📌 釘選展開動態島'}
                  >
                    📌
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleTogglePip('island')}
                  className={`island-btn p-1 rounded-lg text-[11px] transition ${
                    inPip ? 'bg-[#E6B08C]/25' : ''
                  }`}
                  title={inPip ? '放回網頁頂部' : '🖥️ 彈出到所有分頁與 Windows 桌面置頂'}
                >
                  🖥️
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('bubble')}
                  className="island-btn p-1 rounded-lg text-[11px] transition"
                  title="🫧 切換成旋轉黑膠小泡泡"
                >
                  🫧
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('card')}
                  className="island-btn p-1 rounded-lg text-[11px] transition"
                  title="🎛️ 切換成自由縮放迷你卡片"
                >
                  🎛️
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pipWindow) {
                      pipWindow.close();
                      setPipWindow(null);
                    }
                    onExpand();
                  }}
                  className="island-btn p-1 rounded-lg text-[11px] transition"
                  title="⤢ 展開回完整 Re:Note 主畫面"
                >
                  ⤢
                </button>
              </div>
            </div>

            {/* 互動可拖曳進度條 */}
            <div className="space-y-0.5">
              {renderSeekSlider('island')}
              <div className="flex justify-between text-[9px] font-mono island-sub">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* 播放控制列：循環模式 ＋ 上一首 / 播放 / 下一首 ＋ 音量 */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onTogglePlaybackMode}
                className="island-btn p-1.5 rounded-lg text-xs transition"
                title={
                  playbackMode === 'loop-one'
                    ? '單曲循環中 (點擊切換)'
                    : playbackMode === 'stop-after'
                    ? '播完此曲即停止 (點擊切換)'
                    : '自動播放下一首 (點擊切換)'
                }
              >
                {playbackMode === 'loop-one' ? '🔂' : playbackMode === 'stop-after' ? '⏹️' : '🔁'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onPrev}
                  className="island-btn p-1.5 rounded-full transition active:scale-90"
                  title="上一首"
                >
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                    <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="island-play-btn w-8 h-8 rounded-full flex items-center justify-center shadow-md active:scale-95 transition"
                  style={{
                    background: 'linear-gradient(135deg, #e6b08c 0%, #d28a62 100%)',
                    color: '#1f140d',
                  }}
                  title="播放/暫停"
                >
                  {isPlaying ? (
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                  ) : (
                    <svg className="w-3.5 h-3.5 fill-current translate-x-0.5" viewBox="0 0 24 24">
                      <path d="M5 3l14 9-14 9V3z" />
                    </svg>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onNext}
                  className="island-btn p-1.5 rounded-full transition active:scale-90"
                  title="下一首"
                >
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                    <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                  </svg>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="island-btn p-1 rounded-lg text-xs transition"
                  title={isMuted ? '取消靜音' : '靜音'}
                >
                  {isMuted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                  className="w-14 h-1 rounded-lg appearance-none cursor-pointer accent-[#E6B08C] bg-white/20"
                  title={`音量: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
                />
              </div>
            </div>

            {/* 底部暖心小語 ＋ 自動縮小切換 ＋ 快速寫日記 */}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-1.5">
              <p className="island-accent text-[10px] truncate flex-1 italic" title={activeQuote}>
                {warmNote ? `📔 ${warmNote}` : activeQuote}
              </p>
              {onToggleAutoMiniOnShrink && (
                <button
                  type="button"
                  onClick={onToggleAutoMiniOnShrink}
                  className={`text-[10px] px-1.5 py-0.5 rounded-full border shrink-0 transition ${
                    autoMiniOnShrink
                      ? 'bg-[#E6B08C]/25 border-[#E6B08C]/60 island-accent font-semibold'
                      : 'bg-white/5 border-white/15 island-sub'
                  }`}
                  title={
                    autoMiniOnShrink
                      ? '⚡ 已開啟「縮小視窗／切換分頁自動變成桌面動態島」（點擊關閉）'
                      : '已關閉自動偵測縮小（點擊重新開啟）'
                  }
                >
                  {autoMiniOnShrink ? '⚡ 自動' : '自動關'}
                </button>
              )}
              {onOpenDiary && !inPip && (
                <button
                  type="button"
                  onClick={onOpenDiary}
                  className="island-accent text-[10px] px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 border border-[#E6B08C]/35 shrink-0 transition"
                  title="寫下此刻的心情日記"
                >
                  ✍️ 寫日記
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // 🎛️ 模式二：經典可自由縮放迷你卡片
  // ============================================================================
  const renderCardContent = (inPip: boolean = false) => {
    return (
      <div
        style={inPip ? { width: '100%', height: '100%' } : { width: `${width}px` }}
        className={`bg-zinc-900/95 backdrop-blur-2xl border border-zinc-700/80 rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] p-3 text-white select-none transition-shadow relative group ${
          isDragging ? 'cursor-grabbing shadow-indigo-500/30' : 'cursor-grab'
        } ${isResizing ? 'ring-2 ring-indigo-500/50' : ''}`}
      >
        {/* 頂部操作列：視窗控制、尺寸規格、模式切換、桌面置頂按鈕 */}
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-800/80">
          <div className="flex items-center gap-1.5 min-w-0 max-w-[110px]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
              }`}
            />
            <span
              className="text-[10px] font-bold tracking-wider text-zinc-300 truncate"
              title={playerName}
            >
              {playerName}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {/* 3 種尺寸預設一鍵調整 */}
            {!inPip && (
              <div className="flex items-center bg-zinc-800/80 rounded-lg p-0.5 border border-zinc-700/50 text-[9px]">
                <button
                  type="button"
                  onClick={() => handleSetPresetWidth(220)}
                  className={`px-1.5 py-0.5 rounded transition ${
                    isCompact ? 'bg-indigo-600 text-white font-bold' : 'text-zinc-400 hover:text-white'
                  }`}
                  title="💊 微型迷你膠囊 (220px)"
                >
                  微型
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPresetWidth(290)}
                  className={`px-1.5 py-0.5 rounded transition ${
                    !isCompact && !isExpanded
                      ? 'bg-indigo-600 text-white font-bold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="🎵 標準黑膠 (290px)"
                >
                  標準
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPresetWidth(370)}
                  className={`px-1.5 py-0.5 rounded transition ${
                    isExpanded ? 'bg-indigo-600 text-white font-bold' : 'text-zinc-400 hover:text-white'
                  }`}
                  title="🎛️ 展開細節 (370px)"
                >
                  寬大
                </button>
              </div>
            )}

            {/* 🏝️ 切換成動態島模式 */}
            <button
              type="button"
              onClick={() => handleSwitchMode('island')}
              className="p-1 text-zinc-400 hover:text-amber-300 rounded-lg hover:bg-zinc-800 transition"
              title="🏝️ 切換成頂部動態島黑膠"
            >
              <span className="text-xs">🏝️</span>
            </button>

            {/* 🖥️ 飄在桌面 (Picture-in-Picture 桌面置頂) */}
            <button
              type="button"
              onClick={() => handleTogglePip('card')}
              className={`p-1 rounded-lg transition ${
                inPip
                  ? 'text-amber-400 bg-amber-400/20'
                  : 'text-zinc-400 hover:text-amber-300 hover:bg-zinc-800'
              }`}
              title={inPip ? '放回網頁中' : '🖥️ 飄在各分頁與桌面 (彈出為獨立置頂視窗)'}
            >
              <span className="text-xs">🖥️</span>
            </button>

            {/* 縮小成懸浮小唱片泡泡 */}
            <button
              type="button"
              onClick={() => handleSwitchMode('bubble')}
              className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition"
              title="🫧 縮小成懸浮旋轉黑膠泡泡"
            >
              <span className="text-xs">🫧</span>
            </button>

            {/* 還原主畫面 */}
            <button
              type="button"
              onClick={() => {
                if (pipWindow) {
                  pipWindow.close();
                  setPipWindow(null);
                }
                onExpand();
              }}
              className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition"
              title="展開回完整播放器"
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
              </svg>
            </button>
          </div>
        </div>

        {/* 迷你黑膠唱片 + 曲目資訊展示區 */}
        <div className="flex items-center gap-3">
          <div
            className={`relative shrink-0 transition-all ${
              isCompact ? 'w-12 h-12' : isExpanded ? 'w-18 h-18' : 'w-14 h-14'
            }`}
          >
            <div
              className={`w-full h-full rounded-full bg-zinc-950 p-1 shadow-md border-2 border-zinc-800 flex items-center justify-center ${
                isPlaying ? 'animate-spin-slow' : ''
              }`}
              style={{ animationDuration: '4s' }}
            >
              <div className="w-full h-full rounded-full border border-zinc-700/40 flex items-center justify-center overflow-hidden">
                {currentSong?.coverUrl ? (
                  <img
                    src={currentSong.coverUrl}
                    alt={currentSong.title}
                    className="w-full h-full rounded-full object-cover shadow"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-gradient-to-tr from-indigo-500 to-rose-500 flex items-center justify-center text-xs">
                    🎵
                  </div>
                )}
              </div>
              <div className="absolute w-2 h-2 rounded-full bg-zinc-900 border border-zinc-600" />
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <p
                className="text-xs font-bold text-white truncate"
                title={currentSong?.title || '未在播放'}
              >
                {currentSong?.title || '尚未選擇歌曲'}
              </p>
              {currentSong?.audioUrl?.includes('youtu') && (
                <span className="text-[9px] bg-red-500/20 text-red-400 px-1 rounded font-mono shrink-0">
                  MV
                </span>
              )}
            </div>

            <p
              className="text-[10px] text-zinc-400 truncate"
              title={currentSong?.artist || ''}
            >
              {currentSong?.artist || 'Re:Note'}
            </p>

            {renderSeekSlider('card')}

            {!isCompact && (
              <div className="flex justify-between text-[9px] text-zinc-500 font-mono">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            )}
          </div>
        </div>

        {/* 底部控制按鈕列 */}
        <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-zinc-800/80">
          <button
            type="button"
            onClick={onTogglePlaybackMode}
            className={`p-1.5 rounded-lg text-xs transition ${
              playbackMode === 'loop-one'
                ? 'text-amber-400 bg-amber-400/15'
                : playbackMode === 'stop-after'
                ? 'text-rose-400 bg-rose-400/15'
                : 'text-indigo-400 bg-indigo-500/15'
            }`}
            title={
              playbackMode === 'loop-one'
                ? '單曲循環中 (點擊切換)'
                : playbackMode === 'stop-after'
                ? '播完此曲即停止 (點擊切換)'
                : '自動播放下一首 (點擊切換)'
            }
          >
            {playbackMode === 'loop-one' ? '🔂' : playbackMode === 'stop-after' ? '⏹️' : '🔁'}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrev}
              className="p-1 text-zinc-400 hover:text-white transition active:scale-90"
              title="上一首"
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
              </svg>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className="p-2 rounded-full bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-400 hover:to-indigo-500 text-white shadow-md active:scale-95 transition"
              title="播放/暫停 (空白鍵)"
            >
              {isPlaying ? (
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
              ) : (
                <svg className="w-3.5 h-3.5 fill-current translate-x-0.5" viewBox="0 0 24 24">
                  <path d="M5 3l14 9-14 9V3z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              className="p-1 text-zinc-400 hover:text-white transition active:scale-90"
              title="下一首"
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
              </svg>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleMute}
              className="p-1 text-zinc-400 hover:text-white transition text-xs"
              title={isMuted ? '取消靜音' : '靜音'}
            >
              {isMuted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
            </button>

            {!isCompact && (
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="w-12 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                title={`音量: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
              />
            )}
          </div>
        </div>

        {/* 懸浮框暖心心情小語 */}
        {!isCompact && (
          <div className="mt-2 pt-1.5 border-t border-zinc-800/70 flex items-center justify-between gap-2">
            <p className="text-[10px] text-amber-200/80 truncate flex-1 italic" title={activeQuote}>
              {warmNote ? `📔 ${warmNote}` : activeQuote}
            </p>
            {onOpenDiary && !inPip && (
              <button
                type="button"
                onClick={onOpenDiary}
                className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 shrink-0 transition"
                title="寫下此刻的心情日記"
              >
                ✍️ 寫日記
              </button>
            )}
          </div>
        )}

        {/* 右下角自由縮放握把 */}
        {!inPip && (
          <div
            onMouseDown={handleMouseDownResize}
            className="resize-handle absolute bottom-1 right-1 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5 text-zinc-600 hover:text-amber-400 transition"
            title="按住右下角自由拖曳調整視窗大小 (寬度 210px ~ 480px)"
          >
            <svg className="w-2.5 h-2.5 fill-current" viewBox="0 0 24 24">
              <path d="M22 22h-2v-2h2v2zm0-4h-2v-2h2v2zm-4 4h-2v-2h2v2zm0-4h-2v-2h2v2zm-4 4h-2v-2h2v2zm8-8h-2v-2h2v2z" />
            </svg>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // 🫧 模式三：迷你可控制旋轉黑膠泡泡（附環形進度光圈 ＋ 常駐上下首／播放控制）
  // ============================================================================
  const renderBubbleContent = (inPip: boolean = false) => (
    <div
      onDoubleClick={() => handleSwitchMode('island')}
      className={`select-none group transition-transform flex flex-col items-center gap-2 ${
        inPip ? '' : isDragging ? 'cursor-grabbing scale-105' : 'cursor-grab hover:scale-[1.03]'
      }`}
      title={`${currentSong?.title || 'Re:Note 迷你黑膠泡泡'}（雙擊切換動態島）`}
    >
      {/* 外圈即時進度光環 ＋ 旋轉黑膠本體 */}
      <div
        className={`relative rounded-full p-[3.5px] shadow-[0_12px_32px_rgba(36,24,18,0.38)] flex items-center justify-center ${
          inPip ? 'w-[92px] h-[92px]' : 'w-[84px] h-[84px]'
        }`}
        style={{
          background: `conic-gradient(#d28a62 ${progressPercent}%, rgba(255,248,240,0.85) ${progressPercent}% 100%)`,
        }}
      >
        <div
          className="w-full h-full rounded-full bg-[#120d0a] p-1 flex items-center justify-center overflow-hidden border border-[#E6B08C]/40"
        >
          <div
            className={`w-full h-full rounded-full overflow-hidden flex items-center justify-center ${
              isPlaying ? 'animate-spin-slow' : ''
            }`}
            style={{ animationDuration: '4s' }}
          >
            {currentSong?.coverUrl ? (
              <img
                src={currentSong.coverUrl}
                alt={currentSong.title}
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <span className="text-lg">🎵</span>
            )}
          </div>
        </div>

        {/* 中心快速播放/暫停鍵 */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay();
          }}
          className="absolute inset-0 m-auto w-8 h-8 rounded-full bg-black/65 hover:bg-black/90 backdrop-blur-sm text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition shadow-md"
          title="播放/暫停"
        >
          {isPlaying ? (
            <span className="text-xs">⏸</span>
          ) : (
            <span className="text-xs translate-x-0.5">▶</span>
          )}
        </button>

        {/* 左上角：切換動態島 */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleSwitchMode('island');
          }}
          className="absolute -top-1 -left-1 w-6 h-6 rounded-full bg-[#241812] hover:bg-[#3a261d] text-[#FFF9F2] flex items-center justify-center text-[11px] shadow-md border border-[#E6B08C]/60 transition"
          title="🏝️ 切換成動態島模式"
        >
          🏝️
        </button>

        {/* 右上角：展開回完整主畫面 */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (pipWindow) {
              pipWindow.close();
              setPipWindow(null);
            }
            onExpand();
          }}
          className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center text-[11px] shadow-md border border-white/40 transition"
          title="⤢ 回到完整 Re:Note 播放器"
        >
          ⤢
        </button>

        {/* 右下角：一鍵飄到所有分頁與 Windows 桌面最上層 */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleTogglePip('bubble');
          }}
          className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center text-[11px] shadow-md border border-white/60 transition ${
            inPip
              ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
              : 'bg-[#8E5B42] hover:bg-[#754832] text-white'
          }`}
          title={inPip ? '放回網頁中' : '🖥️ 飄在所有分頁與 Windows 桌面最上層！'}
        >
          🖥️
        </button>
      </div>

      {/* 泡泡下方常駐迷你控制膠囊（歌名 ＋ 可拖曳進度條 ＋ 上一首 / 播放暫停 / 下一首） */}
      <div className="munote-island-shell rounded-2xl px-2.5 py-2 w-[182px] flex flex-col items-center gap-1">
        <div className="w-full flex items-center justify-between gap-1.5">
          <span
            className="island-title text-[10px] font-bold truncate flex-1 text-center"
            title={currentSong?.title || 'Re:Note'}
          >
            {currentSong?.title || 'Re:Note 播放泡泡'}
          </span>
          {renderEqBars('sm')}
        </div>

        {/* 泡泡模式專屬可拖曳進度條與時間 */}
        <div className="w-full">
          {renderSeekSlider('bubble')}
          <div className="flex justify-between text-[8.5px] font-mono island-sub -mt-0.5">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPrev();
            }}
            className="island-btn p-1 rounded-full text-xs transition active:scale-90"
            title="上一首"
          >
            ⏮
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePlay();
            }}
            className="island-play-btn w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shadow active:scale-90 transition"
            style={{
              background: 'linear-gradient(135deg, #e6b08c 0%, #d28a62 100%)',
              color: '#1f140d',
            }}
            title="播放 / 暫停"
          >
            {isPlaying ? '⏸' : '▶'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="island-btn p-1 rounded-full text-xs transition active:scale-90"
            title="下一首"
          >
            ⏭
          </button>
        </div>
      </div>
    </div>
  );

  // 若使用者已開啟原生桌面 Picture-in-Picture 視窗，使用 React Portal 渲染進置頂桌面視窗中
  if (pipWindow) {
    const pipLabel =
      miniMode === 'island'
        ? '🏝️ 動態島黑膠正置頂飄在桌面上'
        : miniMode === 'bubble'
        ? '🫧 黑膠小泡泡正置頂飄在桌面上'
        : '🎛️ 迷你黑膠正置頂飄在桌面上';

    return (
      <>
        {createPortal(
          miniMode === 'island'
            ? renderDynamicIslandContent(true)
            : miniMode === 'bubble'
            ? renderBubbleContent(true)
            : renderCardContent(true),
          pipWindow.document.body
        )}
        {/* 在主網頁頂部中央留下溫馨提示膠囊 */}
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] munote-island-shell rounded-full px-3.5 py-1.5 flex items-center gap-2.5 text-xs">
          <span className="island-accent font-medium">{pipLabel}</span>
          <button
            type="button"
            onClick={() => {
              pipWindow.close();
              setPipWindow(null);
            }}
            className="px-2.5 py-0.5 rounded-full font-bold text-[10px] transition"
            style={{ backgroundColor: '#E6B08C', color: '#1f140d' }}
          >
            放回網頁
          </button>
        </div>
      </>
    );
  }

  // 若未開啟且未彈出桌面 PiP，保持掛載但隱藏畫面（確保背景自動偵測縮小與 Chrome Auto-PiP 能即時啟動）
  if (!isOpen && !pipWindow) {
    return null;
  }

  // 🏝️ 動態島模式：若為視窗縮小自動進入，置中呈現「整頁化身迷你黑膠」；一般開啟則置頂於畫面正上方中央
  if (miniMode === 'island') {
    if (isWindowShrunk) {
      return (
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center p-4 backdrop-blur-xl bg-[#FDF5EE]/92">
          <div className="mb-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-[#D2A48D]/60 text-[11px] font-semibold text-[#5A3E2B] shadow-sm">
            <span>✨</span>
            <span>已偵測縮小頁面 · 自動切換為動態島迷你黑膠</span>
          </div>
          {renderDynamicIslandContent(false)}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => handleTogglePip('island')}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold shadow-md transition active:scale-95 border border-[#D2A48D]/60"
              style={{ backgroundColor: '#241812', color: '#FFF9F2' }}
            >
              🖥️ 彈出置頂飄在 Windows 桌面
            </button>
            <button
              type="button"
              onClick={onExpand}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white/85 hover:bg-white text-[#4A3525] border border-[#D2A48D]/60 shadow-sm transition active:scale-95"
            >
              ⤢ 暫時顯示完整頁面
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[60]">
        {renderDynamicIslandContent(false)}
      </div>
    );
  }

  // 🫧 旋轉黑膠小泡泡：若為縮小頁面自動進入，置中化成迷你可控制播放泡泡並提供一鍵置頂飄在所有分頁與桌面之上
  if (miniMode === 'bubble') {
    if (isWindowShrunk) {
      return (
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center p-4 backdrop-blur-xl bg-[#FDF5EE]/92">
          {renderBubbleContent(false)}
          <button
            type="button"
            onClick={() => handleTogglePip('bubble')}
            className="mt-4 px-4 py-2 rounded-full text-xs font-bold shadow-lg transition active:scale-95 border border-[#E6B08C]/70 flex items-center gap-1.5"
            style={{ backgroundColor: '#241812', color: '#FFF9F2' }}
          >
            <span>🫧</span>
            <span>點我飄在所有分頁與桌面之上</span>
          </button>
          <button
            type="button"
            onClick={onExpand}
            className="mt-2 px-3 py-1 rounded-full text-[11px] font-semibold bg-white/85 hover:bg-white text-[#5A3E2B] border border-[#D2A48D]/60 transition"
          >
            ⤢ 回到完整播放器
          </button>
        </div>
      );
    }

    return (
      <div
        style={{ transform: `translate3d(${position.x}px, ${position.y}px, 0)` }}
        onMouseDown={handleMouseDownDrag}
        className="fixed top-0 left-0 z-[60] will-change-transform"
      >
        {renderBubbleContent(false)}
      </div>
    );
  }

  // 🎛️ 經典可自由縮放迷你卡片：支援 GPU translate3d 60fps 任意拖曳與右下角縮放
  return (
    <div
      style={{ transform: `translate3d(${position.x}px, ${position.y}px, 0)` }}
      onMouseDown={handleMouseDownDrag}
      className="fixed top-0 left-0 z-[60] will-change-transform"
    >
      {renderCardContent(false)}
    </div>
  );
};
