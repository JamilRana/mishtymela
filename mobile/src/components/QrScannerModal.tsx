import React, { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, Vibration, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { COLORS } from "@/theme/tokens";

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Called for every scanned code. Returns what to show the cashier. The scanner stays open for the next item. */
  onCode: (code: string) => { ok: boolean; message: string };
}

export function QrScannerModal({ visible, onClose, onCode }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const last = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const handleScan = ({ data }: { data: string }) => {
    const now = Date.now();
    if (data === last.current.code && now - last.current.at < 1500) return; // the camera sees the same QR many times
    last.current = { code: data, at: now };
    const result = onCode(data);
    setFeedback(result);
    Vibration.vibrate(result.ok ? 40 : [0, 80, 60, 80]);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={handleScan}
          />
        ) : (
          <View style={styles.center}>
            <Text style={styles.text}>QR কোড স্ক্যান করতে ক্যামেরার অনুমতি দিন।</Text>
            <Pressable style={styles.btn} onPress={() => void requestPermission()}>
              <Text style={styles.btnText}>অনুমতি দিন</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.frame} pointerEvents="none" />

        {feedback && (
          <View style={[styles.feedback, { backgroundColor: feedback.ok ? COLORS.green : COLORS.red }]}>
            <Text style={styles.feedbackText}>{feedback.message}</Text>
          </View>
        )}

        <Pressable style={styles.close} onPress={onClose} accessibilityLabel="বন্ধ করুন">
          <Text style={styles.closeText}>শেষ করুন</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  text: { color: "#fff", fontSize: 15, textAlign: "center" },
  btn: { minHeight: 48, paddingHorizontal: 24, borderRadius: 10, backgroundColor: COLORS.accent, alignItems: "center", justifyContent: "center" },
  btnText: { color: COLORS.accentInk, fontSize: 15, fontWeight: "800" },
  frame: { position: "absolute", top: "22%", left: "15%", right: "15%", aspectRatio: 1, borderWidth: 2, borderColor: "rgba(255,255,255,0.8)", borderRadius: 12 },
  feedback: { position: "absolute", left: 16, right: 16, bottom: 110, padding: 14, borderRadius: 10 },
  feedbackText: { color: "#fff", fontSize: 15, fontWeight: "700", textAlign: "center" },
  close: { position: "absolute", left: 16, right: 16, bottom: 36, minHeight: 52, borderRadius: 12, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  closeText: { color: "#111", fontSize: 16, fontWeight: "800" },
});
