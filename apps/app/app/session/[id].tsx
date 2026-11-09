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
  const slidesQ = useQuery({ queryKey: ["slides", id], queryFn: () => api.getSlides(id) });
  const [activeIndex, setActiveIndex] = useState(0);
  const [pageHeight, setPageHeight] = useState(0);
  const covered = useRef(new Set<string>());
  const [coveredCount, setCoveredCount] = useState(0);
  const seeded = useRef(false);
  const player = useRef<FeedPlayerHandle>(null);

  useEffect(() => {
    if (seeded.current || slidesQ.data === undefined) return;
    seeded.current = true;
    for (const slide of slidesQ.data.slides) {
      if (slide.state === "covered") covered.current.add(slide.id);
    }
    setCoveredCount(covered.current.size);
  }, [slidesQ.data]);

  const onCovered = useCallback(
    (slide: Slide) => {
      if (covered.current.has(slide.id)) return;
      covered.current.add(slide.id);
      setCoveredCount(covered.current.size);
      void api.postProgress(id, { slideId: slide.id, state: "covered" }).catch(() => {});
    },
    [id],
  );

  const slides = slidesQ.data?.slides ?? [];
  const active = slides[activeIndex];
  const total = slides.length;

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
    void api.postProgress(id, { slideId: active.id, state: "skipped" }).catch(() => {});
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
        <Text style={styles.value}>Due 0</Text>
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
            <Text style={styles.value}>{slidesQ.isPending ? "Loading" : "Failed"}</Text>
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
