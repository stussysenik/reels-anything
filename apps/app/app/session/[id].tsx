import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { reel, reelType, space } from "@reels/ui";
import { api, type Slide } from "@/api";
import { ActionButton } from "@/components/ActionButton";
import { FeedPlayer, type FeedPlayerHandle } from "@/components/FeedPlayer";

const MODE_LABEL: Record<string, string> = {
  finish: "Finish",
  skim: "Skim",
  review: "Review",
};

export default function SessionScreen() {
  const { id, mode = "finish" } = useLocalSearchParams<{ id: string; mode?: string }>();
  const router = useRouter();
  const isReview = mode === "review";
  const sessionQ = useQuery({
    queryKey: ["session", mode, id],
    queryFn: async () => {
      if (isReview) {
        const session = await api.getSession("review", id);
        return {
          slides: session.slides,
          buildId: session.buildId,
          feedId: session.feedId,
          due: session.due,
          covered: session.covered,
          total: session.total,
        };
      }
      const slides = await api.getSlides(id);
      return {
        slides: slides.slides,
        buildId: id,
        feedId: slides.build.feedId,
        due: 0,
        covered: slides.slides.filter((slide) => slide.state === "covered").length,
        total: slides.slides.length,
      };
    },
  });
  const feedId = sessionQ.data?.feedId ?? null;
  const feedQ = useQuery({
    queryKey: ["feed", feedId],
    queryFn: () => api.getFeed(feedId as string),
    enabled: feedId !== null,
  });

  const buildId = sessionQ.data?.buildId ?? null;
  const { height: windowHeight } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const [pageHeight, setPageHeight] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const covered = useRef(new Set<string>());
  const [coveredCount, setCoveredCount] = useState(0);
  const seeded = useRef(false);
  const player = useRef<FeedPlayerHandle>(null);

  useEffect(() => {
    setActiveIndex(0);
    setProgress(0);
    setPaused(false);
    setMuted(true);
    covered.current = new Set();
    seeded.current = false;
    setCoveredCount(0);
  }, [id, mode]);

  useEffect(() => {
    if (seeded.current || sessionQ.data === undefined) return;
    seeded.current = true;
    if (isReview) {
      setCoveredCount(sessionQ.data.covered);
      return;
    }
    for (const slide of sessionQ.data.slides) {
      if (slide.state === "covered") covered.current.add(slide.id);
    }
    setCoveredCount(covered.current.size);
  }, [sessionQ.data, isReview]);

  const onCovered = useCallback(
    (slide: Slide) => {
      if (buildId === null || covered.current.has(slide.id)) return;
      covered.current.add(slide.id);
      if (!isReview || slide.state !== "covered") setCoveredCount((count) => count + 1);
      void api.postProgress(buildId, { slideId: slide.id, state: "covered" }).catch(() => {});
    },
    [buildId, isReview],
  );

  const onActiveChange = useCallback((index: number) => {
    setActiveIndex(index);
    setProgress(0);
    setPaused(false);
  }, []);

  const onProgress = useCallback((fraction: number) => setProgress(fraction), []);
  const togglePause = useCallback(() => setPaused((value) => !value), []);

  const slides = sessionQ.data?.slides ?? [];
  const active = slides[activeIndex];
  const total = sessionQ.data?.total ?? slides.length;
  const due = sessionQ.data?.due ?? 0;
  const modeLabel = MODE_LABEL[mode] ?? "Finish";
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const stageHeight = pageHeight > 0 ? pageHeight : windowHeight;

  const openSource = () => {
    if (active === undefined) return;
    router.push({
      pathname: "/source/[assetId]",
      params: {
        assetId: active.assetId,
        start: String(active.start),
        end: String(active.end),
        unit: active.unit,
      },
    });
  };

  const skip = () => {
    if (active === undefined) return;
    setProgress(0);
    setPaused(false);
    if (buildId !== null) {
      void api.postProgress(buildId, { slideId: active.id, state: "skipped" }).catch(() => {});
    }
    player.current?.next();
  };

  return (
    <View
      style={styles.root}
      onLayout={(event) => setPageHeight(event.nativeEvent.layout.height)}
    >
      <StatusBar style="light" />
      {stageHeight > 0 && slides.length > 0 ? (
        <FeedPlayer
          key={`${id}-${mode}`}
          ref={player}
          slides={slides}
          height={stageHeight}
          paused={paused}
          muted={muted}
          onActiveChange={onActiveChange}
          onCovered={onCovered}
          onProgress={onProgress}
        />
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{sessionQ.isPending ? "Loading" : "No reel"}</Text>
        </View>
      )}

      <Pressable
        style={styles.tapLayer}
        onPress={togglePause}
        disabled={slides.length === 0}
        accessibilityLabel={paused ? "Play" : "Pause"}
      />

      {paused && slides.length > 0 ? (
        <View style={styles.pauseBadge} pointerEvents="none">
          <Text style={styles.pauseGlyph}>▶</Text>
        </View>
      ) : null}

      <SafeAreaView
        style={StyleSheet.absoluteFill}
        edges={["top", "left", "right", "bottom"]}
        pointerEvents="box-none"
      >
        <View style={styles.header} pointerEvents="box-none">
          <Pressable
            onPress={() => router.back()}
            hitSlop={14}
            style={styles.headerButton}
            accessibilityLabel="Close reel"
          >
            <Text style={styles.exit}>✕</Text>
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.title} numberOfLines={1}>
              {feedQ.data?.name ?? "Reel"}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {modeLabel} · Covered {coveredCount}/{total}
              {due > 0 ? ` · Due ${due}` : ""}
            </Text>
          </View>
          <View style={styles.headerButton}>
            <Text style={styles.counter}>
              {total === 0 ? "0 / 0" : `${activeIndex + 1} / ${total}`}
            </Text>
          </View>
        </View>

        <View style={styles.spacer} pointerEvents="none" />

        <View style={styles.rail} pointerEvents="box-none">
          <ActionButton
            glyph="↗"
            label="Source"
            onPress={openSource}
            disabled={active === undefined}
          />
          <ActionButton glyph="»" label="Skip" onPress={skip} disabled={active === undefined} />
          <ActionButton
            glyph="♪"
            label={muted ? "Sound" : "Mute"}
            onPress={() => setMuted((value) => !value)}
            active={!muted}
            disabled={active === undefined}
          />
        </View>

        <View style={styles.progressRow} pointerEvents="none">
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${percent}%` }]} />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: reel.background,
  },
  tapLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  pauseBadge: {
    position: "absolute",
    alignSelf: "center",
    top: "46%",
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.48)",
    borderWidth: 1,
    borderColor: reel.line,
  },
  pauseGlyph: {
    color: reel.text,
    fontSize: 24,
    marginLeft: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: space.sm,
    paddingTop: space.sm,
  },
  headerButton: {
    width: 56,
    minHeight: 34,
    justifyContent: "center",
  },
  exit: {
    color: reel.text,
    fontSize: 22,
    lineHeight: 26,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 8,
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
    paddingTop: 2,
  },
  title: {
    color: reel.text,
    fontSize: reelType.title,
    fontWeight: "700",
    letterSpacing: 0.2,
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowRadius: 8,
  },
  sub: {
    marginTop: 3,
    color: reel.faint,
    fontSize: reelType.meta,
    fontVariant: ["tabular-nums"],
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowRadius: 8,
  },
  counter: {
    color: reel.dim,
    fontSize: reelType.counter,
    fontWeight: "600",
    textAlign: "right",
    fontVariant: ["tabular-nums"],
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowRadius: 8,
  },
  spacer: {
    flex: 1,
  },
  rail: {
    alignItems: "flex-end",
    paddingRight: 6,
    paddingBottom: 42,
    gap: 12,
  },
  progressRow: {
    paddingHorizontal: 0,
    paddingBottom: 6,
  },
  progressTrack: {
    height: 2,
    backgroundColor: reel.track,
  },
  progressFill: {
    height: 2,
    backgroundColor: reel.text,
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    color: reel.dim,
    fontSize: reelType.body,
  },
});
