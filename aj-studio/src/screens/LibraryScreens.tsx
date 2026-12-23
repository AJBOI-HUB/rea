import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";

import {
  downloadAll,
  player,
  refreshLibrary,
  repository,
} from "../app/services";
import { openDialog, useDownloads, useLibrary } from "../app/stores";
import type { HistoryEvent } from "../db/repository";
import type { Track } from "../domain/types";
import {
  Artwork,
  Button,
  Icon,
  IconButton,
  Message,
  Text,
  type IconName,
} from "../ui/base";
import { formatDate, plural } from "../ui/format";
import { artworkFor, TrackRow } from "../ui/music";
import type { RootParams } from "../ui/navigation";
import { DetailScreen } from "../ui/Screen";
import { colours, GUTTER } from "../ui/theme";

export function PlaylistScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootParams, "Playlist">) {
  const { playlistId } = route.params;
  const [editing, setEditing] = useState(false);
  const playlist = useLibrary((state) =>
    state.playlists.find((item) => item.id === playlistId),
  );
  if (!playlist) {
    return (
      <DetailScreen title="Playlist">
        <Message
          icon="musical-notes-outline"
          title="This playlist was deleted"
          body="Go back to your library to pick another."
        />
      </DetailScreen>
    );
  }
  const tracks = repository.playlistTracks(playlistId);
  const save = (ids: string[]) => {
    repository.setPlaylistTracks(playlistId, ids, Date.now());
    refreshLibrary();
  };
  const move = (from: number, to: number) => {
    const ids = tracks.map((track) => track.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved!);
    save(ids);
  };
  const remove = () =>
    openDialog({
      kind: "confirm",
      title: `Delete ${playlist.name}?`,
      body: "The playlist will be removed. Downloaded tracks stay on this phone.",
      action: "Delete playlist",
      onConfirm: () => {
        navigation.goBack();
        repository.deletePlaylist(playlistId);
        refreshLibrary();
      },
    });

  return (
    <DetailScreen
      title=""
      action={
        <>
          <IconButton
            icon="create-outline"
            label="Rename playlist"
            testID="rename-playlist"
            onPress={() => openDialog({ kind: "playlist", playlist })}
          />
          <IconButton
            icon="trash-outline"
            label="Delete playlist"
            testID="delete-playlist"
            onPress={remove}
          />
        </>
      }
    >
      <FlatList
        data={tracks}
        keyExtractor={(track) => track.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="title" testID="playlist-title">
              {playlist.name}
            </Text>
            {playlist.description !== "" && (
              <Text style={{ color: colours.muted }}>
                {playlist.description}
              </Text>
            )}
            <Text variant="detail">
              {plural(playlist.count, "track")}, {playlist.downloaded} saved
              offline
            </Text>
            {tracks.length > 0 && (
              <View style={styles.actions}>
                <Button
                  label="Play"
                  icon="play"
                  onPress={() => void player.playTracks(tracks)}
                />
                {playlist.downloaded < playlist.count && (
                  <Button
                    label="Save all"
                    icon="arrow-down"
                    tone="quiet"
                    onPress={() => void downloadAll(tracks)}
                  />
                )}
                <Button
                  label={editing ? "Done" : "Edit"}
                  tone="quiet"
                  testID="edit-order"
                  onPress={() => setEditing(!editing)}
                />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          <Message
            icon="add-circle-outline"
            title="Nothing in here yet"
            body="Open the menu beside any track and choose Add to playlist."
          />
        }
        renderItem={({ item, index }) =>
          editing ? (
            <View style={styles.editRow}>
              <IconButton
                icon="remove-circle"
                colour={colours.danger}
                label={`Remove ${item.title}`}
                onPress={() =>
                  save(
                    tracks
                      .filter((track) => track.id !== item.id)
                      .map((track) => track.id),
                  )
                }
              />
              <Text variant="item" numberOfLines={1} style={styles.flex}>
                {item.title}
              </Text>
              <IconButton
                icon="arrow-up"
                label={`Move ${item.title} up`}
                disabled={index === 0}
                onPress={() => move(index, index - 1)}
              />
              <IconButton
                icon="arrow-down"
                label={`Move ${item.title} down`}
                disabled={index === tracks.length - 1}
                onPress={() => move(index, index + 1)}
              />
            </View>
          ) : (
            <TrackRow
              track={item}
              playlistId={playlistId}
              onPress={() => void player.playTracks(tracks, index)}
            />
          )
        }
      />
    </DetailScreen>
  );
}

export function SongsScreen({
  route,
}: NativeStackScreenProps<RootParams, "Songs">) {
  const { list } = route.params;
  const tracks = useLibrary((state) => state[list]);
  const favourites = list === "favourites";
  return (
    <DetailScreen title={favourites ? "Favourites" : "Recently played"}>
      <SongList
        tracks={tracks}
        icon={favourites ? "heart-outline" : "time-outline"}
        title={favourites ? "No favourites yet" : "Nothing played yet"}
        body={
          favourites
            ? "Open a track's menu and add it to favourites to keep it here."
            : "Tracks you play will be listed here, newest first."
        }
      />
    </DetailScreen>
  );
}

function SongList({
  tracks,
  icon,
  title,
  body,
}: {
  tracks: Track[];
  icon: IconName;
  title: string;
  body: string;
}) {
  return (
    <FlatList
      data={tracks}
      keyExtractor={(track) => track.id}
      contentContainerStyle={styles.content}
      renderItem={({ item, index }) => (
        <TrackRow
          track={item}
          onPress={() => void player.playTracks(tracks, index)}
        />
      )}
      ListEmptyComponent={<Message icon={icon} title={title} body={body} />}
    />
  );
}

/** Downloaded music by artist or album, and the songs inside one of them. */
export function GroupScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootParams, "Group">) {
  const { by, name } = route.params;
  const records = useDownloads((state) => state.records);
  const groups = new Map<string, Track[]>();
  for (const { status, track } of Object.values(records)) {
    const key = track[by];
    if (status !== "completed" || !key) continue;
    groups.set(key, [...(groups.get(key) ?? []), track]);
  }
  if (name !== undefined) {
    return (
      <DetailScreen title={name}>
        <SongList
          tracks={groups.get(name) ?? []}
          icon="musical-notes-outline"
          title="No songs left here"
          body="The downloads in this group were deleted."
        />
      </DetailScreen>
    );
  }
  const label = by === "artist" ? "Artists" : "Albums";
  const rows = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  return (
    <DetailScreen title={label}>
      <FlatList
        data={rows}
        keyExtractor={([key]) => key}
        contentContainerStyle={styles.content}
        ListEmptyComponent={
          <Message
            icon={by === "artist" ? "person-outline" : "disc-outline"}
            title={`No ${label.toLowerCase()} yet`}
            body="Download some music and it will be grouped here."
          />
        }
        renderItem={({ item: [key, tracks] }) => (
          <Pressable
            accessibilityRole="button"
            android_ripple={{ color: colours.raised }}
            onPress={() => navigation.push("Group", { by, name: key })}
            style={styles.group}
          >
            <Artwork
              uri={artworkFor(tracks[0]!)}
              size={56}
              round={by === "artist"}
            />
            <View style={styles.flex}>
              <Text variant="item" numberOfLines={1}>
                {key}
              </Text>
              <Text variant="detail">{plural(tracks.length, "track")}</Text>
            </View>
            <Icon name="chevron-forward" size={18} colour={colours.muted} />
          </Pressable>
        )}
      />
    </DetailScreen>
  );
}

const EVENTS: Record<
  HistoryEvent,
  { icon: IconName; label: string; colour: string }
> = {
  completed: {
    icon: "checkmark-circle-outline",
    label: "Downloaded",
    colour: colours.success,
  },
  added: {
    icon: "folder-open-outline",
    label: "Added from phone",
    colour: colours.success,
  },
  failed: {
    icon: "alert-circle-outline",
    label: "Failed",
    colour: colours.danger,
  },
  cancelled: {
    icon: "close-circle-outline",
    label: "Cancelled",
    colour: colours.muted,
  },
  deleted: { icon: "trash-outline", label: "Deleted", colour: colours.muted },
};

export function HistoryScreen() {
  const [entries, setEntries] = useState(() => repository.history());
  const clear = () =>
    openDialog({
      kind: "confirm",
      title: "Clear download history?",
      body: "This only clears the list. Your downloaded music stays on this phone.",
      action: "Clear history",
      onConfirm: () => {
        repository.clearHistory();
        setEntries([]);
      },
    });
  return (
    <DetailScreen
      title="Download history"
      action={
        entries.length > 0 && (
          <Button label="Clear" tone="quiet" onPress={clear} />
        )
      }
    >
      <FlatList
        data={entries}
        keyExtractor={(entry) => String(entry.id)}
        contentContainerStyle={styles.content}
        ListEmptyComponent={
          <Message
            icon="receipt-outline"
            title="No history yet"
            body="Finished, failed and deleted downloads are listed here."
          />
        }
        renderItem={({ item }) => {
          const event = EVENTS[item.event];
          return (
            <View style={styles.group}>
              <Icon name={event.icon} colour={event.colour} />
              <View style={styles.flex}>
                <Text variant="item" numberOfLines={1}>
                  {item.title}
                </Text>
                <Text variant="detail">
                  {`${item.artist}  ·  ${event.label} ${formatDate(item.at)}`}
                </Text>
                {item.detail && <Text variant="detail">{item.detail}</Text>}
              </View>
            </View>
          );
        }}
      />
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32 },
  header: { paddingHorizontal: GUTTER, gap: 6, paddingBottom: 14 },
  actions: { flexDirection: "row", gap: 10, marginTop: 10 },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    minHeight: 56,
  },
  group: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: GUTTER,
    paddingVertical: 9,
  },
});
