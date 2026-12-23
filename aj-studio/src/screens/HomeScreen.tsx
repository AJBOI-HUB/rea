import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { useMemo } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import { catalog, player, repository, toggleGenre } from "../app/services";
import {
  useConnection,
  useDownloads,
  useLibrary,
  useSettings,
} from "../app/stores";
import { COLLECTIONS } from "../catalog/catalog";
import { GENRES } from "../domain/genres";
import type { Release } from "../domain/types";
import {
  Artwork,
  Button,
  Chip,
  IconButton,
  Loading,
  Message,
  SectionTitle,
  Text,
} from "../ui/base";
import { plural } from "../ui/format";
import {
  ReleaseShelf,
  TrackRow,
  TrackShelf,
  useOpenRelease,
} from "../ui/music";
import { TabScreen } from "../ui/Screen";
import { colours, fonts, GUTTER } from "../ui/theme";
import { useLoad } from "../ui/useLoad";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  return hour < 18 ? "Good afternoon" : "Good evening";
}

export function HomeScreen() {
  const navigation = useNavigation();
  const recent = useLibrary((state) => state.recent);
  const offline = useConnection((state) => state.connection === "none");
  const releases = useLoad("new-releases", () => catalog.newReleases());
  const tracks = useLoad("new-tracks", () => catalog.newTracks());
  const packs = useLoad("packs", () => catalog.packs());
  const reload = () => {
    releases.reload();
    tracks.reload();
    packs.reload();
  };
  const [lead, ...others] = releases.data ?? [];
  const nothing = !releases.data && !tracks.data && !packs.data;
  const failure = releases.error ?? tracks.error ?? packs.error;

  return (
    <TabScreen
      title={greeting()}
      action={
        <IconButton
          icon="settings-outline"
          label="Settings"
          testID="settings"
          onPress={() => navigation.navigate("Settings")}
        />
      }
    >
      <ScrollView
        contentContainerStyle={styles.content}
        testID="home-scroll"
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={reload}
            colors={[colours.onAmber]}
            progressBackgroundColor={colours.amber}
          />
        }
      >
        {lead && <Lead release={lead} />}
        {recent.length > 0 && (
          <>
            <SectionTitle title="Recently played" />
            <TrackShelf tracks={recent.slice(0, 15)} />
          </>
        )}
        {offline && <OfflineMusic />}
        {nothing &&
          (failure ? (
            <Message
              icon="cloud-offline-outline"
              title="No new music right now"
              body={failure}
              action="Try again"
              onAction={reload}
            />
          ) : (
            <Loading />
          ))}
        <Recommendations />
        {tracks.data && tracks.data.length > 0 && (
          <>
            <SectionTitle title="New on ccMixter" />
            {tracks.data.slice(0, 5).map((track, index) => (
              <TrackRow
                key={track.id}
                track={track}
                onPress={() => void player.playTracks(tracks.data!, index)}
              />
            ))}
          </>
        )}
        {others.length > 0 && (
          <>
            <SectionTitle title="New on the Internet Archive" />
            <ReleaseShelf releases={others} />
          </>
        )}
        {packs.data && packs.data.length > 0 && (
          <>
            <SectionTitle
              title="Music packs"
              detail="Whole albums you can save in one tap, most downloaded first"
            />
            <ReleaseShelf releases={packs.data} />
          </>
        )}
        <SectionTitle title="Collections" />
        <View style={styles.collections}>
          {COLLECTIONS.map((collection) => (
            <Pressable
              key={collection.id}
              accessibilityRole="button"
              android_ripple={{ color: colours.raised }}
              onPress={() =>
                navigation.navigate("Collection", {
                  collectionId: collection.id,
                })
              }
              style={styles.collection}
            >
              <Text variant="item">{collection.title}</Text>
              <Text variant="detail">{collection.subtitle}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </TabScreen>
  );
}

function Lead({ release }: { release: Release }) {
  const open = useOpenRelease();
  const { width } = useWindowDimensions();
  const size = Math.min(width - GUTTER * 2, 480);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`New release: ${release.title} by ${release.artist}`}
      onPress={() => open(release)}
      style={[styles.lead, { width: size, height: size * 0.86 }]}
    >
      <Artwork uri={release.artworkUrl} size={size} radius={0} />
      <LinearGradient
        colors={["#0B0A0900", "#0B0A09B8", "#0B0A09F5"]}
        locations={[0.25, 0.65, 1]}
        style={styles.leadText}
      >
        <Text style={styles.leadNote}>Just added</Text>
        <Text variant="title" numberOfLines={2}>
          {release.title}
        </Text>
        <Text variant="detail" numberOfLines={1}>
          {release.artist}, {release.licence.name}
        </Text>
      </LinearGradient>
    </Pressable>
  );
}

