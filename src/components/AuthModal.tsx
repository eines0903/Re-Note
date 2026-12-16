import React, { useState, useEffect } from 'react';
import type { User } from '@supabase/supabase-js';
import type { CloudProfile, SyncStatus } from '../hooks/useCloudSync';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSupabaseConfigured: boolean;
  user: User | null;
  profile: CloudProfile | null;
  isAdmin: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  syncError: string;
  onSignInEmail: (email: string, password: string) => Promise<{ error: string | null }>;
  onSignUpEmail: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{ error: string | null; needsEmailConfirm?: boolean }>;
  onSignInGoogle: () => Promise<{ error: string | null }>;
  onSignOut: () => Promise<void>;
  onManualSync: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  isSupabaseConfigured,
  user,
  profile,
  isAdmin,
  syncStatus,
  lastSyncedAt,
  syncError,
  onSignInEmail,
  onSignUpEmail,
  onSignInGoogle,
  onSignOut,
  onManualSync,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      setMessage(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setMessage({ type: 'error', text: '請輸入 Email 與密碼。' });
      return;
    }
    if (password.length < 6) {
      setMessage({ type: 'error', text: '密碼長度至少需 6 個字元。' });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      if (mode === 'login') {
        const res = await onSignInEmail(email.trim(), password);
        if (res.error) {
          setMessage({ type: 'error', text: `登入失敗：${res.error}` });
        } else {
          setMessage({ type: 'success', text: '登入成功！正在為您同步雲端資料...' });
          setEmail('');
          setPassword('');
        }
      } else {
        const res = await onSignUpEmail(email.trim(), password, displayName.trim());
        if (res.error) {
          setMessage({ type: 'error', text: `註冊失敗：${res.error}` });
        } else if (res.needsEmailConfirm) {
          setMessage({
            type: 'success',
            text: '註冊成功！請至信箱點擊驗證連結後再回來登入。',
          });
        } else {
          setMessage({ type: 'success', text: '註冊並登入成功！已啟用雲端同步。' });
          setEmail('');
          setPassword('');
          setDisplayName('');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    setMessage(null);
    const res = await onSignInGoogle();
    if (res.error) {
      setMessage({ type: 'error', text: `Google 登入失敗：${res.error}` });
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none">
      <div className="bg-zinc-900 border border-zinc-700/80 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden text-white relative">
        {/* 頂部標頭 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">☁️</span>
            <div>
              <h2 className="text-base font-bold tracking-wide">雲端帳號與混合同步</h2>
              <p className="text-[11px] text-zinc-400">
                Supabase 雲端資料庫 ＋ 本機離線雙軌架構
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-full hover:bg-zinc-800 transition"
            title="關閉 (Esc)"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {!isSupabaseConfigured ? (
            /* 尚未設定 Supabase 環境變數時的引導提示 */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <div className="text-sm font-bold text-amber-300 flex items-center gap-2">
                  <span>🔧</span>
                  <span>尚未連結 Supabase 專案金鑰</span>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  目前播放器正以「<strong>純本機離線模式</strong>」安全運行。只需 3 個步驟即可啟用雲端資料庫混合架構：
                </p>
              </div>

              <ol className="text-xs text-zinc-300 space-y-2.5 list-decimal list-inside bg-zinc-950/60 p-4 rounded-2xl border border-zinc-800">
                <li>
                  前往 <strong className="text-emerald-400">supabase.com</strong> 建立免費專案。
                </li>
                <li>
                  打開專案中的 <code className="text-amber-300">supabase/schema.sql</code>，貼到 Supabase 的 <strong>SQL Editor</strong> 執行建表。
                </li>
                <li>
                  在 <code className="text-amber-300">.env</code>（或 Vercel 環境變數）填入{' '}
                  <code className="text-sky-300">VITE_SUPABASE_URL</code> 與{' '}
                  <code className="text-sky-300">VITE_SUPABASE_ANON_KEY</code> 後重新啟動即可！
                </li>
              </ol>

              <p className="text-[11px] text-zinc-500 text-center">
                詳細圖文步驟請參閱專案內的 <code>docs/04_Supabase混合架構設定指南.md</code>
              </p>
            </div>
          ) : user ? (
            /* 已登入狀態面板 */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-zinc-950/70 border border-zinc-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-white truncate">
                      {profile?.displayName || user.email?.split('@')[0]}
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                        isAdmin
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                      }`}
                    >
                      {isAdmin ? '👑 雲端管理員' : '🎧 雲端聽友'}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 truncate mt-0.5">{user.email}</p>
                </div>
              </div>

              {/* 混合架構同步說明卡片 */}
              <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-2 text-xs">
                <div className="font-semibold text-emerald-400 flex items-center justify-between">
                  <span>⚡ 混合架構運作狀態</span>
                  <span className="text-[11px] font-mono">
                    {syncStatus === 'syncing' && '🔄 同步中...'}
                    {syncStatus === 'synced' && '✅ 已同步'}
                    {syncStatus === 'offline' && '📡 離線待命'}
                    {syncStatus === 'error' && '⚠️ 同步異常'}
                    {syncStatus === 'idle' && '🟢 就緒'}
                  </span>
                </div>
                <ul className="text-[11px] text-zinc-300 space-y-1">
                  <li>☁️ <strong>雲端同步</strong>：YouTube 歌單、歌詞、自訂按鍵、播放器名稱、回饋紀錄</li>
                  <li>💾 <strong>本機離線</strong>：本機 MP3 音檔安全保存於各自硬碟（零流量、斷網可播）</li>
                </ul>
                {lastSyncedAt && (
                  <p className="text-[10px] text-zinc-500 pt-1">
                    最後同步時間：{new Date(lastSyncedAt).toLocaleString('zh-TW')}
                  </p>
                )}
                {syncError && (
                  <p className="text-[11px] text-rose-400 pt-1">錯誤訊息：{syncError}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onManualSync}
                  disabled={syncStatus === 'syncing'}
                  className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs transition disabled:opacity-50"
                >
                  {syncStatus === 'syncing' ? '同步中...' : '🔄 立即同步雲端'}
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-rose-900/50 text-zinc-200 hover:text-rose-200 border border-zinc-700 font-semibold text-xs transition"
                >
                  🚪 登出帳號
                </button>
              </div>
            </div>
          ) : (
            /* 未登入：登入 / 註冊表單 */
            <div className="space-y-4">
              {/* 模式切換 */}
              <div className="grid grid-cols-2 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setMessage(null);
                  }}
                  className={`py-2 text-xs font-bold rounded-lg transition ${
                    mode === 'login'
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  登入帳號
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setMessage(null);
                  }}
                  className={`py-2 text-xs font-bold rounded-lg transition ${
                    mode === 'register'
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  註冊新帳號
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      顯示暱稱
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="例如：采穎、懷萱"
                      className="w-full bg-zinc-800/80 border border-zinc-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Email 信箱
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-zinc-800/80 border border-zinc-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    密碼 (至少 6 碼)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-zinc-800/80 border border-zinc-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                {message && (
                  <div
                    className={`p-3 rounded-xl text-xs border ${
                      message.type === 'error'
                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    }`}
                  >
                    {message.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-zinc-950 font-bold text-xs rounded-xl shadow-lg transition disabled:opacity-50"
                >
                  {submitting
                    ? '處理中...'
                    : mode === 'login'
                    ? '☁️ 登入並啟用雲端同步'
                    : '✨ 建立帳號'}
                </button>
              </form>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-zinc-800" />
                </div>
                <div className="relative flex justify-center text-[10px]">
                  <span className="bg-zinc-900 px-2 text-zinc-500">或使用第三方快速登入</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={submitting}
                className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 font-semibold text-xs rounded-xl transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>🔐</span>
                <span>使用 Google 帳號繼續</span>
              </button>

              <p className="text-[10px] text-zinc-500 text-center leading-relaxed">
                不登入也能以訪客身分免費使用所有本機離線播放功能。
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
