import type { MusicDiaryEntry } from '../types/diary';
import type { SongItem } from '../types/song';
import { getMoodPalette } from '../constants/moods';

/**
 * 匯出個人音樂日記為 Markdown 回憶手札 (.md)
 */
export function exportDiariesToMarkdown(diaries: MusicDiaryEntry[], title = 'Re:Note 音樂日記手札') {
  if (diaries.length === 0) {
    alert('目前還沒有任何音樂日記可匯出喔！');
    return;
  }

  const lines: string[] = [
    `# 📔 ${title}`,
    '',
    `> 匯出時間：${new Date().toLocaleString('zh-TW')}｜共 ${diaries.length} 篇心情紀錄`,
    '',
    '---',
    '',
  ];

  for (const entry of diaries) {
    const mood = getMoodPalette(entry.mood);
    lines.push(`## ${entry.dateKey} · ${mood.icon} ${mood.label}`);
    lines.push(`- **當時在聽**：🎵 ${entry.songTitle}${entry.songArtist ? ` — ${entry.songArtist}` : ''}`);
    lines.push(`- **心情隨筆**：`);
    lines.push('');
    lines.push(`> ${entry.note.replace(/\n/g, '\n> ')}`);
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ReNote_音樂日記手札_${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 匯出個人音樂日記為 Excel 相容 CSV (.csv, UTF-8 BOM)
 */
export function exportDiariesToCSV(diaries: MusicDiaryEntry[]) {
  if (diaries.length === 0) {
    alert('目前還沒有任何音樂日記可匯出喔！');
    return;
  }

  const headers = ['日期', '月份', '情緒標籤', '當時歌曲', '歌手', '心情隨筆'];
  const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const rows = diaries.map((d) => {
    const mood = getMoodPalette(d.mood);
    return [
      esc(d.dateKey),
      esc(d.monthKey),
      esc(`${mood.icon} ${mood.label}`),
      esc(d.songTitle),
      esc(d.songArtist),
      esc(d.note),
    ].join(',');
  });

  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ReNote_音樂日記紀錄_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
) {
  const chars = Array.from(text.replace(/\r/g, ''));
  let line = '';
  let currentY = y;
  let lineCount = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '\n') {
      ctx.fillText(line, x, currentY);
      line = '';
      currentY += lineHeight;
      lineCount++;
      if (lineCount >= maxLines) return;
      continue;
    }
    const testLine = line + ch;
    if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
      if (lineCount + 1 >= maxLines) {
        ctx.fillText(line.slice(0, -1) + '…', x, currentY);
        return;
      }
      ctx.fillText(line, x, currentY);
      line = ch;
      currentY += lineHeight;
      lineCount++;
    } else {
      line = testLine;
    }
  }
  if (line && lineCount < maxLines) {
    ctx.fillText(line, x, currentY);
  }
}

/**
 * 繪製並下載「每月專屬音樂回憶小卡 (.png)」
 * 結合：本月冠軍單曲封面、黑膠唱盤視覺、總播放次數、主要情緒色票與精選一句日記
 */
