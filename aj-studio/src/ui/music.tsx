import { useNavigation } from "@react-navigation/native";
import { memo } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";

import {
  cancelDownload,
  download,
  localFiles,
  player,
  resumeDownload,
} from "../app/services";
import { openDialog, useDownloads, usePlayer } from "../app/stores";
import { downloadBlocker } from "../domain/access";
import {
  SOURCE_NAMES,
  type Release,
  type SourceId,
  type Track,
} from "../domain/types";
import { Artwork, Icon, IconButton, Text } from "./base";
import { formatTime } from "./format";
import { colours, fonts, GUTTER } from "./theme";

/** Prefers the saved copy so artwork still shows offline. */
export function artworkFor(track: Track): string | null {
  return localFiles(track.id)?.artworkUri ?? track.artworkUrl;
}

export function DownloadButton({ track }: { track: Track }) {
  const record = useDownloads((state) => state.records[track.id]);
  if (!record && downloadBlocker(track)) {
    // A song from the listener's own files that has since been deleted.
    if (track.source === "phone") return null;
    return (
      <View style={styles.previewTag}>
        <Text style={styles.previewText}>Preview</Text>
      </View>
    );
  }
  switch (record?.status) {
    case "completed":
      return (
        <View
          style={styles.state}
          accessible
          accessibilityLabel="Downloaded"
          testID="downloaded-mark"
        >
          <Icon name="checkmark-circle" colour={colours.success} />
        </View>
      );
    case "queued":
    case "running":
    case "waiting": {
      const percent = record.total
        ? Math.floor((record.bytes / record.total) * 100)
        : 0;
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Cancel download, ${percent}% done`}
          onPress={() => void cancelDownload(track.id)}
          style={styles.state}
        >
          <Text style={styles.percent}>
            {record.status === "running" ? `${percent}%` : "Wait"}
          </Text>
        </Pressable>
      );
    }
    case "paused":
    case "failed":
      return (
        <IconButton
          icon={record.status === "paused" ? "play-forward" : "refresh"}
          label={
            record.status === "paused" ? "Resume download" : "Retry download"
          }
          colour={record.status === "paused" ? colours.amber : colours.danger}
          onPress={() => void resumeDownload(track.id)}
        />
      );
    default:
      return (
        <IconButton
          icon="arrow-down-circle-outline"
          size={25}
          label={`Download ${track.title}`}
          testID="download-button"
          onPress={() => void download(track)}
        />
      );
  }
}

export const TrackRow = memo(function TrackRow({
  track,
  onPress,
  number,
  playlistId,
}: {
  track: Track;
  onPress: () => void;
  number?: number;
  playlistId?: number;
}) {
  const current = usePlayer(
    (state) => state.queue[state.index]?.id === track.id,
  );
  const detail = [
    track.artist,
    number === undefined ? SOURCE_NAMES[track.source] : null,
    track.durationMs ? formatTime(track.durationMs) : null,
  ].filter(Boolean);
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Play ${track.title} by ${track.artist}`}
        testID="track-row"
        onPress={onPress}
        onLongPress={() =>
          openDialog({
            kind: "track",
            track,
            ...(playlistId === undefined ? {} : { playlistId }),
          })
        }
        android_ripple={{ color: colours.raised }}
        style={styles.rowMain}
      >
        {number === undefined ? (
          <Artwork uri={artworkFor(track)} size={52} />
        ) : (
          <Text variant="detail" style={styles.number}>
            {number}
          </Text>
        )}
        <View style={styles.flex}>
          <Text
            variant="item"
            numberOfLines={1}
            style={current && { color: colours.amber }}
          >
            {track.title}
          </Text>
          <Text variant="detail" numberOfLines={1}>
            {detail.join("  ·  ")}
          </Text>
        </View>
      </Pressable>
      <DownloadButton track={track} />
      <IconButton
        icon="ellipsis-vertical"
        size={18}
        colour={colours.muted}
        label={`More options for ${track.title}`}
        testID="track-menu"
        onPress={() =>
          openDialog({
            kind: "track",
            track,
            ...(playlistId === undefined ? {} : { playlistId }),
          })
        }
      />
    </View>
  );
});

