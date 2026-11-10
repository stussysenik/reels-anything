import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, space, type } from "@reels/ui";
import { api, ApiError, type FeedMode } from "@/api";
import { assetName, extentValue } from "@/format";
import { Hairline } from "@/components/Hairline";
import { ModeSelector } from "@/components/ModeSelector";
import { RangeRow } from "@/components/RangeRow";
import { Row } from "@/components/Row";
import { Sheet } from "@/components/Sheet";

type SheetKind = "url" | "note" | null;
const BUDGETS = [3, 10, 30, 60] as const;
const MODES = [
  { value: "cover" as const, label: "Finish" },
  { value: "extract" as const, label: "Skim" },
];

export default function AddFeedScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const assets = useQuery({ queryKey: ["assets"], queryFn: api.listAssets, refetchInterval: 1000 });
  const rows = useMemo(() => assets.data?.assets ?? [], [assets.data]);

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [mode, setMode] = useState<FeedMode>("cover");
  const [budgetMinutes, setBudgetMinutes] = useState<number>(10);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const selected = rows.find((asset) => asset.id === selectedId);
  const unit: "time" | "page" = selected?.kind === "document" ? "page" : "time";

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

  useEffect(() => {
    if (selected?.status !== "ready" || start.length > 0) return;
    if (selected.kind === "document") {
      setStart("0");
      setEnd(String(selected.pageCount ?? 0));
    } else {
      setStart("0");
      setEnd(String(Math.floor((selected.durationMs ?? 0) / 1000)));
    }
  }, [selected, start.length]);

  const invalidateAssets = () => queryClient.invalidateQueries({ queryKey: ["assets"] });

  const addUrl = useMutation({
    mutationFn: () => api.createAsset({ uri: url.trim() }),
    onSuccess: (asset) => {
      setUrl("");
      setSheet(null);
      setSelectedId(asset.id);
      setStart("");
      setEnd("");
      invalidateAssets();
    },
    onError: (cause) => setError(cause instanceof ApiError ? cause.code : "internal"),
  });

  const addNote = useMutation({
    mutationFn: () => api.createAsset({ kind: "note", uri: note.trim() }),
    onSuccess: (asset) => {
      setNote("");
      setSheet(null);
      setSelectedId(asset.id);
      setStart("");
      setEnd("");
      invalidateAssets();
    },
    onError: (cause) => setError(cause instanceof ApiError ? cause.code : "internal"),
  });

  const build = useMutation({
    mutationFn: async () => {
      if (selected === undefined) throw new Error("no source");
      const ranges = [
        {
          start: unit === "time" ? Number(start) * 1000 : Number(start),
          end: unit === "time" ? Number(end) * 1000 : Number(end),
          unit,
        },
      ];
      const feed = await api.createFeed({
        name: assetName(selected).slice(0, 80) || "Feed",
        defaultMode: mode,
        sources: [{ assetId: selected.id, ranges }],
      });
      return api.createBuild(feed.id, mode === "extract" ? { budgetMs: budgetMinutes * 60_000 } : {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["feeds"] });
      router.replace("/");
    },
    onError: (cause) => setError(cause instanceof ApiError ? cause.code : "internal"),
  });

  const bounds = selected === undefined ? 0 : unit === "page" ? (selected.pageCount ?? 0) : Math.floor((selected.durationMs ?? 0) / 1000);
  const rangeOk =
    Number.isInteger(Number(start)) &&
    Number.isInteger(Number(end)) &&
    Number(end) > Number(start) &&
    Number(end) <= bounds;
  const canBuild = selected?.status === "ready" && rangeOk && !build.isPending;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top }]} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.back}>Back</Text>
        </Pressable>
        <Text style={styles.title}>Add feed</Text>
      </View>

      <Text style={styles.section}>Sources</Text>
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
      {filtered.map((asset) => (
        <Row
          key={asset.id}
          label={assetName(asset)}
          value={
            asset.id === selectedId
              ? `${asset.status} · selected`
              : asset.status === "ready"
                ? extentValue(asset)
                : asset.status
          }
          onPress={() => {
            setSelectedId(asset.id);
            setStart("");
            setEnd("");
            setError(null);
          }}
        />
      ))}
      <Row label="Add sources" onPress={() => { setError(null); setSheet("url"); }} />
      <Row label="Create note" onPress={() => { setError(null); setSheet("note"); }} last />

      {selected === undefined ? null : (
        <>
          <Text style={styles.section}>Range</Text>
          <RangeRow
            label="Start"
            value={start}
            unit={unit === "time" ? "seconds" : "page"}
            onChangeText={setStart}
          />
          <RangeRow
            label="End"
            value={end}
            unit={unit === "time" ? "seconds" : "page"}
            onChangeText={setEnd}
          />
          <Hairline />
        </>
      )}

      <Text style={styles.section}>Mode</Text>
      <ModeSelector options={MODES} value={mode} onChange={setMode} />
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
        disabled={!canBuild}
        onPress={() => {
          setError(null);
          build.mutate();
        }}
        style={({ pressed }) => [styles.build, pressed ? styles.pressed : null, canBuild ? null : styles.disabled]}
      >
        <Text style={styles.buildLabel}>{build.isPending ? "Building" : "Build"}</Text>
      </Pressable>
      {error === null ? null : <Text style={styles.error}>{error}</Text>}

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
  searchRow: {
    height: 44,
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  search: {
    color: color.ink,
    fontSize: type.body,
  },
  build: {
    height: 44,
    justifyContent: "center",
    paddingHorizontal: space.md,
    marginTop: space.md,
  },
  buildLabel: {
    color: color.ink,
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
    paddingTop: space.xs,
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