export async function downloadMonthlyMemoryCardPNG(params: {
  playerName: string;
  monthLabel: string;
  totalPlays: number;
  topSong: SongItem | null;
  topArtist: string;
  featuredDiary: MusicDiaryEntry | null;
  diaryCount: number;
}) {
  const { playerName, monthLabel, totalPlays, topSong, topArtist, featuredDiary, diaryCount } =
    params;

  const width = 900;
  const height = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const mood = featuredDiary ? getMoodPalette(featuredDiary.mood) : getMoodPalette('healing');

  // 1. 溫暖深色漸層背景
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#18181b');
  bg.addColorStop(0.55, '#1e1b2e');
  bg.addColorStop(1, '#09090b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 柔和情緒光暈
  const glow = ctx.createRadialGradient(width * 0.78, height * 0.2, 40, width * 0.78, height * 0.2, 420);
  glow.addColorStop(0, `${mood.colorHex}33`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 外框線
  drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 40);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2. 頂部標題
  ctx.fillStyle = mood.colorHex;
  ctx.font = 'bold 22px "Microsoft JhengHei", sans-serif';
  ctx.fillText(`MONTHLY MUSIC DIARY · ${monthLabel}`, 80, 108);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px "Microsoft JhengHei", sans-serif';
  ctx.fillText(`${playerName} 回憶手札`, 80, 168);

  // 3. 中央黑膠唱片視覺 + 封面圖
  const cx = width / 2;
  const cy = 390;
  const discR = 168;

  // 黑膠盤面
  ctx.beginPath();
  ctx.arc(cx, cy, discR, 0, Math.PI * 2);
  ctx.fillStyle = '#0c0c0f';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();

  // 同心圓凹槽
  for (let r = 84; r < discR - 10; r += 16) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // 中心專輯封面（嘗試載入 CORS 圖片，若受限則優雅繪製漸層黑膠圓標）
  const coverUrl = featuredDiary?.songCoverUrl || topSong?.coverUrl || '';
  let drewCover = false;
  if (coverUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = coverUrl;
      });
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 74, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, cx - 74, cy - 74, 148, 148);
      ctx.restore();
      drewCover = true;
    } catch {
      drewCover = false;
    }
  }

  if (!drewCover) {
    const labelGrad = ctx.createLinearGradient(cx - 74, cy - 74, cx + 74, cy + 74);
    labelGrad.addColorStop(0, mood.colorHex);
    labelGrad.addColorStop(1, '#6366f1');
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.fillStyle = labelGrad;
    ctx.fill();
  }

  // 中心孔
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#18181b';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 4. 數據統計橫條
  drawRoundedRect(ctx, 80, 595, width - 160, 118, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const statsY = 640;
  ctx.fillStyle = '#a1a1aa';
  ctx.font = '18px "Microsoft JhengHei", sans-serif';
  ctx.fillText('本月聆聽次數', 120, statsY);
  ctx.fillText('寫下的日記', 390, statsY);
  ctx.fillText('最常聽歌手', 620, statsY);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Microsoft JhengHei", sans-serif';
  ctx.fillText(`${totalPlays} 次`, 120, statsY + 42);
  ctx.fillText(`${diaryCount} 篇`, 390, statsY + 42);
  ctx.font = 'bold 24px "Microsoft JhengHei", sans-serif';
  ctx.fillText(topArtist.slice(0, 10), 620, statsY + 40);

  // 5. 本月精選日記卡片
  drawRoundedRect(ctx, 80, 742, width - 160, 250, 28);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = `${mood.colorHex}55`;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = mood.colorHex;
  ctx.font = 'bold 22px "Microsoft JhengHei", sans-serif';
  const diaryHeader = featuredDiary
    ? `${mood.icon} ${mood.label}  ·  ${featuredDiary.dateKey}`
    : `${mood.icon} 本月代表單曲`;
  ctx.fillText(diaryHeader, 116, 792);

  const songLine = featuredDiary
    ? `🎵 ${featuredDiary.songTitle}${featuredDiary.songArtist ? ` — ${featuredDiary.songArtist}` : ''}`
    : topSong
    ? `🎵 ${topSong.title} — ${topSong.artist}`
    : '🎵 開始播放並寫下你的第一句音樂心情吧';
  ctx.fillStyle = '#e4e4e7';
  ctx.font = 'bold 22px "Microsoft JhengHei", sans-serif';
  ctx.fillText(songLine.slice(0, 38), 116, 834);

  const quoteBody = featuredDiary?.note || mood.warmQuote;
  ctx.fillStyle = '#d4d4d8';
  ctx.font = '24px "Microsoft JhengHei", sans-serif';
  wrapText(ctx, `「${quoteBody}」`, 116, 886, width - 232, 36, 3);

  // 6. 底部品牌簽名
  ctx.fillStyle = '#71717a';
  ctx.font = '18px "Microsoft JhengHei", sans-serif';
  ctx.fillText('Re:Note · Replay the music, Relive the memories  |  Designed & Built by 温采穎 & 蔡懷萱', 80, 1046);

  // 觸發下載 PNG
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `ReNote_回憶小卡_${monthLabel}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
