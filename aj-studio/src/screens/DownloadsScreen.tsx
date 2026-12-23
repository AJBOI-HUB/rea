import { useNavigation } from "@react-navigation/native";
import { memo } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";

import {
  cancelDownload,
  deleteDownloads,
  importSongs,
  pauseDownload,
  player,
  resumeDownload,
} from "../app/services";
import { useDownloads, useImport } from "../app/stores";
import type { DownloadRecord } from "../db/repository";
import {
  Artwork,
  Button,
  Icon,
  IconButton,
  Message,
  ProgressBar,
  SectionTitle,
  Text,
} from "../ui/base";
import { formatBytes, plural } from "../ui/format";
import { TrackRow } from "../ui/music";
import { TabScreen } from "../ui/Screen";
import { colours, GUTTER } from "../ui/theme";

export function DownloadsScreen() {
  const navigation = useNavigation();
  const records = useDownloads((state) => state.records);
  const all = Object.values(records);
  const unfinished = all
    .filter((record) => record.status !== "completed")
    .sort((a, b) => a.createdAt - b.createdAt);
  const finished = all
    .filter((record) => record.status === "completed")
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  const tracks = finished.map((record) => record.track);
  const importing = useImport((state) => state.progress);
  const used = finished.reduce((total, record) => total + record.bytes, 0);

  return (
    <TabScreen
      title="Downloads"
      action={
        <>
          <IconButton
            icon="folder-open-outline"
            label="Add songs from this phone"
            testID="import-songs"
            onPress={() => void importSongs()}
          />
          <IconButton
            icon="time-outline"
            label="Download history"
            onPress={() => navigation.navigate("History")}
          />
        </>
      }
    >
      <FlatList
        testID="downloads-list"
        data={finished}
        keyExtractor={(record) => record.track.id}
        renderItem={({ item, index }) => (
          <TrackRow
            track={item.track}
            onPress={() => void player.playTracks(tracks, index)}
          />
        )}
        initialNumToRender={10}
        windowSize={7}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            {importing && (
              <View style={styles.importing} testID="importing">
                <Text>
                  Adding your songs, {importing.done} of {importing.total}
                </Text>
                <ProgressBar
                  value={importing.done / importing.total}
                  style={styles.progress}
                />
              </View>
            )}
            {unfinished.map((record) => (
              <Unfinished key={record.track.id} record={record} />
            ))}
            {finished.length > 0 && (
              <>
                <SectionTitle
                  title="On this phone"
                  action={
                    <Button
                      label="Shuffle"
                      icon="shuffle"
                      onPress={() => void player.shuffleTracks(tracks)}
                    />
                  }
                />
                <Pressable
                  accessibilityRole="button"
                  testID="open-storage"
                  onPress={() => navigation.navigate("Storage")}
                  style={styles.storage}
                >
                  <Icon
                    name="server-outline"
                    size={19}
                    colour={colours.muted}
                  />
                  <Text style={styles.flex}>
                    {plural(finished.length, "track")}, {formatBytes(used)}
                  </Text>
                  <Text variant="detail">Manage</Text>
                </Pressable>
              </>
            )}
          </>
        }
        ListEmptyComponent={
          unfinished.length > 0 || importing ? undefined : (
            <>
              <Message
                icon="arrow-down-circle-outline"
                title="Nothing saved yet"
                body="Download a track, or add songs you already have on this phone. Either way it plays here without data or Wi-Fi."
                action="Find music"
                onAction={() =>
                  navigation.navigate("Tabs", { screen: "Search" })
                }
              />
              <Button
                label="Add songs from this phone"
                icon="folder-open-outline"
                tone="quiet"
                onPress={() => void importSongs()}
                style={styles.addButton}
              />
            </>
          )
        }
      />
    </TabScreen>
  );
}

function describe(record: DownloadRecord): string {
  const size = record.total
    ? `${formatBytes(record.bytes)} of ${formatBytes(record.total)}`
    : formatBytes(record.bytes);
  switch (record.status) {
    case "running":
      return size;
    case "paused":
      return `Paused at ${size}`;
    case "waiting":
      return "Waiting for Wi-Fi";
    case "failed":
      return record.errorMessage ?? "The download failed.";
    default:
      return "In the queue";
  }
}

const Unfinished = memo(function Unfinished({
  record,
}: {
  record: DownloadRecord;
}) {
  const { track, status } = record;
  const moving = status === "running" || status === "queued";
  const failed = status === "failed";
  return (
    <View style={styles.unfinished} testID="unfinished-download">
      <Artwork uri={track.artworkUrl} size={52} />
      <View style={styles.flex}>
        <Text variant="item" numberOfLines={1}>
          {track.title}
        </Text>
        <Text
          variant="detail"
          numberOfLines={failed ? 3 : 1}
          style={failed && { color: colours.danger }}
        >
          {describe(record)}
        </Text>
        {!failed && (
          <ProgressBar
            value={record.total ? record.bytes / record.total : null}
            style={styles.progress}
          />
        )}
      </View>
      {moving && (
        <IconButton
          icon="pause"
          label="Pause download"
          testID="pause-download"
          onPress={() => void pauseDownload(track.id)}
        />
      )}
      {(status === "paused" || (failed && track.source !== "phone")) && (
        <IconButton
          icon={failed ? "refresh" : "play"}
          label={failed ? "Retry download" : "Resume download"}
          testID="resume-download"
          onPress={() => void resumeDownload(track.id)}
        />
      )}
      <IconButton
        icon="close"
        label={failed ? "Remove from the list" : "Cancel download"}
        testID="cancel-download"
        onPress={() =>
          void (failed ? deleteDownloads([track.id]) : cancelDownload(track.id))
        }
      />
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32 },
  storage: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    marginHorizontal: GUTTER,
    marginBottom: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colours.surface,
  },
  unfinished: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: GUTTER,
    paddingRight: 8,
    paddingVertical: 10,
  },
  progress: { marginTop: 8 },
  importing: { paddingHorizontal: GUTTER, paddingVertical: 12 },
  addButton: { alignSelf: "center" },
});
