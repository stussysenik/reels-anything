import { StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, space, type } from "@reels/ui";

export default function FeedScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Feed</Text>
        <Text style={styles.value}>{id}</Text>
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
    paddingHorizontal: space.md,
    paddingTop: space.md,
  },
  title: {
    color: color.ink,
    fontSize: type.title,
    fontWeight: "600",
  },
  value: {
    marginTop: space.xs,
    color: color.muted,
    fontSize: type.meta,
  },
});
