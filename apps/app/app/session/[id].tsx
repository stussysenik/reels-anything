import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, space, type } from "@reels/ui";
import { api, type Slide } from "@/api";
import { FeedPlayer, type FeedPlayerHandle } from "@/components/FeedPlayer";
import { Hairline } from "@/components/Hairline";
import { SkipAction } from "@/components/SkipAction";
import { SourceAction } from "@/components/SourceAction";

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
          due: session.due,
          covered: session.covered,
          total: session.total,
        };
      }
      const slides = await api.getSlides(id);
      return {
        slides: slides.slides,
        buildId: id as string | null,
        due: 0,
        covered: slides.slides.filter((slide) => slide.state === "covered").length,
        total: slides.slides.length,
      };
    },
  });
  const buildId = sessionQ.data?.buildId ?? null;
  const [activeIndex, setActiveIndex] = useState(0);
  const [pageHeight, setPageHeight] = useState(0);
  const covered = useRef(new Set<string>());
  const [coveredCount, setCoveredCount] = useState(0);
  const seeded = useRef(false);
  const player = useRef<FeedPlayerHandle>(null);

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

  const slides = sessionQ.data?.slides ?? [];
  const active = slides[activeIndex];
  const total = sessionQ.data?.total ?? slides.length;
  const due = sessionQ.data?.due ?? 0;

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
    if (active === undefined || buildId === null) return;
    void api.postProgress(buildId, { slideId: active.id, state: "skipped" }).catch(() => {});
    player.current?.next();
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom", "left", "right"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.exit}>Exit</Text>
        </Pressable>
        <Text style={styles.mode}>{MODE_LABEL[mode] ?? "Finish"}</Text>
        <Text style={styles.value}>
          Covered {coveredCount}/{total}
        </Text>
        <Text style={styles.value}>Due {due}</Text>
      </View>
      <Hairline />
      <View
        style={styles.stage}
        onLayout={(event) => setPageHeight(event.nativeEvent.layout.height)}
      >
        {pageHeight > 0 && slides.length > 0 ? (
          <FeedPlayer
            ref={player}
            slides={slides}
            height={pageHeight}
            onActiveChange={setActiveIndex}
            onCovered={onCovered}
          />
        ) : (
          <View style={styles.empty}>
            <Text style={styles.value}>{sessionQ.isPending ? "Loading" : "Failed"}</Text>
          </View>
        )}
      </View>
      <Hairline />
      <View style={styles.footer}>
        <SourceAction onPress={openSource} disabled={active === undefined} />
        <View style={styles.footerHairline} />
        <SkipAction onPress={skip} disabled={active === undefined} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.paper,
  },
  header: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
    gap: space.md,
  },
  exit: {
    color: color.muted,
    fontSize: type.body,
  },
  mode: {
    color: color.ink,
    fontSize: type.body,
    fontWeight: "600",
    marginRight: "auto",
  },
  value: {
    color: color.muted,
    fontSize: type.meta,
    fontVariant: ["tabular-nums"],
  },
  stage: {
    flex: 1,
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    height: 44,
    flexDirection: "row",
  },
  footerHairline: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: color.hairline,
  },
});
