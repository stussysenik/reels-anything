import { FlatList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { color, space, type } from "@reels/ui";
import { api } from "@/api";
import { Row } from "@/components/Row";
import { assetName, extentValue, KIND_LABEL } from "@/format";

export default function MediaScreen() {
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
  const rows = assets.data?.assets ?? [];

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Media</Text>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(asset) => asset.id}
        renderItem={({ item }) => (
          <Row
            label={assetName(item)}
            value={`${KIND_LABEL[item.kind]} · ${item.status} · ${extentValue(item)}`}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.paper,
  },
  header: {
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  title: {
    color: color.ink,
    fontSize: type.title,
    fontWeight: "600",
  },
});
