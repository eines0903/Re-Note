import type { SongItem } from '../types/song';
import { extractYouTubeId } from './coverSearch';

const OFFSET_STORAGE_KEY = 'munote_lyric_offsets_v1';

interface SavedOffsetMap {
  [key: string]: number;
}

function readMap(): SavedOffsetMap {
  try {
    const raw = localStorage.getItem(OFFSET_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeMap(map: SavedOffsetMap): void {
  try {
    localStorage.setItem(OFFSET_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function getLookupKeys(song: Pick<SongItem, 'id' | 'title' | 'artist' | 'audioUrl'>): string[] {
  const keys: string[] = [];
  if (song.id) keys.push(`id:${song.id}`);
  const ytId = song.audioUrl ? extractYouTubeId(song.audioUrl) : null;
  if (ytId) keys.push(`yt:${ytId}`);
  const normTitle = (song.title || '').trim().toLowerCase();
  const normArtist = (song.artist || '').trim().toLowerCase();
  if (normTitle) keys.push(`track:${normTitle}|${normArtist}`);
  return keys;
}

/**
 * 永久記住某首歌的開唱對齊偏移（同時寫入 id、YouTube ID 與歌名三種鍵值，重整或重新匯入皆自動生效）
 */
export function saveRememberedLyricOffset(
  song: Pick<SongItem, 'id' | 'title' | 'artist' | 'audioUrl'>,
  offsetSec: number
): void {
  const map = readMap();
  const rounded = Math.round(offsetSec * 10) / 10;
  for (const k of getLookupKeys(song)) {
    map[k] = rounded;
  }
  writeMap(map);
}

/**
 * 讀取系統已記住的開唱對齊偏移；回傳 undefined 代表尚未調過
 */
export function getRememberedLyricOffset(
  song: Pick<SongItem, 'id' | 'title' | 'artist' | 'audioUrl'>
): number | undefined {
  const map = readMap();
  for (const k of getLookupKeys(song)) {
    if (typeof map[k] === 'number' && !Number.isNaN(map[k])) {
      return map[k];
    }
  }
  return undefined;
}

/**
 * 將清單中每首歌自動套用系統先前已記住的開唱對齊秒數
 */
export function hydrateSongsWithRememberedOffsets(songs: SongItem[]): SongItem[] {
  const map = readMap();
  if (Object.keys(map).length === 0) return songs;
  return songs.map((song) => {
    for (const k of getLookupKeys(song)) {
      if (typeof map[k] === 'number' && !Number.isNaN(map[k])) {
        return { ...song, lyricOffset: map[k] };
      }
    }
    return song;
  });
}
