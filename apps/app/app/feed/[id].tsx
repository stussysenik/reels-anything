import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, space, type } from "@reels/ui";
import type { Range } from "@reels/core";
import { api, ApiError, type FeedMode } from "@/api";
import { assetName, formatDuration } from "@/format";
import { Hairline } from "@/components/Hairline";
import { ModeSelector } from "@/components/ModeSelector";
import { Row } from "@/components/Row";
import { Sheet } from "@/components/Sheet";

const MODE_LABEL: Record<FeedMode, string> = { cover: "Finish", extract: "Skim" };
const SKIM_BUDGET_MS = 10 * 60 * 1000;

function rangesValue(ranges: Range[]): string {
  return ranges
    .map((range) =>
      range.unit === "time"
        ? `${formatDuration(range.start)}–${formatDuration(range.end)}`
        : `${range.start + 1}–${range.end}`,
    )
    .join(", ");
}

type StartRoute = "finish" | "skim";

export default function FeedScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const feedQ = useQuery({
    queryKey: ["feed", id],
    queryFn: () => api.getFeed(id),
    refetchInterval: (query) => {
      const builds = query.state.data?.builds ?? [];
      return builds.some((build) => build.status === "queued" || build.status === "generating")
        ? 1500
        : false;
    },
  });
  const feed = feedQ.data;
  const readyBuild = feed?.builds.find((build) => build.status === "ready");
  const slidesQ = useQuery({
    queryKey: ["slides", readyBuild?.id],
    queryFn: () => api.getSlides(readyBuild!.id),
    enabled: readyBuild !== undefined,
  });

  const [sheet, setSheet] = useState(false);
  const [pending, setPending] = useState<{ id: string; route: StartRoute } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigated = useRef<string | null>(null);

  const wait = useQuery({
    queryKey: ["build", pending?.id],
    queryFn: () => api.getBuild(pending!.id),
    enabled: pending !== null,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "ready" || status === "failed" ? false : 1000;
    },
  });

  const openSession = (buildId: string, route: StartRoute) => {
    router.push({ pathname: "/session/[id]", params: { id: buildId, mode: route } });
  };

  const openReview = (feedId: string) => {
    router.push({ pathname: "/session/[id]", params: { id: feedId, mode: "review" } });
  };

  useEffect(() => {
    const build = wait.data;
    if (build === undefined || pending === null) return;
    if (build.status === "ready" && navigated.current !== build.id) {
      navigated.current = build.id;
      openSession(build.id, pending.route);
      setPending(null);
    }
    if (build.status === "failed") {
      setPending(null);
      setError(build.error ?? "failed");
    }
  }, [wait.data, pending]);

  const start = useMutation({
    mutationFn: (route: StartRoute) =>
      api.createBuild(
        id,
        route === "finish"
          ? { mode: "cover" }
          : { mode: "extract", budgetMs: SKIM_BUDGET_MS },
      ),
    onSuccess: (build, route) => {
      setError(null);
      if (build.status === "ready") {
        openSession(build.id, route);
      } else if (build.status === "failed") {
        setError(build.error ?? "failed");
      } else {
        setPending({ id: build.id, route });
      }
    },
    onError: (cause) => setError(cause instanceof ApiError ? cause.code : "internal"),
  });

  const covered =
    slidesQ.data === undefined
      ? 0
      : slidesQ.data.slides.filter((slide) => slide.state === "covered").length;
  const total = readyBuild?.slideCount ?? 0;
  const due = feed?.dueCount ?? 0;
  const busy = pending !== null || start.isPending;

  const pick = (route: "finish" | "skim" | "review") => {
    setSheet(false);
    if (route === "review") {
      if (feed !== undefined && due > 0) openReview(feed.id);
      return;
    }
    start.mutate(route);
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.back}>Back</Text>
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {feed?.name ?? "Feed"}
        </Text>
      </View>
      <ScrollView>
        <Row label="Covered" value={`${covered}/${total}`} />
        <Row label="Due" value={String(due)} />
        <Row label="Sources" value={String(feed?.sources.length ?? 0)} last />

        <Text style={styles.section}>Sources</Text>
        {feed?.sources.map((source) => (
          <Row
            key={source.assetId}
            label={assetName(source.asset)}
            value={rangesValue(source.ranges)}
          />
        ))}

        <Text style={styles.section}>Builds</Text>
        {feed?.builds.map((build) => (
          <Row
            key={build.id}
            label={MODE_LABEL[build.mode]}
            value={`${build.status}${build.slideCount > 0 ? ` · ${build.slideCount}` : ""}`}
          />
        ))}
        <Hairline />

        <Row
          label={busy ? "Generating" : "Start"}
          value={feed === undefined ? "" : MODE_LABEL[feed.defaultMode]}
          disabled={busy || feed === undefined}
          onPress={() => {
            setError(null);
            setSheet(true);
          }}
          last
        />
        {error === null ? null : <Text style={styles.error}>{error}</Text>}
      </ScrollView>

      <Sheet visible={sheet} onClose={() => setSheet(false)}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>Start</Text>
          <Text style={styles.sheetValue}>Due {due}</Text>
        </View>
        <Hairline />
        <ModeSelector
          options={[
            { value: "finish" as const, label: "Finish" },
            { value: "skim" as const, label: "Skim" },
            { value: "review" as const, label: "Review", disabled: due === 0 },
          ]}
          value={feed?.defaultMode === "extract" ? "skim" : "finish"}
          onChange={pick}
        />
        <Hairline />
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.paper,
  },
  header: {
    flexDirection: "row",
    alignItems: "baseline",
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  back: {
    color: color.muted,
    fontSize: type.body,
    marginRight: space.md,
  },
  title: {
    flex: 1,
    color: color.ink,
    fontSize: type.title,
    fontWeight: "600",
  },
  section: {
    color: color.muted,
    fontSize: type.label,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.xs,
  },
  error: {
    color: color.state,
    fontSize: type.meta,
    paddingHorizontal: space.md,
    paddingTop: space.xs,
  },
  sheetHeader: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
  },
  sheetTitle: {
    color: color.ink,
    fontSize: type.body,
    fontWeight: "600",
  },
  sheetValue: {
    color: color.muted,
    fontSize: type.meta,
  },
});
