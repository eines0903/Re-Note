-- ============================================================================
-- Vinyl Music Player (線上黑膠音樂播放器) - Supabase 混合架構資料庫建表腳本
-- Designed & Built by 温采穎 & 蔡懷萱
--
-- 使用方式：
-- 1. 登入 Supabase Dashboard -> 左側選單點選「SQL Editor」->「New query」
-- 2. 將本檔案全部內容貼上並點擊「Run」執行即可一次建好所有資料表與安全規則 (RLS)！
-- ============================================================================

-- 1. 使用者個人檔案與雲端設定表 (profiles)
-- 儲存：角色權限 (user/admin)、播放器自訂名稱、主題 ID、按鍵與快捷鍵個人化設定
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  role text not null default 'user' check (role in ('user', 'admin')),
  player_name text default 'MUNote',
  theme_id text default 'midnight',
  button_settings jsonb default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. 雲端歌曲中繼資料表 (cloud_songs)
-- 混合架構原則：
-- - YouTube 歌曲 (is_local_only = false)：完整儲存 URL，任何裝置登入皆可直接播放
-- - 本機 MP3 (is_local_only = true)：僅同步歌名、歌手、歌詞、播放次數，不存 MP3 二進位檔 (省空間、零版權風險、支援離線播放)
create table if not exists public.cloud_songs (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  title text not null,
  artist text not null default '',
  audio_url text not null default '',
  cover_url text not null default '',
  lrc_content text not null default '',
  is_local_only boolean not null default false,
  added_at bigint,
  play_count integer not null default 0,
  last_played_at bigint,
  release_date text,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 3. 雲端自訂播放清單表 (cloud_playlists)
create table if not exists public.cloud_playlists (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  song_ids text[] not null default '{}',
  created_at bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 4. 全球用戶回饋表 (feedbacks)
-- 任何訪客或會員皆可送出回饋，但只有 role = 'admin' 的管理員才能查看與刪除！
create table if not exists public.feedbacks (
  id text primary key,
  created_at bigint not null,
  month_key text not null,
  type text not null,
  type_name text not null,
  rating integer not null check (rating between 1 and 5),
  user_name text not null default '熱心聽友',
  contact text not null default '',
  content text not null,
  device_info text not null default '',
  user_id uuid references auth.users(id) on delete set null
);

create index if not exists idx_feedbacks_month_key on public.feedbacks (month_key);
create index if not exists idx_feedbacks_created_at on public.feedbacks (created_at desc);

-- ============================================================================
-- 5. 自動建立 Profile 觸發器 (當新用戶註冊時自動新增一筆 profiles 記錄)
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 輔助函式：檢查目前登入者是否為管理員 (避免 RLS 遞迴查詢)
create or replace function public.is_admin()
returns boolean
language sql
security definer set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- ============================================================================
-- 6. 啟用 Row Level Security (RLS) 資料列安全保護規則
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.cloud_songs enable row level security;
alter table public.cloud_playlists enable row level security;
alter table public.feedbacks enable row level security;

-- [profiles 規則]：用戶只能讀寫自己的資料，且不可自行把 role 改成 admin
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id and role = 'user');

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

-- [cloud_songs 規則]：用戶只能讀寫自己的歌曲清單
drop policy if exists "Users manage own cloud songs" on public.cloud_songs;
create policy "Users manage own cloud songs"
  on public.cloud_songs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- [cloud_playlists 規則]：用戶只能讀寫自己的播放清單
drop policy if exists "Users manage own cloud playlists" on public.cloud_playlists;
create policy "Users manage own cloud playlists"
  on public.cloud_playlists for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- [feedbacks 規則]：
-- 1) 任何人 (包含未登入訪客) 都可以送出回饋
drop policy if exists "Anyone can insert feedback" on public.feedbacks;
create policy "Anyone can insert feedback"
  on public.feedbacks for insert
  with check (true);

-- 2) 只有管理員 (role = 'admin') 才能讀取全部回饋
drop policy if exists "Admins can view all feedbacks" on public.feedbacks;
create policy "Admins can view all feedbacks"
  on public.feedbacks for select
  using (public.is_admin());

-- 3) 只有管理員 (role = 'admin') 才能刪除回饋
drop policy if exists "Admins can delete feedbacks" on public.feedbacks;
create policy "Admins can delete feedbacks"
  on public.feedbacks for delete
  using (public.is_admin());

-- ============================================================================
-- 6.5 音樂日記表 (music_diaries) - 單曲心情隨筆、情緒色票與音樂日曆
-- ============================================================================
create table if not exists public.music_diaries (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  date_key text not null,
  month_key text not null,
  created_at bigint not null,
  updated_at bigint not null,
  song_id text not null default '',
  song_title text not null,
  song_artist text not null default '',
  song_cover_url text not null default '',
  mood text not null default 'healing',
  note text not null,
  primary key (user_id, id)
);

create index if not exists idx_music_diaries_date on public.music_diaries (user_id, date_key);

alter table public.music_diaries enable row level security;

drop policy if exists "Users manage own music diaries" on public.music_diaries;
create policy "Users manage own music diaries"
  on public.music_diaries for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 7. 授予 anon / authenticated 角色資料表存取權限 (PostgreSQL GRANT)
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.cloud_songs to authenticated;
grant select, insert, update, delete on public.cloud_playlists to authenticated;
grant select, insert, update, delete on public.music_diaries to authenticated;
grant insert on public.feedbacks to anon, authenticated;
grant select, delete on public.feedbacks to authenticated;

-- ============================================================================
-- 👑 如何將自己或朋友設為管理員 (Admin)？
-- 在您與朋友於播放器註冊/登入帳號後，到 SQL Editor 執行下面這行 (把 Email 換成你們的)：
--
--   update public.profiles set role = 'admin' where email in ('您的Email', '朋友的Email');
--
-- ============================================================================
