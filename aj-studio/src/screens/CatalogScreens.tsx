import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ReactNode } from "react";
import {
  FlatList,
  Linking,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import { catalog, downloadAll, player } from "../app/services";
import { COLLECTIONS, type Page } from "../catalog/catalog";
import { downloadBlocker } from "../domain/access";
import { genreById } from "../domain/genres";
import type { Release, Track } from "../domain/types";
import {
  Artwork,
  Button,
  IconButton,
  Loading,
  Message,
  SectionTitle,
  Text,
} from "../ui/base";
import { formatBytes, plural } from "../ui/format";
import { ReleaseRow, ReleaseShelf, TrackRow } from "../ui/music";
import type { RootParams } from "../ui/navigation";
import { DetailScreen } from "../ui/Screen";
import { colours, GUTTER } from "../ui/theme";
import { useLoad } from "../ui/useLoad";
import { usePages } from "../ui/usePages";

export function ReleaseScreen({
  route,
}: NativeStackScreenProps<RootParams, "Release">) {
  const { release } = route.params;
  const { width } = useWindowDimensions();
  const { data, error, reload } = useLoad(release.id, () =>
    catalog.release(release.ref),
  );
  const tracks = data?.tracks ?? [];
  const allowed = tracks.filter((track) => downloadBlocker(track) === null);
  const bytes = allowed.reduce(
    (total, track) => total + (track.sizeBytes ?? 0),
    0,
  );
  return (
    <DetailScreen
      title=""
      action={
        <IconButton
          icon="open-outline"
          label="Open on the Internet Archive"
          onPress={() => void Linking.openURL(release.sourceUrl)}
        />
      }
    >
      <FlatList
        testID="release-tracks"
        data={tracks}
        keyExtractor={(track) => track.id}
        initialNumToRender={12}
        contentContainerStyle={styles.content}
        renderItem={({ item, index }) => (
          <TrackRow
            track={item}
            number={index + 1}
            onPress={() => void player.playTracks(tracks, index)}
          />
        )}
        ListHeaderComponent={
          <View style={styles.header}>
            <Artwork
              uri={release.artworkUrl}
              size={Math.min(width * 0.52, 260)}
              radius={14}
            />
            <Text variant="title" style={styles.centred}>
              {release.title}
            </Text>
            <Text variant="detail" style={styles.centred}>
              {[release.artist, release.year, release.licence.name]
                .filter(Boolean)
                .join("  ·  ")}
            </Text>
            {tracks.length > 0 && (
              <View style={styles.actions}>
                <Button
                  label="Play"
                  icon="play"
                  testID="play-all"
                  onPress={() => void player.playTracks(tracks)}
                  style={styles.flex}
                />
                {allowed.length > 0 && (
                  <Button
                    label={`Save all${bytes ? ` (${formatBytes(bytes)})` : ""}`}
                    icon="arrow-down"
                    tone="quiet"
                    testID="download-all"
                    onPress={() => void downloadAll(allowed)}
                  />
                )}
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          error ? (
            <Message
              icon="cloud-offline-outline"
              title="Couldn't open this album"
              body={error}
              action="Try again"
              onAction={reload}
            />
          ) : data ? (
            <Message
              icon="musical-notes-outline"
              title="No playable files"
              body="The Internet Archive lists this album without any audio this phone can play."
            />
          ) : (
            <Loading label="Opening album" />
          )
        }
      />
    </DetailScreen>
  );
}

type Item =
  | { kind: "track"; track: Track; index: number }
  | { kind: "release"; release: Release };

/** Songs, then albums, with more loaded as the listener scrolls. */
function MusicList({
  page,
  onMore,
  onRetry,
  footer,
  emptyTitle,
  emptyBody,
}: {
  page: Page;
  onMore?: () => void;
  onRetry: () => void;
  footer?: ReactNode;
  emptyTitle: string;
  emptyBody: string;
}) {
  const items: Item[] = [
    ...page.tracks.map((track, index) => ({
      kind: "track" as const,
      track,
      index,
    })),
    ...page.releases.map((release) => ({
      kind: "release" as const,
      release,
    })),
  ];
  const failed = page.notices.length > 0;
  return (
    <FlatList
      data={items}
      keyExtractor={(item) =>
        item.kind === "track" ? item.track.id : item.release.id
      }
      initialNumToRender={10}
      windowSize={7}
      contentContainerStyle={styles.content}
      onEndReached={onMore}
      onEndReachedThreshold={0.4}
      renderItem={({ item }) =>
        item.kind === "track" ? (
          <TrackRow
            track={item.track}
            onPress={() => void player.playTracks(page.tracks, item.index)}
          />
        ) : (
          <ReleaseRow release={item.release} />
        )
      }
      ListEmptyComponent={
        page.loading ? undefined : (
          <Message
            icon={failed ? "cloud-offline-outline" : "musical-notes-outline"}
            title={failed ? "Couldn't load this" : emptyTitle}
            body={failed ? page.notices.join(" ") : emptyBody}
            {...(failed ? { action: "Try again", onAction: onRetry } : {})}
          />
        )
      }
      ListFooterComponent={
        <>
          {page.loading && <Loading />}
          {!page.loading && failed && items.length > 0 && (
            <Text variant="detail" style={styles.notice}>
              {page.notices.join(" ")}
            </Text>
          )}
          {!page.loading && footer}
        </>
      }
    />
  );
}

export function GenreScreen({
  route,
}: NativeStackScreenProps<RootParams, "Genre">) {
  const genre = genreById(route.params.genreId)!;
  const { page, more, retry } = usePages((number, onUpdate) =>
    catalog.genre(genre, number, onUpdate),
  );
  const related = useLoad(genre.id, () => catalog.related(genre));
  return (
    <DetailScreen title={genre.name}>
      <MusicList
        page={page}
        onMore={more}
        onRetry={retry}
        emptyTitle={`No ${genre.name} yet`}
        emptyBody={`None of the connected catalogues tag any openly licensed music as ${genre.name} right now.`}
        footer={
          genre.related && related.data && related.data.length > 0 ? (
            <>
              <SectionTitle title={genre.related.label} />
              <ReleaseShelf releases={related.data} />
            </>
          ) : null
        }
      />
    </DetailScreen>
  );
}

export function CollectionScreen({
  route,
}: NativeStackScreenProps<RootParams, "Collection">) {
  const collection = COLLECTIONS.find(
    (item) => item.id === route.params.collectionId,
  )!;
  const { page, more, retry } = usePages((number, onUpdate) =>
    collection.load(catalog, number, onUpdate),
  );
  return (
    <DetailScreen title={collection.title}>
      <MusicList
        page={page}
        onMore={more}
        onRetry={retry}
        emptyTitle="This collection is empty"
        emptyBody="The source has nothing in it right now."
      />
    </DetailScreen>
  );
}

export function ArtistScreen({
  route,
}: NativeStackScreenProps<RootParams, "Artist">) {
  const { source, reference, name } = route.params;
  const { page, retry } = usePages((_, onUpdate) =>
    catalog.artist(source, reference, onUpdate),
  );
  const count = page.tracks.length + page.releases.length;
  return (
    <DetailScreen title="">
      <View style={styles.artist}>
        <Text variant="title">{name}</Text>
        {!page.loading && count > 0 && (
          <Text variant="detail">
            {page.tracks.length > 0
              ? plural(page.tracks.length, "track")
              : plural(page.releases.length, "release")}
          </Text>
        )}
      </View>
      <MusicList
        page={page}
        onRetry={retry}
        emptyTitle="Nothing else here"
        emptyBody="The source lists no other openly licensed music by this artist."
      />
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32 },
  header: {
    alignItems: "center",
    gap: 10,
    paddingHorizontal: GUTTER,
    paddingBottom: 16,
  },
  centred: { textAlign: "center" },
  actions: { flexDirection: "row", gap: 12, marginTop: 10 },
  notice: { padding: GUTTER, color: colours.muted },
  artist: { paddingHorizontal: GUTTER, paddingBottom: 12 },
});
