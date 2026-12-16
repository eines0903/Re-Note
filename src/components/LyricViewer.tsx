import React, { useEffect, useRef, useMemo, useState } from 'react';
import type { LyricParseResult } from '../types/song';
import type { IntroDetectionResult } from '../utils/introDetector';
import { LyricAudioVisualizer } from './LyricAudioVisualizer';

interface LyricViewerProps {
  lyricData: LyricParseResult;
  currentTime: number;
  duration?: number;
  isPlaying?: boolean;
  isYouTube?: boolean;
  audioElement?: HTMLAudioElement | null;
  lyricOffset?: number;
  isAutoFetching?: boolean;
  introDetection?: IntroDetectionResult | null;
  accentTextClass: string;
  onSeekLine?: (time: number) => void;
  onAdjustOffset?: (deltaSec: number) => void;
  onResetOffset?: () => void;
  onSnapFirstLyric?: () => void;
  onSkipIntro?: (introSec: number) => void;
  onClick?: () => void;
}

export const LyricViewer: React.FC<LyricViewerProps> = ({
  lyricData,
  currentTime,
  duration = 0,
  isPlaying = false,
  isYouTube = false,
  audioElement = null,
  lyricOffset = 0,
  isAutoFetching = false,
  introDetection = null,
  accentTextClass,
  onSeekLine,
  onAdjustOffset,
  onResetOffset,
  onSnapFirstLyric,
  onSkipIntro,
  onClick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const lastScrolledIndexRef = useRef<number>(-1);
  const [showSyncHelp, setShowSyncHelp] = useState(false);
  const [snapToast, setSnapToast] = useState('');

  const handleSnapClick = () => {
    if (!onSnapFirstLyric) return;
    onSnapFirstLyric();
    setSnapToast('✅ 已將整首歌歌詞對準此刻開唱並自動記住！');
    setTimeout(() => setSnapToast(''), 2800);
  };

  // 計算當前應該高亮的歌詞行索引（同時支援 LRC 毫秒同步與純文字依音檔進度智慧估算同步）
  const activeIndex = useMemo(() => {
    const effectiveTime = currentTime + lyricOffset;

    if (lyricData.isSynced && lyricData.syncedLines.length > 0) {
      for (let i = lyricData.syncedLines.length - 1; i >= 0; i--) {
        if (lyricData.syncedLines[i].time <= effectiveTime) {
          return i;
        }
      }
      return -1;
    }

    // 純文字歌詞：依音檔實際進度自動平滑對齊高亮（扣除前奏 4% 與尾奏 4%）
    if (lyricData.plainLines.length > 0 && duration > 5) {
      const startMargin = duration * 0.04;
      const usableDuration = duration * 0.92;
      const ratio = Math.min(Math.max(0, (effectiveTime - startMargin) / usableDuration), 0.999);
      return Math.floor(ratio * lyricData.plainLines.length);
    }

    return -1;
  }, [currentTime, duration, lyricOffset, lyricData]);

  // 僅在容器內部平滑捲動置中，絕不干擾整個網頁視窗滾動
  useEffect(() => {
    if (activeIndex < 0 || activeIndex === lastScrolledIndexRef.current) return;
    lastScrolledIndexRef.current = activeIndex;

    const container = containerRef.current;
    const activeEl = container?.children[activeIndex] as HTMLElement | undefined;
    if (container && activeEl) {
      const targetTop =
        activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2;
      container.scrollTo({
        top: Math.max(0, targetTop),
        behavior: 'smooth',
      });
    }
  }, [activeIndex]);

  // 換歌或歌詞變更時重置捲動位置
  useEffect(() => {
    lastScrolledIndexRef.current = -1;
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0 });
    }
  }, [lyricData]);

  const hasAnyLyrics = lyricData.isSynced || lyricData.plainLines.length > 0;

  return (
    <div className="space-y-1.5 shrink-0">
      {/* 自動偵測到前段無音樂／MV 劇情片段時的智慧提示列 */}
      {introDetection?.detected && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-[10px] text-amber-300">
          <span className="truncate flex items-center gap-1 font-semibold" title={introDetection.reason}>
            <span>🎬</span>
            <span>
              {introDetection.method === 'waveform'
                ? `偵測前奏空白 ${introDetection.introSeconds.toFixed(1)}s（已自動對齊）`
                : `偵測 MV 前段非音樂約 ${introDetection.introSeconds.toFixed(1)}s（已自動校正）`}
            </span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {onSkipIntro && currentTime < introDetection.introSeconds && (
              <button
                type="button"
                onClick={() => onSkipIntro(introDetection.introSeconds)}
                className="px-2 py-0.5 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold transition"
                title="直接跳過無音樂前段進入正歌"
              >
                ⏭ 跳過前段
              </button>
            )}
            {onSnapFirstLyric && lyricData.isSynced && (
              <button
                type="button"
                onClick={handleSnapClick}
                className="px-2 py-0.5 rounded-md bg-zinc-900/80 hover:bg-zinc-800 border border-amber-500/40 text-amber-200 font-semibold transition"
                title="聽見歌手唱出第一句歌詞時點一下，立即精準鎖定整首歌對齊"
              >
                ⚡ 剛開唱對齊
              </button>
            )}
          </div>
        </div>
      )}

      {/* ⚡ 開唱對齊詳細說明折疊小卡（點擊下方「? 怎麼用」展開） */}
      {showSyncHelp && (
        <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-[11px] text-zinc-200 leading-relaxed space-y-1">
          <div className="flex items-center justify-between font-bold text-amber-300">
            <span>⚡ 「開唱對齊」使用說明</span>
            <button
              type="button"
              onClick={() => setShowSyncHelp(false)}
              className="text-xs px-1 hover:opacity-70"
            >
              ✕
            </button>
          </div>
          <p>
            當 MV 開頭有劇情／空白導致歌詞太早跑時：<strong>在聽見歌手「剛唱出第一句歌詞」的瞬間</strong>，點一下歌詞框右上角的 <strong>「⚡ 開唱對齊」</strong>，系統就會自動把整首歌的歌詞鎖定到人聲並永久記住！
          </p>
        </div>
      )}

      {/* 按下「⚡ 開唱對齊」後的即時成功回饋 */}
      {snapToast && (
        <div className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300 text-center">
          {snapToast}
        </div>
      )}

      <div
        className="w-full h-32 bg-zinc-950/60 rounded-2xl px-7 py-4 overflow-hidden border border-zinc-800/80 relative shrink-0 group transition hover:border-zinc-700/80"
      >
        {/* 360° 環繞歌詞的音樂動態音波光環（支援本機 MP3 真實頻譜與 YouTube 律動波形） */}
        <LyricAudioVisualizer
          isPlaying={isPlaying}
          isYouTube={isYouTube}
          audioElement={audioElement}
        />

        {/* 右上角懸停微調與編輯工具列 */}
        {hasAnyLyrics && (
          <div
            className="absolute top-1.5 right-2 z-20 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-zinc-900/90 backdrop-blur-md px-1.5 py-0.5 rounded-lg border border-zinc-700/70 text-[10px]"
            onClick={(e) => e.stopPropagation()}
          >
            {onSnapFirstLyric && lyricData.isSynced && (
              <button
                type="button"
                onClick={handleSnapClick}
                className="px-1.5 py-0.5 rounded hover:bg-zinc-800 text-amber-300 font-semibold border-r border-zinc-700 pr-2"
                title="MV 前奏較長時，在聽見第一句歌詞開唱的瞬間按一下即可精準對齊"
              >
                ⚡ 開唱對齊
              </button>
            )}
            {onAdjustOffset && (
            <>
              <button
                type="button"
                onClick={() => onAdjustOffset(-0.5)}
                className="px-1.5 py-0.5 rounded hover:bg-zinc-800 text-zinc-300 font-mono"
                title="歌詞延後 0.5 秒"
              >
                -0.5s
              </button>
              <button
                type="button"
                onClick={onResetOffset}
                className="px-1 py-0.5 rounded hover:bg-zinc-800 text-amber-300 font-mono"
                title="點擊重置時間軸偏移"
              >
                {lyricOffset === 0
                  ? '同步'
                  : `${lyricOffset > 0 ? '+' : ''}${lyricOffset.toFixed(1)}s`}
              </button>
              <button
                type="button"
                onClick={() => onAdjustOffset(0.5)}
                className="px-1.5 py-0.5 rounded hover:bg-zinc-800 text-zinc-300 font-mono"
                title="歌詞提早 0.5 秒"
              >
                +0.5s
              </button>
            </>
          )}
          {onClick && (
            <button
              type="button"
              onClick={onClick}
              className="px-1.5 py-0.5 rounded hover:bg-zinc-800 text-zinc-300 border-l border-zinc-700 pl-2"
              title="搜尋或手動編輯歌詞"
            >
              ✏️
            </button>
          )}
        </div>
      )}

      {/* 歌詞滾動區域（帶上下柔化漸層遮罩，浮於音波光環正中央） */}
      <div
        className="relative z-10 h-full w-full"
        style={{
          maskImage:
            'linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)',
        }}
      >
        {isAutoFetching ? (
          <div className="h-full flex flex-col items-center justify-center text-zinc-400 text-xs gap-1.5 animate-pulse">
            <span>🔍 正在依據音檔長度自動同步歌詞...</span>
          </div>
        ) : lyricData.isSynced ? (
          <div
            ref={containerRef}
            className="h-full overflow-y-auto no-scrollbar space-y-2.5 text-center py-8 relative"
          >
            {lyricData.syncedLines.map((line, idx) => (
              <p
                key={`${idx}-${line.time}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSeekLine) {
                    onSeekLine(Math.max(0, line.time - lyricOffset));
                  }
                }}
                title={onSeekLine ? '點擊此句歌詞跳轉音檔進度' : undefined}
                className={`text-xs sm:text-sm transition-all duration-300 cursor-pointer hover:opacity-100 ${
                  idx === activeIndex
                    ? `${accentTextClass} font-bold scale-105 opacity-100`
                    : 'text-zinc-500 opacity-50 scale-95'
                }`}
              >
                {line.text}
              </p>
            ))}
          </div>
        ) : lyricData.plainLines.length > 0 ? (
          <div
            ref={containerRef}
            className="h-full overflow-y-auto no-scrollbar space-y-2 text-center py-8 relative"
          >
            {lyricData.plainLines.map((line, idx) => (
              <p
                key={idx}
                onClick={onClick}
                className={`text-xs sm:text-sm transition-all duration-300 cursor-pointer ${
                  idx === activeIndex
                    ? `${accentTextClass} font-bold scale-105 opacity-100`
                    : 'text-zinc-500 opacity-55 scale-95'
                }`}
              >
                {line}
              </p>
            ))}
          </div>
        ) : (
          <div
            onClick={onClick}
            className="h-full flex flex-col items-center justify-center text-zinc-500 text-xs gap-1 cursor-pointer group-hover:text-zinc-300 transition"
          >
            <span>暫無歌詞資訊</span>
            <span className="text-[10px] text-indigo-400 font-semibold">
              點擊此處線上搜尋或貼上歌詞 🔍
            </span>
          </div>
        )}
      </div>
      </div>

      {/* 輕量直覺提示：讓使用者一眼知道可點歌詞跳轉、已記住的對齊狀態與「⚡ 開唱對齊」用法 */}
      {hasAnyLyrics && (
        <div className="flex items-center justify-between gap-2 px-2 text-[10px] text-zinc-500">
          <span className="truncate flex items-center gap-1.5">
            {lyricOffset !== 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 font-mono font-semibold shrink-0">
                🔒 已記住對齊 ({lyricOffset > 0 ? '+' : ''}
                {lyricOffset.toFixed(1)}s)
              </span>
            )}
            <span className="truncate">
              💡 點任意歌詞可跳轉 · 移入可用「⚡ 開唱對齊」
            </span>
          </span>
          {lyricData.isSynced && (
            <button
              type="button"
              onClick={() => setShowSyncHelp((v) => !v)}
              className="shrink-0 underline underline-offset-2 text-amber-400 hover:opacity-80 font-semibold"
            >
              {showSyncHelp ? '收起說明' : '怎麼對齊？'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