function OfflineMusic() {
  const records = useDownloads((state) => state.records);
  const tracks = Object.values(records)
    .filter((record) => record.status === "completed")
    .map((record) => record.track);
  if (tracks.length === 0) return null;
  return (
    <View style={styles.offline}>
      <Text variant="heading">{plural(tracks.length, "track")} ready</Text>
      <Text variant="detail">Saved on this phone, no data needed.</Text>
      <Button
        label="Shuffle downloads"
        icon="shuffle"
        onPress={() => void player.shuffleTracks(tracks)}
      />
    </View>
  );
}

/** Listening history leads; the genres a new listener picks fill the gap. */
function Recommendations() {
  const chosen = useSettings((state) => state.genres);
  const recent = useLibrary((state) => state.recent);
  const favourites = useLibrary((state) => state.favourites);
  const genre = useMemo(() => {
    const listened = repository
      .topGenres()
      .map((name) => GENRES.find((item) => item.name === name))
      .find((item) => item !== undefined);
    if (listened) return { item: listened, learned: true };
    const picked = GENRES.find((item) => item.id === chosen[0]);
    return picked ? { item: picked, learned: false } : null;
    // The lists are what topGenres reads.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, recent, favourites]);

  return (
    <>
      {!genre?.learned && (
        <>
          <SectionTitle
            title="What do you like?"
            detail="Pick a few and we'll suggest music to match"
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {GENRES.map((item) => (
              <Chip
                key={item.id}
                label={item.name}
                selected={chosen.includes(item.id)}
                onPress={() => toggleGenre(item.id)}
              />
            ))}
          </ScrollView>
        </>
      )}
      {genre && (
        <GenrePicks
          key={genre.item.id}
          genreId={genre.item.id}
          title={
            genre.learned
              ? `Because you play ${genre.item.name}`
              : `${genre.item.name} for you`
          }
        />
      )}
    </>
  );
}

function GenrePicks({ genreId, title }: { genreId: string; title: string }) {
  const genre = GENRES.find((item) => item.id === genreId)!;
  const played = useLibrary((state) => state.recent);
  const page = useLoad(`picks-${genreId}`, () => catalog.genre(genre, 1));
  if (!page.data) return null;
  const heard = new Set(played.map((track) => track.id));
  const fresh = page.data.tracks.filter((track) => !heard.has(track.id));
  if (fresh.length + page.data.releases.length === 0) return null;
  return (
    <>
      <SectionTitle title={title} />
      {fresh.slice(0, 4).map((track, index) => (
        <TrackRow
          key={track.id}
          track={track}
          onPress={() => void player.playTracks(fresh, index)}
        />
      ))}
      {fresh.length === 0 && (
        <ReleaseShelf releases={page.data.releases.slice(0, 10)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 32 },
  lead: {
    alignSelf: "center",
    borderRadius: 18,
    overflow: "hidden",
    marginTop: 6,
  },
  leadText: {
    ...StyleSheet.absoluteFill,
    justifyContent: "flex-end",
    padding: 18,
    gap: 4,
  },
  leadNote: { fontFamily: fonts.bold, color: colours.amber },
  chips: { paddingHorizontal: GUTTER, gap: 8 },
  collections: { marginHorizontal: GUTTER, gap: 1 },
  collection: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colours.line,
  },
  offline: {
    margin: GUTTER,
    marginBottom: 0,
    padding: 18,
    gap: 8,
    borderRadius: 16,
    backgroundColor: colours.surface,
  },
});
