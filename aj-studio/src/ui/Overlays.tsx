import { useNavigation } from "@react-navigation/native";
import { useEffect, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  addToQueue,
  deleteDownloads,
  download,
  refreshLibrary,
  repository,
  toggleFavourite,
} from "../app/services";
import {
  closeDialog,
  openDialog,
  showToast,
  useDownloads,
  useLibrary,
  useOverlay,
  type Dialog,
} from "../app/stores";
import type { Playlist } from "../db/repository";
import { downloadBlocker } from "../domain/access";
import type { Track } from "../domain/types";
import { Artwork, Button, Icon, Text, type IconName } from "./base";
import { plural } from "./format";
import { artworkFor } from "./music";
import { colours, fonts, GUTTER } from "./theme";

export function Overlays() {
  const dialog = useOverlay((state) => state.dialog);
  return (
    <>
      <Modal
        visible={dialog !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={closeDialog}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.fill}>
          <Pressable
            style={styles.scrim}
            accessibilityLabel="Close"
            onPress={closeDialog}
          />
          {dialog && <Sheet dialog={dialog} />}
        </KeyboardAvoidingView>
      </Modal>
      <Toast />
    </>
  );
}

function Sheet({ dialog }: { dialog: Dialog }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
      {dialog.kind === "track" && <TrackMenu {...dialog} />}
      {dialog.kind === "addToPlaylist" && (
        <PlaylistPicker tracks={dialog.tracks} />
      )}
      {dialog.kind === "playlist" && <PlaylistForm {...dialog} />}
      {dialog.kind === "confirm" && <Confirm {...dialog} />}
    </View>
  );
}

