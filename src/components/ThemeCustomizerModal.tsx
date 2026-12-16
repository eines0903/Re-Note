import React, { useEffect } from 'react';
import {
  THEMES,
  STUDIO_SWATCHES,
  DEFAULT_CUSTOM_COLORS,
  type Theme,
  type CustomThemeColors,
} from '../constants/themes';

interface ThemeCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTheme: Theme;
  customColors: CustomThemeColors;
  onSelectPresetTheme: (theme: Theme) => void;
  onChangeCustomColors: (colors: CustomThemeColors) => void;
}

export const ThemeCustomizerModal: React.FC<ThemeCustomizerModalProps> = ({
  isOpen,
  onClose,
  currentTheme,
  customColors,
  onSelectPresetTheme,
  onChangeCustomColors,
}) => {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateField = <K extends keyof CustomThemeColors>(key: K, value: CustomThemeColors[K]) => {
    onChangeCustomColors({
      ...customColors,
      enabled: true,
      [key]: value,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in select-none">
      <div className="bg-zinc-900 border border-amber-500/30 rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-white">
        {/* 標頭 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-transparent">
          <div className="flex items-center gap-2.5">
            <span className="text-xl p-2 bg-amber-500/20 rounded-2xl border border-amber-500/30">
              🎨
            </span>
            <div>
              <h2 className="text-base font-bold tracking-wide">色系切換與自訂色調</h2>
              <p className="text-[11px] text-zinc-400">
                挑選溫暖療癒色系，或自由調配專屬您的陽光漸層色彩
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

        <div className="p-6 space-y-6 overflow-y-auto">
          {/* 1. 精選色系快速切換 */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-amber-300 tracking-wider">
                ☀️ 精選氛圍色系（一鍵套用）
              </h3>
              {customColors.enabled && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  目前使用：自訂色調
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {THEMES.map((theme) => {
                const isSelected = !customColors.enabled && currentTheme.id === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => {
                      onSelectPresetTheme(theme);
                      onChangeCustomColors({
                        enabled: false,
                        bgFrom: theme.previewColors[0],
                        bgVia: theme.previewColors[1],
                        bgTo: theme.previewColors[2],
                        accentHex: theme.accentHex,
                        warmGlow: theme.warmGlow,
                      });
                    }}
                    className={`p-3 rounded-2xl border text-left transition flex flex-col gap-2 ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/30'
                        : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-600'
                    }`}
                  >
                    <div
                      className="w-full h-7 rounded-xl border border-white/10 shadow-inner"
                      style={{
                        background: `linear-gradient(135deg, ${theme.previewColors[0]}, ${theme.previewColors[1]}, ${theme.previewColors[2]})`,
                      }}
                    />
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="flex items-center gap-1">
                        <span>{theme.icon}</span>
                        <span>{theme.name}</span>
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/20"
                        style={{ backgroundColor: theme.accentHex }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. 自由調色盤（自訂色調） */}
          <div className="p-4 rounded-2xl bg-zinc-950/70 border border-zinc-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                <span>🖌️</span>
                <span>自訂專屬色調（即時預覽）</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  onSelectPresetTheme(THEMES[0]);
                  onChangeCustomColors(DEFAULT_CUSTOM_COLORS);
                }}
                className="text-[11px] text-amber-400 hover:text-amber-300 underline underline-offset-4"
              >
                ↺ 恢復暖陽預設
              </button>
            </div>

            {/* 即時漸層預覽條 */}
            <div
              className="h-12 rounded-2xl border border-white/15 shadow-inner flex items-center justify-between px-4 relative overflow-hidden"
              style={{
                background: `linear-gradient(135deg, ${customColors.bgFrom}, ${customColors.bgVia}, ${customColors.bgTo})`,
              }}
            >
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: `radial-gradient(circle at 20% 20%, rgba(251, 191, 36, ${
                    customColors.warmGlow * 0.45
                  }), transparent 65%)`,
                }}
              />
              <span className="text-xs font-bold text-white drop-shadow relative z-10">
                Re:Note 氛圍即時預覽
              </span>
              <span
                className="px-2.5 py-1 rounded-full text-[10px] font-bold text-zinc-950 shadow relative z-10"
                style={{ backgroundColor: customColors.accentHex }}
              >
                點綴色
              </span>
            </div>

            {/* 精選 6 色暖陽色票快捷點選 */}
            <div className="space-y-2">
              <p className="text-[11px] text-zinc-400">
                點擊下方專屬 6 色色票，一鍵套用為背景主色調：
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {STUDIO_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() =>
                      onChangeCustomColors({
                        ...customColors,
                        enabled: true,
                        bgFrom: '#FDF5EE',
                        bgVia: sw.hex,
                        bgTo: '#EFCAB0',
                        accentHex: '#D2A48D',
                      })
                    }
                    className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-zinc-900/70 border border-zinc-800 hover:border-amber-400 transition"
                    title={`${sw.name} (${sw.hex})`}
                  >
                    <span
                      className="w-8 h-8 rounded-full border border-black/10 shadow-sm"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <span className="text-[9px] font-mono text-zinc-400">{sw.hex}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 4 個顏色選擇器 */}
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 cursor-pointer hover:border-zinc-700">
                <span className="text-xs text-zinc-300">☀️ 頂部暖色</span>
                <input
                  type="color"
                  value={customColors.bgFrom}
                  onChange={(e) => updateField('bgFrom', e.target.value)}
                  className="w-8 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 cursor-pointer hover:border-zinc-700">
                <span className="text-xs text-zinc-300">🌅 中層漸層</span>
                <input
                  type="color"
                  value={customColors.bgVia}
                  onChange={(e) => updateField('bgVia', e.target.value)}
                  className="w-8 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 cursor-pointer hover:border-zinc-700">
                <span className="text-xs text-zinc-300">🌙 底部深色</span>
                <input
                  type="color"
                  value={customColors.bgTo}
                  onChange={(e) => updateField('bgTo', e.target.value)}
                  className="w-8 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 cursor-pointer hover:border-zinc-700">
                <span className="text-xs text-zinc-300">✨ 強調色</span>
                <input
                  type="color"
                  value={customColors.accentHex}
                  onChange={(e) => updateField('accentHex', e.target.value)}
                  className="w-8 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </label>
            </div>

            {/* 陽光暖光強度滑桿 */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300">🔆 陽光暖光柔焦強度</span>
                <span className="font-mono text-amber-300">
                  {Math.round(customColors.warmGlow * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={customColors.warmGlow}
                onChange={(e) => updateField('warmGlow', parseFloat(e.target.value))}
                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-amber-400"
              />
            </div>
          </div>
        </div>

        {/* 底部確認 */}
        <div className="px-6 py-3.5 border-t border-zinc-800 bg-zinc-950/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-zinc-950 font-bold text-xs rounded-xl shadow transition"
          >
            ✓ 完成並套用
          </button>
        </div>
      </div>
    </div>
  );
};
