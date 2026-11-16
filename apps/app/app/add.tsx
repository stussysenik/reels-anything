import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, space, type } from "@reels/ui";
import type { Range } from "@reels/core";
import {
  api,
  ApiError,
  type AssetJson,
  type FeedMode,
  type FeedSourceInput,
} from "@/api";
import { assetName, extentValue } from "@/format";
import { Hairline } from "@/components/Hairline";
import { ModeSelector } from "@/components/ModeSelector";
import { RangeRow } from "@/components/RangeRow";
import { Row } from "@/components/Row";
import { Sheet } from "@/components/Sheet";

type SheetKind = "url" | "note" | "rss" | null;
type StartRoute = "finish" | "skim";
type PendingBuild = { id: string; route: StartRoute } | null;

const BUDGETS = [3, 10, 30, 60] as const;
const MODES = [
  { value: "cover" as const, label: "Finish" },
  { value: "extract" as const, label: "Skim" },
];

function fullRange(asset: AssetJson): Range | null {
  if (asset.kind === "document") {
    return asset.pageCount === null || asset.pageCount <= 0
      ? null
      : { start: 0, end: asset.pageCount, unit: "page" };
  }
  if (asset.durationMs === null || asset.durationMs <= 0) return null;
  return { start: 0, end: asset.durationMs, unit: "time" };
}

function trimmedRange(asset: AssetJson, startText: string, endText: string): Range | null {
  const full = fullRange(asset);
  if (full === null) return null;
  const start = Number(startText);
  const end = Number(endText);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) return null;
  const range: Range =
    full.unit === "page"
      ? { start, end, unit: "page" }
      : { start: start * 1000, end: end * 1000, unit: "time" };
  return range.end > full.end ? null : range;
}

function describe(cause: unknown): string {
  if (cause instanceof ApiError) return cause.message;
  if (cause instanceof Error) return cause.message;
  return "Something went wrong";
}