export function useOpenRelease() {
  const navigation = useNavigation();
  return (release: Release) => navigation.navigate("Release", { release });
}

export const ReleaseCard = memo(function ReleaseCard({
  release,
  size = 148,
}: {
  release: Release;
  size?: number;
}) {
  const open = useOpenRelease();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${release.title} by ${release.artist}`}
      testID="release-card"
      onPress={() => open(release)}
      style={({ pressed }) => [{ width: size }, pressed && styles.pressed]}
    >
      <Artwork uri={release.artworkUrl} size={size} radius={10} />
      <Text variant="item" numberOfLines={2} style={styles.cardTitle}>
        {release.title}
      </Text>
      <Text variant="detail" numberOfLines={1}>
        {release.artist}
      </Text>
    </Pressable>
  );
});

export const ReleaseRow = memo(function ReleaseRow({
  release,
}: {
  release: Release;
}) {
  const open = useOpenRelease();
  const detail = [
    release.artist,
    release.year,
    release.licence.open ? release.licence.name : "Preview only",
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${release.title} by ${release.artist}`}
      testID="release-row"
      onPress={() => open(release)}
      android_ripple={{ color: colours.raised }}
      style={[styles.rowMain, styles.releaseRow]}
    >
      <Artwork uri={release.artworkUrl} size={64} />
      <View style={styles.flex}>
        <Text variant="item" numberOfLines={2}>
          {release.title}
        </Text>
        <Text variant="detail" numberOfLines={1}>
          {detail.filter(Boolean).join("  ·  ")}
        </Text>
      </View>
      <Icon name="chevron-forward" size={18} colour={colours.muted} />
    </Pressable>
  );
});

export function ArtistRow({
  source,
  reference,
  name,
  artworkUrl,
}: {
  source: SourceId;
  reference: string;
  name: string;
  artworkUrl: string | null;
}) {
  const navigation = useNavigation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={() => navigation.navigate("Artist", { source, reference, name })}
      android_ripple={{ color: colours.raised }}
      style={[styles.rowMain, styles.releaseRow]}
    >
      <Artwork uri={artworkUrl} size={52} round />
      <View style={styles.flex}>
        <Text variant="item" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="detail">{SOURCE_NAMES[source]}</Text>
      </View>
      <Icon name="chevron-forward" size={18} colour={colours.muted} />
    </Pressable>
  );
}

export function ReleaseShelf({ releases }: { releases: Release[] }) {
  return (
    <FlatList
      horizontal
      data={releases}
      keyExtractor={(release) => release.id}
      renderItem={({ item }) => <ReleaseCard release={item} />}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.shelf}
      initialNumToRender={3}
      windowSize={5}
    />
  );
}

export function TrackShelf({ tracks }: { tracks: Track[] }) {
  return (
    <FlatList
      horizontal
      data={tracks}
      keyExtractor={(track) => track.id}
      renderItem={({ item, index }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play ${item.title} by ${item.artist}`}
          onPress={() => void player.playTracks(tracks, index)}
          onLongPress={() => openDialog({ kind: "track", track: item })}
          style={({ pressed }) => [styles.trackCard, pressed && styles.pressed]}
        >
          <Artwork uri={artworkFor(item)} size={112} radius={10} />
          <Text variant="item" numberOfLines={1} style={styles.cardTitle}>
            {item.title}
          </Text>
          <Text variant="detail" numberOfLines={1}>
            {item.artist}
          </Text>
        </Pressable>
      )}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.shelf}
      initialNumToRender={4}
      windowSize={5}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 8,
  },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingLeft: GUTTER,
    paddingVertical: 8,
    minHeight: 60,
  },
  releaseRow: { flex: 0, paddingRight: GUTTER },
  number: {
    width: 24,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  state: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  percent: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colours.amber,
    fontVariant: ["tabular-nums"],
  },
  previewTag: {
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  previewText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colours.muted,
  },
  pressed: { opacity: 0.7 },
  cardTitle: { marginTop: 10 },
  trackCard: { width: 112 },
  shelf: { paddingHorizontal: GUTTER, gap: 16 },
});
