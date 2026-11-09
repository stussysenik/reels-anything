import { Pressable, StyleSheet, Text, View } from "react-native";
import { color, space, type } from "@reels/ui";

type Option<T extends string | number> = {
  value: T;
  label: string;
  disabled?: boolean;
};

type ModeSelectorProps<T extends string | number> = {
  options: ReadonlyArray<Option<T>>;
  value: T;
  onChange: (value: T) => void;
  trailing?: string;
};

export function ModeSelector<T extends string | number>({
  options,
  value,
  onChange,
  trailing,
}: ModeSelectorProps<T>) {
  return (
    <View style={styles.row}>
      {options.map((option) => {
        const active = option.value === value;
        const disabled = option.disabled === true;
        return (
          <Pressable
            key={String(option.value)}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={styles.option}
          >
            <Text
              style={[styles.label, active ? styles.active : null, disabled ? styles.disabled : null]}
            >
              {option.label}
            </Text>
            <View style={[styles.underline, active ? styles.underlineActive : null]} />
          </Pressable>
        );
      })}
      {trailing === undefined ? null : <Text style={styles.trailing}>{trailing}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
  },
  option: {
    marginRight: space.lg,
    paddingVertical: space.sm,
  },
  label: {
    color: color.muted,
    fontSize: type.body,
  },
  active: {
    color: color.ink,
  },
  disabled: {
    opacity: 0.35,
  },
  underline: {
    height: 1,
    marginTop: 6,
    backgroundColor: "transparent",
  },
  underlineActive: {
    backgroundColor: color.ink,
  },
  trailing: {
    marginLeft: "auto",
    color: color.muted,
    fontSize: type.meta,
  },
});
