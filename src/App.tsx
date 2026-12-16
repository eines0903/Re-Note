import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  THEMES,
  DEFAULT_CUSTOM_COLORS,
  isLightHex,
  type Theme,
  type CustomThemeColors,
} from './constants/themes';
import { usePlaylistManager } from './hooks/usePlaylistManager';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { parseLyrics } from './utils/lyricParser';
import { autoFetchBestLyricWithMeta } from './utils/lyricSearch';
import {
  detectLocalAudioIntro,
  estimateYouTubeMvIntro,
  type IntroDetectionResult,
} from './utils/introDetector';
import {
  saveRememberedLyricOffset,
  getRememberedLyricOffset,
  hydrateSongsWithRememberedOffsets,
} from './utils/lyricOffsetStore';
import { formatTime } from './utils/formatTime';
import { VinylRecord } from './components/VinylRecord';
import { LyricViewer } from './components/LyricViewer';
import { PlaylistDrawer } from './components/PlaylistDrawer';
import { LeatherSidebar, type SidebarTabId } from './components/LeatherSidebar';
import { DiaryBookshelfCard } from './components/DiaryBookshelfCard';
import { BatchUploader } from './components/BatchUploader';
import { CoverModal } from './components/CoverModal';
import { YouTubeModal } from './components/YouTubeModal';
import { LyricModal } from './components/LyricModal';
import { SortModal } from './components/SortModal';
import { ListeningReportModal } from './components/ListeningReportModal';
import { MiniPlayer } from './components/MiniPlayer';
import { FeedbackModal } from './components/FeedbackModal';
import { ButtonSettingsModal } from './components/ButtonSettingsModal';
import { AuthModal } from './components/AuthModal';
import { MusicDiaryModal } from './components/MusicDiaryModal';
import { ThemeCustomizerModal } from './components/ThemeCustomizerModal';
import { FeatureGuideModal } from './components/FeatureGuideModal';
import { useButtonSettings } from './hooks/useButtonSettings';
import {
  useCloudSync,
  mergeLocalAndCloudSongs,
  mergeLocalAndCloudPlaylists,
} from './hooks/useCloudSync';
import type { ButtonShape, ButtonStyleTheme } from './types/customButtons';
import {
  loadAllSongsFromDB,
  deleteSongFromDB,
  updateSongInDB,
  saveSongToDB,
  loadAllDiariesFromDB,
  saveDiaryToDB,
  deleteDiaryFromDB,
} from './utils/indexedDb';
import {
  loadAllDiariesFromCloud,
  saveDiaryToCloud,
  deleteDiaryFromCloud,
} from './utils/supabaseClient';
import type { SongItem } from './types/song';
import type { MusicDiaryEntry } from './types/diary';
import { getMoodPalette } from './constants/moods';

