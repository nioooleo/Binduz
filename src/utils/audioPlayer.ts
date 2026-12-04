export interface SpeechSessionOptions {
  playerId: string;
  text: string;
  rate?: number;
  volume?: number;
  voiceURI?: string;
  startFraction?: number;
  onProgress?: (fraction: number, chunkIndex: number, totalChunks: number) => void;
  onComplete?: () => void;
  onError?: (reason: string) => void;
  onFallbackAudioNeeded?: () => void;
}

export interface SpeechController {
  stop: () => void;
  setVolume: (vol: number) => void;
  getTotalChunks: () => number;
}

const AUDIO_CLAIM_EVENT = 'iconpostbd-audio-claim';

let activeSpeechStop: (() => void) | null = null;
// Retain utterance reference globally so Chromium/Safari never GC active handlers mid-utterance
let retainedUtterance: SpeechSynthesisUtterance | null = null;
let sharedAudioCtx: AudioContext | null = null;
let prewarmedVoices: SpeechSynthesisVoice[] = [];

function refreshVoiceCache() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const v = window.speechSynthesis.getVoices();
    if (v && v.length > 0) {
      prewarmedVoices = v;
    }
  } catch {
    // ignore
  }
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoiceCache();
  try {
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoiceCache);
  } catch {
    // ignore
  }
}

/**
 * Unlocks Web Audio on iOS Safari / Android Chrome when invoked synchronously inside a tap/click handler.
 */
export function unlockMobileAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        void sharedAudioCtx.resume().catch(() => {});
      }
      // Play a silent 1-sample buffer to satisfy strict iOS Safari gesture activation
      const buffer = sharedAudioCtx.createBuffer(1, 1, 22050);
      const source = sharedAudioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(sharedAudioCtx.destination);
      source.start(0);
    }
  } catch {
    // non-fatal if audio context restricted
  }

  try {
    if ('speechSynthesis' in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  } catch {
    // ignore
  }
}

export function claimAudioFocus(playerId: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(AUDIO_CLAIM_EVENT, { detail: { playerId } }));
}

export function onOtherAudioClaimed(
  playerId: string,
  handler: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (e: Event) => {
    const custom = e as CustomEvent<{ playerId?: string }>;
    if (custom.detail?.playerId && custom.detail.playerId !== playerId) {
      handler();
    }
  };
  window.addEventListener(AUDIO_CLAIM_EVENT, listener);
  return () => window.removeEventListener(AUDIO_CLAIM_EVENT, listener);
}

export function cancelGlobalSpeechOnlyIfOwned() {
  if (activeSpeechStop) {
    activeSpeechStop();
    activeSpeechStop = null;
  }
}

export function getAvailableEnglishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    refreshVoiceCache();
    const voices = prewarmedVoices.length > 0 ? prewarmedVoices : window.speechSynthesis.getVoices() || [];
    const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
    return english.length > 0 ? english : voices;
  } catch {
    return [];
  }
}

export function setMediaSessionMetadata(opts: {
  title: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  onPlay?: () => void;
  onPause?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
}) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    const ms = navigator.mediaSession;
    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: opts.title,
        artist: opts.artist || 'iconpostbd Audio News Desk',
        album: opts.album || 'iconpostbd Broadsheet Edition',
        artwork: opts.artworkUrl
          ? [{ src: opts.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
    }
    ms.setActionHandler('play', opts.onPlay || null);
    ms.setActionHandler('pause', opts.onPause || null);
    ms.setActionHandler('nexttrack', opts.onNext || null);
    ms.setActionHandler('previoustrack', opts.onPrev || null);
  } catch {
    // ignore unsupported mediaSession actions
  }
}

/**
 * Fetches server-synthesized studio WAV narration (/api/audio/tts) for browsers/devices
 * where Web Speech API voices are missing or blocked.
 */
export async function fetchServerTtsAudioUrl(text: string): Promise<string | null> {
  try {
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 750);
    if (!clean) return null;
    const resp = await fetch('/api/audio/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { audioBase64?: string; mimeType?: string };
    if (!data.audioBase64) return null;
    const mime = data.mimeType || 'audio/wav';
    return `data:${mime};base64,${data.audioBase64}`;
  } catch {
    return null;
  }
}

