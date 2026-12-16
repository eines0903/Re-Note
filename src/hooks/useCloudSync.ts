import { useState, useEffect, useCallback, useRef } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../utils/supabaseClient';
import type { SongItem, Playlist } from '../types/song';
import type { ButtonBarConfig, ShortcutKeyConfig } from '../types/customButtons';

export type SyncStatus =
  | 'unconfigured'
  | 'offline'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'error';

export interface CloudProfile {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  playerName?: string;
  themeId?: string;
  buttonSettings?: {
    buttonBarConfig?: ButtonBarConfig;
    shortcuts?: ShortcutKeyConfig;
  };
}

export interface CloudPullResult {
  profile: CloudProfile | null;
  songs: SongItem[];
  playlists: Playlist[];
}

/**
 * 判斷歌曲是否為本機 MP3 (Blob / 非 http 串流)
 */
export function isLocalAudioSong(song: SongItem): boolean {
  if (song.isLocalOnly) return true;
  const url = (song.audioUrl || '').trim();
  if (!url) return true;
  return !(url.startsWith('http://') || url.startsWith('https://'));
}

/**
 * 合併本機歌曲庫與雲端歌曲中繼資料 (混合架構核心演算法)
 * - 本機已存在的 MP3 會完整保留 Blob 音檔與封面，確保離線可播
 * - 雲端 YouTube 歌曲會自動同步進來，任何裝置皆可直接播放
 * - 雲端紀錄的他機本機 MP3 會標記 isLocalMissing = true，保留歌單完整性並給予友善提示
 */
export function mergeLocalAndCloudSongs(
  localSongs: SongItem[],
  cloudSongs: SongItem[]
): SongItem[] {
  const map = new Map<string, SongItem>();

  for (const local of localSongs) {
    map.set(local.id, local);
  }

  for (const cloud of cloudSongs) {
    const existing = map.get(cloud.id);
    if (existing) {
      map.set(cloud.id, {
        ...existing,
        title: existing.title || cloud.title,
        artist: existing.artist || cloud.artist,
        lrcContent: existing.lrcContent || cloud.lrcContent,
        coverUrl: existing.coverUrl || cloud.coverUrl,
        playCount: Math.max(existing.playCount || 0, cloud.playCount || 0),
        lastPlayedAt: Math.max(existing.lastPlayedAt || 0, cloud.lastPlayedAt || 0) || undefined,
        releaseDate: existing.releaseDate || cloud.releaseDate,
        isLocalOnly: existing.isLocalOnly ?? cloud.isLocalOnly,
        isLocalMissing: false, // 本機有這首歌的實體紀錄
      });
    } else {
      // 只有雲端有這首歌
      const missingLocalFile = Boolean(cloud.isLocalOnly || !cloud.audioUrl);
      map.set(cloud.id, {
        ...cloud,
        isLocalOnly: missingLocalFile,
        isLocalMissing: missingLocalFile,
      });
    }
  }

  return Array.from(map.values());
}

/**
 * 合併本機與雲端自訂播放清單
 */
export function mergeLocalAndCloudPlaylists(
  localPlaylists: Playlist[],
  cloudPlaylists: Playlist[]
): Playlist[] {
  const map = new Map<string, Playlist>();
  for (const p of localPlaylists) {
    map.set(p.id, p);
  }
  for (const cp of cloudPlaylists) {
    const existing = map.get(cp.id);
    if (existing) {
      const mergedIds = Array.from(new Set([...existing.songIds, ...cp.songIds]));
      map.set(cp.id, {
        ...existing,
        name: cp.name || existing.name,
        songIds: mergedIds,
      });
    } else {
      map.set(cp.id, cp);
    }
  }
  return Array.from(map.values());
}

