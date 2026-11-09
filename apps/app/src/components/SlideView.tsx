import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { color, space, type } from "@reels/ui";
import { mediaUrl, type Slide } from "@/api";
import { formatDuration } from "@/format";
import { AudioSurface } from "@/components/AudioSurface";
import { VideoSurface } from "@/components/VideoSurface";

type SlideViewProps = {
  slide: Slide;
  active: boolean;
  preload: boolean;
  width: number;
  height: number;
  onCovered: () => void;
};

function slideValue(slide: Slide): string {
  if (slide.unit === "page") return `Page ${slide.start + 1}`;
  return formatDuration(slide.start);
}

export function SlideView({ slide, active, preload, width, height, onCovered }: SlideViewProps) {
  const timed = slide.unit === "time" && (slide.source.kind === "video" || slide.source.kind === "audio");
  const uri = mediaUrl(slide.assetId, slide.source.uri);

  useEffect(() => {
    if (!active || timed) return;
    const timer = setTimeout(onCovered, 3000);
    return () => clearTimeout(timer);
  }, [active, timed, onCovered]);

  const caption =
    slide.quote !== null && slide.quote.length > 0
      ? slide.quote
      : slide.source.kind === "video" || slide.source.kind === "audio"
        ? (slide.body ?? "")
        : null;

  if (slide.source.kind === "video" && slide.unit === "time") {
    return (
      <View style={[styles.page, { width, height }]}>
        <View style={styles.media}>
          {active || preload ? (
            <VideoSurface
              uri={uri}
              startMs={slide.start}
              endMs={slide.end}
              active={active}
              style={styles.fill}
              onEnd={onCovered}
            />
          ) : (
            <View style={styles.fill} />
          )}
        </View>
        <TextBlock slide={slide} caption={caption} />
      </View>
    );
  }

  if (slide.source.kind === "audio" && slide.unit === "time") {
    return (
      <View style={[styles.page, { width, height }]}>
        <View style={[styles.media, styles.audioBand]}>
          {active || preload ? (
            <AudioSurface
              uri={uri}
              startMs={slide.start}
              endMs={slide.end}
              active={active}
              onEnd={onCovered}
            />
          ) : null}
          <Text style={styles.audioClock}>{formatDuration(slide.start)}</Text>
        </View>
        <TextBlock slide={slide} caption={caption} />
      </View>
    );
  }

  if (slide.source.kind === "image") {
    return (
      <View style={[styles.page, { width, height }]}>
        <View style={styles.media}>
          <Image
            source={{ uri }}
            style={styles.fill}
            contentFit="contain"
            transition={120}
            accessibilityLabel={slide.headline ?? "Image"}
          />
        </View>
        <TextBlock slide={slide} caption={caption} />
      </View>
    );
  }

  return (
    <View style={[styles.page, { width, height }]}>
      <View style={styles.textOnly}>
        <Text style={styles.headline}>{slide.headline ?? slide.body ?? ""}</Text>
        {slide.quote === null || slide.quote.length === 0 ? null : (
          <Text style={styles.quote}>{slide.quote}</Text>
        )}
        {slide.body === null || slide.body.length === 0 ? null : (
          <Text style={styles.body}>{slide.body}</Text>
        )}
        <Text style={styles.value}>{slideValue(slide)}</Text>
      </View>
    </View>
  );
}

function TextBlock({ slide, caption }: { slide: Slide; caption: string | null }) {
  return (
    <View style={styles.textBlock}>
      <Text style={styles.headline} numberOfLines={3}>
        {slide.headline ?? ""}
      </Text>
      {caption === null || caption.length === 0 ? null : (
        <Text style={styles.quote} numberOfLines={3}>
          {caption}
        </Text>
      )}
      <Text style={styles.value}>{slideValue(slide)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    backgroundColor: color.paper,
  },
  media: {
    flex: 1,
    backgroundColor: color.media,
  },
  audioBand: {
    justifyContent: "center",
    alignItems: "center",
  },
  audioClock: {
    color: color.paper,
    fontSize: type.title,
    fontVariant: ["tabular-nums"],
  },
  fill: {
    flex: 1,
    width: "100%",
  },
  textBlock: {
    minHeight: 148,
    paddingHorizontal: space.md,
    paddingTop: space.lg,
    paddingBottom: space.md,
  },
  textOnly: {
    flex: 1,
    paddingHorizontal: space.md,
    paddingTop: 72,
  },
  headline: {
    color: color.ink,
    fontSize: type.hero,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  quote: {
    marginTop: space.sm,
    color: color.muted,
    fontSize: type.body,
    lineHeight: 20,
  },
  body: {
    marginTop: space.sm,
    color: color.ink,
    fontSize: type.body,
    lineHeight: 21,
  },
  value: {
    marginTop: "auto",
    paddingTop: space.md,
    color: color.muted,
    fontSize: type.meta,
    fontVariant: ["tabular-nums"],
  },
});
