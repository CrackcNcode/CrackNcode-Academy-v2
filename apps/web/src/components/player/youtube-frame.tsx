"use client";

/**
 * YouTube lectures wrapped in CrackNCode's dark branded theater controls and dynamic
 * watermark overlay. Embeds youtube-nocookie.com with native YouTube controls muted
 * and follows state via postMessage so custom seek, speed, volume, fullscreen (with
 * watermark intact), and progress heartbeats work uniformly.
 *
 * Security note: YouTube Unlisted embeds do not provide DRM or network-level URL hiding;
 * CrackNCode documents this limitation and restricts YouTube on paid courses via policy.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Lock, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, ShieldAlert, Volume1, Volume2, VolumeX } from "lucide-react";
import type { PlaybackWatermarkPolicy } from "@open-lms/types";
import { cn } from "@open-lms/ui";
import { BEAT_INTERVAL_MS, createBeatAccumulator } from "@/lib/classroom/beat-accumulator";
import { clock } from "@/lib/duration";
import { DynamicWatermark } from "./dynamic-watermark";
import { SPEEDS, type BeatReason, type PlayerBeat, type PlayerLessonNav, type VideoPlayerHandle } from "./video-player";

const YT_ORIGINS = new Set(["https://www.youtube-nocookie.com", "https://www.youtube.com"]);

const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

export function youtubeSrc(embedUrl: string, startAt: number, origin: string): string {
  try {
    const u = new URL(embedUrl);
    u.searchParams.set("enablejsapi", "1");
    u.searchParams.set("origin", origin);
    u.searchParams.set("rel", "0");
    u.searchParams.set("controls", "0");
    u.searchParams.set("modestbranding", "1");
    u.searchParams.set("iv_load_policy", "3");
    u.searchParams.set("disablekb", "1");
    u.searchParams.set("playsinline", "1");
    if (startAt > 0) u.searchParams.set("start", String(Math.floor(startAt)));
    return u.toString();
  } catch {
    return embedUrl;
  }
}

export const YouTubeFrame = forwardRef<
  VideoPlayerHandle,
  {
    embedUrl: string;
    startAt: number;
    onBeat?: (beat: PlayerBeat, meta: { reason: BeatReason }) => void;
    onEnded?: () => void;
    watermark?: string | null;
    watermarkPolicy?: PlaybackWatermarkPolicy | null;
    lessonNav?: PlayerLessonNav;
    onSecurityEvent?: (evt: { eventType: string; severity?: "INFO" | "WARNING" | "HIGH"; details?: Record<string, unknown> }) => void;
    securityWarning?: string | null;
    title?: string;
    className?: string;
    children?: ReactNode;
  }
>(function YouTubeFrame({ embedUrl, startAt, onBeat, onEnded, watermark, watermarkPolicy, lessonNav, onSecurityEvent, securityWarning, title, className, children }, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const acc = useRef(createBeatAccumulator());
  const state = useRef<number>(-1);
  const time = useRef(startAt);
  const duration = useRef(0);
  const rate = useRef(1);
  const lastBeatPos = useRef(-1);
  const hasPlayed = useRef(false);
  const onBeatRef = useRef(onBeat);
  const onEndedRef = useRef(onEnded);
  onBeatRef.current = onBeat;
  onEndedRef.current = onEnded;

  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [uiTime, setUiTime] = useState(startAt);
  const [uiDuration, setUiDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [uiRate, setUiRate] = useState(1);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [chrome, setChrome] = useState(true);

  const src = useMemo(() => youtubeSrc(embedUrl, startAt, typeof window === "undefined" ? "" : window.location.origin), [embedUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const post = useCallback(
    (msg: object) => {
      const target = frame.current?.contentWindow;
      if (!target) return;
      try {
        target.postMessage(JSON.stringify(msg), new URL(embedUrl).origin);
      } catch {
        /* frame gone */
      }
    },
    [embedUrl],
  );

  const emit = useCallback((reason: BeatReason) => {
    if (!hasPlayed.current) return;
    const playedSeconds = acc.current.take();
    const position = time.current;
    if (playedSeconds === 0 && Math.abs(position - lastBeatPos.current) < 1) return;
    lastBeatPos.current = position;
    onBeatRef.current?.({ positionSeconds: Math.round(position), playedSeconds, durationSeconds: Math.round(duration.current) }, { reason });
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!YT_ORIGINS.has(e.origin) || e.source !== frame.current?.contentWindow) return;
      let data: { event?: string; info?: unknown };
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      const info = data.info as { currentTime?: number; playerState?: number; duration?: number; playbackRate?: number } | number | undefined;
      let nextState: number | undefined;
      if (data.event === "onStateChange" && typeof info === "number") nextState = info;
      if (info && typeof info === "object") {
        if (typeof info.duration === "number" && info.duration > 0) {
          duration.current = info.duration;
          setUiDuration(info.duration);
        }
        if (typeof info.playbackRate === "number") {
          rate.current = info.playbackRate;
          setUiRate(info.playbackRate);
        }
        if (typeof info.playerState === "number") nextState = info.playerState;
        if (typeof info.currentTime === "number") {
          time.current = info.currentTime;
          setUiTime(info.currentTime);
          if (state.current === PLAYING) acc.current.feed(info.currentTime, performance.now(), rate.current);
        }
      }
      if (nextState !== undefined && nextState !== state.current) {
        const prev = state.current;
        state.current = nextState;
        setPlaying(nextState === PLAYING);
        if (nextState === PLAYING) {
          hasPlayed.current = true;
          setStarted(true);
          acc.current.discontinuity();
        }
        if (prev === PLAYING && nextState === PAUSED) {
          acc.current.pause();
          emit("pause");
        }
        if (nextState === ENDED) {
          acc.current.pause();
          emit("ended");
          onEndedRef.current?.();
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [emit]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (state.current === PLAYING) emit("interval");
    }, BEAT_INTERVAL_MS);
    const onVis = () => {
      if (document.visibilityState === "hidden") emit("hidden");
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      emit("unmount");
    };
  }, [emit]);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const hideTimer = useRef<number | undefined>(undefined);
  const poke = useCallback(() => {
    setChrome(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setChrome(false), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);
  const showChrome = chrome || !playing || speedOpen;

  const togglePlay = useCallback(() => {
    if (state.current === PLAYING) post({ event: "command", func: "pauseVideo", args: [] });
    else post({ event: "command", func: "playVideo", args: [] });
    poke();
  }, [post, poke]);

  const seekTo = useCallback(
    (s: number) => {
      const clamped = Math.max(0, uiDuration > 0 ? Math.min(uiDuration, s) : s);
      acc.current.discontinuity();
      time.current = clamped;
      setUiTime(clamped);
      post({ event: "command", func: "seekTo", args: [clamped, true] });
      poke();
    },
    [post, uiDuration, poke],
  );

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void el.requestFullscreen?.().catch(() => undefined);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      seek: (s) => {
        acc.current.discontinuity();
        time.current = s;
        setUiTime(s);
        post({ event: "command", func: "seekTo", args: [s, true] });
        post({ event: "command", func: "playVideo", args: [] });
      },
      currentTime: () => time.current,
      play: () => post({ event: "command", func: "playVideo", args: [] }),
      pause: () => post({ event: "command", func: "pauseVideo", args: [] }),
    }),
    [post],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.shiftKey && e.key.toLowerCase() === "p" && lessonNav?.hasPrev) {
      e.preventDefault();
      lessonNav.onPrev?.();
      return;
    }
    if (e.shiftKey && e.key.toLowerCase() === "n" && lessonNav?.hasNext) {
      e.preventDefault();
      lessonNav.onNext?.();
      return;
    }
    switch (e.key) {
      case " ":
      case "k":
        e.preventDefault();
        togglePlay();
        break;
      case "j":
        seekTo(time.current - 10);
        break;
      case "l":
        seekTo(time.current + 10);
        break;
      case "ArrowLeft":
        e.preventDefault();
        seekTo(time.current - 5);
        break;
      case "ArrowRight":
        e.preventDefault();
        seekTo(time.current + 5);
        break;
      case "m":
        setMuted((m) => {
          const next = !m;
          post({ event: "command", func: next ? "mute" : "unMute", args: [] });
          return next;
        });
        break;
      case "f":
        toggleFullscreen();
        break;
    }
  };

  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;
  const pct = uiDuration > 0 ? Math.min(100, (uiTime / uiDuration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="region"
      aria-label={title ? `Video player: ${title}` : "Video player"}
      onKeyDown={onKeyDown}
      onPointerMove={poke}
      onPointerLeave={() => playing && setChrome(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        "group/player relative aspect-video w-full overflow-hidden bg-black text-white outline-none select-none focus-visible:ring-2 focus-visible:ring-ring",
        fullscreen ? "rounded-none" : "rounded-card shadow-card",
        className,
      )}
      data-testid="video-player"
    >
      <iframe
        ref={frame}
        src={src}
        title={title ?? "Video"}
        className="pointer-events-none absolute inset-0 size-full scale-[1.01]"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => post({ event: "listening", id: "lms", channel: "widget" })}
      />

      {/* Transparent interaction guard preventing YouTube brand / link clicks */}
      <div className="absolute inset-0 z-10 cursor-pointer" onClick={togglePlay} onDoubleClick={toggleFullscreen} />

      <DynamicWatermark
        policy={watermarkPolicy}
        fallbackText={watermark}
        onTamperDetected={() => onSecurityEvent?.({ eventType: "WATERMARK_TAMPER_ATTEMPT", severity: "WARNING" })}
      />

      {/* Top CrackNCode Brand Bar (solid top mask hides YouTube channel/title bar during transitions) */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-black via-black/95 to-transparent px-3 pb-10 pt-3 transition-opacity duration-200 sm:px-4",
          showChrome ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded bg-brand/90 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">
            CrackNCode
          </span>
          {title ? <span className="truncate text-[13px] font-medium text-white/95">{title}</span> : null}
          <span className="hidden items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/80 sm:inline-flex">
            <Lock className="size-3" /> Unlisted Stream
          </span>
        </div>
        {lessonNav ? (
          <div className="flex shrink-0 items-center gap-1.5">
            {lessonNav.progressPercent !== undefined ? (
              <span className="hidden rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-white/85 md:inline">
                Course {lessonNav.progressPercent}%
              </span>
            ) : null}
            <button
              type="button"
              disabled={!lessonNav.hasPrev}
              onClick={lessonNav.onPrev}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[12px] font-medium text-white/90 hover:bg-white/15 disabled:opacity-40"
              aria-label="Previous lesson"
            >
              <ChevronLeft className="size-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={!lessonNav.hasNext}
              onClick={lessonNav.onNext}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[12px] font-medium text-white/90 hover:bg-white/15 disabled:opacity-40"
              aria-label="Next lesson"
            >
              Next <ChevronRight className="size-3.5" />
            </button>
          </div>
        ) : null}
      </div>

      {securityWarning ? (
        <div className="absolute left-3 top-12 z-40 flex items-center gap-2 rounded-md border border-warning/40 bg-black/85 px-3 py-1.5 text-[12px] text-warning backdrop-blur">
          <ShieldAlert className="size-3.5 shrink-0" />
          <span>{securityWarning}</span>
        </div>
      ) : null}

      {!started || !playing ? (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={started ? "Resume" : "Play"}
          className={cn(
            "absolute inset-0 z-[15] flex flex-col items-center justify-center gap-3 transition-colors",
            !started ? "bg-[#090E16]/95" : "bg-[#090E16]/80 backdrop-blur-[2px]",
          )}
          data-testid="player-big-play"
        >
          <span className="flex size-16 items-center justify-center rounded-full bg-[#ED002B] text-white shadow-lg transition-transform duration-200 hover:scale-105">
            <Play className="ml-1 size-7 fill-current" />
          </span>
          {title ? (
            <span className="max-w-md truncate px-4 text-sm font-medium text-white/90">{title}</span>
          ) : null}
        </button>
      ) : null}

      {children}

      {/* Custom Udemy-Style Bottom Controls */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-2 pt-8 transition-opacity duration-200",
          showChrome ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <div
          role="slider"
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.round(uiDuration)}
          aria-valuenow={Math.round(uiTime)}
          className="group/seek relative flex h-4 cursor-pointer items-center"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            seekTo(ratio * uiDuration);
          }}
        >
          <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-[height] group-hover/seek:h-1.5">
            <div className="absolute inset-y-0 left-0 bg-brand" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="mt-1 flex items-center gap-1">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "Pause (k)" : "Play (k)"}
            className="inline-flex size-9 items-center justify-center rounded-full text-white/90 hover:bg-white/15"
            data-testid="player-play"
          >
            {playing ? <Pause className="size-[18px] fill-current" /> : <Play className="size-[18px] fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => seekTo(time.current - 10)}
            aria-label="Back 10 seconds (j)"
            className="inline-flex size-9 items-center justify-center rounded-full text-white/90 hover:bg-white/15"
          >
            <RotateCcw className="size-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => seekTo(time.current + 10)}
            aria-label="Forward 10 seconds (l)"
            className="inline-flex size-9 items-center justify-center rounded-full text-white/90 hover:bg-white/15"
          >
            <RotateCw className="size-[18px]" />
          </button>
          <div className="flex items-center">
            <button
              type="button"
              onClick={() =>
                setMuted((m) => {
                  const next = !m;
                  post({ event: "command", func: next ? "mute" : "unMute", args: [] });
                  return next;
                })
              }
              aria-label={muted ? "Unmute (m)" : "Mute (m)"}
              className="inline-flex size-9 items-center justify-center rounded-full text-white/90 hover:bg-white/15"
            >
              <VolumeIcon className="size-[18px]" />
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={muted ? 0 : volume}
              aria-label="Volume"
              onChange={(e) => {
                const nextVol = Number(e.target.value);
                setVolume(nextVol);
                setMuted(nextVol === 0);
                post({ event: "command", func: "setVolume", args: [nextVol] });
                post({ event: "command", func: nextVol === 0 ? "mute" : "unMute", args: [] });
              }}
              className="hidden h-1 w-20 cursor-pointer accent-white sm:block"
            />
          </div>
          <span className="ml-2 text-[12.5px] tabular-nums text-white/90">
            {clock(uiTime)} / {clock(uiDuration)}
          </span>
          <div className="flex-1" />
          <div className="relative">
            <button
              type="button"
              onClick={() => setSpeedOpen((o) => !o)}
              className="rounded px-2 py-1 text-[12px] font-semibold text-white/90 hover:bg-white/15"
              data-testid="player-settings"
            >
              {uiRate === 1 ? "1x" : `${uiRate}x`}
            </button>
            {speedOpen ? (
              <div className="absolute bottom-10 right-0 z-30 w-36 rounded-lg bg-black/90 py-1.5 text-[12.5px] shadow-lg backdrop-blur">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      rate.current = s;
                      setUiRate(s);
                      setSpeedOpen(false);
                      post({ event: "command", func: "setPlaybackRate", args: [s] });
                    }}
                    className={cn("flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10", uiRate === s && "font-semibold text-brand")}
                  >
                    <span>{s === 1 ? "Normal" : `${s}x`}</span>
                    {uiRate === s ? <span>✓</span> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Exit full screen (f)" : "Full screen (f)"}
            className="inline-flex size-9 items-center justify-center rounded-full text-white/90 hover:bg-white/15"
          >
            {fullscreen ? <Minimize className="size-[18px]" /> : <Maximize className="size-[18px]" />}
          </button>
        </div>
      </div>
    </div>
  );
});