/**
 * Plays a real HTMLAudioElement reliably across iOS Safari, Android Chrome, and Desktop browsers.
 */
export async function playMediaElementSafely(
  el: HTMLAudioElement,
  srcUrl: string
): Promise<boolean> {
  try {
    unlockMobileAudio();
    if (el.getAttribute('src') !== srcUrl) {
      el.src = srcUrl;
      el.currentTime = 0;
      el.load();
    }
    el.setAttribute('playsinline', 'true');
    el.setAttribute('webkit-playsinline', 'true');
    await el.play();
    return true;
  } catch {
    return false;
  }
}

export function chunkTextForSpeech(rawText: string, maxChars = 155): string[] {
  const clean = rawText.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const sentences = clean.split(/(?<=[.!?।])\s+/);
  const chunks: string[] = [];
  let buffer = '';

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (sentence.length > maxChars) {
      if (buffer) {
        chunks.push(buffer.trim());
        buffer = '';
      }
      const words = sentence.split(' ');
      let part = '';
      for (const w of words) {
        if ((part + ' ' + w).trim().length > maxChars && part) {
          chunks.push(part.trim());
          part = w;
        } else {
          part = (part + ' ' + w).trim();
        }
      }
      if (part) chunks.push(part.trim());
      continue;
    }

    if ((buffer + ' ' + sentence).trim().length > maxChars && buffer) {
      chunks.push(buffer.trim());
      buffer = sentence;
    } else {
      buffer = (buffer + ' ' + sentence).trim();
    }
  }
  if (buffer) chunks.push(buffer.trim());
  return chunks;
}

