import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { color, space } from "@reels/ui";

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
};

export function Sheet({ visible, onClose, children }: SheetProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.fill}
      >
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.panel} onPress={() => {}}>
            <View style={styles.grip} />
            {children}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(17,17,17,0.24)",
  },
  panel: {
    backgroundColor: color.paper,
    borderTopColor: color.hairline,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: space.xl,
  },
  grip: {
    alignSelf: "center",
    width: 28,
    height: 2,
    marginTop: space.xs,
    marginBottom: space.xs,
    backgroundColor: color.hairline,
  },
});