export default function App() {
  const [currentTheme, setCurrentTheme] = useState<Theme>(() => {
    const savedId = localStorage.getItem('munote_theme_id_v1');
    return THEMES.find((t) => t.id === savedId) || THEMES[0];
  });
  const [customColors, setCustomColors] = useState<CustomThemeColors>(() => {
    try {
      const saved = localStorage.getItem('munote_custom_theme_v1');
      if (saved) return { ...DEFAULT_CUSTOM_COLORS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_CUSTOM_COLORS;
  });
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState<boolean>(() => {
    // 首次造訪時輕柔顯示一次功能小技巧（關閉後不再打擾）
    return localStorage.getItem('munote_guide_seen_v1') !== 'true';
  });

  const handleCloseGuide = () => {
    setIsGuideModalOpen(false);
    localStorage.setItem('munote_guide_seen_v1', 'true');
  };

  const handleSelectTheme = (theme: Theme) => {
    setCurrentTheme(theme);
    localStorage.setItem('munote_theme_id_v1', theme.id);
    setCustomColors((prev) => {
      const next = { ...prev, enabled: false };
      localStorage.setItem('munote_custom_theme_v1', JSON.stringify(next));
      return next;
    });
  };

  const handleChangeCustomColors = (next: CustomThemeColors) => {
    setCustomColors(next);
    localStorage.setItem('munote_custom_theme_v1', JSON.stringify(next));
  };
  const [isCoverModalOpen, setIsCoverModalOpen] = useState(false);
  const [isYouTubeModalOpen, setIsYouTubeModalOpen] = useState(false);
  const [isLyricModalOpen, setIsLyricModalOpen] = useState(false);
  const [isSortModalOpen, setIsSortModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isButtonSettingsModalOpen, setIsButtonSettingsModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isDiaryModalOpen, setIsDiaryModalOpen] = useState(false);
  const [diaryInitialTab, setDiaryInitialTab] = useState<'write' | 'calendar' | 'list'>('write');
  const [diaries, setDiaries] = useState<MusicDiaryEntry[]>([]);

  // 用戶按鍵與快捷鍵個人化設定管理
  const {
    buttonBarConfig,
    shortcuts,
    saveButtonBarConfig,
    saveShortcuts,
    resetAllSettings,
  } = useButtonSettings();

  // 隱藏歌曲清單，只留播放中的歌曲 (🔻/🔺 按鈕控制) ＋ 左側索引列定位 ＋ 頂部全域搜尋
  const [isPlaylistCollapsed, setIsPlaylistCollapsed] = useState(false);
  const [isPlaylistFocused, setIsPlaylistFocused] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const playlistSectionRef = useRef<HTMLDivElement>(null);

  // 桌面寵物大小的迷你黑膠播放器 ＋ 縮小頁面/切換分頁自動偵測開關（預設開啟）
  const [isMiniPlayerOpen, setIsMiniPlayerOpen] = useState(false);
  const [isWindowShrunk, setIsWindowShrunk] = useState(false);
  const [autoMiniOnShrink, setAutoMiniOnShrink] = useState<boolean>(() => {
    const saved = localStorage.getItem('munote_auto_mini_on_shrink_v1');
    return saved === null ? true : saved === 'true';
  });
  const autoOpenedByShrinkRef = useRef(false);
  const shrinkDismissedRef = useRef(false);
  const peakViewportWidthRef = useRef(
    typeof window !== 'undefined' ? Math.max(window.innerWidth, 1024) : 1280
  );
  const miniOpenPipRef = useRef<
    ((preferredMode?: 'island' | 'bubble' | 'card', silent?: boolean) => Promise<boolean>) | null
  >(null);
  const silentKeepAliveRef = useRef<HTMLAudioElement | null>(null);

  const handleToggleAutoMiniOnShrink = useCallback(() => {
    setAutoMiniOnShrink((prev) => {
      const next = !prev;
      localStorage.setItem('munote_auto_mini_on_shrink_v1', next ? 'true' : 'false');
      if (!next) {
        setIsWindowShrunk(false);
      }
      return next;
    });
  }, []);

  // 播放器自訂名稱 (支援一鍵重新命名與 LocalStorage 持久化)
  const DEFAULT_PLAYER_NAME = 'Re:Note';
  const [playerName, setPlayerName] = useState<string>(() => {
    const saved = localStorage.getItem('vinyl_player_custom_name');
    if (!saved || saved === '線上黑膠音樂播放器' || saved === 'MUNote') {
      return DEFAULT_PLAYER_NAME;
    }
    return saved;
  });
  const [isEditingPlayerName, setIsEditingPlayerName] = useState(false);
  const [tempPlayerName, setTempPlayerName] = useState('');
  const nameInputRef = useRef<HTMLInputElement>(null);

  // 當播放器名稱變更時，即時更新網頁標籤頁 (Title)
  useEffect(() => {
    document.title = playerName === DEFAULT_PLAYER_NAME ? 'Re:Note' : `${playerName} - Re:Note`;
  }, [playerName]);

  const handleStartRename = () => {
    setTempPlayerName(playerName);
    setIsEditingPlayerName(true);
    setTimeout(() => {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }, 50);
  };

  const handleSavePlayerName = () => {
    const trimmed = tempPlayerName.trim();
    const finalName = trimmed || DEFAULT_PLAYER_NAME;
    setPlayerName(finalName);
    localStorage.setItem('vinyl_player_custom_name', finalName);
    setIsEditingPlayerName(false);
  };

  const handleResetPlayerName = () => {
    setPlayerName(DEFAULT_PLAYER_NAME);
    localStorage.removeItem('vinyl_player_custom_name');
    setIsEditingPlayerName(false);
  };

  const handleCancelRename = () => {
    setIsEditingPlayerName(false);
  };

  // 離線網路狀態監聽與 PWA 安裝支援
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    }
  };

  const {
    allSongs,
    playlists,
    replacePlaylists,
    activePlaylistId,
    setActivePlaylistId,
    currentSort,
    setCurrentSort,
    currentSong,
    currentQueue,
    isShuffle,
    toggleShuffle,
    handleNext,
    handlePrev,
    selectSongById,
    addSongs,
    removeSong,
    updateSong,
    setAllSongs,
    clearAll,
    recordPlay,
    createPlaylist,
    deletePlaylist,
    addSongToPlaylist,
    removeSongFromPlaylist,
    reorderActiveSongs,
  } = usePlaylistManager();

  const {
    audioRef,
    isYouTube,
    isPlaying,
    currentTime,
    duration,
    volume,
    setVolume,
    isMuted,
    toggleMute,
    playbackMode,
    setPlaybackMode,
    togglePlay,
    startPlayback,
    seek,
    handleLoadedMetadata,
    handleTimeUpdate,
    handleSeekChange,
    handleSeekCommit,
  } = useAudioPlayer(currentSong?.audioUrl || '', handleNext);

  // 自動偵測「縮小瀏覽器視窗」或「最小化／切換分頁」並自動切換為桌面動態島迷你黑膠
  useEffect(() => {
    if (!autoMiniOnShrink) {
      setIsWindowShrunk(false);
      return;
    }

    const checkWindowShrink = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w > peakViewportWidthRef.current) {
        peakViewportWidthRef.current = w;
      }

      const shrunkByThreshold = w <= 960 || h <= 620;
      const shrunkByRatio =
        peakViewportWidthRef.current >= 1100 && w <= peakViewportWidthRef.current * 0.78;
      const isShrunk = shrunkByThreshold || shrunkByRatio;
      const isRestored =
        w >= 1020 &&
        h >= 660 &&
        (peakViewportWidthRef.current < 1100 || w >= peakViewportWidthRef.current * 0.85);

      if (isShrunk) {
        if (!shrinkDismissedRef.current) {
          setIsWindowShrunk(true);
          setIsMiniPlayerOpen((prev) => {
            if (!prev) {
              autoOpenedByShrinkRef.current = true;
              return true;
            }
            return prev;
          });
        }
      } else if (isRestored) {
        shrinkDismissedRef.current = false;
        setIsWindowShrunk(false);
        if (autoOpenedByShrinkRef.current) {
          autoOpenedByShrinkRef.current = false;
          setIsMiniPlayerOpen(false);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden && isPlaying) {
        setIsMiniPlayerOpen(true);
        // 嘗試靜默彈出桌面 Picture-in-Picture 播放泡泡（若瀏覽器已授權自動子母畫面會直接浮出所有頁面之上）
        miniOpenPipRef.current?.('bubble', true).catch(() => {});
      }
    };

    checkWindowShrink();
    window.addEventListener('resize', checkWindowShrink);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Chrome / Edge 原生 Automatic Picture-in-Picture：切分頁或最小化時自動彈出桌面播放泡泡
    let registeredAutoPip = false;
    if ('mediaSession' in navigator) {
      try {
        (navigator.mediaSession as any).setActionHandler('enterpictureinpicture', () => {
          setIsMiniPlayerOpen(true);
          miniOpenPipRef.current?.('bubble', true).catch(() => {});
        });
        registeredAutoPip = true;
      } catch {
        // 瀏覽器不支援 enterpictureinpicture 時靜默略過
      }
    }

    return () => {
      window.removeEventListener('resize', checkWindowShrink);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (registeredAutoPip && 'mediaSession' in navigator) {
        try {
          (navigator.mediaSession as any).setActionHandler('enterpictureinpicture', null);
        } catch {
          // ignore
        }
      }
    };
  }, [autoMiniOnShrink, isPlaying]);

  // YouTube 播放時啟用超輕量靜音 MediaSession 保活音軌，讓 Chrome/Edge 自動子母畫面 (Auto-PiP) 在切分頁或最小化時也能正確觸發！
  useEffect(() => {
    if (!silentKeepAliveRef.current) {
      // 0.1 秒純靜音 WAV（44 bytes header + 800 bytes 靜音樣本，零雜音、不耗電）
      const silentWav =
        'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
      const el = new Audio(silentWav);
      el.loop = true;
      el.volume = 0.01;
      silentKeepAliveRef.current = el;
    }

    const keepAlive = silentKeepAliveRef.current;
    if (isPlaying && isYouTube && autoMiniOnShrink) {
      keepAlive.play().catch(() => {});
    } else {
      keepAlive.pause();
    }
  }, [isPlaying, isYouTube, autoMiniOnShrink]);

  // 同步系統媒體資訊與鍵盤/工作列播放控制（支援 Windows 媒體控制列與 Chrome Auto-PiP）
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentSong) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentSong.title || 'Re:Note',
        artist: currentSong.artist || playerName,
        album: playerName,
        artwork: currentSong.coverUrl ? [{ src: currentSong.coverUrl, sizes: '512x512' }] : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => startPlayback());
      navigator.mediaSession.setActionHandler('pause', () => togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => handlePrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => handleNext());
    } catch {
      // ignore
    }
  }, [currentSong, isPlaying, playerName, startPlayback, togglePlay, handlePrev, handleNext]);

  const onNext = useCallback(() => {
    startPlayback();
    handleNext();
  }, [startPlayback, handleNext]);

  const onPrev = useCallback(() => {
    startPlayback();
    handlePrev();
  }, [startPlayback, handlePrev]);

  const onSelectSong = useCallback(
    (songId: string) => {
      startPlayback();
      selectSongById(songId);
    },
    [startPlayback, selectSongById]
  );

  // 循環播放模式切換：循環播放同一首、自動播放下一首、不要自動播放
  const cyclePlaybackMode = useCallback(() => {
    setPlaybackMode((prev) => {
      if (prev === 'loop-all') return 'loop-one';
      if (prev === 'loop-one') return 'stop-after';
      return 'loop-all';
    });
  }, [setPlaybackMode]);

  // 頁面載入時從本機 IndexedDB 資料庫還原歌曲庫與音樂日記
  useEffect(() => {
    loadAllSongsFromDB()
      .then((savedSongs) => {
        if (savedSongs && savedSongs.length > 0) {
          setAllSongs(hydrateSongsWithRememberedOffsets(savedSongs));
        }
      })
      .catch((err) => console.warn('載入本機歷史歌曲庫失敗:', err));

    loadAllDiariesFromDB()
      .then((savedDiaries) => {
        if (savedDiaries && savedDiaries.length > 0) {
          setDiaries(savedDiaries);
        }
      })
      .catch((err) => console.warn('載入音樂日記失敗:', err));
  }, [setAllSongs]);

  // 聆聽計數自動統計：當歌曲播放超過 3 秒時，計入播放次數與最後播放時間
  const recordedSongRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      isPlaying &&
      currentSong &&
      currentTime > 3 &&
      recordedSongRef.current !== currentSong.id
    ) {
      recordedSongRef.current = currentSong.id;
      recordPlay(currentSong.id);
    }
  }, [isPlaying, currentSong, currentTime, recordPlay]);

  useEffect(() => {
    if (currentSong?.id !== recordedSongRef.current) {
      recordedSongRef.current = null;
    }
  }, [currentSong?.id]);

  // Supabase 混合架構雲端同步 Hook
  const cloud = useCloudSync(isOnline);
  const isApplyingCloudRef = useRef(false);
  const hasPulledForUserRef = useRef<string | null>(null);

  const performCloudSync = useCallback(async () => {
    const pulled = await cloud.pullCloudData();
    if (!pulled) return;

    isApplyingCloudRef.current = true;
    try {
      // 1. 套用雲端個人設定 (播放器名稱、主題、按鍵外觀與快捷鍵)
      if (pulled.profile?.playerName) {
        const syncedName =
          pulled.profile.playerName === '線上黑膠音樂播放器' ||
          pulled.profile.playerName === 'MUNote'
            ? DEFAULT_PLAYER_NAME
            : pulled.profile.playerName;
        setPlayerName(syncedName);
        localStorage.setItem('vinyl_player_custom_name', syncedName);
      }
      if (pulled.profile?.themeId) {
        const matchedTheme = THEMES.find((t) => t.id === pulled.profile?.themeId);
        if (matchedTheme) setCurrentTheme(matchedTheme);
      }
      if (pulled.profile?.buttonSettings?.buttonBarConfig) {
        saveButtonBarConfig(pulled.profile.buttonSettings.buttonBarConfig);
      }
      if (pulled.profile?.buttonSettings?.shortcuts) {
        saveShortcuts(pulled.profile.buttonSettings.shortcuts);
      }

      // 2. 合併本機與雲端歌曲 (YouTube 跨裝置可播；本機 MP3 保留原裝置 Blob，並自動還原已記憶的開唱對齊)
      const mergedSongs = hydrateSongsWithRememberedOffsets(
        mergeLocalAndCloudSongs(allSongs, pulled.songs)
      );
      setAllSongs(mergedSongs);
      for (const s of pulled.songs) {
        if (!s.isLocalOnly && s.audioUrl) {
          await saveSongToDB(s).catch(() => {});
        }
      }

      // 3. 合併本機與雲端自訂播放清單
      const mergedPlaylists = mergeLocalAndCloudPlaylists(playlists, pulled.playlists);
      await replacePlaylists(mergedPlaylists);

      // 4. 將合併後的最新狀態回推雲端，確保本機新增的曲目與設定也上雲
      await cloud.pushLibraryToCloud(mergedSongs, mergedPlaylists);

      // 5. 同步合併音樂日記（本機 IndexedDB ＋ Supabase 雲端）
      if (cloud.user) {
        const cloudDiaries = await loadAllDiariesFromCloud(cloud.user.id);
        if (cloudDiaries) {
          const map = new Map<string, MusicDiaryEntry>();
          diaries.forEach((d) => map.set(d.id, d));
          cloudDiaries.forEach((d) => {
            const prev = map.get(d.id);
            if (!prev || d.updatedAt >= prev.updatedAt) map.set(d.id, d);
          });
          const mergedDiaries = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
          setDiaries(mergedDiaries);
          for (const d of mergedDiaries) {
            await saveDiaryToDB(d).catch(() => {});
            await saveDiaryToCloud(d, cloud.user.id).catch(() => {});
          }
        }
      }
    } finally {
      setTimeout(() => {
        isApplyingCloudRef.current = false;
      }, 600);
    }
  }, [
    cloud,
    allSongs,
    playlists,
    setAllSongs,
    replacePlaylists,
    saveButtonBarConfig,
    saveShortcuts,
  ]);

  // 登入成功後自動拉取並合併一次雲端資料
  useEffect(() => {
    if (cloud.user && isOnline && hasPulledForUserRef.current !== cloud.user.id) {
      hasPulledForUserRef.current = cloud.user.id;
      performCloudSync();
    }
    if (!cloud.user) {
      hasPulledForUserRef.current = null;
    }
  }, [cloud.user, isOnline, performCloudSync]);

  // 當個人設定變動時，自動防抖推送至雲端
  useEffect(() => {
    if (!cloud.user || !isOnline || isApplyingCloudRef.current) return;
    const timer = setTimeout(() => {
      cloud.pushProfileSettings({
        playerName,
        themeId: currentTheme.id,
        buttonBarConfig,
        shortcuts,
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [cloud.user, isOnline, playerName, currentTheme.id, buttonBarConfig, shortcuts]);

  // 當歌曲或播放清單變動時，自動防抖同步中繼資料至雲端 (MP3 二進位檔不上傳)
  useEffect(() => {
    if (!cloud.user || !isOnline || isApplyingCloudRef.current) return;
    if (allSongs.length === 0 && playlists.length === 0) return;
    const timer = setTimeout(() => {
      cloud.pushLibraryToCloud(allSongs, playlists);
    }, 1800);
    return () => clearTimeout(timer);
  }, [cloud.user, isOnline, allSongs, playlists]);

  const handleTogglePlay = useCallback(() => {
    if (currentSong?.isLocalMissing) {
      alert(
        '💾 此歌曲為您另一台裝置的本機 MP3 檔案（混合架構為保護隱私與節省流量不上傳 MP3 實體檔）。\n請在原裝置播放，或點擊「匯入多首 MP3」重新載入此音檔！'
      );
      return;
    }
    if (!isOnline && isYouTube) {
      alert('📡 目前處於離線狀態，YouTube 串流需連接網路；請點選已匯入的本機 MP3 歌曲進行離線聆聽！');
      return;
    }
    togglePlay();
  }, [currentSong?.isLocalMissing, isOnline, isYouTube, togglePlay]);

  useKeyboardShortcuts({
    onTogglePlay: handleTogglePlay,
    onNext: onNext,
    onPrev: onPrev,
    onToggleMini: () => setIsMiniPlayerOpen((prev) => !prev),
    customShortcuts: shortcuts,
  });

  const lyricData = useMemo(
    () => parseLyrics(currentSong?.lrcContent || ''),
    [currentSong?.lrcContent]
  );

  // 自動依據音檔時長比對並同步最佳 LRC 動態歌詞 ＋ 自動偵測前段無音樂／MV 劇情片段
  const [isAutoFetchingLyric, setIsAutoFetchingLyric] = useState(false);
  const [introDetection, setIntroDetection] = useState<IntroDetectionResult | null>(null);
  const autoFetchedLyricIdsRef = useRef<Set<string>>(new Set());
  const analyzedIntroIdsRef = useRef<Set<string>>(new Set());

  // 切換歌曲時重置前段偵測顯示
  useEffect(() => {
    setIntroDetection(null);
  }, [currentSong?.id]);

  // 1. 本機 MP3 真實波形偵測前段無音樂空白
  useEffect(() => {
    if (!currentSong || isYouTube || !currentSong.audioUrl.startsWith('blob:')) return;
    if (analyzedIntroIdsRef.current.has(currentSong.id)) return;

    analyzedIntroIdsRef.current.add(currentSong.id);
    let cancelled = false;
    const targetSongId = currentSong.id;
    const existingOffset = currentSong.lyricOffset;

    detectLocalAudioIntro(currentSong.audioUrl).then(async (res) => {
      if (cancelled || !res) return;
      if (res.detected) {
        setIntroDetection(res);
        // 若使用者從未手動對齊過此曲，才自動套用前奏偏移，絕不覆蓋使用者已調好的對齊
        const remembered = getRememberedLyricOffset(currentSong);
        if (!existingOffset && remembered === undefined) {
          const autoOffset = -res.introSeconds;
          updateSong(targetSongId, { lyricOffset: autoOffset });
          await updateSongInDB(targetSongId, { lyricOffset: autoOffset }).catch(() => {});
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentSong?.id, currentSong?.audioUrl, currentSong?.lyricOffset, isYouTube, updateSong]);

  // 2. 自動抓取最佳 LRC 歌詞 ＋ YouTube MV 前段無音樂片段智慧比對偵測
  useEffect(() => {
    if (!currentSong || !isOnline) return;
    const hasLyrics = Boolean(currentSong.lrcContent && currentSong.lrcContent.trim().length > 0);
    // 若為 YouTube MV 且尚未取得 duration，等待 duration 就緒再比對
    if (isYouTube && duration <= 0) return;

    const cacheKey = `${currentSong.id}_${isYouTube ? 'yt' : 'local'}`;
    if (autoFetchedLyricIdsRef.current.has(cacheKey)) return;
    if (hasLyrics && !isYouTube) return;

    autoFetchedLyricIdsRef.current.add(cacheKey);
    let cancelled = false;
    const targetSongId = currentSong.id;
    const existingOffset = currentSong.lyricOffset;

    if (!hasLyrics) setIsAutoFetchingLyric(true);
    autoFetchBestLyricWithMeta(
      currentSong.title,
      currentSong.artist,
      duration > 0 ? duration : undefined
    )
      .then(async ({ lrcContent: fetchedLrc, officialDuration }) => {
        if (cancelled) return;
        const updates: Partial<SongItem> = {};
        if (!hasLyrics && fetchedLrc && fetchedLrc.trim()) {
          updates.lrcContent = fetchedLrc;
        }

        // 若為 YouTube MV，比對 MV 長度與官方原曲長度差異以偵測前段無音樂／劇情片段
        if (isYouTube && duration > 0 && officialDuration) {
          const mvIntro = estimateYouTubeMvIntro(duration, officialDuration);
          if (mvIntro?.detected) {
            setIntroDetection(mvIntro);
            const remembered = getRememberedLyricOffset(currentSong);
            if (!existingOffset && remembered === undefined) {
              updates.lyricOffset = -mvIntro.introSeconds;
            }
          }
        }

        if (Object.keys(updates).length > 0) {
          updateSong(targetSongId, updates);
          await updateSongInDB(targetSongId, updates).catch(() => {});
        }
      })
      .finally(() => {
        if (!cancelled) setIsAutoFetchingLyric(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentSong?.id,
    currentSong?.lrcContent,
    currentSong?.title,
    currentSong?.artist,
    currentSong?.lyricOffset,
    duration,
    isOnline,
    isYouTube,
    updateSong,
  ]);

  const handleAdjustLyricOffset = async (deltaSec: number) => {
    if (!currentSong) return;
    const nextOffset = Math.round(((currentSong.lyricOffset || 0) + deltaSec) * 10) / 10;
    saveRememberedLyricOffset(currentSong, nextOffset);
    updateSong(currentSong.id, { lyricOffset: nextOffset });
    await updateSongInDB(currentSong.id, { lyricOffset: nextOffset }).catch(() => {});
  };

  const handleResetLyricOffset = async () => {
    if (!currentSong) return;
    saveRememberedLyricOffset(currentSong, 0);
    updateSong(currentSong.id, { lyricOffset: 0 });
    await updateSongInDB(currentSong.id, { lyricOffset: 0 }).catch(() => {});
  };

  // 一鍵開唱對齊：聽見第一句歌詞開唱的瞬間點擊，立即將整首歌的 LRC 時間軸精準鎖定並永久記住（只需調一次）
  const handleSnapFirstLyric = async () => {
    if (!currentSong || !lyricData.isSynced || lyricData.syncedLines.length === 0) return;
    const firstLyricTime = lyricData.syncedLines[0].time;
    const snappedOffset = Math.round((firstLyricTime - currentTime) * 10) / 10;
    saveRememberedLyricOffset(currentSong, snappedOffset);
    updateSong(currentSong.id, { lyricOffset: snappedOffset });
    await updateSongInDB(currentSong.id, { lyricOffset: snappedOffset }).catch(() => {});
  };

  const handleRemoveSong = async (songId: string) => {
    const target = currentQueue.find((s) => s.id === songId);
    if (target) {
      if (target.audioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.audioUrl);
      }
      if (target.coverUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.coverUrl);
      }
    }
    removeSong(songId);
    await deleteSongFromDB(songId);
    cloud.deleteSongFromCloud(songId).catch(() => {});
  };

  const handleClearAll = async () => {
    for (const song of currentQueue) {
      await deleteSongFromDB(song.id);
      if (song.audioUrl.startsWith('blob:')) URL.revokeObjectURL(song.audioUrl);
    }
    clearAll();
  };

  const handleSelectCover = async (
    newCoverUrl: string,
    newArtist?: string,
    newTitle?: string
  ) => {
    if (currentSong) {
      const updates: Partial<SongItem> = { coverUrl: newCoverUrl };
      if (newArtist && currentSong.artist === '未知歌手') {
        updates.artist = newArtist;
      }
      if (
        newTitle &&
        (currentSong.title.includes('_128k') || currentSong.title.includes('MV'))
      ) {
        updates.title = newTitle;
      }
      updateSong(currentSong.id, updates);
      await updateSongInDB(currentSong.id, updates);
    }
  };

  const handleSaveLyric = async (newLrc: string) => {
    if (currentSong) {
      const updates: Partial<SongItem> = { lrcContent: newLrc };
      updateSong(currentSong.id, updates);
      await updateSongInDB(currentSong.id, updates);
    }
  };

  const handleAddYouTubeSong = async (newSong: SongItem) => {
    const remembered = getRememberedLyricOffset(newSong);
    const finalSong = remembered !== undefined ? { ...newSong, lyricOffset: remembered } : newSong;
    addSongs([finalSong]);
    await saveSongToDB(finalSong);
  };

  // 音樂日記儲存與刪除 (支援「心情換主題」＋ 雲端雙軌同步)
  const handleSaveDiary = async (entry: MusicDiaryEntry, applyMoodTheme?: string) => {
    setDiaries((prev) => {
      const filtered = prev.filter((d) => d.id !== entry.id);
      return [entry, ...filtered].sort((a, b) => b.createdAt - a.createdAt);
    });
    await saveDiaryToDB(entry);
    if (cloud.user) {
      await saveDiaryToCloud(entry, cloud.user.id);
    }
    if (applyMoodTheme) {
      const targetTheme = THEMES.find((t) => t.id === applyMoodTheme);
      if (targetTheme) setCurrentTheme(targetTheme);
    }
  };

  const handleDeleteDiary = async (id: string) => {
    setDiaries((prev) => prev.filter((d) => d.id !== id));
    await deleteDiaryFromDB(id);
    if (cloud.user) {
      await deleteDiaryFromCloud(id, cloud.user.id);
    }
  };

  const openDiaryModal = (tab: 'write' | 'calendar' | 'list' = 'write') => {
    setDiaryInitialTab(tab);
    setIsDiaryModalOpen(true);
  };

  const currentSongLatestDiary = currentSong
    ? diaries.find((d) => d.songId === currentSong.id) || null
    : null;

  const getButtonShapeClass = (shape: ButtonShape) => {
    if (shape === 'pill') return 'rounded-full';
    if (shape === 'squircle') return 'rounded-2xl';
    return 'rounded-xl';
  };

  const getButtonThemeClass = (
    theme: ButtonStyleTheme,
    btnId: string,
    isActive?: boolean
  ) => {
    if (theme === 'minimal') {
      return isActive
        ? 'bg-zinc-700 text-white border border-zinc-500 shadow-md'
        : 'bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 shadow-sm';
    }
    if (theme === 'amber') {
      return isActive
        ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-black font-bold border border-amber-300 shadow-lg shadow-amber-500/30'
        : 'bg-gradient-to-r from-amber-700/80 to-amber-800/80 hover:from-amber-600 hover:to-amber-700 text-amber-100 border border-amber-500/50 shadow-md';
    }
    if (theme === 'neon') {
      return isActive
        ? 'bg-zinc-900 border border-pink-500 text-pink-300 shadow-[0_0_15px_rgba(236,72,153,0.5)]'
        : 'bg-zinc-900 border border-cyan-500/70 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.25)] hover:border-pink-400 hover:text-pink-300';
    }

    // 預設 vibrant 經典鮮明配色 (原截圖款)
    switch (btnId) {
      case 'install':
        return 'bg-indigo-600 hover:bg-indigo-500 text-white';
      case 'mini':
        return isActive
          ? 'bg-emerald-600 border border-emerald-400 text-white shadow-emerald-500/30 shadow-md'
          : 'bg-zinc-800/90 hover:bg-zinc-700 border border-zinc-700 text-zinc-200';
      case 'feedback':
        return 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40';
      case 'youtube':
        return 'bg-red-600/90 hover:bg-red-500 text-white';
      case 'upload':
        return 'bg-indigo-600 hover:bg-indigo-500 text-white';
      case 'report':
        return 'bg-emerald-600/90 hover:bg-emerald-500 text-white';
      case 'sort':
        return 'bg-purple-600/90 hover:bg-purple-500 text-white';
      case 'shuffle':
        return isShuffle
          ? 'bg-amber-500 text-black border border-amber-300 font-bold shadow-amber-500/30 shadow-md'
          : 'bg-pink-600/90 hover:bg-pink-500 text-white';
      default:
        return 'bg-zinc-800 text-white';
    }
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  const activeWarmGlow = customColors.enabled ? customColors.warmGlow : currentTheme.warmGlow;
  const isLightMode = customColors.enabled
    ? isLightHex(customColors.bgVia)
    : currentTheme.isLight;

  return (
    <div
      style={
        customColors.enabled
          ? {
              backgroundImage: `linear-gradient(135deg, ${customColors.bgFrom}, ${customColors.bgVia}, ${customColors.bgTo})`,
            }
          : {
              backgroundImage: `linear-gradient(135deg, ${currentTheme.previewColors[0]}, ${currentTheme.previewColors[1]}, ${currentTheme.previewColors[2]})`,
            }
      }
      className={`min-h-screen w-full relative overflow-x-hidden ${
        isLightMode ? 'munote-light' : 'text-white'
      } transition-colors duration-700 p-4 md:p-8 flex flex-col items-center justify-between font-sans`}
    >
      {/* 溫暖陽光氛圍柔光層 */}
      <div
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-700"
        style={{
          background: `radial-gradient(circle at 18% 12%, rgba(251, 191, 36, ${
            activeWarmGlow * 0.32
          }), transparent 55%), radial-gradient(circle at 85% 85%, rgba(251, 146, 60, ${
            activeWarmGlow * 0.22
          }), transparent 50%)`,
        }}
      />
      <audio
        ref={audioRef}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
      />
      {/* 隱形但維持渲染的 YouTube 播放節點，確保背景音訊順暢播放 */}
      <div
        id="yt-player-container"
        style={{
          position: 'fixed',
          bottom: -50,
          right: -50,
          width: 1,
          height: 1,
          opacity: 0.01,
          pointerEvents: 'none',
        }}
      />

      {/* 全站主體雙欄排版：左側縫線皮革筆記本索引列 ＋ 右側 Re:Note 主內容區 */}
      <div className="w-full max-w-[1340px] flex items-start gap-5 md:gap-7 flex-1 relative z-10 pb-20 md:pb-0">
        <LeatherSidebar
          activeTab={
            (isDiaryModalOpen
              ? 'diary'
              : isReportModalOpen
              ? 'recap'
              : isThemeModalOpen
              ? 'theme'
              : isButtonSettingsModalOpen || isFeedbackModalOpen || isAuthModalOpen || isGuideModalOpen
              ? 'settings'
              : isPlaylistFocused
              ? 'playlist'
              : 'home') as SidebarTabId
          }
          playlists={playlists}
          activePlaylistId={activePlaylistId}
          onSelectHome={() => {
            setIsPlaylistFocused(false);
            setIsDiaryModalOpen(false);
            setIsReportModalOpen(false);
            setIsThemeModalOpen(false);
            setIsButtonSettingsModalOpen(false);
            setIsFeedbackModalOpen(false);
            setIsAuthModalOpen(false);
            setIsGuideModalOpen(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectPlaylistItem={(playlistId) => {
            setActivePlaylistId(playlistId);
            setIsPlaylistCollapsed(false);
            setIsPlaylistFocused(true);
            setTimeout(() => {
              playlistSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 60);
          }}
          onCreatePlaylist={async (name) => {
            await createPlaylist(name);
            setIsPlaylistCollapsed(false);
            setIsPlaylistFocused(true);
          }}
          onSelectDiary={() => {
            setIsPlaylistFocused(false);
            openDiaryModal('calendar');
          }}
          onSelectRecap={() => {
            setIsPlaylistFocused(false);
            setIsReportModalOpen(true);
          }}
          onSelectTheme={() => {
            setIsPlaylistFocused(false);
            setIsThemeModalOpen(true);
          }}
          onOpenButtonSettings={() => setIsButtonSettingsModalOpen(true)}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onOpenFeedback={() => setIsFeedbackModalOpen(true)}
          onOpenGuide={() => setIsGuideModalOpen(true)}
        />

        <div className="flex-1 min-w-0 flex flex-col items-center">
      {/* 頂部第一列（依手繪設計稿）：左＝Logo＋標題＋副標；右＝搜尋欄＋通知鈴鐺＋帳號頭像 */}
      <header className="w-full max-w-6xl flex flex-wrap items-center justify-between gap-4 mb-3 pt-1">
        <div className="flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt="Re:Note Logo"
            className="w-11 h-11 rounded-2xl shadow-md shadow-amber-900/15 select-none shrink-0"
          />

          {/* 播放器名稱展示與一鍵重新命名編輯區 */}
          {isEditingPlayerName ? (
            <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-white/20 shadow-inner">
              <input
                ref={nameInputRef}
                type="text"
                value={tempPlayerName}
                onChange={(e) => setTempPlayerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSavePlayerName();
                  if (e.key === 'Escape') handleCancelRename();
                }}
                maxLength={40}
                placeholder="輸入播放器名稱..."
                className="bg-transparent text-white text-base md:text-lg font-bold outline-none border-b border-amber-400/80 px-1 py-0.5 w-48 sm:w-64 placeholder-zinc-500"
                autoFocus
              />
              <button
                onClick={handleSavePlayerName}
                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold rounded-lg transition shadow"
                title="儲存名稱 (Enter)"
              >
                儲存
              </button>
              <button
                onClick={handleResetPlayerName}
                className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs rounded-lg transition border border-zinc-700"
                title="恢復預設名稱"
              >
                預設
              </button>
              <button
                onClick={handleCancelRename}
                className="px-2 py-1 bg-transparent hover:bg-white/10 text-zinc-400 hover:text-white text-xs rounded-lg transition"
                title="取消 (Esc)"
              >
                取消
              </button>
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="flex items-center gap-2 group">
                <h1
                  onClick={handleStartRename}
                  className="text-2xl md:text-[26px] font-serif font-bold tracking-wide text-white/95 hover:text-amber-300 transition-colors cursor-pointer flex items-center gap-2 select-none leading-none"
                  title="點擊文字或按鈕即可一鍵重新命名播放器"
                >
                  <span>{playerName}</span>
                </h1>
                <button
                  onClick={handleStartRename}
                  className="px-2 py-0.5 text-[11px] text-zinc-400 hover:text-amber-300 bg-white/5 hover:bg-white/15 rounded-lg border border-white/10 transition flex items-center gap-1 group-hover:border-amber-400/50"
                  title="一鍵重新命名 PLAYER 的名字"
                >
                  <span>✏️</span>
                  <span className="hidden sm:inline font-medium">重新命名</span>
                </button>
              </div>
              <p className="text-[11px] text-zinc-400 italic tracking-wide mt-0.5 select-none">
                Replay the music, Relive the memories
              </p>
            </div>
          )}
        </div>

        {/* 右側：搜尋膠囊 ＋ 通知小鈴鐺 ＋ 雲端帳號頭像 */}
        <div className="flex items-center gap-2.5 relative z-10">
          <div className="relative flex items-center">
            <span className="absolute left-3 text-xs opacity-65 pointer-events-none">🔍</span>
            <input
              type="text"
              value={globalSearchQuery}
              onChange={(e) => setGlobalSearchQuery(e.target.value)}
              placeholder="搜尋歌曲、歌手..."
              className="w-40 sm:w-52 pl-8 pr-7 py-1.5 text-xs rounded-full bg-zinc-900/70 border border-zinc-700/70 focus:outline-none focus:border-amber-400/80 text-white placeholder-zinc-400 shadow-sm transition"
            />
            {globalSearchQuery && (
              <button
                type="button"
                onClick={() => setGlobalSearchQuery('')}
                className="absolute right-2.5 text-[10px] text-zinc-400 hover:text-white"
                title="清除搜尋"
              >
                ✕
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsGuideModalOpen(true)}
            className="w-9 h-9 rounded-full bg-zinc-900/75 hover:bg-zinc-800 border border-zinc-700/70 flex items-center justify-center text-sm shadow-sm transition active:scale-95"
            title="使用小技巧與功能通知"
          >
            🔔
          </button>

          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className={`h-9 px-3 rounded-full border flex items-center gap-1.5 text-xs font-semibold shadow-sm transition active:scale-95 ${
              cloud.user
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
                : 'bg-zinc-900/75 hover:bg-zinc-800 border-zinc-700/70 text-zinc-300'
            }`}
            title="Supabase 雲端帳號與跨裝置混合同步"
          >
            <span className="text-sm">{cloud.user ? (cloud.isAdmin ? '👑' : '👤') : '👤'}</span>
            <span className="hidden sm:inline max-w-[100px] truncate">
              {cloud.user
                ? cloud.profile?.displayName || cloud.user.email?.split('@')[0]
                : '登入雲端'}
            </span>
            {cloud.user && (
              <span className="text-[10px] opacity-80">
                {cloud.syncStatus === 'syncing'
                  ? '🔄'
                  : cloud.syncStatus === 'synced'
                  ? '✓'
                  : cloud.syncStatus === 'offline'
                  ? '📡'
                  : ''}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* 頂部第二列（依手繪設計稿）：左＝暖陽色系快速膠囊；右＝桌面迷你黑膠 / YouTube / MP3 操作鈕 */}
      <div className="w-full max-w-6xl flex flex-wrap justify-between items-center gap-3 mb-5">
        {/* 左側：暖陽色系快速切換 ＋ 自訂色調 ＋ 離線提示 */}
        <div className="flex flex-wrap items-center gap-1.5 relative z-10">
          <div className="flex flex-wrap items-center gap-1 bg-black/35 backdrop-blur-md p-1 rounded-full border border-amber-400/20">
            {THEMES.slice(0, 3).map((theme) => (
              <button
                key={theme.id}
                onClick={() => handleSelectTheme(theme)}
                className={`px-3 py-1 text-xs rounded-full transition-all flex items-center gap-1 ${
                  !customColors.enabled && currentTheme.id === theme.id
                    ? `${theme.accent} text-zinc-950 font-bold shadow`
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <span>{theme.icon}</span>
                <span>{theme.name}</span>
              </button>
            ))}
            <button
              onClick={() => setIsThemeModalOpen(true)}
              className={`px-3 py-1 text-xs rounded-full transition-all flex items-center gap-1 border ${
                customColors.enabled
                  ? 'bg-amber-400 text-zinc-950 font-bold border-amber-300 shadow'
                  : 'bg-white/10 hover:bg-white/20 text-amber-200 border-amber-400/30'
              }`}
              title="切換更多色系與色調工作室"
            >
              <span>🎨</span>
              <span>自訂色調</span>
            </button>
          </div>

          {!isOnline && (
            <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-500/20 border border-amber-500/40 rounded-full text-amber-300 text-xs font-semibold animate-pulse">
              <span>📡</span>
              <span>離線模式</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {buttonBarConfig.buttons
            .filter((btn) => btn.enabled)
            .map((btn) => {
              const shapeClass = getButtonShapeClass(buttonBarConfig.shape);

              switch (btn.id) {
                case 'install':
                  if (!deferredPrompt) return null;
                  return (
                    <button
                      key={btn.id}
                      onClick={handleInstallApp}
                      className={`px-3.5 py-2 text-xs font-semibold shadow-md flex items-center gap-1.5 transition active:scale-95 ${shapeClass} ${getButtonThemeClass(
                        buttonBarConfig.styleTheme,
                        btn.id
                      )}`}
                      title="安裝為獨立桌面/手機離線應用程式"
                    >
                      <span className="text-sm">{btn.icon}</span>
                      <span>{btn.label}</span>
                    </button>
                  );

                case 'mini':
                  return (
                    <button
                      key={btn.id}
                      onClick={() => {
                        autoOpenedByShrinkRef.current = false;
                        if (!isMiniPlayerOpen) {
                          setIsMiniPlayerOpen(true);
                          // 一鍵直接彈出飄在所有分頁與 Windows 桌面之上的迷你播放泡泡
                          miniOpenPipRef.current?.('bubble', true).catch(() => {});
                        } else {
                          setIsMiniPlayerOpen(false);
                        }
                      }}
                      className={`px-3.5 py-2 text-xs font-semibold shadow-md flex items-center gap-1.5 transition active:scale-95 border ${shapeClass} ${getButtonThemeClass(
                        buttonBarConfig.styleTheme,
                        btn.id,
                        isMiniPlayerOpen
                      )}`}
                      title="一鍵化成迷你播放泡泡，直接飄在所有分頁與 Windows 桌面之上"
                    >
                      <span className="text-sm">{btn.icon}</span>
                      <span>{isMiniPlayerOpen ? '關閉迷你泡泡' : btn.label}</span>
                    </button>
                  );

                case 'feedback':
                  return (
                    <button
                      key={btn.id}
                      onClick={() => setIsFeedbackModalOpen(true)}
                      className={`px-3.5 py-2 text-xs font-semibold shadow-md flex items-center gap-1.5 transition active:scale-95 border ${shapeClass} ${getButtonThemeClass(
                        buttonBarConfig.styleTheme,
                        btn.id
                      )}`}
                      title="用戶問題回報與功能建議 (支援每月試算表匯出)"
                    >
                      <span className="text-sm">{btn.icon}</span>
                      <span>{btn.label}</span>
                    </button>
                  );

                case 'youtube':
                  return (
                    <button
                      key={btn.id}
                      onClick={() => setIsYouTubeModalOpen(true)}
                      className={`px-3.5 py-2 text-xs font-semibold shadow-md flex items-center gap-1.5 transition active:scale-95 ${shapeClass} ${getButtonThemeClass(
                        buttonBarConfig.styleTheme,
                        btn.id
                      )}`}
                      title="連接 YouTube MV 或音訊"
                    >
                      <span className="text-sm">{btn.icon}</span>
                      <span>{btn.label}</span>
                    </button>
                  );

                case 'upload':
                  return (
                    <BatchUploader key={btn.id} onSongsAdded={addSongs}>
                      {(trigger, isProcessing) => (
                        <button
                          onClick={trigger}
                          disabled={isProcessing}
                          className={`px-3.5 py-2 text-xs font-semibold shadow-md flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50 ${shapeClass} ${getButtonThemeClass(
                            buttonBarConfig.styleTheme,
                            btn.id
                          )}`}
                          title="匯入本機多首 MP3 檔案"
                        >
                          <span className="text-sm">{btn.icon}</span>
                          <span>{isProcessing ? '儲存解析中...' : btn.label}</span>
                        </button>
                      )}
                    </BatchUploader>
                  );

                case 'report':
                  return (
                    <button
                      key={btn.id}
                      onClick={() => setIsReportModalOpen(true)}
                      className={`px-3.5 py-2 text-xs font-semibold shadow-md flex items-center gap-1.5 transition active:scale-95 ${shapeClass} ${getButtonThemeClass(
                        buttonBarConfig.styleTheme,
                        btn.id
                      )}`}
                      title="查看個人黑膠聆聽報告與熱門統計"
                    >
                      <span className="text-sm">{btn.icon}</span>
                      <span>{btn.label}</span>
                    </button>
                  );

                case 'sort':
                  return (
                    <button
                      key={btn.id}
                      onClick={() => setIsSortModalOpen(true)}
                      className={`px-3.5 py-2 text-xs font-semibold shadow-md flex items-center gap-1.5 transition active:scale-95 ${shapeClass} ${getButtonThemeClass(
                        buttonBarConfig.styleTheme,
                        btn.id
                      )}`}
                      title="切換歌曲排序方式"
                    >
                      <span className="text-sm">{btn.icon}</span>
                      <span>{btn.label}</span>
                    </button>
                  );

                case 'shuffle':
                  return (
                    <button
                      key={btn.id}
                      onClick={toggleShuffle}
                      className={`px-3.5 py-2 text-xs font-semibold shadow-md flex items-center gap-1.5 transition active:scale-95 ${shapeClass} ${getButtonThemeClass(
                        buttonBarConfig.styleTheme,
                        btn.id,
                        isShuffle
                      )}`}
                      title="隨機洗牌播放"
                    >
                      <span className="text-sm">{btn.icon}</span>
                      <span>{btn.label}</span>
                    </button>
                  );

                default:
                  return null;
              }
            })}

          {/* 調整按鍵個人化設定按鈕 */}
          <button
            onClick={() => setIsButtonSettingsModalOpen(true)}
            className="px-2.5 py-2 text-zinc-400 hover:text-amber-300 hover:bg-white/10 rounded-xl transition flex items-center gap-1 text-xs border border-transparent hover:border-zinc-700 active:scale-95"
            title="調整按鍵順序、自訂文字、形狀外觀與快捷鍵"
          >
            <span className="text-sm">⚙️</span>
            <span className="hidden sm:inline text-[11px] font-medium">調整按鍵</span>
          </button>
        </div>
      </div>

      {/* 主體 Bento 雙欄區（依手繪設計稿）：左上＝黑膠播放卡、左下＝互動木質音樂日記書架、右側＝全高播放清單 */}
      {currentSong ? (
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch flex-1 min-w-0">
          {/* 左側主欄：上方黑膠播放卡 ＋ 下方木質書架音樂日記卡 */}
          <div
            className={`${
              isPlaylistCollapsed
                ? 'lg:col-span-12 max-w-4xl mx-auto w-full'
                : 'lg:col-span-7 xl:col-span-8'
            } flex flex-col gap-5 min-w-0 transition-all duration-300`}
          >
            <div
              className={`p-5 md:p-6 rounded-3xl backdrop-blur-xl border shadow-2xl flex flex-col md:flex-row gap-5 md:gap-7 items-center min-w-0 overflow-hidden transition-all duration-300 ${currentTheme.cardBg}`}
            >
            <VinylRecord
              coverUrl={currentSong.coverUrl}
              title={currentSong.title}
              isPlaying={isPlaying}
              onEditCover={() => setIsCoverModalOpen(true)}
            />

            <div className="flex-1 w-full min-w-0 flex flex-col min-h-[332px] justify-between gap-2">
              {/* 歌名與歌手 */}
              <div className="min-w-0 shrink-0 h-12 flex flex-col justify-center">
                <div className="flex items-center justify-between gap-2">
                  <h2
                    className="text-base sm:text-lg font-bold tracking-tight truncate text-white flex items-center gap-2"
                    title={currentSong.title}
                  >
                    <span className="truncate">{currentSong.title}</span>
                    {isYouTube && (
                      <span className="px-1.5 py-0.5 text-[9px] bg-red-600/90 text-white rounded font-medium shrink-0">
                        YouTube
                      </span>
                    )}
                  </h2>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => openDiaryModal('write')}
                      className="px-2.5 py-1 text-[10px] bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 rounded-lg border border-amber-500/40 font-semibold transition flex items-center gap-1"
                      title="把此刻聽這首歌的心情寫進音樂日記"
                    >
                      <span>{currentSongLatestDiary ? getMoodPalette(currentSongLatestDiary.mood).icon : '📔'}</span>
                      <span>寫今日心情</span>
                    </button>
                    <button
                      onClick={() => setIsLyricModalOpen(true)}
                      className="px-2 py-1 text-[10px] bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 rounded-lg border border-zinc-700/50 transition flex items-center gap-1"
                      title="搜尋、自訂或編輯此歌曲歌詞"
                    >
                      <span>📝</span>
                      <span>歌詞</span>
                    </button>
                    <button
                      onClick={() => setIsCoverModalOpen(true)}
                      className="px-2 py-1 text-[10px] bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 rounded-lg border border-zinc-700/50 transition flex items-center gap-1"
                      title="更換或搜尋此歌曲封面"
                    >
                      <span>📷</span>
                      <span>換封面</span>
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-zinc-400 font-medium truncate mt-0.5">
                  <span className="truncate" title={currentSong.artist}>
                    {currentSong.artist}
                  </span>
                  {currentSong.playCount !== undefined && currentSong.playCount > 0 && (
                    <span className="text-[10px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full shrink-0">
                      🔥 累計播過 {currentSong.playCount} 次
                    </span>
                  )}
                </div>
              </div>

              {/* 歌詞元件（自動同步音檔、前段無音樂自動偵測、點擊單句跳轉、±0.5s 時間軸微調） */}
              <div className="my-auto py-1 shrink-0">
                <LyricViewer
                  lyricData={lyricData}
                  currentTime={currentTime}
                  duration={duration}
                  isPlaying={isPlaying}
                  isYouTube={isYouTube}
                  audioElement={audioRef.current}
                  lyricOffset={currentSong.lyricOffset || 0}
                  isAutoFetching={isAutoFetchingLyric}
                  introDetection={introDetection}
                  accentTextClass={currentTheme.accentText}
                  onSeekLine={seek}
                  onAdjustOffset={handleAdjustLyricOffset}
                  onResetOffset={handleResetLyricOffset}
                  onSnapFirstLyric={handleSnapFirstLyric}
                  onSkipIntro={seek}
                  onClick={() => setIsLyricModalOpen(true)}
                />
              </div>

              {/* 進度條與播放控制按鈕 */}
              <div className="mt-auto pt-1 pb-1.5 space-y-2 shrink-0">
                {/* 進度條 */}
                <div className="space-y-1">
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    value={currentTime}
                    onChange={handleSeekChange}
                    onMouseUp={handleSeekCommit}
                    onTouchEnd={handleSeekCommit}
                    className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer"
                    style={{
                      background: `linear-gradient(to right, currentColor ${progressPercent}%, #3f3f46 ${progressPercent}%)`,
                    }}
                  />
                  <div className="flex justify-between text-[10px] text-zinc-500 font-mono">
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>
                </div>

                {/* 播放控制按鈕列 */}
                <div className="flex items-center justify-between pt-1">
                  {/* 左側：模式切換 (單曲循環 / 播完停止 / 自動播放下一首) */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={cyclePlaybackMode}
                      className={`p-2 rounded-xl text-xs font-medium border transition flex items-center gap-1 ${
                        playbackMode === 'loop-one'
                          ? 'text-amber-400 bg-amber-500/15 border-amber-500/35'
                          : playbackMode === 'stop-after'
                          ? 'text-rose-400 bg-rose-500/15 border-rose-500/35'
                          : 'munote-song-active text-amber-300 bg-[#B97B57]/15 border-[#C88C68]/45'
                      }`}
                      title="點擊切換循環播放模式"
                    >
                      <span>
                        {playbackMode === 'loop-one'
                          ? '🔂'
                          : playbackMode === 'stop-after'
                          ? '⏹️'
                          : '🔁'}
                      </span>
                      <span className="text-[10px] hidden sm:inline">
                        {playbackMode === 'loop-one'
                          ? '單曲循環'
                          : playbackMode === 'stop-after'
                          ? '播完即停'
                          : '自動下一首'}
                      </span>
                    </button>

                    <button
                      onClick={toggleShuffle}
                      className={`p-2 rounded-xl border transition ${
                        isShuffle
                          ? 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30'
                          : 'text-zinc-500 border-transparent hover:text-white'
                      }`}
                      title={isShuffle ? '隨機播放：開啟' : '隨機播放：關閉'}
                    >
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z" />
                      </svg>
                    </button>
                  </div>

                  {/* 中間：上一首、播放/暫停、下一首 */}
                  <div className="flex items-center gap-5">
                    <button
                      onClick={onPrev}
                      className="text-zinc-400 hover:text-white transition"
                      title="上一首 (快捷鍵: ←)"
                    >
                      <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                        <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
                      </svg>
                    </button>

                    <button
                      onClick={handleTogglePlay}
                      className={`p-3.5 rounded-full text-white shadow-xl active:scale-95 transition ${currentTheme.accent}`}
                      title="播放/暫停 (快捷鍵: 空白鍵)"
                    >
                      {isPlaying ? (
                        <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                          <rect x="6" y="4" width="4" height="16" rx="1" />
                          <rect x="14" y="4" width="4" height="16" rx="1" />
                        </svg>
                      ) : (
                        <svg
                          className="w-5 h-5 fill-current translate-x-0.5"
                          viewBox="0 0 24 24"
                        >
                          <path d="M5 3l14 9-14 9V3z" />
                        </svg>
                      )}
                    </button>

                    <button
                      onClick={onNext}
                      className="text-zinc-400 hover:text-white transition"
                      title="下一首 (快捷鍵: →)"
                    >
                      <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                        <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                      </svg>
                    </button>
                  </div>

                  {/* 右側：音量控制與靜音 */}
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={toggleMute}
                      className="text-zinc-400 hover:text-white p-1 transition"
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
                      onChange={(e) => setVolume(parseFloat(e.target.value))}
                      className="w-16 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-[#B97B57]"
                      title={`音量: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
                    />
                  </div>
                </div>
              </div>
            </div>
            </div>

            {/* 左下角：互動式木質書架「📖 音樂日記 >」（點擊月份書脊即可取下翻開日記） */}
            <DiaryBookshelfCard diaries={diaries} onOpenDiary={openDiaryModal} />
          </div>

          {/* 右側：全高播放清單 (支援 🔻/🔺 折疊收起與左側索引列定位) */}
          <div
            ref={playlistSectionRef}
            onClick={() => setIsPlaylistFocused(true)}
            className={`${
              isPlaylistCollapsed ? 'lg:col-span-12' : 'lg:col-span-5 xl:col-span-4'
            } min-w-0 w-full flex flex-col transition-all duration-300 ${
              isPlaylistFocused ? 'ring-2 ring-[#C2825D]/60 rounded-3xl' : ''
            }`}
          >
            <PlaylistDrawer
              currentQueue={currentQueue}
              allSongs={allSongs}
              externalSearchQuery={globalSearchQuery}
              currentSongId={currentSong.id}
              playlists={playlists}
              activePlaylistId={activePlaylistId}
              currentSort={currentSort}
              isCollapsed={isPlaylistCollapsed}
              onToggleCollapse={() => setIsPlaylistCollapsed(!isPlaylistCollapsed)}
              onSelectSong={onSelectSong}
              onRemoveSong={handleRemoveSong}
              onClearAll={handleClearAll}
              onSwitchPlaylist={setActivePlaylistId}
              onCreatePlaylist={async (name) => {
                await createPlaylist(name);
              }}
              onDeletePlaylist={async (id) => {
                await deletePlaylist(id);
                cloud.deletePlaylistFromCloud(id).catch(() => {});
              }}
              onAddSongToPlaylist={addSongToPlaylist}
              onRemoveSongFromPlaylist={removeSongFromPlaylist}
              onReorderSongs={reorderActiveSongs}
              onOpenSortModal={() => setIsSortModalOpen(true)}
              onOpenReportModal={() => setIsReportModalOpen(true)}
            />
          </div>
        </div>
      ) : (
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch my-auto">
          <div className="lg:col-span-7 flex flex-col gap-5">
            <div className="w-full p-10 border border-dashed border-zinc-800 rounded-3xl text-center text-zinc-500 text-sm space-y-3 bg-zinc-900/40 backdrop-blur-md">
              <p className="text-3xl">💿</p>
              <p className="font-semibold">尚未匯入音樂或歷史歌曲庫為空。</p>
              <p className="text-xs text-zinc-500">
                點擊右上角「+ 匯入多首 MP3」或「▶ 連接 YouTube」開始播放黑膠。
              </p>
            </div>
            <DiaryBookshelfCard diaries={diaries} onOpenDiary={openDiaryModal} />
          </div>
          <div className="lg:col-span-5">
            <PlaylistDrawer
              currentQueue={currentQueue}
              allSongs={allSongs}
              externalSearchQuery={globalSearchQuery}
              currentSongId={null}
              playlists={playlists}
              activePlaylistId={activePlaylistId}
              currentSort={currentSort}
              isCollapsed={false}
              onToggleCollapse={() => {}}
              onSelectSong={onSelectSong}
              onRemoveSong={handleRemoveSong}
              onClearAll={handleClearAll}
              onSwitchPlaylist={setActivePlaylistId}
              onCreatePlaylist={async (name) => {
                await createPlaylist(name);
              }}
              onDeletePlaylist={async (id) => {
                await deletePlaylist(id);
                cloud.deletePlaylistFromCloud(id).catch(() => {});
              }}
              onAddSongToPlaylist={addSongToPlaylist}
              onRemoveSongFromPlaylist={removeSongFromPlaylist}
              onReorderSongs={reorderActiveSongs}
              onOpenSortModal={() => setIsSortModalOpen(true)}
              onOpenReportModal={() => setIsReportModalOpen(true)}
            />
          </div>
        </div>
      )}

      {/* 桌面動態島／迷你黑膠懸浮播放器（常駐掛載以支援縮小視窗與切換分頁自動偵測） */}
      <MiniPlayer
        isOpen={isMiniPlayerOpen}
        isWindowShrunk={isWindowShrunk}
        playerName={playerName}
        currentSong={currentSong}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        isMuted={isMuted}
        playbackMode={playbackMode}
        warmNote={currentSongLatestDiary?.note}
        autoMiniOnShrink={autoMiniOnShrink}
        onToggleAutoMiniOnShrink={handleToggleAutoMiniOnShrink}
        openPipRef={miniOpenPipRef}
        onOpenDiary={() => openDiaryModal('write')}
        onTogglePlay={handleTogglePlay}
        onNext={onNext}
        onPrev={onPrev}
        onSeek={seek}
        onVolumeChange={setVolume}
        onToggleMute={toggleMute}
        onTogglePlaybackMode={cyclePlaybackMode}
        onExpand={() => {
          autoOpenedByShrinkRef.current = false;
          if (isWindowShrunk) {
            shrinkDismissedRef.current = true;
            setIsWindowShrunk(false);
          }
          setIsMiniPlayerOpen(false);
        }}
      />

      {/* 歌曲排序方式選單 (手動、新增日期最新/最舊、熱門度、發布日期最新/最舊) */}
      <SortModal
        isOpen={isSortModalOpen}
        onClose={() => setIsSortModalOpen(false)}
        currentSort={currentSort}
        onSelectSort={setCurrentSort}
      />

      {/* 個人黑膠聆聽報告與每月專屬回憶手札彈窗 */}
      <ListeningReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        songs={allSongs}
        diaries={diaries}
        playerName={playerName}
        onPlayMonthlyFavorites={() => {
          setActivePlaylistId('monthly-favorites');
          setIsReportModalOpen(false);
        }}
      />

      {/* 音樂日記本 (單曲隨筆、情緒色票、音樂日曆與心情篩選) */}
      <MusicDiaryModal
        isOpen={isDiaryModalOpen}
        onClose={() => setIsDiaryModalOpen(false)}
        currentSong={currentSong}
        allSongs={allSongs}
        diaries={diaries}
        onSaveDiary={handleSaveDiary}
        onDeleteDiary={handleDeleteDiary}
        onPlaySongById={onSelectSong}
        initialTab={diaryInitialTab}
      />

      {/* 封面自訂 / 線上自動搜尋彈窗 */}
      <CoverModal
        isOpen={isCoverModalOpen}
        onClose={() => setIsCoverModalOpen(false)}
        currentTitle={currentSong?.title || ''}
        currentArtist={currentSong?.artist || ''}
        onSelectCover={handleSelectCover}
      />

      {/* YouTube MV / 音訊匯入彈窗 */}
      <YouTubeModal
        isOpen={isYouTubeModalOpen}
        onClose={() => setIsYouTubeModalOpen(false)}
        onAddSong={handleAddYouTubeSong}
      />

      {/* 歌詞管理與自動搜尋彈窗 */}
      <LyricModal
        isOpen={isLyricModalOpen}
        onClose={() => setIsLyricModalOpen(false)}
        currentTitle={currentSong?.title || ''}
        currentArtist={currentSong?.artist || ''}
        currentLrc={currentSong?.lrcContent || ''}
        onSaveLyric={handleSaveLyric}
      />

      {/* 用戶回饋問題與每月試算表匯出彈窗 */}
      <FeedbackModal
        isOpen={isFeedbackModalOpen}
        onClose={() => setIsFeedbackModalOpen(false)}
        cloudUserId={cloud.user?.id || null}
        isCloudAdmin={cloud.isAdmin}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
      />

      {/* Supabase 雲端帳號與混合同步彈窗 */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        isSupabaseConfigured={cloud.isSupabaseConfigured}
        user={cloud.user}
        profile={cloud.profile}
        isAdmin={cloud.isAdmin}
        syncStatus={cloud.syncStatus}
        lastSyncedAt={cloud.lastSyncedAt}
        syncError={cloud.syncError}
        onSignInEmail={cloud.signInWithEmail}
        onSignUpEmail={cloud.signUpWithEmail}
        onSignInGoogle={cloud.signInWithGoogle}
        onSignOut={cloud.signOut}
        onManualSync={performCloudSync}
      />

      {/* 按鍵與快捷鍵個人化設定彈窗 */}
      <ButtonSettingsModal
        isOpen={isButtonSettingsModalOpen}
        onClose={() => setIsButtonSettingsModalOpen(false)}
        config={buttonBarConfig}
        shortcuts={shortcuts}
        onSaveConfig={saveButtonBarConfig}
        onSaveShortcuts={saveShortcuts}
        onResetAll={resetAllSettings}
      />

      {/* 色系切換與自訂色調工作室彈窗 */}
      <ThemeCustomizerModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
        currentTheme={currentTheme}
        customColors={customColors}
        onSelectPresetTheme={handleSelectTheme}
        onChangeCustomColors={handleChangeCustomColors}
      />

      {/* 新手功能導覽與使用小技巧彈窗 */}
      <FeatureGuideModal
        isOpen={isGuideModalOpen}
        onClose={handleCloseGuide}
        onOpenDiary={() => openDiaryModal('write')}
        onOpenTheme={() => setIsThemeModalOpen(true)}
      />

      {/* 頁尾主創致敬標記與用戶回饋按鈕 */}
      <footer className="mt-8 text-center text-xs text-zinc-500 tracking-wider flex flex-wrap items-center justify-center gap-3">
        <div>
          Designed & Built by{' '}
          <span className="text-zinc-300 font-medium">温采穎</span> &{' '}
          <span className="text-zinc-300 font-medium">蔡懷萱</span>
        </div>
        <span className="hidden sm:inline text-zinc-700">•</span>
        <button
          onClick={() => setIsGuideModalOpen(true)}
          className="text-zinc-400 hover:text-amber-400 transition underline underline-offset-4 flex items-center gap-1"
          title="查看歌詞自動對齊、MV 前奏偵測與音樂日記使用小技巧"
        >
          <span>✨</span>
          <span>使用小技巧</span>
        </button>
        <span className="hidden sm:inline text-zinc-700">•</span>
        <button
          onClick={() => setIsFeedbackModalOpen(true)}
          className="text-zinc-400 hover:text-amber-400 transition underline underline-offset-4 flex items-center gap-1"
          title="回報問題或提供新功能建議"
        >
          <span>💬</span>
          <span>問題回饋與每月報表</span>
        </button>
      </footer>
        </div>
      </div>
    </div>
  );
}
