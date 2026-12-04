import { StyleSheet, Text, useColorScheme, View } from "react-native";
import { getTheme } from "@/theme";

// Placeholder home screen for the scaffold (#30). The participant flow (#32–#34) replaces it.
export function HomeScreen() {
  const theme = getTheme(useColorScheme());
  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>
        BuddyUp
      </Text>
      <Text style={[styles.tagline, { color: theme.muted }]}>Got a plan? Find people to do it with.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  title: { fontSize: 34, fontWeight: "800" },
  tagline: { marginTop: 8, fontSize: 17, textAlign: "center" },
});
