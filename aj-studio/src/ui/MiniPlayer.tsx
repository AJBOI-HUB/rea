import { useNavigation } from "@react-navigation/native";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { player } from "../app/services";
import { usePlayer } from "../app/stores";
import { Artwork, IconButton, ProgressBar, Text } from "./base";
import { artworkFor } from "./music";
import { colours } from "./theme";
import { usePosition } from "./usePosition";

export function MiniPlayer() {
  const navigation = useNavigation();
  const track = usePlayer((state) => state.queue[state.index]);
  const isPlaying = usePlayer((state) => state.isPlaying);
  const waiting = usePlayer((state) => state.buffering && state.wantsToPlay);
  if (!track) return null;
  return (
    <View style={styles.frame} testID="mini-player">
      <Position />
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open player. ${track.title} by ${track.artist}`}
          testID="open-player"
          onPress={() => navigation.navigate("Player")}
          style={styles.main}
        >
          <Artwork uri={artworkFor(track)} size={44} radius={6} />
          <View style={styles.flex}>
            <Text variant="item" numberOfLines={1}>
              {track.title}
            </Text>
            <Text variant="detail" numberOfLines={1}>
              {track.artist}
            </Text>
          </View>
        </Pressable>
        {waiting ? (
          <View style={styles.spinner}>
            <ActivityIndicator color={colours.amber} />
          </View>
        ) : (
          <IconButton
            icon={isPlaying ? "pause" : "play"}
            label={isPlaying ? "Pause" : "Play"}
            testID="mini-toggle"
            onPress={() => void player.toggle()}
          />
        )}
        <IconButton
          icon="play-skip-forward"
          size={19}
          label="Next track"
          onPress={() => void player.next()}
        />
      </View>
    </View>
  );
}

function Position() {
  const { positionMs, durationMs } = usePosition();
  return (
    <ProgressBar
      value={durationMs ? positionMs / durationMs : 0}
      style={styles.progress}
    />
  );
}

const styles = StyleSheet.create({
  frame: { backgroundColor: colours.surface },
  progress: { height: 2, borderRadius: 0 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 8,
  },
  main: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 12,
    paddingVertical: 8,
  },
  flex: { flex: 1 },
  spinner: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
