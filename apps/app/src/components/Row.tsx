import { Pressable, StyleSheet, Text, View } from "react-native";
import { color, space, type } from "@reels/ui";

type RowProps = {
  label: string;
  value?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  last?: boolean;
  disabled?: boolean;
};

export function Row({ label, value, onPress, onLongPress, last = false, disabled = false }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      {value === undefined ? null : (
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      )}
      {last ? null : <View style={styles.hairline} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.md,
  },
  pressed: {
    opacity: 0.55,
  },
  disabled: {
    opacity: 0.35,
  },
  label: {
    flexShrink: 1,
    color: color.ink,
    fontSize: type.body,
  },
  value: {
    marginLeft: space.sm,
    color: color.muted,
    fontSize: type.meta,
  },
  hairline: {
    position: "absolute",
    left: space.md,
    right: space.md,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.hairline,
  },
});
