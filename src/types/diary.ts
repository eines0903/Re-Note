export type MoodId =
  | 'healing'
  | 'focus'
  | 'midnight'
  | 'warm'
  | 'nostalgia'
  | 'joy';

export interface MoodPalette {
  id: MoodId;
  label: string;
  icon: string;
  colorHex: string;
  badgeClass: string;
  activeClass: string;
  /** 對應的播放器氛圍主題 ID（支援「心情換主題」） */
  themeId: string;
  /** 懸浮小框框與回憶小卡顯示的暖心小語 */
  warmQuote: string;
}

export interface MusicDiaryEntry {
  id: string;
  /** 日期字串 YYYY-MM-DD（供音樂日曆檢視） */
  dateKey: string;
  /** 月份字串 YYYY-MM（供每月回憶手札彙整） */
  monthKey: string;
  createdAt: number;
  updatedAt: number;
  /** 綁定的歌曲資訊（即使歌曲之後刪除，日記依然保留歌名、歌手與封面） */
  songId: string;
  songTitle: string;
  songArtist: string;
  songCoverUrl: string;
  /** 情緒色票標籤 */
  mood: MoodId;
  /** 當天一句小日記 / 聽歌隨筆 */
  note: string;
}
