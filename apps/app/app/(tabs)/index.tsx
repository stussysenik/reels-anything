import { useState } from "react";
import { FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, space, type } from "@reels/ui";
import { api, ApiError, type FeedListItem } from "@/api";
import { formatDate } from "@/format";
import { Hairline } from "@/components/Hairline";
import { Row } from "@/components/Row";
import { Sheet } from "@/components/Sheet";

type Action = { feed: FeedListItem; step: "menu" | "rename" | "delete" } | null;

export default function ReelsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const feeds = useQuery({
    queryKey: ["feeds"],
    queryFn: api.listFeeds,
    refetchInterval: (query) => {
      const rows = query.state.data?.feeds;
      return rows?.some((feed) => feed.buildStatus === "queued" || feed.buildStatus === "generating")
        ? 1500
        : false;
    },
  });
  const [action, setAction] = useState<Action>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["feeds"] });

  const rename = useMutation({
    mutationFn: ({ id, value }: { id: string; value: string }) => api.patchFeed(id, { name: value }),
    onSuccess: () => {
      setAction(null);
      refresh();
    },
    onError: (cause) => setError(cause instanceof ApiError ? cause.code : "internal"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteFeed(id),
    onSuccess: () => {
      setAction(null);
      refresh();
    },
    onError: (cause) => setError(cause instanceof ApiError ? cause.code : "internal"),
  });

  const duplicate = useMutation({
    mutationFn: (feed: FeedListItem) =>
      api.duplicateFeed(feed.id, { mode: "extract", budgetMs: 10 * 60 * 1000 }),
    onSuccess: refresh,
    onError: (cause) => setError(cause instanceof ApiError ? cause.code : "internal"),
  });

  const openReel = (feed: FeedListItem) => {
    if (feed.readyBuildId !== null) {
      router.push({
        pathname: "/session/[id]",
        params: {
          id: feed.readyBuildId,
          mode: feed.defaultMode === "extract" ? "skim" : "finish",
        },
      });
      return;
    }
    router.push(`/feed/${feed.id}`);
  };

  const openDetails = (feed: FeedListItem) => {
    setAction(null);
    router.push(`/feed/${feed.id}`);
  };

  const rows = feeds.data?.feeds ?? [];
  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Reels</Text>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(feed) => feed.id}
        renderItem={({ item }) => (
          <Row
            label={item.name}
            value={
              item.buildStatus === "queued" || item.buildStatus === "generating"
                ? "Generating"
                : item.buildStatus === "failed" && item.readyBuildId === null
                  ? "Failed"
                  : item.slideCount > 0
                    ? `${formatDate(item.createdAt)} · ${item.slideCount}`
                    : formatDate(item.createdAt)
            }
            onPress={() => openReel(item)}
            onLongPress={() => {
              setError(null);
              setName(item.name);
              setAction({ feed: item, step: "menu" });
            }}
          />
        )}
        ListFooterComponent={
          <Row label="New reel" onPress={() => router.push("/add")} last />
        }
      />
      <Sheet
        visible={action !== null}
        onClose={() => {
          setAction(null);
          setError(null);
        }}
      >
        {action?.step === "menu" ? (
          <View>
            <Row label="Details" onPress={() => openDetails(action.feed)} />
            <Row
              label="Rename"
              onPress={() => setAction({ feed: action.feed, step: "rename" })}
            />
            <Row
              label="Duplicate shorter"
              onPress={() => {
                duplicate.mutate(action.feed);
                setAction(null);
              }}
            />
            <Row
              label="Delete"
              onPress={() => setAction({ feed: action.feed, step: "delete" })}
              last
            />
          </View>
        ) : null}
        {action?.step === "rename" ? (
          <View>
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                autoFocus
                returnKeyType="done"
                style={styles.input}
                onSubmitEditing={() =>
                  name.trim().length > 0 && rename.mutate({ id: action.feed.id, value: name.trim() })
                }
              />
            </View>
            <Hairline />
            <Row
              label={rename.isPending ? "Saving" : "Save"}
              onPress={() =>
                name.trim().length > 0 && rename.mutate({ id: action.feed.id, value: name.trim() })
              }
              last
            />
          </View>
        ) : null}
        {action?.step === "delete" ? (
          <View>
            <Row label={action.feed.name} value="Archives" />
            <Hairline />
            <Row label={remove.isPending ? "Deleting" : "Delete"} onPress={() => remove.mutate(action.feed.id)} last />
          </View>
        ) : null}
        {error === null ? null : (
          <View style={styles.errorRow}>
            <Text style={styles.error}>{error}</Text>
          </View>
        )}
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
    justifyContent: "space-between",
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  title: {
    color: color.ink,
    fontSize: type.title,
    fontWeight: "600",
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
  errorRow: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
  error: {
    color: color.state,
    fontSize: type.meta,
  },
});
