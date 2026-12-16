import React, { useEffect } from 'react';

interface FeatureGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenDiary?: () => void;
  onOpenTheme?: () => void;
}

const GUIDE_ITEMS = [
  {
    icon: '🎬',
    title: '歌詞自動同步 & MV 無音樂前段偵測',
    desc: '切歌時自動依音檔長度配對動態歌詞；點擊任意一句歌詞可直接跳轉！若遇 YouTube MV 片頭劇情或本機前奏空白，系統會自動偵測校正，並提供「⏭ 跳過前段」、「⚡ 開唱對齊」與「±0.5s 微調」。',
  },
  {
    icon: '📚',
    title: '從書架拿日記：實體精裝音樂日記本',
    desc: '點「📚 從書架拿日記」或「📔 寫今日心情」，即可將日記本從書架取下翻開，綁定正在播放的黑膠與情緒色票，還能用「📅 音樂日曆」回顧每天在聽什麼歌！',
  },
  {
    icon: '🖼️',
    title: '每月回憶手札 & 一鍵下載回憶小卡 (.png)',
    desc: '點清單上方的「📊 聆聽報告」，系統會將本月最愛歌曲與精選日記結合成專屬回憶手札，支援一鍵存成高解析黑膠回憶圖片 (.png) 或匯出 Markdown 手札。',
  },
  {
    icon: '🎨',
    title: '暖陽奶油色系 & 自訂色調工作室',
    desc: '右上角可一鍵切換暖陽奶油、溫柔蜜桃、暖杏日光、燕麥拿鐵與午夜黑膠；點「🎨 自訂色調」可自由選擇 6 色色票、調色盤漸層與陽光柔光強度。',
  },
  {
    icon: '🐾',
    title: '桌面懸浮迷你黑膠（邊寫報告邊控歌）',
    desc: '點擊「桌面迷你黑膠」（或按鍵盤 M 鍵），再點小視窗頂部的「🖥️」即可獨立飄在 Windows 桌面最上層，支援右下角自由縮放、縮小成旋轉小泡泡與暖心小語陪伴。',
  },
  {
    icon: '☁️',
    title: '雲端混合架構 & 100% 離線零廣告',
    desc: '登入雲端帳號後，YouTube 歌單、歌詞、日記與個人化設定跨裝置自動同步；本機 MP3 則安全留存在本機硬碟，斷網照樣能純淨零廣告聽歌！',
  },
];

export const FeatureGuideModal: React.FC<FeatureGuideModalProps> = ({
  isOpen,
  onClose,
  onOpenDiary,
  onOpenTheme,
}) => {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-zinc-900 border border-amber-500/35 rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden text-white">
        {/* 標頭 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-transparent">
          <div className="flex items-center gap-3">
            <span className="text-2xl p-2 bg-amber-500/20 rounded-2xl border border-amber-500/30">
              ✨
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-wide">
                Re:Note 隱藏巧思與使用小技巧
              </h2>
              <p className="text-[11px] text-zinc-400">
                1 分鐘認識歌詞自動對齊、MV 前奏偵測與 3D 音樂日記本
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800 transition"
            title="關閉 (Esc)"
          >
            ✕
          </button>
        </div>

        {/* 技巧卡片清單 */}
        <div className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {GUIDE_ITEMS.map((item) => (
              <div
                key={item.title}
                className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <span className="text-base">{item.icon}</span>
                  <span>{item.title}</span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          {/* 專區詳解：⚡ 開唱對齊教學 */}
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-2">
            <div className="flex items-center gap-2 text-xs font-black text-amber-300">
              <span>⚡</span>
              <span>「開唱對齊」詳細用法（3 秒解決 MV 歌詞慢半拍／早跑）</span>
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed">
              很多 YouTube MV 開頭有 10～30 秒的劇情或片頭動畫，會讓歌詞提早跑完。只要照這 3 步就能永久對齊：
            </p>
            <ol className="text-[11px] text-zinc-300 space-y-1 list-decimal list-inside leading-relaxed">
              <li>
                先正常播放這支 MV，把滑鼠移到歌詞框上就會看到右上角的 <strong>「⚡ 開唱對齊」</strong>。
              </li>
              <li>
                <strong>在聽見歌手「剛唱出第一句歌詞」的那一瞬間</strong>，按下 <strong>「⚡ 開唱對齊」</strong>！
              </li>
              <li>
                系統會立刻計算片頭秒差、將整首歌的歌詞鎖定到人聲並<strong>永久記住</strong>（下次再播也不用重調；若還差一點點，可用旁邊的 <code>-0.5s</code> / <code>+0.5s</code> 微調，點中間數字可歸零）。
              </li>
            </ol>
          </div>
        </div>

        {/* 底部快捷動作 */}
        <div className="px-6 py-3.5 border-t border-zinc-800 bg-zinc-950/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {onOpenDiary && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDiary();
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold text-zinc-200 transition"
              >
                📚 立刻試試音樂日記
              </button>
            )}
            {onOpenTheme && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTheme();
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold text-zinc-200 transition"
              >
                🎨 挑選暖陽色系
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-bold text-xs shadow transition"
          >
            知道了，開始聽歌！
          </button>
        </div>
      </div>
    </div>
  );
};
