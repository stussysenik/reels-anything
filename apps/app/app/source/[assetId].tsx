import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, space, type } from "@reels/ui";
import { api, mediaUrl } from "@/api";
import { assetName, formatDuration, KIND_LABEL } from "@/format";
import { Hairline } from "@/components/Hairline";
import { AudioSurface } from "@/components/AudioSurface";
import { VideoSurface } from "@/components/VideoSurface";

export default function SourceScreen() {
  const params = useLocalSearchParams<{
    assetId: string;
    start?: string;
    end?: string;
    unit?: string;
  }>();
  const router = useRouter();
  const assetQ = useQuery({
    queryKey: ["asset", params.assetId],
    queryFn: () => api.getAsset(params.assetId),
  });
  const asset = assetQ.data;
  const start = Number(params.start ?? "0");
  const end = Number(params.end ?? "0");
  const page = params.unit === "page";

  const body = useMemo(() => {
    if (asset?.text === null || asset?.text === undefined) return null;
    const blocks = asset.text.split("\n\n");
    if (asset.kind === "document") return blocks[start] ?? "";
    const anchor = asset.anchors?.find(
      (entry) => entry.t0 !== undefined && entry.t1 !== undefined && start >= entry.t0 && start < entry.t1,
    );
    const line = anchor?.line ?? 0;
    return blocks[line] ?? "";
  }, [asset, start]);

  const position = page
    ? `Page ${start + 1}`
    : `${formatDuration(start)}–${formatDuration(end)}`;

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.back}>Back</Text>
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {asset === undefined ? "Source" : `${KIND_LABEL[asset.kind]} · ${assetName(asset)}`}
        </Text>
        <Text style={styles.value}>{position}</Text>
      </View>
      <Hairline />

      {asset === undefined ? (
        <View style={styles.center}>
          <Text style={styles.value}>{assetQ.isPending ? "Loading" : "Failed"}</Text>
        </View>
      ) : asset.kind === "video" ? (
        <View style={styles.media}>
          <VideoSurface
            uri={mediaUrl(asset.id, asset.uri)}
            startMs={start}
            endMs={end}
            active
            style={styles.fill}
          />
        </View>
      ) : asset.kind === "audio" ? (
        <View style={[styles.media, styles.audio]}>
          <AudioSurface uri={mediaUrl(asset.id, asset.uri)} startMs={start} endMs={end} active />
          <Text style={styles.clock}>{formatDuration(start)}</Text>
        </View>
      ) : asset.kind === "image" ? (
        <View style={styles.media}>
          <Image
            source={{ uri: mediaUrl(asset.id, asset.uri) }}
            style={styles.fill}
            contentFit="contain"
            accessibilityLabel="Source image"
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.textContent}>
          {body === null || body.length === 0 ? (
            <Text style={styles.value}>No text</Text>
          ) : (
            <Text style={styles.body}>{body}</Text>
          )}
        </ScrollView>
      )}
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
    gap: space.md,
  },
  back: {
    color: color.muted,
    fontSize: type.body,
  },
  title: {
    flex: 1,
    color: color.ink,
    fontSize: type.title,
    fontWeight: "600",
  },
  value: {
    color: color.muted,
    fontSize: type.meta,
    fontVariant: ["tabular-nums"],
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  media: {
    flex: 1,
    backgroundColor: color.media,
  },
  audio: {
    alignItems: "center",
    justifyContent: "center",
  },
  clock: {
    color: color.paper,
    fontSize: type.title,
    fontVariant: ["tabular-nums"],
  },
  fill: {
    flex: 1,
    width: "100%",
  },
  textContent: {
    padding: space.md,
    paddingBottom: space.xl,
  },
  body: {
    color: color.ink,
    fontSize: type.body,
    lineHeight: 21,
  },
});
