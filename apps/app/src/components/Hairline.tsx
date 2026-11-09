import { StyleSheet, View } from "react-native";
import { color } from "@reels/ui";

export function Hairline() {
  return <View style={styles.hairline} />;
}

const styles = StyleSheet.create({
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.hairline,
  },
});
