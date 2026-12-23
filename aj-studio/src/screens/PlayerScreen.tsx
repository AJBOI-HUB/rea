import Slider from "@react-native-community/slider";
import { useNavigation } from "@react-navigation/native";
import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { player, toggleFavourite } from "../app/services";
import { openDialog, useDownloads, useLibrary, usePlayer } from "../app/stores";
import { SOURCE_NAMES, type Track } from "../domain/types";
import { Artwork, Icon, IconButton, Message, Text } from "../ui/base";
import { formatTime } from "../ui/format";
import { artworkFor, DownloadButton } from "../ui/music";
import { colours, GUTTER } from "../ui/theme";
import { usePosition } from "../ui/usePosition";

export function PlayerScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [showQueue, setShowQueue] = useState(false);
  const track = usePlayer((state) => state.queue[state.index]);
  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <View style={styles.header}>
        <IconButton
          icon="chevron-down"
          size={26}
          label="Close player"
          testID="close-player"
          onPress={() => navigation.goBack()}
        />
        <Text variant="item" style={styles.headerTitle}>
          {showQueue ? "Queue" : "Now playing"}
        </Text>
        <IconButton
          icon="list"
          size={24}
          label={showQueue ? "Hide queue" : "Show queue"}
          testID="toggle-queue"
          colour={showQueue ? colours.amber : colours.text}
          onPress={() => setShowQueue(!showQueue)}
        />
      </View>
      {track ? (
        <>
          {showQueue ? <Queue /> : <Cover track={track} />}
          <Seek />
          <Controls />
        </>
      ) : (
        <Message
          icon="musical-notes-outline"
          title="Nothing is playing"
          body="Pick a track and it will show up here."
        />
      )}
    </View>
  );
}

function Cover({ track }: { track: Track }) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width - GUTTER * 2, height * 0.46);
  const favourite = useLibrary((state) =>
    state.favourites.some((item) => item.id === track.id),
  );
  const saved = useDownloads(
    (state) => state.records[track.id]?.status === "completed",
  );
  return (
    <View style={styles.cover}>
      <View style={styles.coverArt}>
        <Artwork uri={artworkFor(track)} size={size} radius={16} />
      </View>
      <View style={styles.titleRow}>
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={2} testID="now-playing-title">
            {track.title}
          </Text>
          <Text variant="detail" numberOfLines={1}>
            {track.artist}
          </Text>
          <Text variant="detail" numberOfLines={1}>
            {saved
              ? "Playing from this phone"
              : `Streaming from ${SOURCE_NAMES[track.source]}`}
          </Text>
        </View>
        <IconButton
          icon={favourite ? "heart" : "heart-outline"}
          size={25}
          colour={favourite ? colours.amber : colours.text}
          label={favourite ? "Remove from favourites" : "Add to favourites"}
          onPress={() => toggleFavourite(track)}
        />
        <DownloadButton track={track} />
        <IconButton
          icon="ellipsis-vertical"
          size={20}
          label="More options"
          onPress={() => openDialog({ kind: "track", track })}
        />
      </View>
    </View>
  );
}

function Seek() {
  const { positionMs, durationMs } = usePosition();
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? positionMs;
  return (
    <View style={styles.seek}>
      <Slider
        testID="seek-bar"
        accessibilityLabel="Position in track"
        accessibilityValue={{ text: formatTime(shown) }}
        minimumValue={0}
        maximumValue={Math.max(durationMs, 1)}
        value={positionMs}
        disabled={durationMs === 0}
        minimumTrackTintColor={colours.amber}
        maximumTrackTintColor={colours.muted}
        thumbTintColor={colours.amber}
        onSlidingStart={setDragging}
        onValueChange={(value) => dragging !== null && setDragging(value)}
        onSlidingComplete={(value) => {
          setDragging(null);
          void player.seek(value);
        }}
        style={styles.slider}
      />
      <View style={styles.times}>
        <Text variant="detail" testID="position" style={styles.time}>
          {formatTime(shown)}
        </Text>
        <Text variant="detail" testID="duration" style={styles.time}>
          {formatTime(durationMs)}
        </Text>
      </View>
    </View>
  );
}

