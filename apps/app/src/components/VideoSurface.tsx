import { useEffect, useRef, useState } from "react";
import { useVideoPlayer, VideoView } from "expo-video";
import type { StyleProp, ViewStyle } from "react-native";

type VideoSurfaceProps = {
  uri: string;
  startMs: number;
  endMs: number;
  active: boolean;
  paused?: boolean;
  muted?: boolean;
  contentFit?: "contain" | "cover";
  onProgress?: (fraction: number) => void;
  onEnd?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function VideoSurface({
  uri,
  startMs,
  endMs,
  active,
  paused = false,
  muted = true,
  contentFit = "cover",
  onProgress,
  onEnd,
  style,
}: VideoSurfaceProps) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = muted;
    instance.timeUpdateEventInterval = 0.2;
    instance.currentTime = startMs / 1000;
  });
  const [currentTime, setCurrentTime] = useState(startMs / 1000);
  const ended = useRef(false);
  const activeRef = useRef(active);
  const progressRef = useRef(onProgress);
  const endRef = useRef(onEnd);
  activeRef.current = active;
  progressRef.current = onProgress;
  endRef.current = onEnd;

  useEffect(() => {
    player.muted = muted;
  }, [muted, player]);

  useEffect(() => {
    const subscription = player.addListener("timeUpdate", (payload) => {
      setCurrentTime(payload.currentTime);
    });
    return () => subscription.remove();
  }, [player]);

  useEffect(() => {
    const subscription = player.addListener("playToEnd", () => {
      if (!activeRef.current || ended.current) return;
      ended.current = true;
      progressRef.current?.(1);
      endRef.current?.();
    });
    return () => subscription.remove();
  }, [player]);

  useEffect(() => {
    ended.current = false;
    if (active) {
      player.currentTime = startMs / 1000;
      setCurrentTime(startMs / 1000);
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
    if (!active) return;
    const ms = currentTime * 1000;
    const span = Math.max(1, endMs - startMs);
    const fraction = Math.min(1, Math.max(0, (ms - startMs) / span));
    progressRef.current?.(fraction);
    if (!ended.current && ms >= endMs - 20) {
      ended.current = true;
      player.pause();
      endRef.current?.();
    }
  }, [active, currentTime, endMs, player, startMs]);

  return (
    <VideoView
      player={player}
      style={style}
      nativeControls={false}
      contentFit={contentFit}
      pointerEvents="none"
    />
  );
}