export function useCloudSync(isOnline: boolean) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CloudProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isSupabaseConfigured ? (isOnline ? 'idle' : 'offline') : 'unconfigured'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string>('');

  const isAdmin = profile?.role === 'admin';
  const pushingRef = useRef(false);

  // 更新離線狀態顯示
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSyncStatus('unconfigured');
      return;
    }
    if (!isOnline) {
      setSyncStatus('offline');
    } else if (syncStatus === 'offline') {
      setSyncStatus('idle');
    }
  }, [isOnline, syncStatus]);

  // 讀取使用者 Profile
  const fetchProfile = useCallback(async (targetUser: User): Promise<CloudProfile | null> => {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', targetUser.id)
        .maybeSingle();

      if (error) {
        console.warn('讀取雲端個人資料失敗:', error.message);
        return null;
      }

      if (!data) {
        // 若觸發器尚未建立，補建一筆預設 user profile
        const fallbackName =
          (targetUser.user_metadata?.full_name as string) ||
          targetUser.email?.split('@')[0] ||
          '黑膠聽友';
        await supabase.from('profiles').insert({
          id: targetUser.id,
          email: targetUser.email || '',
          display_name: fallbackName,
          role: 'user',
        });
        const created: CloudProfile = {
          id: targetUser.id,
          email: targetUser.email || '',
          displayName: fallbackName,
          role: 'user',
        };
        setProfile(created);
        return created;
      }

      const mapped: CloudProfile = {
        id: data.id,
        email: data.email || targetUser.email || '',
        displayName: data.display_name || targetUser.email?.split('@')[0] || '黑膠聽友',
        role: data.role === 'admin' ? 'admin' : 'user',
        playerName: data.player_name || undefined,
        themeId: data.theme_id || undefined,
        buttonSettings: data.button_settings || undefined,
      };
      setProfile(mapped);
      return mapped;
    } catch (err) {
      console.warn('fetchProfile 異常:', err);
      return null;
    }
  }, []);

  // 監聽 Supabase 登入狀態
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!mounted) return;
        const currentUser = session?.user ?? null;
        setUser(currentUser);
        if (currentUser) {
          await fetchProfile(currentUser);
        } else {
          setProfile(null);
        }
        setAuthLoading(false);
      })
      .catch(() => {
        if (mounted) setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        await fetchProfile(nextUser);
      } else {
        setProfile(null);
        setSyncStatus(isOnline ? 'idle' : 'offline');
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile, isOnline]);

  // 帳號登入 / 註冊 / Google 登入 / 登出
  const signInWithEmail = async (email: string, password: string) => {
    if (!supabase) return { error: '尚未設定 Supabase 連線金鑰' };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message || null };
  };

  const signUpWithEmail = async (email: string, password: string, displayName?: string) => {
    if (!supabase) return { error: '尚未設定 Supabase 連線金鑰' };
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: displayName || email.split('@')[0] },
      },
    });
    return {
      error: error?.message || null,
      needsEmailConfirm: Boolean(data.user && !data.session),
    };
  };

  const signInWithGoogle = async () => {
    if (!supabase) return { error: '尚未設定 Supabase 連線金鑰' };
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    return { error: error?.message || null };
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setLastSyncedAt(null);
  };

  // 從雲端拉取個人設定、歌曲中繼資料與播放清單
  const pullCloudData = useCallback(async (): Promise<CloudPullResult | null> => {
    if (!supabase || !user || !isOnline) return null;
    try {
      setSyncStatus('syncing');
      setSyncError('');

      const [prof, songsRes, playlistsRes] = await Promise.all([
        fetchProfile(user),
        supabase.from('cloud_songs').select('*').eq('user_id', user.id),
        supabase.from('cloud_playlists').select('*').eq('user_id', user.id),
      ]);

      if (songsRes.error) throw songsRes.error;
      if (playlistsRes.error) throw playlistsRes.error;

      const songs: SongItem[] = (songsRes.data || []).map((row) => ({
        id: row.id,
        title: row.title,
        artist: row.artist || '',
        audioUrl: row.audio_url || '',
        coverUrl: row.cover_url || '',
        lrcContent: row.lrc_content || '',
        addedAt: row.added_at ? Number(row.added_at) : undefined,
        playCount: Number(row.play_count || 0),
        lastPlayedAt: row.last_played_at ? Number(row.last_played_at) : undefined,
        releaseDate: row.release_date || undefined,
        isLocalOnly: Boolean(row.is_local_only),
      }));

      const playlists: Playlist[] = (playlistsRes.data || []).map((row) => ({
        id: row.id,
        name: row.name,
        songIds: Array.isArray(row.song_ids) ? row.song_ids : [],
        createdAt: Number(row.created_at || Date.now()),
      }));

      setSyncStatus('synced');
      setLastSyncedAt(Date.now());
      return { profile: prof, songs, playlists };
    } catch (err: any) {
      console.warn('拉取雲端資料失敗:', err);
      setSyncStatus('error');
      setSyncError(err?.message || '同步失敗');
      return null;
    }
  }, [user, isOnline, fetchProfile]);

  // 推送個人設定至雲端 (播放器名稱、主題、按鍵與快捷鍵)
  const pushProfileSettings = useCallback(
    async (settings: {
      playerName: string;
      themeId: string;
      buttonBarConfig: ButtonBarConfig;
      shortcuts: ShortcutKeyConfig;
    }) => {
      if (!supabase || !user || !isOnline) return;
      try {
        setSyncStatus('syncing');
        const { error } = await supabase
          .from('profiles')
          .update({
            player_name: settings.playerName,
            theme_id: settings.themeId,
            button_settings: {
              buttonBarConfig: settings.buttonBarConfig,
              shortcuts: settings.shortcuts,
            },
            updated_at: new Date().toISOString(),
          })
          .eq('id', user.id);

        if (error) throw error;
        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
      } catch (err: any) {
        console.warn('推送個人設定失敗:', err);
        setSyncStatus('error');
        setSyncError(err?.message || '設定同步失敗');
      }
    },
    [user, isOnline]
  );

  // 推送歌曲中繼資料與播放清單至雲端 (絕不上傳本機 MP3 二進位檔)
  const pushLibraryToCloud = useCallback(
    async (songs: SongItem[], playlists: Playlist[]) => {
      if (!supabase || !user || !isOnline || pushingRef.current) return;
      pushingRef.current = true;
      try {
        setSyncStatus('syncing');
        setSyncError('');

        if (songs.length > 0) {
          const songRows = songs.map((s) => {
            const localOnly = isLocalAudioSong(s);
            // 僅同步 http(s) 圖片或極小縮圖，避免巨大 Base64 塞爆資料庫
            const safeCover =
              s.coverUrl &&
              (s.coverUrl.startsWith('http://') ||
                s.coverUrl.startsWith('https://') ||
                s.coverUrl.length < 32000)
                ? s.coverUrl
                : '';

            return {
              user_id: user.id,
              id: s.id,
              title: s.title,
              artist: s.artist || '',
              audio_url: localOnly ? '' : s.audioUrl,
              cover_url: safeCover,
              lrc_content: s.lrcContent || '',
              is_local_only: localOnly,
              added_at: s.addedAt || Date.now(),
              play_count: s.playCount || 0,
              last_played_at: s.lastPlayedAt || null,
              release_date: s.releaseDate || null,
              updated_at: new Date().toISOString(),
            };
          });

          const { error: songsErr } = await supabase
            .from('cloud_songs')
            .upsert(songRows, { onConflict: 'user_id,id' });
          if (songsErr) throw songsErr;
        }

        if (playlists.length > 0) {
          const playlistRows = playlists.map((p) => ({
            user_id: user.id,
            id: p.id,
            name: p.name,
            song_ids: p.songIds,
            created_at: p.createdAt,
            updated_at: new Date().toISOString(),
          }));

          const { error: plErr } = await supabase
            .from('cloud_playlists')
            .upsert(playlistRows, { onConflict: 'user_id,id' });
          if (plErr) throw plErr;
        }

        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
      } catch (err: any) {
        console.warn('推送曲庫至雲端失敗:', err);
        setSyncStatus('error');
        setSyncError(err?.message || '曲庫同步失敗');
      } finally {
        pushingRef.current = false;
      }
    },
    [user, isOnline]
  );

  // 雲端刪除單曲 / 單一播放清單
  const deleteSongFromCloud = useCallback(
    async (songId: string) => {
      if (!supabase || !user || !isOnline) return;
      await supabase.from('cloud_songs').delete().eq('user_id', user.id).eq('id', songId);
    },
    [user, isOnline]
  );

  const deletePlaylistFromCloud = useCallback(
    async (playlistId: string) => {
      if (!supabase || !user || !isOnline) return;
      await supabase
        .from('cloud_playlists')
        .delete()
        .eq('user_id', user.id)
        .eq('id', playlistId);
    },
    [user, isOnline]
  );

  return {
    isSupabaseConfigured,
    user,
    profile,
    isAdmin,
    authLoading,
    syncStatus,
    lastSyncedAt,
    syncError,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
    pullCloudData,
    pushProfileSettings,
    pushLibraryToCloud,
    deleteSongFromCloud,
    deletePlaylistFromCloud,
  };
}
