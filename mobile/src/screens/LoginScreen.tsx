import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useAuthStore } from "@/stores/authStore";
import { useSyncStore } from "@/services/syncEngine";
import { COLORS } from "@/theme/tokens";

export function LoginScreen() {
  const { apiUrl, setApiUrl, loginSuccess } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [serverUrl, setServerUrl] = useState(apiUrl);
  const [showServer, setShowServer] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError("ইমেইল এবং পাসওয়ার্ড দিন।");
      return;
    }
    setError(null);
    setLoading(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const cleanUrl = serverUrl.trim().replace(/\/+$/, "");
      await setApiUrl(cleanUrl);
      const res = await fetch(`${cleanUrl}/api/mobile/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
        signal: controller.signal,
      });
      const text = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(text);
      } catch {
        // The server answered, but not with JSON (for example a web page). Say so, with the status.
      }
      if (!data) {
        setError(`সার্ভার ঠিক উত্তর দেয়নি (HTTP ${res.status})। সার্ভার URL ও ডিপ্লয়মেন্ট পরীক্ষা করুন।`);
        setLoading(false);
        return;
      }
      if (!res.ok || !data.success) {
        setError(data.error || "লগইন ব্যর্থ হয়েছে।");
        setLoading(false);
        return;
      }
      await loginSuccess({
        token: data.token,
        expiresAt: data.expiresAt,
        user: data.user,
        organization: data.organization,
      });
      await useSyncStore.getState().syncNow();
    } catch (e: any) {
      setError(
        e?.name === "AbortError"
          ? "সার্ভার ২০ সেকেন্ডেও সাড়া দেয়নি। আবার চেষ্টা করুন।"
          : "ইন্টারনেট নেই, অথবা সার্ভারে পৌঁছানো যাচ্ছে না। সংযোগ ও সার্ভার URL পরীক্ষা করুন।"
      );
      setLoading(false);
    } finally {
      clearTimeout(timer);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.brandRow}>
            <View style={styles.monogram}>
              <Text style={styles.monogramText}>মি</Text>
            </View>
            <View>
              <Text style={styles.title}>মিষ্টি মেলা POS</Text>
              <Text style={styles.subtitle}>অফলাইন ক্যাশ কাউন্টার (৭ দিনের সেশন)</Text>
            </View>
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <Text style={styles.label}>ইমেইল</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="staff@sweetshop.com"
            placeholderTextColor={COLORS.ink3}
          />

          <Text style={styles.label}>পাসওয়ার্ড</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor={COLORS.ink3}
          />

          <Pressable
            style={styles.serverToggle}
            onPress={() => setShowServer((v) => !v)}
          >
            <Text style={styles.serverToggleText}>
              {showServer ? "সার্ভার URL লুকান" : "সার্ভার URL পরিবর্তন করুন"}
            </Text>
          </Pressable>

          {showServer && (
            <View style={{ marginBottom: 12 }}>
              <Text style={styles.label}>API সার্ভার URL</Text>
              <TextInput
                style={styles.input}
                value={serverUrl}
                onChangeText={setServerUrl}
                autoCapitalize="none"
                placeholder="https://mishtymela.vercel.app"
                placeholderTextColor={COLORS.ink3}
              />
            </View>
          )}

          <Pressable
            style={[styles.btn, loading && { opacity: 0.6 }]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.accentInk} />
            ) : (
              <Text style={styles.btnText}>সাইন ইন করুন</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 20 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.rule,
    padding: 20,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 },
  monogram: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  monogramText: { color: COLORS.accentInk, fontWeight: "800", fontSize: 18 },
  title: { fontSize: 20, fontWeight: "800", color: COLORS.ink },
  subtitle: { fontSize: 12, color: COLORS.ink3, marginTop: 2 },
  errorBox: {
    backgroundColor: COLORS.redSoft,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { color: COLORS.red, fontSize: 12, fontWeight: "600" },
  label: { fontSize: 13, fontWeight: "700", color: COLORS.ink, marginBottom: 6 },
  input: {
    height: 46,
    backgroundColor: COLORS.well,
    borderWidth: 1,
    borderColor: COLORS.ruleStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    color: COLORS.ink,
    marginBottom: 14,
  },
  serverToggle: { alignSelf: "flex-start", marginBottom: 12 },
  serverToggleText: { fontSize: 12, color: COLORS.accent, fontWeight: "600" },
  btn: {
    height: 48,
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  btnText: { color: COLORS.accentInk, fontSize: 15, fontWeight: "700" },
});
