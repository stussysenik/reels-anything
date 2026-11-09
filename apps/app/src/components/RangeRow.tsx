import { StyleSheet, Text, TextInput, View } from "react-native";
import { color, space, type } from "@reels/ui";

type RangeRowProps = {
  label: string;
  value: string;
  unit: string;
  onChangeText: (value: string) => void;
};

export function RangeRow({ label, value, unit, onChangeText }: RangeRowProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType="number-pad"
        returnKeyType="done"
        style={styles.input}
        placeholderTextColor={color.muted}
      />
      <Text style={styles.unit}>{unit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
  },
  label: {
    color: color.ink,
    fontSize: type.body,
  },
  input: {
    flex: 1,
    marginLeft: space.md,
    color: color.ink,
    fontSize: type.body,
    textAlign: "right",
  },
  unit: {
    width: 52,
    color: color.muted,
    fontSize: type.meta,
    textAlign: "right",
  },
});
