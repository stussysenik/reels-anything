import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, space, type } from "@reels/ui";
import { Row } from "@/components/Row";

export default function FeedsScreen() {
  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Feeds</Text>
      </View>
      <View>
        <Row label="Add feed" last />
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
    paddingBottom: space.sm,
  },
  title: {
    color: color.ink,
    fontSize: type.title,
    fontWeight: "600",
  },
});
