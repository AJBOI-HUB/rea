import { useNavigation } from "@react-navigation/native";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { importSongs } from "../app/services";
import { openDialog, useDownloads, useLibrary } from "../app/stores";
import type { Playlist } from "../db/repository";
import {
  Artwork,
  Icon,
  IconButton,
  SectionTitle,
  Text,
  type IconName,
} from "../ui/base";
import { plural } from "../ui/format";
import { artworkFor } from "../ui/music";
import { TabScreen } from "../ui/Screen";
import { colours, GUTTER } from "../ui/theme";

export function LibraryScreen() {
  const navigation = useNavigation();
  const records = useDownloads((state) => state.records);
  const { favourites, recent, playlists } = useLibrary();
  const downloaded = Object.values(records).filter(
    (record) => record.status === "completed",
  );
  const artists = new Set(downloaded.map((record) => record.track.artist)).size;
  const albums = new Set(
    downloaded.map((record) => record.track.album).filter(Boolean),
  ).size;

  return (
    <TabScreen
      title="Library"
      action={
        <IconButton
          icon="add"
          size={28}
          label="New playlist"
          testID="create-playlist"
          onPress={() => openDialog({ kind: "playlist" })}
        />
      }
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Entry
          icon="arrow-down-circle-outline"
          label="Songs on this phone"
          count={downloaded.length}
          onPress={() => navigation.navigate("Tabs", { screen: "Downloads" })}
        />
        <Entry
          icon="heart-outline"
          label="Favourites"
          count={favourites.length}
          onPress={() => navigation.navigate("Songs", { list: "favourites" })}
        />
        <Entry
          icon="time-outline"
          label="Recently played"
          count={recent.length}
          onPress={() => navigation.navigate("Songs", { list: "recent" })}
        />
        <Entry
          icon="person-outline"
          label="Artists"
          count={artists}
          onPress={() => navigation.navigate("Group", { by: "artist" })}
        />
        <Entry
          icon="disc-outline"
          label="Albums"
          count={albums}
          onPress={() => navigation.navigate("Group", { by: "album" })}
        />
        <Entry
          icon="receipt-outline"
          label="Download history"
          onPress={() => navigation.navigate("History")}
        />
        <Entry
          icon="folder-open-outline"
          label="Add songs from this phone"
          onPress={() => {
            // The Downloads tab shows progress and then the songs.
            navigation.navigate("Tabs", { screen: "Downloads" });
            void importSongs();
          }}
        />
        <SectionTitle title="Playlists" />
        {playlists.length === 0 ? (
          <Text style={styles.none}>
            Make a playlist with the plus button, or from any track's menu.
          </Text>
        ) : (
          playlists.map((playlist) => (
            <PlaylistRow key={playlist.id} playlist={playlist} />
          ))
        )}
      </ScrollView>
    </TabScreen>
  );
}

function Entry({
  icon,
  label,
  count,
  onPress,
}: {
  icon: IconName;
  label: string;
  count?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      android_ripple={{ color: colours.raised }}
      onPress={onPress}
      style={styles.entry}
    >
      <Icon name={icon} colour={colours.amber} />
      <Text variant="item" style={styles.flex}>
        {label}
      </Text>
      {count !== undefined && <Text variant="detail">{count}</Text>}
      <Icon name="chevron-forward" size={18} colour={colours.muted} />
    </Pressable>
  );
}

function PlaylistRow({ playlist }: { playlist: Playlist }) {
  const navigation = useNavigation();
  const { covers } = playlist;
  return (
    <Pressable
      accessibilityRole="button"
      testID="playlist-row"
      android_ripple={{ color: colours.raised }}
      onPress={() =>
        navigation.navigate("Playlist", { playlistId: playlist.id })
      }
      style={styles.playlist}
    >
      {covers.length === 4 ? (
        <View style={styles.mosaic}>
          {covers.map((track) => (
            <Artwork
              key={track.id}
              uri={artworkFor(track)}
              size={32}
              radius={0}
            />
          ))}
        </View>
      ) : (
        <Artwork uri={covers[0] ? artworkFor(covers[0]) : null} size={64} />
      )}
      <View style={styles.flex}>
        <Text variant="item" numberOfLines={1}>
          {playlist.name}
        </Text>
        <Text variant="detail" numberOfLines={1}>
          {plural(playlist.count, "track")}
          {playlist.count > 0 && `, ${playlist.downloaded} saved offline`}
        </Text>
      </View>
      <Icon name="chevron-forward" size={18} colour={colours.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32 },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    minHeight: 54,
    paddingHorizontal: GUTTER,
  },
  none: { paddingHorizontal: GUTTER, color: colours.muted },
  playlist: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: GUTTER,
    paddingVertical: 8,
  },
  mosaic: {
    width: 64,
    height: 64,
    borderRadius: 8,
    overflow: "hidden",
    flexDirection: "row",
    flexWrap: "wrap",
  },
});
