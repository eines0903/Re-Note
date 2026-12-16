import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { FeedbackItem } from '../types/feedback';
import type { MusicDiaryEntry, MoodId } from '../types/diary';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseAnonKey.includes('your-supabase-anon-public-key')
);

/**
 * 單例 Supabase 客戶端
 * 若尚未設定環境變數，會回傳 null，讓整個播放器優雅降級為「純本機離線模式」而絕不當機。
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * 寫入單筆用戶回饋至 Supabase 雲端資料庫
 * 回傳 true 表示已成功同步雲端，false 表示離線或尚未設定 Supabase
 */
export async function saveFeedbackToCloud(
  feedback: FeedbackItem,
  userId?: string | null
): Promise<boolean> {
  if (!supabase || !navigator.onLine) return false;
  try {
    const { error } = await supabase.from('feedbacks').insert({
      id: feedback.id,
      created_at: feedback.createdAt,
      month_key: feedback.monthKey,
      type: feedback.type,
      type_name: feedback.typeName,
      rating: feedback.rating,
      user_name: feedback.userName,
      contact: feedback.contact,
      content: feedback.content,
      device_info: feedback.deviceInfo,
      user_id: userId || null,
    });
    if (error) {
      console.warn('Supabase 回饋寫入失敗 (已安全保存於本機):', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Supabase 回饋連線異常 (已安全保存於本機):', err);
    return false;
  }
}

/**
 * 管理員從 Supabase 雲端資料庫載入所有用戶回饋
 */
export async function loadAllFeedbackFromCloud(): Promise<FeedbackItem[] | null> {
  if (!supabase || !navigator.onLine) return null;
  try {
    const { data, error } = await supabase
      .from('feedbacks')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('讀取雲端回饋失敗:', error.message);
      return null;
    }

    return (data || []).map((row) => ({
      id: row.id,
      createdAt: Number(row.created_at),
      monthKey: row.month_key,
      type: row.type,
      typeName: row.type_name,
      rating: Number(row.rating),
      userName: row.user_name,
      contact: row.contact || '',
      content: row.content,
      deviceInfo: row.device_info || '',
    }));
  } catch (err) {
    console.warn('讀取雲端回饋異常:', err);
    return null;
  }
}

/**
 * 管理員從 Supabase 刪除單筆回饋
 */
export async function deleteFeedbackFromCloud(id: string): Promise<boolean> {
  if (!supabase || !navigator.onLine) return false;
  try {
    const { error } = await supabase.from('feedbacks').delete().eq('id', id);
    if (error) {
      console.warn('刪除雲端回饋失敗:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('刪除雲端回饋異常:', err);
    return false;
  }
}

// --- 音樂日記雲端同步 (Supabase music_diaries) ---
export async function saveDiaryToCloud(
  entry: MusicDiaryEntry,
  userId: string
): Promise<boolean> {
  if (!supabase || !navigator.onLine) return false;
  try {
    const safeCover =
      entry.songCoverUrl &&
      (entry.songCoverUrl.startsWith('http://') ||
        entry.songCoverUrl.startsWith('https://') ||
        entry.songCoverUrl.length < 32000)
        ? entry.songCoverUrl
        : '';
    const { error } = await supabase.from('music_diaries').upsert(
      {
        user_id: userId,
        id: entry.id,
        date_key: entry.dateKey,
        month_key: entry.monthKey,
        created_at: entry.createdAt,
        updated_at: entry.updatedAt,
        song_id: entry.songId,
        song_title: entry.songTitle,
        song_artist: entry.songArtist,
        song_cover_url: safeCover,
        mood: entry.mood,
        note: entry.note,
      },
      { onConflict: 'user_id,id' }
    );
    if (error) {
      console.warn('雲端音樂日記同步失敗 (已安全保存在本機):', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('雲端音樂日記連線異常:', err);
    return false;
  }
}

export async function loadAllDiariesFromCloud(userId: string): Promise<MusicDiaryEntry[] | null> {
  if (!supabase || !navigator.onLine) return null;
  try {
    const { data, error } = await supabase
      .from('music_diaries')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('讀取雲端音樂日記失敗:', error.message);
      return null;
    }

    return (data || []).map((row) => ({
      id: row.id,
      dateKey: row.date_key,
      monthKey: row.month_key,
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at || row.created_at),
      songId: row.song_id || '',
      songTitle: row.song_title || '',
      songArtist: row.song_artist || '',
      songCoverUrl: row.song_cover_url || '',
      mood: (row.mood as MoodId) || 'healing',
      note: row.note || '',
    }));
  } catch (err) {
    console.warn('讀取雲端音樂日記異常:', err);
    return null;
  }
}

export async function deleteDiaryFromCloud(id: string, userId: string): Promise<boolean> {
  if (!supabase || !navigator.onLine) return false;
  try {
    const { error } = await supabase
      .from('music_diaries')
      .delete()
      .eq('user_id', userId)
      .eq('id', id);
    return !error;
  } catch {
    return false;
  }
}
