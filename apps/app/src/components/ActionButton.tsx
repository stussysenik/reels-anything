import { Pressable, StyleSheet, Text, View } from "react-native";
import { radius, reel, reelType } from "@reels/ui";

type ActionButtonProps = {
  glyph: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
};

export function ActionButton({
  glyph,
  label,
  onPress,
  disabled = false,
  active = false,
}: ActionButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.wrap,
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <View style={[styles.circle, active ? styles.circleActive : null]}>
        <Text style={styles.glyph}>{glyph}</Text>
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    width: 58,
    paddingVertical: 4,
  },
  pressed: {
    opacity: 0.55,
  },
  disabled: {
    opacity: 0.35,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: reel.control,
    borderWidth: 1,
    borderColor: reel.line,
  },
  circleActive: {
    backgroundColor: reel.controlPressed,
  },
  glyph: {
    color: reel.text,
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 20,
  },
  label: {
    marginTop: 5,
    color: reel.text,
    fontSize: reelType.meta,
    fontWeight: "600",
    textShadowColor: "rgba(0,0,0,0.65)",
    textShadowRadius: 6,
  },
});