export function startChunkedSpeech(opts: SpeechSessionOptions): SpeechController | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (opts.onFallbackAudioNeeded) {
      opts.onFallbackAudioNeeded();
    } else {
      opts.onError?.('Voice synthesis is unavailable in this browser.');
    }
    return null;
  }

  const chunks = chunkTextForSpeech(opts.text);
  if (chunks.length === 0) {
    opts.onError?.('No readable text available for this dispatch.');
    return null;
  }

  // Unlock iOS/Android Web Audio synchronously inside user gesture call stack
  unlockMobileAudio();

  const wasAlreadySpeaking =
    Boolean(activeSpeechStop) ||
    window.speechSynthesis.speaking ||
    window.speechSynthesis.pending;

  if (activeSpeechStop) {
    activeSpeechStop();
    activeSpeechStop = null;
  }
  claimAudioFocus(opts.playerId);

  let cancelled = false;
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  let silentEngineTimer: ReturnType<typeof setTimeout> | null = null;
  let keepAliveInterval: ReturnType<typeof setInterval> | null = null;
  let retriedWithoutCustomVoice = false;
  let speechHasEverStarted = false;
  let currentVolume = typeof opts.volume === 'number' ? Math.max(0, Math.min(1, opts.volume)) : 1;
  const startIdx = opts.startFraction
    ? Math.max(0, Math.min(chunks.length - 1, Math.floor(opts.startFraction * chunks.length)))
    : 0;
  let chunkIdx = startIdx;

  const clearTimers = () => {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
    if (silentEngineTimer) {
      clearTimeout(silentEngineTimer);
      silentEngineTimer = null;
    }
    if (keepAliveInterval) {
      clearInterval(keepAliveInterval);
      keepAliveInterval = null;
    }
  };

  const stop = () => {
    cancelled = true;
    clearTimers();
    retainedUtterance = null;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    if (activeSpeechStop === stop) {
      activeSpeechStop = null;
    }
  };

  activeSpeechStop = stop;

  // Keep Chromium & Safari Mobile speech engine awake during longer readings
  keepAliveInterval = setInterval(() => {
    if (cancelled) return;
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore
    }
  }, 3200);

  const speakNextChunk = (skipCustomVoice = false) => {
    if (cancelled) return;
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
    if (silentEngineTimer) {
      clearTimeout(silentEngineTimer);
      silentEngineTimer = null;
    }
    if (chunkIdx >= chunks.length) {
      clearTimers();
      retainedUtterance = null;
      if (activeSpeechStop === stop) activeSpeechStop = null;
      opts.onProgress?.(1, chunks.length, chunks.length);
      opts.onComplete?.();
      return;
    }

    opts.onProgress?.(chunkIdx / chunks.length, chunkIdx, chunks.length);

    const utter = new SpeechSynthesisUtterance(chunks[chunkIdx]);
    utter.rate = opts.rate ?? 1;
    utter.pitch = 1;
    utter.volume = currentVolume;

    if (!skipCustomVoice) {
      utter.lang = 'en-US';
      const voices = getAvailableEnglishVoices();
      const chosenVoice = opts.voiceURI
        ? voices.find((v) => v.voiceURI === opts.voiceURI)
        : voices.find((v) => v.localService && /^en/i.test(v.lang)) || voices[0];
      if (chosenVoice) {
        utter.voice = chosenVoice;
        if (chosenVoice.lang) utter.lang = chosenVoice.lang;
      }
    }

    retainedUtterance = utter;
    let settled = false;

    const advance = () => {
      if (cancelled || settled) return;
      settled = true;
      speechHasEverStarted = true;
      if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (silentEngineTimer) {
        clearTimeout(silentEngineTimer);
        silentEngineTimer = null;
      }
      chunkIdx += 1;
      speakNextChunk(skipCustomVoice);
    };

    utter.onstart = () => {
      speechHasEverStarted = true;
      if (silentEngineTimer) {
        clearTimeout(silentEngineTimer);
        silentEngineTimer = null;
      }
    };

    utter.onend = advance;

    utter.onerror = (ev) => {
      if (cancelled || settled) return;
      if (ev.error === 'interrupted' || ev.error === 'canceled') return;
      if (!retriedWithoutCustomVoice && !speechHasEverStarted) {
        retriedWithoutCustomVoice = true;
        settled = true;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
        speakNextChunk(true);
        return;
      }
      settled = true;
      clearTimers();
      retainedUtterance = null;
      if (activeSpeechStop === stop) activeSpeechStop = null;
      if (!speechHasEverStarted && opts.onFallbackAudioNeeded) {
        opts.onFallbackAudioNeeded();
        return;
      }
      const friendly =
        ev.error === 'not-allowed'
          ? 'Audio blocked by device silent/autoplay settings. Tap Listen Now again.'
          : ev.error
            ? `Audio playback notice (${ev.error}).`
            : 'Audio playback stopped.';
      opts.onError?.(friendly);
    };

    // Detect silent/missing OS voice engine quickly (1600ms) -> retry default OS voice -> fallback to studio WAV TTS
    if (!speechHasEverStarted) {
      silentEngineTimer = setTimeout(() => {
        if (cancelled || settled || speechHasEverStarted) return;
        const activelyRunning = window.speechSynthesis.speaking;
        if (activelyRunning) return;
        if (!retriedWithoutCustomVoice) {
          retriedWithoutCustomVoice = true;
          settled = true;
          try {
            window.speechSynthesis.cancel();
          } catch {
            // ignore
          }
          speakNextChunk(true);
          return;
        }
        stop();
        if (opts.onFallbackAudioNeeded) {
          opts.onFallbackAudioNeeded();
        } else {
          opts.onError?.('Device voice engine unavailable. Trying fallback audio.');
        }
      }, 1500);
    }

    // Guard against browsers (some Android WebViews / iOS edge cases) where onend fails to fire
    const estimatedMs = Math.max(
      9000,
      Math.round(((chunks[chunkIdx].length / 10) * 1000) / Math.max(0.6, utter.rate)) + 5000
    );
    watchdogTimer = setTimeout(() => {
      if (!cancelled && !settled && !window.speechSynthesis.speaking) {
        advance();
      }
    }, estimatedMs);

    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utter);
    } catch {
      stop();
      if (opts.onFallbackAudioNeeded) {
        opts.onFallbackAudioNeeded();
      } else {
        opts.onError?.('Unable to initialize browser speech engine.');
      }
    }
  };

  if (wasAlreadySpeaking) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    // Minimal 35ms flush only when replacing an active utterance, preserving mobile gesture stack for fresh starts
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      speakNextChunk();
    }, 35);
  } else {
    // Synchronous call inside tap/click gesture is mandatory for iOS Safari & Android Chrome
    speakNextChunk();
  }

  return {
    stop,
    setVolume: (vol: number) => {
      currentVolume = Math.max(0, Math.min(1, vol));
    },
    getTotalChunks: () => chunks.length,
  };
}
