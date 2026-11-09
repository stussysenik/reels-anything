import { useEffect, useRef, useState } from "react";
import { useVideoPlayer, VideoView } from "expo-video";
import type { StyleProp, ViewStyle } from "react-native";

type VideoSurfaceProps = {
  uri: string;
  startMs: number;
  endMs: number;
  active: boolean;
  muted?: boolean;
  loop?: boolean;
  onEnd?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function VideoSurface({
  uri,
  startMs,
  endMs,
  active,
  muted = true,
  onEnd,
  style,
}: VideoSurfaceProps) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = muted;
    instance.timeUpdateEventInterval = 0.25;
    instance.currentTime = startMs / 1000;
  });
  const [currentTime, setCurrentTime] = useState(startMs / 1000);
  const ended = useRef(false);

  useEffect(() => {
    const subscription = player.addListener("timeUpdate", (payload) => {
      setCurrentTime(payload.currentTime);
    });
    return () => subscription.remove();
  }, [player]);

  useEffect(() => {
    ended.current = false;
    if (active) {
      player.currentTime = startMs / 1000;
      player.play();
    } else {
      player.pause();
    }
    return () => {
      player.pause();
    };
  }, [active, player, startMs]);

  useEffect(() => {
    if (!active || ended.current) return;
    if (currentTime * 1000 >= endMs) {
      ended.current = true;
      player.pause();
      onEnd?.();
    }
  }, [active, currentTime, endMs, onEnd, player]);

  return (
    <VideoView
      player={player}
      style={style}
      nativeControls={false}
      contentFit="contain"
      pointerEvents="none"
    />
  );
}
