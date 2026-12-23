import { useState } from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from "react-native";

import {
  repository,
  setJamendoKey,
  setWifiOnly,
  toggleGenre,
} from "../app/services";
import { showToast, useSettings } from "../app/stores";
import { GENRES } from "../domain/genres";
import { Button, Chip, Text } from "../ui/base";
import { DetailScreen } from "../ui/Screen";
import { colours, fonts, GUTTER } from "../ui/theme";

export function SettingsScreen() {
  const { wifiOnly, genres, jamendoKey } = useSettings();
  const [key, setKey] = useState("");
  const saveKey = async () => {
    await setJamendoKey(key);
    setKey("");
    showToast("Jamendo client ID saved on this phone");
  };
  return (
    <DetailScreen title="Settings">
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="item">Download on Wi-Fi only</Text>
            <Text variant="detail">
              On mobile data, downloads wait until you're back on Wi-Fi.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Download on Wi-Fi only"
            testID="wifi-only"
            value={wifiOnly}
            onValueChange={(value) => void setWifiOnly(value)}
            trackColor={{ false: colours.line, true: colours.amberDeep }}
            thumbColor={wifiOnly ? colours.amber : colours.muted}
          />
        </View>

        <View style={styles.section}>
          <Text variant="heading">Genres you like</Text>
          <View style={styles.chips}>
            {GENRES.map((genre) => (
              <Chip
                key={genre.id}
                label={genre.name}
                selected={genres.includes(genre.id)}
                onPress={() => toggleGenre(genre.id)}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="heading">Jamendo</Text>
          <Text style={{ color: colours.muted }}>
            {jamendoKey
              ? "Connected. Jamendo tracks appear in search and genres."
              : "Add a free client ID from Jamendo to search its catalogue and download the tracks its artists allow."}
          </Text>
          <TextInput
            value={key}
            onChangeText={setKey}
            placeholder="Client ID"
            placeholderTextColor={colours.muted}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Jamendo client ID"
            selectionColor={colours.amber}
            style={styles.input}
          />
          <View style={styles.chips}>
            <Button
              label="Save"
              disabled={key.trim() === ""}
              onPress={() => void saveKey()}
            />
            {jamendoKey ? (
              <Button
                label="Remove"
                tone="quiet"
                onPress={() => void setJamendoKey("")}
              />
            ) : (
              <Button
                label="Get a client ID"
                tone="quiet"
                onPress={() =>
                  void Linking.openURL("https://devportal.jamendo.com/")
                }
              />
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="heading">Catalogue data</Text>
          <Text style={{ color: colours.muted }}>
            Search results are kept for a while to save data. Clearing them
            doesn't touch your music.
          </Text>
          <View style={styles.chips}>
            <Button
              label="Clear saved results"
              tone="quiet"
              onPress={() => {
                repository.clearCache();
                showToast("Saved results cleared");
              }}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="heading">Where the music comes from</Text>
          <Text style={{ color: colours.muted }}>
            Internet Archive netlabels and its Free Music Archive collection,
            ccMixter, Jamendo and Openverse. Each track keeps its own licence
            and credit, shown on its details page. AJ Studio isn't affiliated
            with any of them.
          </Text>
        </View>
      </ScrollView>
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: GUTTER, paddingBottom: 40, gap: 32 },
  row: { flexDirection: "row", alignItems: "center", gap: 16 },
  section: { gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colours.raised,
    color: colours.text,
    fontFamily: fonts.body,
    fontSize: 16,
  },
});
