import { useEffect, useRef } from "react";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

type AudioSurfaceProps = {
  uri: string;
  startMs: number;
  endMs: number;
  active: boolean;
  onEnd?: () => void;
};

export function AudioSurface({ uri, startMs, endMs, active, onEnd }: AudioSurfaceProps) {
  const player = useAudioPlayer(uri, { updateInterval: 0.25 });
  const status = useAudioPlayerStatus(player);
  const ended = useRef(false);

  useEffect(() => {
    ended.current = false;
    if (active) {
      player.seekTo(startMs / 1000);
      player.play();
    } else {
      player.pause();
    }
    return () => {
      player.pause();
    };
  }, [active, player, startMs]);

  useEffect(() => {
    if (!active || ended.current || !status.isLoaded) return;
    if (status.currentTime * 1000 >= endMs) {
      ended.current = true;
      player.pause();
      onEnd?.();
    }
  }, [active, status.currentTime, status.isLoaded, endMs, onEnd, player]);

  return null;
}