export default function NewReelScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const assets = useQuery({
    queryKey: ["assets"],
    queryFn: api.listAssets,
    refetchInterval: (query) =>
      query.state.data?.assets.some(
        (asset) => asset.status !== "ready" && asset.status !== "failed",
      )
        ? 1000
        : false,
  });
  const rows = useMemo(() => assets.data?.assets ?? [], [assets.data]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<FeedMode>("cover");
  const [budgetMinutes, setBudgetMinutes] = useState<number>(10);
  const [showTrim, setShowTrim] = useState(false);
  const [trimStart, setTrimStart] = useState("0");
  const [trimEnd, setTrimEnd] = useState("");
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<PendingBuild>(null);
  const navigated = useRef<string | null>(null);

  const selected = rows.filter((asset) => selectedIds.includes(asset.id));
  const single = selected.length === 1 ? selected[0] : undefined;
  const primary = selected[0];
  const hasPages = selected.some((asset) => asset.kind === "document");
  const trimPage = single?.kind === "document";
  const allReady = selected.length > 0 && selected.every((asset) => asset.status === "ready");
  const preparing = selected.some(
    (asset) => asset.status !== "ready" && asset.status !== "failed",
  );
  const trimMax =
    single === undefined
      ? 0
      : trimPage
        ? (single.pageCount ?? 0)
        : Math.floor((single.durationMs ?? 0) / 1000);

  const defaultName =
    selected.length === 0
      ? "Reel"
      : selected.length === 1 && primary !== undefined
        ? assetName(primary)
        : primary !== undefined
          ? `${assetName(primary)} + ${selected.length - 1}`
          : "Reel";

  useEffect(() => {
    if (!hasPages || mode === "cover") return;
    setMode("cover");
  }, [hasPages, mode]);

  const singleId = single?.id;
  const singleStatus = single?.status;
  useEffect(() => {
    if (single === undefined) return;
    const full = fullRange(single);
    if (full === null) return;
    setTrimStart(full.unit === "time" ? "0" : String(full.start));
    setTrimEnd(
      full.unit === "time"
        ? String(Math.max(1, Math.floor(full.end / 1000)))
        : String(full.end),
    );
    setShowTrim(false);
  }, [singleId, singleStatus]);

  const sources = useMemo<FeedSourceInput[] | null>(() => {
    if (selected.length === 0) return null;
    const useTrim = single !== undefined && showTrim;
    const result: FeedSourceInput[] = [];
    for (const asset of selected) {
      const range = useTrim
        ? trimmedRange(asset, trimStart, trimEnd)
        : fullRange(asset);
      if (range === null) return null;
      result.push({ assetId: asset.id, ranges: [range] });
    }
    return result;
  }, [selected, single, showTrim, trimStart, trimEnd]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (needle.length === 0) return rows;
    return rows.filter(
      (asset) =>
        assetName(asset).toLowerCase().includes(needle) ||
        asset.kind.includes(needle) ||
        asset.uri.toLowerCase().includes(needle),
    );
  }, [rows, search]);

  const invalidateAssets = () => queryClient.invalidateQueries({ queryKey: ["assets"] });

  const toggle = (id: string) => {
    setError(null);
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  };

  const pickMedia = async () => {
    setError(null);
    setUploading(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          "image/*",
          "video/*",
          "audio/*",
          "application/pdf",
          "text/plain",
          "text/markdown",
        ],
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;

      const created: string[] = [];
      for (const file of result.assets) {
        const uploaded = await api.uploadAsset({
          uri: file.uri,
          name: file.name,
          type: file.mimeType ?? "application/octet-stream",
          file: (file as { file?: Blob }).file,
        });
        created.push(uploaded.id);
      }

      if (created.length > 0) {
        setSelectedIds((current) => [...new Set([...current, ...created])]);
      }
      invalidateAssets();
    } catch (cause) {
      setError(describe(cause));
    } finally {
      setUploading(false);
    }
  };

  const addUrl = useMutation({
    mutationFn: () => api.createAsset({ uri: url.trim() }),
    onSuccess: (asset) => {
      setUrl("");
      setSheet(null);
      setSelectedIds([asset.id]);
      setError(null);
      invalidateAssets();
    },
    onError: (cause) => setError(describe(cause)),
  });

  const addRss = useMutation({
    mutationFn: () => api.ingestFeed(url.trim(), 6),
    onSuccess: (result) => {
      setUrl("");
      setSheet(null);
      setSelectedIds((current) => [
        ...new Set([...current, ...result.assets.map((asset) => asset.id)]),
      ]);
      setError(null);
      invalidateAssets();
    },
    onError: (cause) => setError(describe(cause)),
  });

  const addNote = useMutation({
    mutationFn: () => api.createAsset({ kind: "note", uri: note.trim() }),
    onSuccess: (asset) => {
      setNote("");
      setSheet(null);
      setSelectedIds([asset.id]);
      setError(null);
      invalidateAssets();
    },
    onError: (cause) => setError(describe(cause)),
  });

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
    router.replace({ pathname: "/session/[id]", params: { id: buildId, mode: route } });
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

  const create = useMutation({
    mutationFn: async () => {
      if (sources === null) throw new Error("Sources are not ready");
      const feed = await api.createFeed({
        name: name.trim() || defaultName,
        defaultMode: mode,
        sources,
      });
      const build = await api.createBuild(
        feed.id,
        mode === "extract" ? { budgetMs: budgetMinutes * 60_000 } : {},
      );
      return { build, route: (mode === "extract" ? "skim" : "finish") as StartRoute };
    },
    onSuccess: ({ build, route }) => {
      queryClient.invalidateQueries({ queryKey: ["feeds"] });
      setError(null);
      if (build.status === "ready") {
        openSession(build.id, route);
      } else if (build.status === "failed") {
        setError(build.error ?? "failed");
      } else {
        setPending({ id: build.id, route });
      }
    },
    onError: (cause) => setError(describe(cause)),
  });

  const canCreate =
    allReady && sources !== null && !create.isPending && !uploading && pending === null;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.back}>Back</Text>
        </Pressable>
        <Text style={styles.title}>New reel</Text>
      </View>

      <Text style={styles.section}>Media</Text>
      <Pressable
        onPress={pickMedia}
        disabled={uploading}
        style={({ pressed }) => [
          styles.upload,
          pressed ? styles.pressed : null,
          uploading ? styles.disabled : null,
        ]}
      >
        <Text style={styles.uploadLabel}>{uploading ? "Uploading" : "Upload media"}</Text>
        <Text style={styles.uploadHint}>Photo, video, audio, PDF, text</Text>
      </Pressable>
      <Row label="Paste link" onPress={() => { setError(null); setSheet("url"); }} />
      <Row label="RSS feed" onPress={() => { setError(null); setSheet("rss"); }} />
      <Row label="Write note" onPress={() => { setError(null); setSheet("note"); }} last />

      <Text style={styles.section}>Library</Text>
      <View style={styles.searchRow}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search"
          placeholderTextColor={color.muted}
          style={styles.search}
          returnKeyType="search"
        />
      </View>
      <Hairline />
      {filtered.map((asset) => {
        const isSelected = selectedIds.includes(asset.id);
        const value = isSelected
          ? "Selected"
          : asset.status === "ready"
            ? extentValue(asset)
            : asset.error === null
              ? asset.status
              : `${asset.status} · ${asset.error}`;
        return (
          <Row
            key={asset.id}
            label={assetName(asset)}
            value={value}
            onPress={() => toggle(asset.id)}
          />
        );
      })}
      {filtered.length === 0 ? <Row label="No media" disabled last /> : <Hairline />}

      {selected.length === 0 ? null : (
        <>
          <Text style={styles.section}>Reel</Text>
          <View style={styles.inputRow}>
            <Text style={styles.inputLabel}>Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={defaultName}
              placeholderTextColor={color.muted}
              returnKeyType="done"
              style={styles.input}
            />
          </View>
          <Hairline />
          {single === undefined ? null : (
            <>
              <Row
                label="Trim"
                value={showTrim ? (trimPage ? "Pages" : "Seconds") : "Full source"}
                onPress={() => setShowTrim((value) => !value)}
              />
              {showTrim ? (
                <>
                  <RangeRow
                    label="Start"
                    value={trimStart}
                    unit={trimPage ? "page" : "seconds"}
                    onChangeText={setTrimStart}
                  />
                  <RangeRow
                    label="End"
                    value={trimEnd}
                    unit={trimPage ? "page" : "seconds"}
                    onChangeText={setTrimEnd}
                  />
                  <Text style={styles.bounds}>
                    {trimPage
                      ? `${trimMax} pages`
                      : `${trimMax} seconds · ${extentValue(single)}`}
                  </Text>
                </>
              ) : null}
              <Hairline />
            </>
          )}

          <Text style={styles.section}>Mode</Text>
          <ModeSelector
            options={[
              { value: "cover" as const, label: "Finish" },
              { value: "extract" as const, label: "Skim", disabled: hasPages },
            ]}
            value={mode}
            onChange={setMode}
          />
          <Hairline />
          {mode === "extract" ? (
            <>
              <ModeSelector
                options={BUDGETS.map((minutes) => ({ value: minutes, label: `${minutes} min` }))}
                value={budgetMinutes}
                onChange={setBudgetMinutes}
                trailing="Budget"
              />
              <Hairline />
            </>
          ) : null}

          <Pressable
            disabled={!canCreate}
            onPress={() => {
              setError(null);
              create.mutate();
            }}
            style={({ pressed }) => [
              styles.create,
              pressed ? styles.pressed : null,
              canCreate ? null : styles.disabled,
            ]}
          >
            <Text style={styles.createLabel}>
              {create.isPending || pending !== null
                ? "Creating"
                : preparing
                  ? "Preparing"
                  : "Create reel"}
            </Text>
          </Pressable>
        </>
      )}

      <Sheet visible={sheet === "url"} onClose={() => setSheet(null)}>
        <View style={styles.inputRow}>
          <Text style={styles.inputLabel}>URL</Text>
          <TextInput
            value={url}
            onChangeText={setUrl}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://"
            placeholderTextColor={color.muted}
            style={styles.input}
          />
        </View>
        <Hairline />
        <Row
          label={addUrl.isPending ? "Adding" : "Add source"}
          onPress={() => url.trim().length > 0 && addUrl.mutate()}
          last
        />
      </Sheet>

      <Sheet visible={sheet === "rss"} onClose={() => setSheet(null)}>
        <View style={styles.inputRow}>
          <Text style={styles.inputLabel}>Feed</Text>
          <TextInput
            value={url}
            onChangeText={setUrl}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://"
            placeholderTextColor={color.muted}
            style={styles.input}
          />
        </View>
        <Hairline />
        <Row
          label={addRss.isPending ? "Adding" : "Add feed"}
          onPress={() => url.trim().length > 0 && addRss.mutate()}
          last
        />
      </Sheet>

      <Sheet visible={sheet === "note"} onClose={() => setSheet(null)}>
        <View style={styles.noteRow}>
          <TextInput
            value={note}
            onChangeText={setNote}
            autoFocus
            multiline
            placeholder="Note"
            placeholderTextColor={color.muted}
            style={styles.noteInput}
            textAlignVertical="top"
          />
        </View>
        <Hairline />
        <Row
          label={addNote.isPending ? "Creating" : "Create note"}
          onPress={() => note.trim().length > 0 && addNote.mutate()}
          last
        />
      </Sheet>

      {error === null ? null : <Text style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.paper,
  },
  content: {
    paddingBottom: space.xl,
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
  upload: {
    marginHorizontal: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.hairline,
    borderRadius: 2,
  },
  uploadLabel: {
    color: color.ink,
    fontSize: type.body,
    fontWeight: "600",
  },
  uploadHint: {
    marginTop: 4,
    color: color.muted,
    fontSize: type.meta,
  },
  searchRow: {
    height: 44,
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  search: {
    color: color.ink,
    fontSize: type.body,
  },
  bounds: {
    color: color.muted,
    fontSize: type.meta,
    paddingHorizontal: space.md,
    paddingBottom: space.xs,
  },
  create: {
    height: 48,
    justifyContent: "center",
    alignItems: "center",
    marginHorizontal: space.md,
    marginTop: space.md,
    backgroundColor: color.ink,
    borderRadius: 2,
  },
  createLabel: {
    color: color.paper,
    fontSize: type.body,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.55,
  },
  disabled: {
    opacity: 0.35,
  },
  error: {
    color: color.state,
    fontSize: type.meta,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
  inputRow: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
  },
  inputLabel: {
    color: color.muted,
    fontSize: type.body,
    marginRight: space.md,
  },
  input: {
    flex: 1,
    color: color.ink,
    fontSize: type.body,
    textAlign: "right",
  },
  noteRow: {
    padding: space.md,
  },
  noteInput: {
    minHeight: 96,
    color: color.ink,
    fontSize: type.body,
  },
});
