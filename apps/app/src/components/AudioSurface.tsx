import { useEffect, useRef } from "react";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

type AudioSurfaceProps = {
  uri: string;
  startMs: number;
  endMs: number;
  active: boolean;
  paused?: boolean;
  muted?: boolean;
  onProgress?: (fraction: number) => void;
  onEnd?: () => void;
};

export function AudioSurface({
  uri,
  startMs,
  endMs,
  active,
  paused = false,
  muted = true,
  onProgress,
  onEnd,
}: AudioSurfaceProps) {
  const player = useAudioPlayer(uri, { updateInterval: 0.2 });
  const status = useAudioPlayerStatus(player);
  const ended = useRef(false);
  const progressRef = useRef(onProgress);
  const endRef = useRef(onEnd);
  progressRef.current = onProgress;
  endRef.current = onEnd;

  useEffect(() => {
    player.muted = muted;
  }, [muted, player]);

  useEffect(() => {
    ended.current = false;
    if (active) {
      void player.seekTo(startMs / 1000);
    }
  }, [active, player, startMs]);

  useEffect(() => {
    if (active && !paused && !ended.current) {
      player.play();
    } else {
      player.pause();
    }
    return () => {
      player.pause();
    };
  }, [active, paused, player]);

  useEffect(() => {
    if (!active || !status.isLoaded) return;
    if (status.didJustFinish) {
      if (!ended.current) {
        ended.current = true;
        progressRef.current?.(1);
        endRef.current?.();
      }
      return;
    }
    const ms = status.currentTime * 1000;
    const span = Math.max(1, endMs - startMs);
    const fraction = Math.min(1, Math.max(0, (ms - startMs) / span));
    progressRef.current?.(fraction);
    if (!ended.current && ms >= endMs - 20) {
      ended.current = true;
      player.pause();
      endRef.current?.();
    }
  }, [active, status.currentTime, status.didJustFinish, status.isLoaded, endMs, player, startMs]);

  return null;
}
