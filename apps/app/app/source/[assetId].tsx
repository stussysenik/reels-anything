import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { reel, reelType, space } from "@reels/ui";
import { api, mediaUrl } from "@/api";
import {
  assetName,
  formatDuration,
  KIND_LABEL,
  youtubePoster,
} from "@/format";
import { ActionButton } from "@/components/ActionButton";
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
  const [muted, setMuted] = useState(true);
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
  const poster = asset?.kind === "video" ? youtubePoster(asset.uri) : null;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {asset === undefined ? (
        <View style={styles.center}>
          <Text style={styles.value}>{assetQ.isPending ? "Loading" : "Failed"}</Text>
        </View>
      ) : asset.kind === "video" && poster !== null ? (
        <Image source={{ uri: poster }} style={styles.fill} contentFit="contain" />
      ) : asset.kind === "video" ? (
        <View style={styles.media}>
          <VideoSurface
            uri={mediaUrl(asset.id, asset.uri)}
            startMs={start}
            endMs={end}
            active
            muted={muted}
            contentFit="contain"
            style={styles.fill}
          />
        </View>
      ) : asset.kind === "audio" ? (
        <View style={[styles.media, styles.audio]}>
          <Text style={styles.clock}>{formatDuration(start)}</Text>
          <Text style={styles.audioName} numberOfLines={1}>
            {assetName(asset)}
          </Text>
          <AudioSurface
            uri={mediaUrl(asset.id, asset.uri)}
            startMs={start}
            endMs={end}
            active
            muted={muted}
          />
        </View>
      ) : asset.kind === "image" ? (
        <Image
          source={{ uri: mediaUrl(asset.id, asset.uri) }}
          style={styles.fill}
          contentFit="contain"
          accessibilityLabel="Source image"
        />
      ) : (
        <ScrollView contentContainerStyle={styles.textContent}>
          <Text style={styles.textEyebrow}>
            {KIND_LABEL[asset.kind]} · {assetName(asset)}
          </Text>
          {body === null || body.length === 0 ? (
            <Text style={styles.value}>No text</Text>
          ) : (
            <Text style={styles.body}>{body}</Text>
          )}
        </ScrollView>
      )}

      {asset?.kind === "video" || asset?.kind === "audio" ? (
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(0,0,0,0.55)", "transparent"] as const}
          style={styles.topScrim}
        />
      ) : null}

      <SafeAreaView
        style={StyleSheet.absoluteFill}
        edges={["top", "left", "right", "bottom"]}
        pointerEvents="box-none"
      >
        <View style={styles.header} pointerEvents="box-none">
          <Pressable onPress={() => router.back()} hitSlop={14} style={styles.backButton}>
            <Text style={styles.back}>Back</Text>
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>
            {asset === undefined ? "Source" : `${KIND_LABEL[asset.kind]} · ${assetName(asset)}`}
          </Text>
          <Text style={styles.value}>{position}</Text>
        </View>

        <View style={styles.spacer} pointerEvents="none" />

        {asset?.kind === "video" || asset?.kind === "audio" ? (
          <View style={styles.rail}>
            <ActionButton
              glyph="♪"
              label={muted ? "Sound" : "Mute"}
              onPress={() => setMuted((value) => !value)}
              active={!muted}
            />
          </View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: reel.background,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  media: {
    flex: 1,
    backgroundColor: reel.background,
  },
  audio: {
    alignItems: "center",
    justifyContent: "center",
  },
  clock: {
    color: reel.text,
    fontSize: 44,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    letterSpacing: -1,
  },
  audioName: {
    marginTop: 6,
    color: reel.faint,
    fontSize: reelType.meta,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  fill: {
    flex: 1,
    width: "100%",
  },
  textContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    paddingTop: 110,
    paddingBottom: 64,
  },
  textEyebrow: {
    marginBottom: 12,
    color: reel.faint,
    fontSize: reelType.meta,
    fontWeight: "700",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  body: {
    color: reel.text,
    fontSize: 17,
    lineHeight: 26,
  },
  topScrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 150,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    gap: space.md,
  },
  backButton: {
    minHeight: 30,
    justifyContent: "center",
  },
  back: {
    color: reel.dim,
    fontSize: reelType.body,
  },
  title: {
    flex: 1,
    color: reel.text,
    fontSize: reelType.title,
    fontWeight: "700",
  },
  value: {
    color: reel.faint,
    fontSize: reelType.meta,
    fontVariant: ["tabular-nums"],
  },
  spacer: {
    flex: 1,
  },
  rail: {
    alignItems: "flex-end",
    paddingRight: space.md,
    paddingBottom: space.md,
  },
});