function Controls() {
  const isPlaying = usePlayer((state) => state.isPlaying);
  const waiting = usePlayer((state) => state.buffering && state.wantsToPlay);
  const shuffle = usePlayer((state) => state.shuffle);
  const repeat = usePlayer((state) => state.repeat);
  const repeatLabel = {
    off: "Repeat is off",
    all: "Repeating the queue",
    one: "Repeating this track",
  }[repeat];
  return (
    <View style={styles.controls}>
      <IconButton
        icon="shuffle"
        size={24}
        label={shuffle ? "Shuffle is on" : "Shuffle is off"}
        testID="shuffle"
        colour={shuffle ? colours.amber : colours.muted}
        onPress={() => void player.toggleShuffle()}
      />
      <IconButton
        icon="play-skip-back"
        size={28}
        label="Previous track"
        testID="previous"
        onPress={() => void player.previous()}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? "Pause" : "Play"}
        testID="toggle"
        onPress={() => void player.toggle()}
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
      >
        {waiting ? (
          <ActivityIndicator color={colours.onAmber} />
        ) : (
          <Icon
            name={isPlaying ? "pause" : "play"}
            size={32}
            colour={colours.onAmber}
          />
        )}
      </Pressable>
      <IconButton
        icon="play-skip-forward"
        size={28}
        label="Next track"
        testID="next"
        onPress={() => void player.next()}
      />
      <View>
        <IconButton
          icon="repeat"
          size={24}
          label={repeatLabel}
          testID="repeat"
          colour={repeat === "off" ? colours.muted : colours.amber}
          onPress={() => void player.cycleRepeat()}
        />
        {repeat === "one" && <Text style={styles.one}>1</Text>}
      </View>
    </View>
  );
}

const QUEUE_ROW = 64;

function Queue() {
  const queue = usePlayer((state) => state.queue);
  const index = usePlayer((state) => state.index);
  return (
    <FlatList
      data={queue}
      style={styles.flex}
      keyExtractor={(track, position) => `${position}:${track.id}`}
      initialScrollIndex={Math.min(index, queue.length - 1)}
      getItemLayout={(_, position) => ({
        length: QUEUE_ROW,
        offset: QUEUE_ROW * position,
        index: position,
      })}
      renderItem={({ item, index: position }) => (
        <View style={styles.queueRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Play ${item.title}`}
            onPress={() => void player.jumpTo(position)}
            style={styles.queueMain}
          >
            <Artwork uri={artworkFor(item)} size={44} radius={6} />
            <View style={styles.flex}>
              <Text
                variant="item"
                numberOfLines={1}
                style={position === index && { color: colours.amber }}
              >
                {item.title}
              </Text>
              <Text variant="detail" numberOfLines={1}>
                {item.artist}
              </Text>
            </View>
          </Pressable>
          <IconButton
            icon="close"
            size={18}
            colour={colours.muted}
            label={`Remove ${item.title} from the queue`}
            onPress={() => void player.removeAt(position)}
          />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.background },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    minHeight: 52,
  },
  headerTitle: { flex: 1, textAlign: "center" },
  cover: { flex: 1, justifyContent: "center", gap: 24 },
  coverArt: { alignItems: "center" },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: GUTTER,
    paddingRight: 8,
  },
  seek: { paddingTop: 12 },
  slider: { height: 40, marginHorizontal: GUTTER - 14 },
  times: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: GUTTER,
  },
  time: { fontVariant: ["tabular-nums"] },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: GUTTER,
    paddingTop: 12,
    paddingBottom: 28,
  },
  toggle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colours.amber,
  },
  pressed: { opacity: 0.8 },
  one: {
    position: "absolute",
    right: 5,
    top: 4,
    fontSize: 11,
    lineHeight: 14,
    color: colours.amber,
  },
  queueRow: {
    height: QUEUE_ROW,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 8,
  },
  queueMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: GUTTER,
  },
});
