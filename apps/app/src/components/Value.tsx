import { StyleSheet, Text } from "react-native";
import { color, type } from "@reels/ui";

export function Value({ children }: { children: string }) {
  return (
    <Text style={styles.value} numberOfLines={1}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  value: {
    color: color.muted,
    fontSize: type.meta,
    textAlign: "right",
  },
});
