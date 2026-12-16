export interface LyricSearchResult {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  syncedLyrics?: string;
  plainLyrics?: string;
  isSynced: boolean;
}

/**
 * 清理歌名與歌手字串中的多餘標籤，大幅提高線上檢索命中率
 */
export const cleanSongQuery = (
  rawTitle: string,
  rawArtist?: string
): { cleanTitle: string; cleanArtist: string } => {
  let title = rawTitle || '';
  let artist = rawArtist || '';

  // 1. 如果歌名包含 "歌手 - 歌名"
  const dashMatch = title.match(/^(.+?)\s*[-–—]\s*(.+)$/);
  if (dashMatch) {
    if (!artist || artist === '未知歌手' || artist === 'YouTube') {
      artist = dashMatch[1].trim();
    }
    title = dashMatch[2].trim();
  }

  // 2. 清理括號中的 MV、官方視頻、音質字樣
  title = title
    .replace(/\s*[([（【].*?(MV|Official|Audio|Video|Lyrics|Lyric|Full|1080[pP]|4[kK]|Live|HD|HQ).*?[)\]）】]/gi, '')
    .replace(/[-_]?(128[kK]|320[kK]|flac|mp3)/gi, '')
    .replace(/['"「」『』]/g, '')
    .trim();

  if (artist === '未知歌手' || artist === 'YouTube') {
    artist = '';
  }

  return { cleanTitle: title, cleanArtist: artist.trim() };
};

/**
 * 線上即時搜尋歌詞（支援模糊搜尋與候選清單）
 */
export const searchOnlineLyrics = async (
  title: string,
  artist?: string
): Promise<LyricSearchResult[]> => {
  const { cleanTitle, cleanArtist } = cleanSongQuery(title, artist);
  if (!cleanTitle) return [];

  const queryCandidates = [
    `${cleanTitle} ${cleanArtist}`.trim(),
    cleanTitle,
  ];

  for (const q of queryCandidates) {
    try {
      const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'VinylMusicPlayer/1.0',
        },
      });

      if (!res.ok) continue;

      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data.map((item: any) => ({
          id: item.id,
          trackName: item.trackName || item.name || cleanTitle,
          artistName: item.artistName || '未知歌手',
          albumName: item.albumName || '',
          duration: item.duration || 0,
          syncedLyrics: item.syncedLyrics || '',
          plainLyrics: item.plainLyrics || '',
          isSynced: Boolean(item.syncedLyrics && item.syncedLyrics.trim().length > 0),
        }));
      }
    } catch (err) {
      console.warn('檢索歌詞發生異常:', err);
    }
  }

  return [];
};

export interface AutoLyricMetaResult {
  lrcContent: string;
  officialDuration?: number;
}

/**
 * 自動搜尋並擷取最佳匹配歌詞與官方原曲秒數（供偵測 YouTube MV 前段無音樂片段使用）
 */
export const autoFetchBestLyricWithMeta = async (
  title: string,
  artist?: string,
  audioDuration?: number
): Promise<AutoLyricMetaResult> => {
  try {
    const list = await searchOnlineLyrics(title, artist);
    if (list.length === 0) return { lrcContent: '' };

    // 優先挑選具有同步時間軸者；若已知音檔長度，選擇時長最接近的 LRC 版本以提高對齊精準度
    const syncedList = list.filter((item) => item.isSynced && item.syncedLyrics);
    if (syncedList.length > 0) {
      if (audioDuration && audioDuration > 10) {
        syncedList.sort((a, b) => {
          const diffA = a.duration ? Math.abs(a.duration - audioDuration) : 9999;
          const diffB = b.duration ? Math.abs(b.duration - audioDuration) : 9999;
          return diffA - diffB;
        });
      }
      return {
        lrcContent: syncedList[0].syncedLyrics || '',
        officialDuration: syncedList[0].duration || undefined,
      };
    }

    // 次之挑選純文字歌詞
    const plainMatch = list.find((item) => item.plainLyrics);
    if (plainMatch && plainMatch.plainLyrics) {
      return {
        lrcContent: plainMatch.plainLyrics,
        officialDuration: plainMatch.duration || undefined,
      };
    }

    return { lrcContent: '' };
  } catch {
    return { lrcContent: '' };
  }
};

/**
 * 自動搜尋並擷取最佳匹配歌詞（優先取得帶時間軸的 syncedLyrics，並依音檔實際秒數比對最準確版本）
 */
export const autoFetchBestLyric = async (
  title: string,
  artist?: string,
  audioDuration?: number
): Promise<string> => {
  const res = await autoFetchBestLyricWithMeta(title, artist, audioDuration);
  return res.lrcContent;
};
