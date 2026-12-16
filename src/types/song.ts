export interface SongItem {
  id: string;
  title: string;
  artist: string;
  audioUrl: string;
  coverUrl: string;
  lrcContent: string;
  addedAt?: number;
  playCount?: number;
  lastPlayedAt?: number;
  releaseDate?: string;
  /** 是否為僅存於原裝置本機 IndexedDB 的 MP3 音檔 */
  isLocalOnly?: boolean;
  /** 跨裝置同步後，在目前裝置缺少該本機 MP3 二進位檔時為 true */
  isLocalMissing?: boolean;
  /** 歌詞與音檔的時間軸微調偏移（秒，正數代表歌詞提早，負數代表延後） */
  lyricOffset?: number;
}

export interface SyncedLine {
  time: number;
  text: string;
}

export interface LyricParseResult {
  isSynced: boolean;
  syncedLines: SyncedLine[];
  plainLines: string[];
}

export interface Playlist {
  id: string;
  name: string;
  songIds: string[];
  createdAt: number;
  isSystem?: boolean; // 例如：「最近一個月最愛」
}

export type PlaybackMode = 'loop-all' | 'loop-one' | 'stop-after';

export type SortOption =
  | 'manual'
  | 'date-newest'
  | 'date-oldest'
  | 'popular'
  | 'release-newest'
  | 'release-oldest';
