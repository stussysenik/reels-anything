import { useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { reel, reelType, space } from "@reels/ui";
import { mediaUrl, type Slide } from "@/api";
import {
  formatDuration,
  KIND_LABEL,
  positionValue,
  sourceName,
  youtubePoster,
} from "@/format";
import { AudioSurface } from "@/components/AudioSurface";
import { VideoSurface } from "@/components/VideoSurface";

type SlideViewProps = {
  slide: Slide;
  active: boolean;
  preload: boolean;
  width: number;
  height: number;
  paused: boolean;
  muted: boolean;
  onCovered: () => void;
  onProgress: (fraction: number) => void;
};

const DWELL_MIN_MS = 4_000;
const DWELL_MAX_MS = 12_000;

function dwellFor(slide: Slide, poster: boolean): number {
  if (slide.source.kind === "image") {
    return Math.max(3_000, Math.min(DWELL_MAX_MS, slide.end - slide.start || 5_000));
  }
  if (poster) return 8_000;
  const text = `${slide.headline ?? ""} ${slide.body ?? ""} ${slide.quote ?? ""}`.trim();
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.min(DWELL_MAX_MS, Math.max(DWELL_MIN_MS, 2_500 + words * 120));
}

function useDwell(options: {
  enabled: boolean;
  active: boolean;
  paused: boolean;
  duration: number;
  onCovered: () => void;
  onProgress: (fraction: number) => void;
}) {
  const { enabled, active, paused, duration, onCovered, onProgress } = options;
  const elapsed = useRef(0);
  const done = useRef(false);
  const coveredRef = useRef(onCovered);
  const progressRef = useRef(onProgress);
  coveredRef.current = onCovered;
  progressRef.current = onProgress;

  useEffect(() => {
    if (!enabled || !active || paused || done.current) return;
    const started = Date.now();
    const base = elapsed.current;

    const tick = () => {
      const next = Math.min(duration, base + (Date.now() - started));
      elapsed.current = next;
      progressRef.current(Math.min(1, next / Math.max(1, duration)));
      if (next >= duration && !done.current) {
        done.current = true;
        coveredRef.current();
      }
    };

    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [active, duration, enabled, paused]);
}

export function SlideView({
  slide,
  active,
  preload,
  width,
  height,
  paused,
  muted,
  onCovered,
  onProgress,
}: SlideViewProps) {
  const uri = mediaUrl(slide.assetId, slide.source.uri);
  const poster = slide.source.kind === "video" ? youtubePoster(slide.source.uri) : null;
  const timed =
    slide.unit === "time" &&
    (slide.source.kind === "video" || slide.source.kind === "audio") &&
    poster === null;
  const textSource =
    slide.source.kind === "document" ||
    slide.source.kind === "web" ||
    slide.source.kind === "note";

  useDwell({
    enabled: !timed,
    active,
    paused,
    duration: dwellFor(slide, poster !== null),
    onCovered,
    onProgress,
  });

  let media: ReactNode;
  if (poster !== null) {
    media = (
      <View style={styles.fill}>
        <Image
          source={{ uri: poster }}
          style={styles.fill}
          contentFit="cover"
          transition={120}
          accessibilityLabel={slide.headline ?? "Video"}
        />
        <View style={styles.posterBadge}>
          <Text style={styles.posterBadgeText}>YouTube</Text>
        </View>
      </View>
    );
  } else if (slide.source.kind === "video" && slide.unit === "time") {
    media = (
      <View style={styles.fill}>
        {active || preload ? (
          <VideoSurface
            uri={uri}
            startMs={slide.start}
            endMs={slide.end}
            active={active}
            paused={paused}
            muted={muted}
            contentFit="cover"
            style={styles.fill}
            onProgress={onProgress}
            onEnd={onCovered}
          />
        ) : (
          <View style={styles.fill} />
        )}
      </View>
    );
  } else if (slide.source.kind === "audio" && slide.unit === "time") {
    media = (
      <View style={[styles.fill, styles.audioArt]}>
        <Waveform seed={slide.id} active={active} />
        <View style={styles.audioMeta}>
          <Text style={styles.audioClock}>{formatDuration(slide.start)}</Text>
          <Text style={styles.audioLabel} numberOfLines={1}>
            {sourceName(slide.source)}
          </Text>
        </View>
        {active || preload ? (
          <AudioSurface
            uri={uri}
            startMs={slide.start}
            endMs={slide.end}
            active={active}
            paused={paused}
            muted={muted}
            onProgress={onProgress}
            onEnd={onCovered}
          />
        ) : null}
      </View>
    );
  } else if (slide.source.kind === "image") {
    media = (
      <Image
        source={{ uri }}
        style={styles.fill}
        contentFit="cover"
        transition={160}
        accessibilityLabel={slide.headline ?? "Image"}
      />
    );
  } else if (textSource) {
    media = <TextPage slide={slide} />;
  } else {
    media = <View style={styles.fill} />;
  }

  return (
    <View style={[styles.page, { width, height }]}>
      {media}
      {textSource ? null : (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(0,0,0,0.50)", "transparent"] as const}
            style={styles.topScrim}
          />
          <LinearGradient
            pointerEvents="none"
            colors={["transparent", "rgba(0,0,0,0.18)", "rgba(0,0,0,0.86)"] as const}
            locations={[0, 0.5, 1]}
            style={styles.scrim}
          />
          <SlideCaption slide={slide} />
        </>
      )}
    </View>
  );
}

function SlideCaption({ slide }: { slide: Slide }) {
  const headline = slide.headline?.trim() ?? "";
  const body = (slide.quote ?? slide.body ?? "").trim();

  return (
    <View style={styles.caption} pointerEvents="none">
      <Text style={styles.eyebrow} numberOfLines={1}>
        {KIND_LABEL[slide.source.kind]} · {sourceName(slide.source)}
      </Text>
      {headline.length === 0 ? null : (
        <Text style={styles.headline} numberOfLines={3}>
          {headline}
        </Text>
      )}
      {body.length === 0 || body === headline ? null : (
        <Text style={styles.body} numberOfLines={3}>
          {body}
        </Text>
      )}
      <Text style={styles.position}>{positionValue(slide)}</Text>
    </View>
  );
}

function TextPage({ slide }: { slide: Slide }) {
  const headline = slide.headline?.trim() ?? "";
  const body = (slide.body ?? slide.quote ?? "").trim();

  return (
    <View style={styles.textPage}>
      <View style={styles.textPageInner}>
        <Text style={styles.textEyebrow} numberOfLines={1}>
          {KIND_LABEL[slide.source.kind]} · {sourceName(slide.source)}
        </Text>
        {headline.length === 0 ? null : (
          <Text style={styles.textHeadline} numberOfLines={7}>
            {headline}
          </Text>
        )}
        {body.length === 0 || body === headline ? null : (
          <Text style={styles.textBody} numberOfLines={12}>
            {body}
          </Text>
        )}
        <Text style={styles.textPosition}>{positionValue(slide)}</Text>
      </View>
    </View>
  );
}

function Waveform({ seed, active }: { seed: string; active: boolean }) {
  const heights = useMemo(
    () =>
      Array.from({ length: 30 }, (_, index) => {
        const code = seed.charCodeAt(index % Math.max(1, seed.length));
        return 12 + ((code * (index + 7)) % 44);
      }),
    [seed],
  );

  return (
    <View style={styles.wave} pointerEvents="none">
      {heights.map((height, index) => (
        <View
          key={`${seed}-${index}`}
          style={[styles.waveBar, { height, opacity: active ? 0.55 : 0.28 }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    overflow: "hidden",
    backgroundColor: reel.background,
  },
  fill: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  topScrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 150,
  },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  caption: {
    position: "absolute",
    left: space.md,
    right: 88,
    bottom: 40,
  },
  eyebrow: {
    marginBottom: 8,
    color: reel.faint,
    fontSize: reelType.meta,
    fontWeight: "700",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 8,
  },
  headline: {
    color: reel.text,
    fontSize: reelType.headline,
    lineHeight: 31,
    fontWeight: "700",
    letterSpacing: -0.4,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowRadius: 10,
  },
  body: {
    marginTop: 8,
    color: reel.dim,
    fontSize: reelType.body,
    lineHeight: 20,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowRadius: 8,
  },
  position: {
    marginTop: 10,
    color: reel.faint,
    fontSize: reelType.meta,
    fontVariant: ["tabular-nums"],
  },
  posterBadge: {
    position: "absolute",
    top: 22,
    left: space.md,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 2,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: reel.line,
  },
  posterBadgeText: {
    color: reel.text,
    fontSize: reelType.meta,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  audioArt: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: reel.surface,
    paddingHorizontal: space.lg,
  },
  wave: {
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  waveBar: {
    width: 2,
    borderRadius: 1,
    backgroundColor: reel.text,
  },
  audioMeta: {
    marginTop: space.lg,
    alignItems: "center",
  },
  audioClock: {
    color: reel.text,
    fontSize: 38,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    letterSpacing: -1,
  },
  audioLabel: {
    marginTop: 4,
    maxWidth: 260,
    color: reel.faint,
    fontSize: reelType.meta,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  textPage: {
    flex: 1,
    backgroundColor: reel.surface,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    paddingTop: 96,
    paddingBottom: 112,
  },
  textPageInner: {
    maxWidth: 560,
  },
  textEyebrow: {
    marginBottom: 12,
    color: reel.faint,
    fontSize: reelType.meta,
    fontWeight: "700",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  textHeadline: {
    color: reel.text,
    fontSize: 30,
    lineHeight: 37,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  textBody: {
    marginTop: 14,
    color: reel.dim,
    fontSize: 15,
    lineHeight: 22,
  },
  textPosition: {
    marginTop: 18,
    color: reel.faint,
    fontSize: reelType.meta,
    fontVariant: ["tabular-nums"],
  },
});
