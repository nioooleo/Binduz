import {
  ArrowUpRight,
  Headphones,
  ListMusic,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Video,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { Article, HomepageSection } from '../types/newspaper';
import {
  claimAudioFocus,
  fetchServerTtsAudioUrl,
  getAvailableEnglishVoices,
  onOtherAudioClaimed,
  playMediaElementSafely,
  setMediaSessionMetadata,
  SpeechController,
  startChunkedSpeech,
  unlockMobileAudio,
} from '../utils/audioPlayer';

interface SectionProps {
  section: HomepageSection;
  editBar: React.ReactNode;
}

const FALLBACK_MEDIA_IMG = '/src/assets/images/tech_science_screen_1795430986363.jpg';

/**
 * Video News: 65% Main Auto-Playing Video Broadcast Stage + Dual 15% Supporting Video Sections
 */
export function VideoNewsSection({ section, editBar }: SectionProps) {
  const { publishedArticles, openArticle, siteSettings } = useNewspaper();
  const primaryColor = siteSettings.primaryColor || '#E1262D';

  const videoPool = useMemo(() => {
    const withVideo = publishedArticles.filter((a) => Boolean(a.videoUrl));
    const broadcastFallback = publishedArticles.filter((a) => !a.videoUrl);
    return [...withVideo, ...broadcastFallback].slice(0, Math.max(3, section.itemCount || 6));
  }, [publishedArticles, section.itemCount]);

  const [mainIdx, setMainIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [progressPct, setProgressPct] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoSpeechRef = useRef<SpeechController | null>(null);

  const mainVideo = videoPool[mainIdx % Math.max(1, videoPool.length)];
  const supportOne = videoPool[(mainIdx + 1) % Math.max(1, videoPool.length)];
  const supportTwo = videoPool[(mainIdx + 2) % Math.max(1, videoPool.length)];

  useEffect(() => {
    return onOtherAudioClaimed('video-news', () => {
      videoSpeechRef.current?.stop();
      videoSpeechRef.current = null;
      setIsMuted(true);
    });
  }, []);

  // Smooth auto-play timeline progression (tracks real <video> or broadcast motion advance)
  useEffect(() => {
    if (!isPlaying || !mainVideo) return;
    if (mainVideo.videoUrl && videoRef.current) {
      void videoRef.current.play().catch(() => {});
    }
    const interval = setInterval(() => {
      setProgressPct((prev) => (prev >= 100 ? 100 : prev + 1.25));
    }, 200);
    return () => clearInterval(interval);
  }, [isPlaying, mainVideo]);

  useEffect(() => {
    if (progressPct < 100) return;
    setProgressPct(0);
    if (videoPool.length > 1) {
      setMainIdx((i) => (i + 1) % videoPool.length);
    }
  }, [progressPct, videoPool.length]);

  useEffect(() => {
    setProgressPct(0);
  }, [mainIdx]);

  // Anchor voiceover ONLY when explicitly unmuted on Video News (never cancels other players while muted)
  useEffect(() => {
    if (videoSpeechRef.current) {
      videoSpeechRef.current.stop();
      videoSpeechRef.current = null;
    }

    if (!isMuted && isPlaying && mainVideo && !mainVideo.videoUrl) {
      videoSpeechRef.current = startChunkedSpeech({
        playerId: 'video-news',
        text: `${mainVideo.title}. ${mainVideo.excerpt}`,
        rate: 1.02,
      });
    }

    return () => {
      if (videoSpeechRef.current) {
        videoSpeechRef.current.stop();
        videoSpeechRef.current = null;
      }
    };
  }, [isMuted, isPlaying, mainVideo]);

  const togglePlayPause = () => {
    const next = !isPlaying;
    setIsPlaying(next);
    if (videoRef.current) {
      if (next) void videoRef.current.play().catch(() => {});
      else videoRef.current.pause();
    }
  };

  if (videoPool.length === 0) return null;

  const renderSupportingSlot = (art: Article | undefined, slotIdx: number, label: string) => {
    if (!art) return <div className="hidden lg:block" />;
    return (
      <button
        key={`vid-slot-${slotIdx}-${art.id}`}
        type="button"
        onClick={() => {
          const targetIdx = videoPool.findIndex((x) => x.id === art.id);
          if (targetIdx >= 0) setMainIdx(targetIdx);
          setIsPlaying(true);
        }}
        className="group relative rounded-lg overflow-hidden bg-neutral-900 border border-white/10 hover:border-[#E1262D]/80 transition-all duration-300 text-left flex flex-col justify-end min-h-[210px] sm:min-h-[240px] lg:min-h-[420px] cursor-pointer shadow-lg"
      >
        <img
          src={art.imageUrl || FALLBACK_MEDIA_IMG}
          alt={art.title}
          referrerPolicy="no-referrer"
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.src.endsWith(FALLBACK_MEDIA_IMG)) img.src = FALLBACK_MEDIA_IMG;
          }}
          className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/20" />

        <div className="relative z-10 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest font-bold text-amber-300">
              {label}
            </span>
            <span
              style={{ backgroundColor: primaryColor }}
              className="w-8 h-8 rounded-full text-white flex items-center justify-center shadow group-hover:scale-110 transition-transform"
            >
              <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
            </span>
          </div>

          <div className="text-[10px] font-mono text-sky-300 uppercase truncate">
            {art.category}
          </div>
          <h3 className="font-display text-sm font-bold text-white leading-snug line-clamp-3 group-hover:text-amber-200 transition-colors">
            {art.title}
          </h3>
        </div>
      </button>
    );
  };

  return (
    <div>
      {editBar}
      <section
        id="section-video-news"
        aria-label={section.title}
        className="relative bg-[#070B13] text-white py-12 border-y border-white/10 overflow-hidden"
      >

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <span
                style={{ backgroundColor: primaryColor }}
                className="w-9 h-9 rounded-md flex items-center justify-center shadow"
              >
                <Video className="w-4 h-4 text-white" />
              </span>
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  {section.title}
                </h2>
                {section.subtitle && (
                  <p className="text-xs text-neutral-400 mt-0.5">{section.subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono">
              <button
                type="button"
                onClick={() =>
                  setMainIdx((i) => (i - 1 + videoPool.length) % Math.max(1, videoPool.length))
                }
                aria-label="Previous video dispatch"
                className="p-2 rounded bg-white/5 hover:bg-white/15 border border-white/10 cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10 tabular-nums text-neutral-300">
                {String((mainIdx % videoPool.length) + 1).padStart(2, '0')} / {String(videoPool.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => setMainIdx((i) => (i + 1) % Math.max(1, videoPool.length))}
                aria-label="Next video dispatch"
                className="p-2 rounded bg-white/5 hover:bg-white/15 border border-white/10 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Asymmetric Main Auto-Playing Video Area + Dual Supporting Video Slots */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 items-stretch">
            <div className="md:col-span-2 lg:col-span-1 relative rounded-lg overflow-hidden bg-black border border-white/15 min-h-[340px] sm:min-h-[420px] flex flex-col justify-between shadow-2xl group">
              {mainVideo.videoUrl ? (
                <video
                  ref={videoRef}
                  src={mainVideo.videoUrl}
                  poster={mainVideo.imageUrl || FALLBACK_MEDIA_IMG}
                  autoPlay
                  muted={isMuted}
                  loop
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover opacity-85"
                />
              ) : (
                <motion.img
                  key={mainVideo.id}
                  src={mainVideo.imageUrl || FALLBACK_MEDIA_IMG}
                  alt={mainVideo.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.src.endsWith(FALLBACK_MEDIA_IMG)) img.src = FALLBACK_MEDIA_IMG;
                  }}
                  initial={{ scale: 1.0, opacity: 0.65 }}
                  animate={isPlaying ? { scale: 1.09, opacity: 0.85 } : { scale: 1.03, opacity: 0.78 }}
                  transition={{ duration: 15, ease: 'linear' }}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/35 to-black/30 pointer-events-none" />

              {/* Top Overlay Controls */}
              <div className="relative z-10 p-4 sm:p-5 flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-black/60 backdrop-blur-md border border-white/15 text-[11px] font-mono">
                  <span className="text-[#E1262D] font-bold uppercase">Auto-Play Desk</span>
                  <span className="text-white/40">·</span>
                  <span className="text-neutral-200">{mainVideo.category}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                    className="w-9 h-9 rounded-full bg-black/65 hover:bg-[#E1262D] border border-white/20 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? 'Unmute broadcast' : 'Mute broadcast'}
                    className="w-9 h-9 rounded-full bg-black/65 hover:bg-white/20 border border-white/20 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
                  </button>
                </div>
              </div>

              {/* Bottom Broadcast Headline & Progress Scrub */}
              <div className="relative z-10 p-5 sm:p-6 space-y-3">
                <button
                  type="button"
                  onClick={() => openArticle(mainVideo)}
                  className="text-left group/title cursor-pointer block"
                >
                  <h3 className="font-display text-xl sm:text-3xl font-extrabold leading-tight text-white group-hover/title:text-amber-200 transition-colors">
                    {mainVideo.title}
                  </h3>
                </button>
                <p className="text-xs sm:text-sm text-neutral-300 line-clamp-2 max-w-2xl">
                  {mainVideo.excerpt}
                </p>

                <div className="pt-1 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-mono text-neutral-400">
                    {mainVideo.sourceName || mainVideo.authorName} · {mainVideo.locationName || 'Dhaka Desk'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openArticle(mainVideo)}
                    className="inline-flex items-center gap-1 font-bold text-white hover:text-[#E1262D] transition-colors cursor-pointer"
                  >
                    <span>Open Full Coverage</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="w-full h-1 bg-white/20 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, progressPct)}%`, backgroundColor: primaryColor }}
                    className="h-full transition-all duration-200"
                  />
                </div>
              </div>
            </div>

            {renderSupportingSlot(supportOne, 1, 'Up Next')}
            {renderSupportingSlot(supportTwo, 2, 'Watch Desk')}
          </div>
        </div>
      </section>
    </div>
  );
}

type AudioDeskFilter = 'all' | 'national' | 'markets' | 'global';

/**
 * Audio News: Listen to News, Chunked Voice Synthesis + Real MP3/OGG Playback, Seekable Timeline, Volume, Speed, Voice Selector & Auto-Next
 */
export function AudioNewsSection({ section, editBar }: SectionProps) {
  const { publishedArticles, openArticle, pushToast, siteSettings } = useNewspaper();
  const primaryColor = siteSettings.primaryColor || '#E1262D';

  const [deskFilter, setDeskFilter] = useState<AudioDeskFilter>('all');

  const playlist = useMemo(() => {
    const filtered = publishedArticles.filter((a) => {
      if (deskFilter === 'national') {
        return a.category === 'Bangladesh National' || a.category === 'Politics' || a.category === 'Education';
      }
      if (deskFilter === 'markets') {
        return (
          a.category === 'Share Bazar' ||
          a.category === 'Coin' ||
          a.category === 'Gold' ||
          a.category === 'Economy' ||
          a.category === 'Business'
        );
      }
      if (deskFilter === 'global') {
        return a.category === 'International' || a.category === 'Technology' || a.category === 'Science & Health';
      }
      return true;
    });
    const base = filtered.length > 0 ? filtered : publishedArticles;
    const withAudio = base.filter((a) => Boolean(a.audioUrl));
    const others = base.filter((a) => !a.audioUrl);
    return [...withAudio, ...others].slice(0, Math.max(4, section.itemCount || 6));
  }, [publishedArticles, deskFilter, section.itemCount]);

  const [trackIdx, setTrackIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<0.85 | 1 | 1.25 | 1.5>(1);
  const [volume, setVolume] = useState(0.95);
  const [isMuted, setIsMuted] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [progressFraction, setProgressFraction] = useState(0);
  const [realAudioDuration, setRealAudioDuration] = useState<number | null>(null);
  const [usingCloudAudio, setUsingCloudAudio] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [audioStatusNote, setAudioStatusNote] = useState<string | null>(null);
  const [isSynthesizingFallback, setIsSynthesizingFallback] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechCtrlRef = useRef<SpeechController | null>(null);
  const playbackRateRef = useRef(playbackRate);
  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);
  const autoAdvanceRef = useRef(autoAdvance);
  const voiceUriRef = useRef(selectedVoiceURI);
  const pausedProgressRef = useRef<{ trackId: string; fraction: number } | null>(null);
  const fallbackTriedRef = useRef(false);
  const playRequestIdRef = useRef(0);
  const usingCloudAudioRef = useRef(false);

  playbackRateRef.current = playbackRate;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  autoAdvanceRef.current = autoAdvance;
  voiceUriRef.current = selectedVoiceURI;
  usingCloudAudioRef.current = usingCloudAudio;

  const safeIdx = trackIdx % Math.max(1, playlist.length);
  const currentTrack = playlist[safeIdx];
  const isElementAudioActive = Boolean(currentTrack?.audioUrl) || usingCloudAudio;

  const stopAllAudio = useCallback(() => {
    playRequestIdRef.current += 1;
    if (speechCtrlRef.current) {
      speechCtrlRef.current.stop();
      speechCtrlRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
  }, []);

  // Load browser speech synthesis voices safely
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refreshVoices = () => {
      const list = getAvailableEnglishVoices();
      setVoices(list.slice(0, 12));
    };
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, []);

  // Yield cleanly if another player (Article Modal or unmuted Video) starts speaking
  useEffect(() => {
    return onOtherAudioClaimed('audio-news', () => {
      if (speechCtrlRef.current) {
        speechCtrlRef.current.stop();
        speechCtrlRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
    });
  }, []);

  useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      speechCtrlRef.current?.stop();
      speechCtrlRef.current = null;
      audioEl?.pause();
    };
  }, []);

  const spokenScriptFor = useCallback((item: Article) => {
    const cleanText = (s: string) =>
      s
        .replace(/<[^>]+>/g, ' ')
        .replace(/https?:\/\/\S+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    const bodyLead = item.content
      ? cleanText(item.content.split(/\n\s*\n/).slice(0, 2).join(' ')).slice(0, 650)
      : '';
    return cleanText(`${item.category} Briefing. ${item.title}. ${item.excerpt}. ${bodyLead}`);
  }, []);

  const estimatedDurationSec = useMemo(() => {
    if (isElementAudioActive && realAudioDuration && Number.isFinite(realAudioDuration)) {
      return Math.max(1, Math.round(realAudioDuration));
    }
    if (!currentTrack) return 60;
    const wordCount = spokenScriptFor(currentTrack).split(/\s+/).filter(Boolean).length;
    return Math.max(20, Math.round((wordCount / 2.45) / playbackRate));
  }, [currentTrack, isElementAudioActive, realAudioDuration, spokenScriptFor, playbackRate]);

  const startTrackPlayback = useCallback(
    (targetIdx: number, startFromFraction = 0, overrideRate?: 0.85 | 1 | 1.25 | 1.5, overrideVoice?: string) => {
      const normalizedIdx = targetIdx % Math.max(1, playlist.length);
      const item = playlist[normalizedIdx];
      if (!item) return;

      unlockMobileAudio();
      stopAllAudio();
      const requestId = ++playRequestIdRef.current;
      fallbackTriedRef.current = false;
      setUsingCloudAudio(false);
      usingCloudAudioRef.current = false;
      setAudioStatusNote(null);
      setIsSynthesizingFallback(false);
      setRealAudioDuration(null);
      setTrackIdx(normalizedIdx);
      setProgressFraction(startFromFraction);
      setIsPlaying(true);
      pausedProgressRef.current = null;

      const activeRate = overrideRate ?? playbackRateRef.current;
      const effectiveVol = isMutedRef.current ? 0 : volumeRef.current;

      setMediaSessionMetadata({
        title: item.title,
        artist: item.sourceName || item.authorName || 'Newsroom Audio Desk',
        album: item.category,
        artworkUrl: item.imageUrl,
        onPlay: () => startTrackPlayback(normalizedIdx, 0),
        onPause: () => {
          stopAllAudio();
          setIsPlaying(false);
        },
        onNext: () => startTrackPlayback((normalizedIdx + 1) % playlist.length, 0),
        onPrev: () => startTrackPlayback((normalizedIdx - 1 + playlist.length) % playlist.length, 0),
      });

      const playServerTtsFallback = async (reasonNote?: string) => {
        if (playRequestIdRef.current !== requestId) return;
        if (fallbackTriedRef.current) {
          setIsPlaying(false);
          setIsSynthesizingFallback(false);
          setAudioStatusNote(reasonNote || 'Audio playback requires device media permission.');
          return;
        }
        fallbackTriedRef.current = true;
        setIsSynthesizingFallback(true);
        setAudioStatusNote(reasonNote || 'Connecting studio cloud narrator for this device...');
        const wavUrl = await fetchServerTtsAudioUrl(spokenScriptFor(item));
        if (playRequestIdRef.current !== requestId) return;
        setIsSynthesizingFallback(false);
        if (!wavUrl || !audioRef.current) {
          setIsPlaying(false);
          setAudioStatusNote(
            'Device speech voice is unavailable. Configure Gemini API key in Admin System Vault or attach an MP3/WAV briefing to this post.'
          );
          return;
        }
        claimAudioFocus('audio-news');
        setUsingCloudAudio(true);
        usingCloudAudioRef.current = true;
        const el = audioRef.current;
        el.playbackRate = playbackRateRef.current;
        el.volume = isMutedRef.current ? 0 : volumeRef.current;
        el.muted = isMutedRef.current;
        const ok = await playMediaElementSafely(el, wavUrl);
        if (playRequestIdRef.current !== requestId) {
          el.pause();
          return;
        }
        if (ok) {
          if (startFromFraction > 0 && Number.isFinite(el.duration) && el.duration > 0) {
            el.currentTime = startFromFraction * el.duration;
          }
          setAudioStatusNote('Playing studio cloud audio briefing.');
        } else {
          setUsingCloudAudio(false);
          usingCloudAudioRef.current = false;
          setIsPlaying(false);
          setAudioStatusNote('Tap Listen Now again to permit audio playback on this device.');
        }
      };

      const runSpeechEngine = () => {
        if (playRequestIdRef.current !== requestId) return;
        const ctrl = startChunkedSpeech({
          playerId: 'audio-news',
          text: spokenScriptFor(item),
          rate: activeRate,
          volume: effectiveVol,
          voiceURI: overrideVoice ?? voiceUriRef.current,
          startFraction: startFromFraction,
          onProgress: (frac) => {
            if (playRequestIdRef.current === requestId) {
              setProgressFraction(frac);
            }
          },
          onComplete: () => {
            if (playRequestIdRef.current !== requestId) return;
            setProgressFraction(1);
            if (autoAdvanceRef.current && playlist.length > 1) {
              const nextIdx = (normalizedIdx + 1) % playlist.length;
              startTrackPlayback(nextIdx, 0);
            } else {
              setIsPlaying(false);
              setProgressFraction(0);
            }
          },
          onFallbackAudioNeeded: () => {
            void playServerTtsFallback();
          },
          onError: (reason) => {
            void playServerTtsFallback(reason);
          },
        });

        if (ctrl) {
          speechCtrlRef.current = ctrl;
        }
      };

      if (item.audioUrl && audioRef.current) {
        claimAudioFocus('audio-news');
        const el = audioRef.current;
        el.playbackRate = activeRate;
        el.volume = effectiveVol;
        el.muted = isMutedRef.current;
        void playMediaElementSafely(el, item.audioUrl).then((played) => {
          if (playRequestIdRef.current !== requestId) {
            el.pause();
            return;
          }
          if (!played) {
            setAudioStatusNote('Direct audio stream unavailable; starting studio narration.');
            runSpeechEngine();
          } else if (startFromFraction > 0 && Number.isFinite(el.duration) && el.duration > 0) {
            el.currentTime = startFromFraction * el.duration;
          }
        });
        return;
      }

      runSpeechEngine();
    },
    [playlist, stopAllAudio, spokenScriptFor]
  );

  // Sync volume & mute changes live to active <audio> or speech controller
  useEffect(() => {
    const effectiveVol = isMuted ? 0 : volume;
    if (audioRef.current) {
      audioRef.current.volume = effectiveVol;
      audioRef.current.muted = isMuted;
    }
    if (speechCtrlRef.current) {
      speechCtrlRef.current.setVolume(effectiveVol);
    }
  }, [volume, isMuted]);

  const togglePlay = () => {
    if (!currentTrack) return;
    if (isPlaying) {
      pausedProgressRef.current = {
        trackId: currentTrack.id,
        fraction: progressFraction,
      };
      stopAllAudio();
      setIsPlaying(false);
      return;
    }

    const resumeFrac =
      pausedProgressRef.current && pausedProgressRef.current.trackId === currentTrack.id
        ? pausedProgressRef.current.fraction
        : progressFraction >= 0.98
          ? 0
          : progressFraction;
    startTrackPlayback(safeIdx, resumeFrac);
  };

  const cycleRate = () => {
    const speeds: Array<0.85 | 1 | 1.25 | 1.5> = [0.85, 1, 1.25, 1.5];
    const nextRate = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
    setPlaybackRate(nextRate);
    if (audioRef.current && (currentTrack?.audioUrl || usingCloudAudioRef.current)) {
      audioRef.current.playbackRate = nextRate;
    } else if (isPlaying) {
      startTrackPlayback(safeIdx, progressFraction, nextRate);
    }
  };

  const handleSeekBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!currentTrack) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(0.99, (e.clientX - rect.left) / Math.max(1, rect.width)));
    setProgressFraction(frac);
    pausedProgressRef.current = { trackId: currentTrack.id, fraction: frac };

    if (
      (currentTrack.audioUrl || usingCloudAudioRef.current) &&
      audioRef.current &&
      Number.isFinite(audioRef.current.duration) &&
      audioRef.current.duration > 0
    ) {
      audioRef.current.currentTime = frac * audioRef.current.duration;
      if (!isPlaying) {
        if (usingCloudAudioRef.current) {
          claimAudioFocus('audio-news');
          setIsPlaying(true);
          void audioRef.current.play().catch(() => startTrackPlayback(safeIdx, frac));
        } else {
          startTrackPlayback(safeIdx, frac);
        }
      }
      return;
    }

    if (isPlaying) {
      startTrackPlayback(safeIdx, frac);
    }
  };

  const formatTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  };

  if (playlist.length === 0 || !currentTrack) return null;

  const elapsedSec = Math.round(progressFraction * estimatedDurationSec);

  return (
    <div>
      {editBar}
      <section id="section-audio-news" aria-label={section.title} className="max-w-7xl mx-auto px-4 sm:px-6">
        <audio
          ref={audioRef}
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) setRealAudioDuration(dur);
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setProgressFraction(el.currentTime / el.duration);
            }
          }}
          onEnded={() => {
            if (autoAdvance && playlist.length > 1) {
              startTrackPlayback((safeIdx + 1) % playlist.length, 0);
            } else {
              setIsPlaying(false);
              setProgressFraction(0);
            }
          }}
          onError={() => {
            if (!isPlaying || !currentTrack) return;
            if (fallbackTriedRef.current) {
              setIsPlaying(false);
              setAudioStatusNote('Unable to play audio clip on this device.');
              return;
            }
            setAudioStatusNote('Stream unreachable; switching to studio voice narration.');
            const ctrl = startChunkedSpeech({
              playerId: 'audio-news',
              text: spokenScriptFor(currentTrack),
              rate: playbackRateRef.current,
              volume: isMutedRef.current ? 0 : volumeRef.current,
              voiceURI: voiceUriRef.current,
              onProgress: (frac) => setProgressFraction(frac),
              onComplete: () => {
                setProgressFraction(1);
                if (autoAdvanceRef.current && playlist.length > 1) {
                  startTrackPlayback((safeIdx + 1) % playlist.length, 0);
                } else {
                  setIsPlaying(false);
                  setProgressFraction(0);
                }
              },
              onFallbackAudioNeeded: async () => {
                fallbackTriedRef.current = true;
                setIsSynthesizingFallback(true);
                const wavUrl = await fetchServerTtsAudioUrl(spokenScriptFor(currentTrack));
                setIsSynthesizingFallback(false);
                if (wavUrl && audioRef.current) {
                  setUsingCloudAudio(true);
                  usingCloudAudioRef.current = true;
                  const ok = await playMediaElementSafely(audioRef.current, wavUrl);
                  if (ok) {
                    setAudioStatusNote('Playing studio cloud audio briefing.');
                    return;
                  }
                  setUsingCloudAudio(false);
                  usingCloudAudioRef.current = false;
                }
                setIsPlaying(false);
                setAudioStatusNote(
                  'Audio playback unavailable on this device. Configure Gemini API key in Admin System Vault or upload MP3/WAV.'
                );
              },
              onError: (reason) => {
                setIsPlaying(false);
                setAudioStatusNote(reason);
              },
            });
            if (ctrl) {
              speechCtrlRef.current = ctrl;
            }
          }}
          className="hidden"
        />

        <div className="rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-lg grid grid-cols-1 lg:grid-cols-12">
          {/* Left Broadcast Audio Desk (7 Cols) */}
          <div className="lg:col-span-7 relative p-6 sm:p-8 bg-gradient-to-br from-[#0B101B] via-[#11192C] to-[#080C15] text-white flex flex-col justify-between gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-amber-300 font-bold">
                <Headphones className="w-4 h-4 text-[#E1262D]" />
                <span>Listen to News · Studio Audio Briefing</span>
              </div>

              <div className="flex items-center gap-3">
                {voices.length > 0 && !currentTrack.audioUrl && (
                  <select
                    aria-label="Select narrator voice"
                    value={selectedVoiceURI}
                    onChange={(e) => {
                      const nextVoice = e.target.value;
                      setSelectedVoiceURI(nextVoice);
                      if (isPlaying) {
                        startTrackPlayback(safeIdx, progressFraction, undefined, nextVoice);
                      }
                    }}
                    className="max-w-[140px] px-2 py-1 rounded bg-white/10 border border-white/15 text-[11px] text-neutral-200 focus:outline-none cursor-pointer truncate"
                  >
                    <option value="" className="text-neutral-900">Auto Voice</option>
                    {voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI} className="text-neutral-900">
                        {v.name.replace(/Microsoft |Google /g, '').slice(0, 22)}
                      </option>
                    ))}
                  </select>
                )}

                {/* Animated Equalizer Spectrum */}
                <div className="flex items-end gap-1 h-5" aria-hidden="true">
                  {[0.5, 0.9, 0.45, 1, 0.65, 0.85, 0.5].map((h, i) => (
                    <span
                      key={i}
                      style={{
                        height: `${Math.round(h * 18)}px`,
                        animationDelay: `${i * 110}ms`,
                        backgroundColor: isPlaying ? primaryColor : 'rgba(255,255,255,0.25)',
                      }}
                      className={`w-1 rounded-full ${isPlaying ? 'iconpostbd-eq-bar' : ''}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5">
              <img
                src={currentTrack.imageUrl || FALLBACK_MEDIA_IMG}
                alt={currentTrack.title}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.src.endsWith(FALLBACK_MEDIA_IMG)) img.src = FALLBACK_MEDIA_IMG;
                }}
                className="w-20 h-20 sm:w-28 sm:h-28 rounded-lg object-cover border border-white/15 shrink-0 shadow-md"
              />
              <div className="min-w-0 space-y-1.5">
                <div className="text-[11px] font-mono uppercase text-sky-300 font-bold">
                  {currentTrack.category} · {currentTrack.sourceName || currentTrack.authorName}
                </div>
                <button
                  type="button"
                  onClick={() => openArticle(currentTrack)}
                  className="text-left hover:text-amber-200 transition-colors cursor-pointer"
                >
                  <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug line-clamp-2">
                    {currentTrack.title}
                  </h2>
                </button>
                <p className="text-xs text-neutral-300 line-clamp-2">{currentTrack.excerpt}</p>
              </div>
            </div>

            {audioStatusNote && (
              <div
                role="status"
                className="px-3 py-2 rounded bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200"
              >
                {audioStatusNote}
              </div>
            )}

            {/* Playback Progress & Interactive Studio Controls */}
            <div className="space-y-3.5 pt-1">
              <div className="flex items-center gap-3 text-[11px] font-mono text-neutral-400">
                <span className="tabular-nums w-9">{formatTime(elapsedSec)}</span>
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Audio playback progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progressFraction * 100)}
                  onClick={handleSeekBarClick}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      const nextFrac = Math.min(0.95, progressFraction + 0.1);
                      setProgressFraction(nextFrac);
                      if (isPlaying) startTrackPlayback(safeIdx, nextFrac);
                    } else if (e.key === 'ArrowLeft') {
                      const prevFrac = Math.max(0, progressFraction - 0.1);
                      setProgressFraction(prevFrac);
                      if (isPlaying) startTrackPlayback(safeIdx, prevFrac);
                    }
                  }}
                  className="flex-1 h-2.5 bg-white/15 rounded-full overflow-hidden cursor-pointer relative group"
                >
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, progressFraction * 100))}%`,
                      backgroundColor: primaryColor,
                    }}
                    className="h-full transition-all duration-200"
                  />
                </div>
                <span className="tabular-nums w-9 text-right">{formatTime(estimatedDurationSec)}</span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      startTrackPlayback((safeIdx - 1 + playlist.length) % playlist.length, 0)
                    }
                    aria-label="Previous audio story"
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={isSynthesizingFallback}
                    aria-label={isPlaying ? 'Pause audio news' : 'Listen to news story'}
                    style={{ backgroundColor: primaryColor }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-full text-white font-bold text-xs shadow-lg hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap disabled:opacity-70"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                    <span>
                      {isSynthesizingFallback
                        ? 'Preparing Studio Audio...'
                        : isPlaying
                          ? 'Pause Briefing'
                          : progressFraction > 0 && progressFraction < 0.98
                            ? 'Resume Audio'
                            : 'Listen Now'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startTrackPlayback((safeIdx + 1) % playlist.length, 0)}
                    aria-label="Next audio story"
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                {/* Volume, Speed, Auto-Next & Read Text */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-white/10">
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                      className="text-neutral-200 hover:text-white cursor-pointer"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                      ) : volume < 0.5 ? (
                        <Volume1 className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <input
                      type="range"
                      aria-label="Audio volume"
                      min={0}
                      max={100}
                      value={isMuted ? 0 : Math.round(volume * 100)}
                      onChange={(e) => {
                        const val = Number(e.target.value) / 100;
                        setVolume(val);
                        if (val > 0 && isMuted) setIsMuted(false);
                      }}
                      className="w-14 accent-[#E1262D] cursor-pointer"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={cycleRate}
                    className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 font-mono text-xs font-bold cursor-pointer tabular-nums"
                    title="Cycle playback speed"
                  >
                    {playbackRate}x
                  </button>

                  <button
                    type="button"
                    onClick={() => setAutoAdvance((a) => !a)}
                    aria-pressed={autoAdvance}
                    title="Auto-play next bulletin"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold cursor-pointer border ${
                      autoAdvance
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                        : 'bg-white/5 border-white/15 text-neutral-400'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Auto</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openArticle(currentTrack)}
                    className="px-3 py-1.5 rounded border border-white/20 hover:bg-white/10 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Read Full
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Playlist Queue (5 Cols) */}
          <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between bg-neutral-50/80 dark:bg-neutral-900">
            <div className="space-y-3 pb-3 mb-2 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListMusic className="w-4 h-4 text-[#0D47FF]" />
                  <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white">
                    {section.title} Queue
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                  {safeIdx + 1} / {playlist.length} Bulletins
                </span>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-md bg-neutral-200/70 dark:bg-neutral-800/80 text-[11px] font-semibold">
                {(
                  [
                    { id: 'all', label: 'All Desks' },
                    { id: 'national', label: 'National' },
                    { id: 'markets', label: 'Markets' },
                    { id: 'global', label: 'Global' },
                  ] as Array<{ id: AudioDeskFilter; label: string }>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      stopAllAudio();
                      setIsPlaying(false);
                      setProgressFraction(0);
                      pausedProgressRef.current = null;
                      setAudioStatusNote(null);
                      setDeskFilter(f.id);
                      setTrackIdx(0);
                    }}
                    className={`flex-1 py-1.5 px-2 rounded text-center transition-colors cursor-pointer whitespace-nowrap ${
                      deskFilter === f.id
                        ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800 max-h-[300px] overflow-y-auto pr-1">
              {playlist.map((track, idx) => {
                const active = idx === safeIdx;
                return (
                  <button
                    key={`aud-track-${track.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (active) togglePlay();
                      else startTrackPlayback(idx, 0);
                    }}
                    className={`w-full py-2.5 px-2.5 rounded text-left flex items-center gap-3 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E1262D]/10 dark:bg-[#E1262D]/15'
                        : 'hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60'
                    }`}
                  >
                    <span
                      style={active ? { backgroundColor: primaryColor } : undefined}
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[11px] font-mono font-bold ${
                        active
                          ? 'text-white'
                          : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {active && isPlaying ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5 ml-0.5" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400 truncate">
                        <span className="text-[#0D47FF] dark:text-sky-400 font-bold">
                          {track.category}
                        </span>{' '}
                        · {track.readMinutes || 3} min · {track.sourceName || track.authorName}
                      </div>
                      <div className="text-xs font-bold text-neutral-900 dark:text-white line-clamp-1 mt-0.5">
                        {track.title}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