function MenuItem({
  icon,
  label,
  onPress,
  danger = false,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      android_ripple={{ color: colours.line }}
      onPress={() => {
        closeDialog();
        onPress();
      }}
      style={styles.menuItem}
    >
      <Icon name={icon} colour={danger ? colours.danger : colours.muted} />
      <Text
        variant="item"
        style={[styles.flex, danger && { color: colours.danger }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function TrackMenu({
  track,
  playlistId,
}: {
  track: Track;
  playlistId?: number;
}) {
  const navigation = useNavigation();
  const favourite = useLibrary((state) =>
    state.favourites.some((item) => item.id === track.id),
  );
  const record = useDownloads((state) => state.records[track.id]);
  return (
    <ScrollView bounces={false}>
      <View style={styles.trackHeader}>
        <Artwork uri={artworkFor(track)} size={56} />
        <View style={styles.flex}>
          <Text variant="item" numberOfLines={2}>
            {track.title}
          </Text>
          <Text variant="detail" numberOfLines={1}>
            {track.artist}
          </Text>
        </View>
      </View>
      <MenuItem
        icon="information-circle-outline"
        label={track.source === "phone" ? "Details" : "Details and licence"}
        testID="menu-details"
        onPress={() => {
          repository.saveTrack(track);
          navigation.navigate("Track", { trackId: track.id });
        }}
      />
      {!record && downloadBlocker(track) === null && (
        <MenuItem
          icon="arrow-down-circle-outline"
          label="Download"
          onPress={() => void download(track)}
        />
      )}
      <MenuItem
        icon={favourite ? "heart" : "heart-outline"}
        label={favourite ? "Remove from favourites" : "Add to favourites"}
        testID="menu-favourite"
        onPress={() => toggleFavourite(track)}
      />
      <MenuItem
        icon="add-circle-outline"
        label="Add to playlist"
        testID="menu-playlist"
        onPress={() => openDialog({ kind: "addToPlaylist", tracks: [track] })}
      />
      <MenuItem
        icon="play-skip-forward-outline"
        label="Play next"
        onPress={() => void addToQueue(track, true)}
      />
      <MenuItem
        icon="list-outline"
        label="Add to queue"
        onPress={() => void addToQueue(track, false)}
      />
      {playlistId !== undefined && (
        <MenuItem
          icon="remove-circle-outline"
          label="Remove from this playlist"
          onPress={() => {
            const rest = repository
              .playlistTracks(playlistId)
              .filter((item) => item.id !== track.id);
            repository.setPlaylistTracks(
              playlistId,
              rest.map((item) => item.id),
              Date.now(),
            );
            refreshLibrary();
          }}
        />
      )}
      {record?.status === "completed" && (
        <MenuItem
          icon="trash-outline"
          label={track.source === "phone" ? "Remove song" : "Delete download"}
          danger
          testID="menu-delete"
          onPress={() =>
            openDialog({
              kind: "confirm",
              ...(track.source === "phone"
                ? {
                    title: "Remove this song?",
                    body: `“${track.title}” will be removed from AJ Studio. The original file on this phone isn't touched.`,
                    action: "Remove song",
                  }
                : {
                    title: "Delete this download?",
                    body: `“${track.title}” will be removed from this phone. You'll need the internet to download it again.`,
                    action: "Delete download",
                  }),
              onConfirm: () => void deleteDownloads([track.id]),
            })
          }
        />
      )}
    </ScrollView>
  );
}

function PlaylistPicker({ tracks }: { tracks: Track[] }) {
  const playlists = useLibrary((state) => state.playlists);
  const add = (playlist: Playlist) => {
    const added = repository.addToPlaylist(playlist.id, tracks, Date.now());
    refreshLibrary();
    showToast(
      added === 0 ? `Already in ${playlist.name}` : `Added to ${playlist.name}`,
    );
  };
  return (
    <ScrollView bounces={false}>
      <Text variant="heading" style={styles.sheetTitle}>
        Add to playlist
      </Text>
      <MenuItem
        icon="add"
        label="New playlist"
        testID="new-playlist"
        onPress={() => openDialog({ kind: "playlist", tracks })}
      />
      {playlists.map((playlist) => (
        <MenuItem
          key={playlist.id}
          icon="musical-notes-outline"
          label={`${playlist.name} (${plural(playlist.count, "track")})`}
          onPress={() => add(playlist)}
        />
      ))}
    </ScrollView>
  );
}

function PlaylistForm({
  playlist,
  tracks = [],
}: {
  playlist?: Playlist;
  tracks?: Track[];
}) {
  const [name, setName] = useState(playlist?.name ?? "");
  const [description, setDescription] = useState(playlist?.description ?? "");
  const save = () => {
    const now = Date.now();
    if (playlist) {
      repository.editPlaylist(
        playlist.id,
        name.trim(),
        description.trim(),
        now,
      );
    } else {
      const id = repository.createPlaylist(
        name.trim(),
        description.trim(),
        now,
      );
      if (tracks.length > 0) repository.addToPlaylist(id, tracks, now);
    }
    refreshLibrary();
    closeDialog();
    showToast(playlist ? "Playlist saved" : `Created ${name.trim()}`);
  };
  return (
    <View style={styles.form}>
      <Text variant="heading">
        {playlist ? "Edit playlist" : "New playlist"}
      </Text>
      <Field label="Name">
        <TextInput
          value={name}
          onChangeText={setName}
          autoFocus
          maxLength={80}
          testID="playlist-name"
          accessibilityLabel="Playlist name"
          style={styles.input}
          selectionColor={colours.amber}
        />
      </Field>
      <Field label="Description (optional)">
        <TextInput
          value={description}
          onChangeText={setDescription}
          maxLength={200}
          accessibilityLabel="Playlist description"
          style={styles.input}
          selectionColor={colours.amber}
        />
      </Field>
      <View style={styles.actions}>
        <Button
          label="Cancel"
          tone="quiet"
          onPress={closeDialog}
          style={styles.flex}
        />
        <Button
          label={playlist ? "Save" : "Create"}
          disabled={name.trim() === ""}
          testID="save-playlist"
          onPress={save}
          style={styles.flex}
        />
      </View>
    </View>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text variant="detail">{label}</Text>
      {children}
    </View>
  );
}

function Confirm({
  title,
  body,
  action,
  onConfirm,
}: Extract<Dialog, { kind: "confirm" }>) {
  return (
    <View style={styles.form}>
      <Text variant="heading">{title}</Text>
      <Text style={{ color: colours.muted }}>{body}</Text>
      <View style={styles.actions}>
        <Button
          label="Keep"
          tone="quiet"
          onPress={closeDialog}
          style={styles.flex}
        />
        <Button
          label={action}
          tone="danger"
          testID="confirm"
          onPress={() => {
            closeDialog();
            onConfirm();
          }}
          style={styles.flex}
        />
      </View>
    </View>
  );
}

function Toast() {
  const toast = useOverlay((state) => state.toast);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(
      () => useOverlay.setState({ toast: null }),
      Math.max(2600, toast.text.length * 60),
    );
    return () => clearTimeout(timer);
  }, [toast]);
  if (!toast) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.toast, { bottom: insets.bottom + 140 }]}
    >
      <Text style={styles.toastText}>{toast.text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  flex: { flex: 1 },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#000000B3",
  },
  sheet: {
    maxHeight: "85%",
    backgroundColor: colours.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
  },
  sheetTitle: { paddingHorizontal: GUTTER, paddingVertical: 8 },
  trackHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: GUTTER,
    paddingBottom: 12,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    minHeight: 52,
    paddingHorizontal: GUTTER,
  },
  form: { paddingHorizontal: GUTTER, gap: 16, paddingTop: 4 },
  field: { gap: 6 },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colours.raised,
    color: colours.text,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  actions: { flexDirection: "row", gap: 12, marginTop: 4 },
  toast: {
    position: "absolute",
    left: GUTTER,
    right: GUTTER,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colours.text,
  },
  toastText: { color: colours.background, fontFamily: fonts.medium },
});
