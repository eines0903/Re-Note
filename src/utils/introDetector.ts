/**
 * 自動偵測音檔與 YouTube MV 前段無音樂片段 (Intro Silence / Cinematic Intro Detector)
 */

export interface IntroDetectionResult {
  detected: boolean;
  /** 偵測到的前段非音樂長度（秒） */
  introSeconds: number;
  /** 偵測方式：waveform = 本機音檔真實波形分析；duration-diff = MV 與官方原曲時長比對 */
  method: 'waveform' | 'duration-diff';
  /** 顯示給使用者的友善說明 */
  reason: string;
}

/**
 * 1. 本機 MP3 / 音訊檔：使用 Web Audio API 真實掃描前 45 秒波形 RMS 能量
 * 找出前段靜音或極微弱環境音結束、正式音樂開始的精準秒數
 */
export async function detectLocalAudioIntro(
  audioUrl: string
): Promise<IntroDetectionResult | null> {
  if (!audioUrl || (!audioUrl.startsWith('blob:') && !audioUrl.startsWith('data:'))) {
    return null;
  }

  let audioCtx: AudioContext | null = null;
  try {
    const res = await fetch(audioUrl);
    const arrayBuffer = await res.arrayBuffer();

    const AudioCtxClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return null;

    audioCtx = new AudioCtxClass();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));

    const sampleRate = audioBuffer.sampleRate;
    const channelData = audioBuffer.getChannelData(0);
    // 僅分析前 45 秒以確保極速不卡頓
    const maxSamples = Math.min(channelData.length, Math.floor(sampleRate * 45));
    const windowSize = Math.floor(sampleRate * 0.1); // 每 0.1 秒為一個分析視窗

    // 先計算前 45 秒的整體參考能量，避免把本身很輕柔的鋼琴前奏誤判為無聲
    let peakRms = 0;
    const rmsValues: number[] = [];
    for (let i = 0; i + windowSize <= maxSamples; i += windowSize) {
      let sumSq = 0;
      for (let j = 0; j < windowSize; j++) {
        const s = channelData[i + j];
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / windowSize);
      rmsValues.push(rms);
      if (rms > peakRms) peakRms = rms;
    }

    if (peakRms < 0.005) return null;

    // 門檻值：低於最高能量的 4% 且低於絕對值 0.015 視為無音樂／純空白前段
    const threshold = Math.min(0.015, peakRms * 0.04);
    let musicStartWindow = 0;
    let consecutiveActive = 0;

    for (let w = 0; w < rmsValues.length; w++) {
      if (rmsValues[w] >= threshold) {
        consecutiveActive++;
        // 連續 0.4 秒 (4 個視窗) 有穩定音樂訊號，才判定音樂正式開始
        if (consecutiveActive >= 4) {
          musicStartWindow = Math.max(0, w - 3);
          break;
        }
      } else {
        consecutiveActive = 0;
      }
    }

    const introSeconds = Math.round(musicStartWindow * 0.1 * 10) / 10;
    if (introSeconds >= 1.5) {
      return {
        detected: true,
        introSeconds,
        method: 'waveform',
        reason: `波形偵測到前段約 ${introSeconds.toFixed(1)} 秒無音樂空白`,
      };
    }

    return {
      detected: false,
      introSeconds: 0,
      method: 'waveform',
      reason: '前段無明顯空白',
    };
  } catch (err) {
    console.warn('本機音檔前奏波形分析略過:', err);
    return null;
  } finally {
    if (audioCtx) {
      audioCtx.close().catch(() => {});
    }
  }
}

/**
 * 2. YouTube MV 智慧比對偵測：
 * 比對 YouTube MV 實際長度與官方錄音室原曲 (LRCLIB) 長度差異
 * 若 MV 比官方原曲多出 3~90 秒，自動偵測並估算前段劇情／無音樂片段長度
 */
export function estimateYouTubeMvIntro(
  mvDuration: number,
  officialTrackDuration?: number
): IntroDetectionResult | null {
  if (!mvDuration || !officialTrackDuration || mvDuration <= 0 || officialTrackDuration <= 0) {
    return null;
  }

  const diff = Math.round((mvDuration - officialTrackDuration) * 10) / 10;
  if (diff >= 3 && diff <= 90) {
    return {
      detected: true,
      introSeconds: diff,
      method: 'duration-diff',
      reason: `偵測到 MV 比官方原曲多出 ${diff.toFixed(1)} 秒（可能含前段劇情／無音樂片段）`,
    };
  }

  return {
    detected: false,
    introSeconds: 0,
    method: 'duration-diff',
    reason: 'MV 與官方原曲長度一致',
  };
}
