import React, { useEffect, useRef } from 'react';

interface LyricAudioVisualizerProps {
  isPlaying: boolean;
  isYouTube?: boolean;
  audioElement?: HTMLAudioElement | null;
}

// 每個 <audio> 元素只建立一次 AudioContext 與 AnalyserNode，避免 React 重繪時重複綁定報錯
const audioAnalyserMap = new WeakMap<
  HTMLAudioElement,
  { ctx: AudioContext; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }
>();

// 參考使用者圖片的夢幻柔彩漸層色環（暖杏金 → 嫩薄荷 → 晴空藍 → 櫻花粉紫 → 蜜桃珊瑚）
const SPECTRUM_STOPS: [number, number, number][] = [
  [230, 176, 140], // 焦糖暖杏
  [244, 213, 155], // 奶油暖金
  [162, 214, 198], // 柔和薄荷
  [168, 196, 236], // 晴空淡藍
  [214, 166, 206], // 櫻花淡紫
  [236, 182, 166], // 溫柔蜜桃
];

function sampleSpectrumColor(t: number, alpha: number): string {
  const wrapped = ((t % 1) + 1) % 1;
  const scaled = wrapped * SPECTRUM_STOPS.length;
  const idx = Math.floor(scaled) % SPECTRUM_STOPS.length;
  const nextIdx = (idx + 1) % SPECTRUM_STOPS.length;
  const f = scaled - Math.floor(scaled);
  const c1 = SPECTRUM_STOPS[idx];
  const c2 = SPECTRUM_STOPS[nextIdx];
  const r = Math.round(c1[0] + (c2[0] - c1[0]) * f);
  const g = Math.round(c1[1] + (c2[1] - c1[1]) * f);
  const b = Math.round(c1[2] + (c2[2] - c1[2]) * f);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// 沿著圓角矩形（環繞歌詞框）周長均勻取樣點位 (x, y) 與朝外的單位法向量 (nx, ny)
function sampleRoundedRectPoint(
  u: number,
  left: number,
  top: number,
  width: number,
  height: number,
  radius: number
): { x: number; y: number; nx: number; ny: number } {
  const r = Math.min(radius, width / 2, height / 2);
  const straightW = Math.max(0, width - 2 * r);
  const straightH = Math.max(0, height - 2 * r);
  const arcLen = (Math.PI / 2) * r;
  const totalLen = 2 * straightW + 2 * straightH + 4 * arcLen;

  let d = (((u % 1) + 1) % 1) * totalLen;

  // 1. 上邊直線 (左 → 右)
  if (d <= straightW) {
    return { x: left + r + d, y: top, nx: 0, ny: -1 };
  }
  d -= straightW;

  // 2. 右上圓角 (-90° → 0°)
  if (d <= arcLen) {
    const a = -Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
    return {
      x: left + width - r + Math.cos(a) * r,
      y: top + r + Math.sin(a) * r,
      nx: Math.cos(a),
      ny: Math.sin(a),
    };
  }
  d -= arcLen;

  // 3. 右邊直線 (上 → 下)
  if (d <= straightH) {
    return { x: left + width, y: top + r + d, nx: 1, ny: 0 };
  }
  d -= straightH;

  // 4. 右下圓角 (0° → 90°)
  if (d <= arcLen) {
    const a = (d / arcLen) * (Math.PI / 2);
    return {
      x: left + width - r + Math.cos(a) * r,
      y: top + height - r + Math.sin(a) * r,
      nx: Math.cos(a),
      ny: Math.sin(a),
    };
  }
  d -= arcLen;

  // 5. 下邊直線 (右 → 左)
  if (d <= straightW) {
    return { x: left + width - r - d, y: top + height, nx: 0, ny: 1 };
  }
  d -= straightW;

  // 6. 左下圓角 (90° → 180°)
  if (d <= arcLen) {
    const a = Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
    return {
      x: left + r + Math.cos(a) * r,
      y: top + height - r + Math.sin(a) * r,
      nx: Math.cos(a),
      ny: Math.sin(a),
    };
  }
  d -= arcLen;

  // 7. 左邊直線 (下 → 上)
  if (d <= straightH) {
    return { x: left, y: top + height - r - d, nx: -1, ny: 0 };
  }
  d -= straightH;

  // 8. 左上圓角 (180° → 270°)
  const a = Math.PI + (d / Math.max(arcLen, 0.0001)) * (Math.PI / 2);
  return {
    x: left + r + Math.cos(a) * r,
    y: top + r + Math.sin(a) * r,
    nx: Math.cos(a),
    ny: Math.sin(a),
  };
}

export const LyricAudioVisualizer: React.FC<LyricAudioVisualizerProps> = ({
  isPlaying,
  isYouTube = false,
  audioElement = null,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const smoothedRef = useRef<Float32Array>(new Float32Array(96));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 嘗試為本機 MP3 建立即時 Web Audio API 頻譜分析器
    let analyserBundle: {
      ctx: AudioContext;
      analyser: AnalyserNode;
      data: Uint8Array<ArrayBuffer>;
    } | null = null;

    if (!isYouTube && audioElement && isPlaying) {
      try {
        const existing = audioAnalyserMap.get(audioElement);
        if (existing) {
          analyserBundle = existing;
          if (existing.ctx.state === 'suspended') {
            existing.ctx.resume().catch(() => {});
          }
        } else {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const audioCtx = new AudioCtx();
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.8;
            const source = audioCtx.createMediaElementSource(audioElement);
            source.connect(analyser);
            analyser.connect(audioCtx.destination);
            const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
            analyserBundle = { ctx: audioCtx, analyser, data };
            audioAnalyserMap.set(audioElement, analyserBundle);
          }
        }
      } catch {
        // 跨域或已被綁定時自動退回柔順音樂節奏模擬波形
        analyserBundle = null;
      }
    }

    let cssW = canvas.clientWidth || 320;
    let cssH = canvas.clientHeight || 128;

    const syncCanvasSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      cssW = parent.clientWidth || 320;
      cssH = parent.clientHeight || 128;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    if (canvas.parentElement) {
      ro.observe(canvas.parentElement);
    }

    const BAR_COUNT = 96;
    const smoothed = smoothedRef.current;
    let rafId = 0;
    let frameTime = performance.now() / 1000;

    const draw = (nowMs: number) => {
      frameTime = nowMs / 1000;
      ctx.clearRect(0, 0, cssW, cssH);

      // 直接貼齊歌詞框本身邊緣（rounded-2xl = 16px），不另畫外圈線，讓音波彷彿直接從歌詞框內壁往內長出
      const padX = 0;
      const padY = 0;
      const innerW = Math.max(40, cssW);
      const innerH = Math.max(30, cssH);
      const cornerR = Math.min(16, innerH / 2);

      // 取得目標頻譜振幅（0..1）
      let hasRealFft = false;
      if (isPlaying && analyserBundle) {
        analyserBundle.analyser.getByteFrequencyData(analyserBundle.data);
        let energySum = 0;
        for (let k = 0; k < 24; k++) energySum += analyserBundle.data[k];
        if (energySum > 40) {
          hasRealFft = true;
        }
      }

      let maxActiveVal = 0;
      const colorShift = frameTime * 0.08;

      for (let i = 0; i < BAR_COUNT; i++) {
        let target = 0.05;

        if (isPlaying) {
          if (hasRealFft && analyserBundle) {
            // 對稱映射真實 FFT 頻率，讓環繞波形呈現自然飽滿的波峰
            const half = BAR_COUNT / 2;
            const mirrored = i < half ? i : BAR_COUNT - 1 - i;
            const binIdx = Math.min(
              analyserBundle.data.length - 1,
              Math.floor((mirrored / half) * 44) + 1
            );
            const raw = analyserBundle.data[binIdx] / 255;
            target = 0.1 + Math.pow(raw, 1.15) * 0.9;
          } else {
            // YouTube 或無直接音軌時：以多組音樂諧波與節拍脈衝呈現自然律動波峰
            const angle = (i / BAR_COUNT) * Math.PI * 2;
            const beatPulse = Math.pow(0.5 + 0.5 * Math.sin(frameTime * 4.2), 2.2);
            const wave1 = Math.sin(angle * 3 - frameTime * 2.4) * 0.5 + 0.5;
            const wave2 = Math.sin(angle * 5 + frameTime * 3.7) * 0.5 + 0.5;
            const wave3 = Math.sin(angle * 9 - frameTime * 5.1) * 0.5 + 0.5;
            const peakMask = Math.pow(Math.max(0, Math.sin(angle * 2 + frameTime * 0.9)), 1.6);
            target =
              0.12 +
              (wave1 * 0.34 + wave2 * 0.28 + wave3 * 0.18) * (0.55 + beatPulse * 0.45) +
              peakMask * 0.24 * beatPulse;
          }
        }

        // 平滑彈簧阻尼（上升快、回落柔順）
        const lerp = target > smoothed[i] ? 0.28 : 0.12;
        smoothed[i] += (target - smoothed[i]) * lerp;
        if (smoothed[i] > maxActiveVal) maxActiveVal = smoothed[i];
      }

      // 直接從歌詞框四邊內壁「往內」放射繪製細緻音波光柱（與歌詞框完美結合、無額外外框線）
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.2;

      const maxBarLen = 17;
      for (let i = 0; i < BAR_COUNT; i++) {
        const u = i / BAR_COUNT;
        const val = smoothed[i];
        const barLen = 1.5 + val * maxBarLen;
        const pt = sampleRoundedRectPoint(u, padX, padY, innerW, innerH, cornerR);

        const startX = pt.x;
        const startY = pt.y;
        const endX = pt.x - pt.nx * barLen;
        const endY = pt.y - pt.ny * barLen;

        ctx.strokeStyle = sampleSpectrumColor(u + colorShift, isPlaying ? 0.85 : 0.24);
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      }
      ctx.restore();

      // 播放中持續 60fps 律動；暫停且波形平息後自動停止動畫節省電力
      if (isPlaying || maxActiveVal > 0.08) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [isPlaying, isYouTube, audioElement]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-0"
    />
  );
};
