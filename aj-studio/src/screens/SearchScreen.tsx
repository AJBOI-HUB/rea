import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { catalog, player, repository } from "../app/services";
import { useConnection, useDownloads } from "../app/stores";
import type { Availability } from "../catalog/catalog";
import { genreById, GENRES } from "../domain/genres";
import type { Release, Track } from "../domain/types";
import {
  Button,
  Chip,
  Icon,
  IconButton,
  Loading,
  Message,
  SectionTitle,
  Text,
  type IconName,
} from "../ui/base";
import { ArtistRow, ReleaseRow, TrackRow } from "../ui/music";
import { TabScreen } from "../ui/Screen";
import { colours, fonts, GUTTER } from "../ui/theme";
import { usePages } from "../ui/usePages";

const AVAILABILITY: { id: Availability; label: string }[] = [
  { id: "download", label: "Downloadable" },
  { id: "preview", label: "Preview only" },
  { id: "all", label: "Everything" },
];

type ResultView = "songs" | "albums" | "artists";
const VIEWS: { id: ResultView; label: string }[] = [
  { id: "songs", label: "Songs" },
  { id: "albums", label: "Albums" },
  { id: "artists", label: "Artists" },
];

export function SearchScreen() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [availability, setAvailability] = useState<Availability>("download");
  const [genreId, setGenreId] = useState<string | null>(null);
  const [filters, setFilters] = useState(false);
  const [recent, setRecent] = useState(() => repository.recentSearches());
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const searching = query !== "" || genreId !== null;
  const typing = text.trim() !== query;

  const submit = (value: string) => {
    const next = value.trim();
    setText(next);
    setQuery(next);
    Keyboard.dismiss();
    if (next) {
      repository.addRecentSearch(next, Date.now());
      setRecent(repository.recentSearches());
    }
  };

  const active = (availability === "download" ? 0 : 1) + (genreId ? 1 : 0);
  return (
    <TabScreen title="Search">
      <View style={styles.bar}>
        <View style={styles.field}>
          <Icon name="search" size={20} colour={colours.muted} />
          <TextInput
            ref={input}
            value={text}
            onChangeText={setText}
            // State can lag behind a fast typist, so use the field's own text.
            onSubmitEditing={(event) => submit(event.nativeEvent.text)}
            placeholder="Songs, artists, albums, genres"
            placeholderTextColor={colours.muted}
            returnKeyType="search"
            autoCorrect={false}
            testID="search-input"
            accessibilityLabel="Search music"
            selectionColor={colours.amber}
            style={styles.input}
          />
          {text !== "" && (
            <IconButton
              icon="close"
              size={18}
              label="Clear search"
              onPress={() => {
                setText("");
                setQuery("");
                input.current?.focus();
              }}
            />
          )}
        </View>
        <IconButton
          icon="options-outline"
          label={active ? `Filters, ${active} active` : "Filters"}
          testID="filters"
          colour={active || filters ? colours.amber : colours.text}
          onPress={() => setFilters(!filters)}
        />
      </View>
      {filters && (
        <View style={styles.filters}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {AVAILABILITY.map((option) => (
              <Chip
                key={option.id}
                label={option.label}
                testID={`availability-${option.id}`}
                selected={availability === option.id}
                onPress={() => setAvailability(option.id)}
              />
            ))}
          </ScrollView>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {GENRES.map((genre) => (
              <Chip
                key={genre.id}
                label={genre.name}
                selected={genreId === genre.id}
                onPress={() =>
                  setGenreId(genreId === genre.id ? null : genre.id)
                }
              />
            ))}
          </ScrollView>
        </View>
      )}
      {typing && text.trim() !== "" ? (
        <Suggestions text={text} onPick={submit} />
      ) : searching ? (
        <Results
          key={`${query}|${availability}|${genreId}`}
          query={query}
          availability={availability}
          genreId={genreId}
        />
      ) : (
        <Recent
          recent={recent}
          onPick={submit}
          onChange={() => setRecent(repository.recentSearches())}
        />
      )}
    </TabScreen>
  );
}

function Line({
  icon,
  text,
  onPress,
  onRemove,
}: {
  icon: IconName;
  text: string;
  onPress: () => void;
  onRemove?: () => void;
}) {
  return (
    <View style={styles.line}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Search for ${text}`}
        android_ripple={{ color: colours.raised }}
        onPress={onPress}
        style={styles.lineMain}
      >
        <Icon name={icon} size={19} colour={colours.muted} />
        <Text numberOfLines={1} style={styles.flex}>
          {text}
        </Text>
      </Pressable>
      {onRemove && (
        <IconButton
          icon="close"
          size={18}
          colour={colours.muted}
          label={`Forget ${text}`}
          onPress={onRemove}
        />
      )}
    </View>
  );
}

function Suggestions({
  text,
  onPick,
}: {
  text: string;
  onPick: (value: string) => void;
}) {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      void catalog.suggest(text).then((found) => {
        if (current) setItems(found);
      });
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text]);
  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      <Line icon="search" text={text.trim()} onPress={() => onPick(text)} />
      {items
        .filter((item) => item.toLowerCase() !== text.trim().toLowerCase())
        .map((item) => (
          <Line
            key={item}
            icon="arrow-up-outline"
            text={item}
            onPress={() => onPick(item)}
          />
        ))}
    </ScrollView>
  );
}

function Recent({
  recent,
  onPick,
  onChange,
}: {
  recent: string[];
  onPick: (value: string) => void;
  onChange: () => void;
}) {
  if (recent.length === 0) {
    return (
      <Message
        icon="search"
        title="Find something to keep"
        body="Results come straight from the Internet Archive, and everything marked downloadable is free to save."
      />
    );
  }
  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      <View style={styles.recentTitle}>
        <Text variant="heading" style={styles.flex}>
          Recent searches
        </Text>
        <Button
          label="Clear"
          tone="quiet"
          onPress={() => {
            repository.clearRecentSearches();
            onChange();
          }}
        />
      </View>
      {recent.map((item) => (
        <Line
          key={item}
          icon="time-outline"
          text={item}
          onPress={() => onPick(item)}
          onRemove={() => {
            repository.removeRecentSearch(item);
            onChange();
          }}
        />
      ))}
    </ScrollView>
  );
}

function Results({
  query,
  availability,
  genreId,
}: {
  query: string;
  availability: Availability;
  genreId: string | null;
}) {
  const [view, setView] = useState<ResultView>("songs");
  const offline = useConnection((state) => state.connection === "none");
  const genre = genreId ? genreById(genreId) : null;
  const { page, more, retry } = usePages((number, onUpdate) =>
    catalog.search(
      query,
      { availability, genre: genre ?? null, page: number },
      onUpdate,
    ),
  );
  const { tracks, releases } = page;
  // Songs the listener added themselves aren't in any catalogue.
  const records = useDownloads((state) => state.records);
  const own =
    view === "songs"
      ? repository
          .searchSaved(query, 200)
          .filter(
            ({ id, source }) =>
              source === "phone" && records[id]?.status === "completed",
          )
          .slice(0, 10)
      : [];

  const artists = [
    ...new Map(
      [
        ...tracks.map((track) => ({
          name: track.artist,
          source: track.source,
          reference: track.artistRef,
          artworkUrl: track.artworkUrl,
        })),
        ...releases.map((release) => ({
          name: release.artist,
          source: release.source,
          reference: release.artist,
          artworkUrl: release.artworkUrl,
        })),
      ]
        .filter((artist) => artist.reference !== null)
        .map((artist) => [`${artist.source}:${artist.reference}`, artist]),
    ).entries(),
  ];

  const header = (
    <>
      <View style={styles.views}>
        {VIEWS.map((option) => (
          <Pressable
            key={option.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === option.id }}
            testID={`view-${option.id}`}
            onPress={() => setView(option.id)}
            style={[styles.view, view === option.id && styles.viewSelected]}
          >
            <Text
              variant="item"
              style={view !== option.id && { color: colours.muted }}
            >
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {own.length > 0 && (
        <View testID="own-results">
          <SectionTitle title="On this phone" />
          {own.map((track, index) => (
            <TrackRow
              key={track.id}
              track={track}
              onPress={() => void player.playTracks(own, index)}
            />
          ))}
          {tracks.length > 0 && <SectionTitle title="From the catalogues" />}
        </View>
      )}
    </>
  );

  const failed = page.notices.length > 0;
  const footer = page.loading ? (
    <Loading label="Searching the catalogues" />
  ) : (
    failed && (
      <View style={styles.notices}>
        {page.notices.map((notice) => (
          <Text key={notice} variant="detail">
            {notice}
          </Text>
        ))}
        <Button label="Try again" tone="quiet" onPress={retry} />
      </View>
    )
  );

  const empty =
    page.loading || own.length > 0 ? undefined : offline ? (
      <Message
        icon="cloud-offline-outline"
        title="You're offline"
        body="Search needs the internet. Your downloads are in the Downloads tab."
      />
    ) : failed ? (
      <Message
        icon="alert-circle-outline"
        title="The search didn't finish"
        body="A catalogue didn't answer, so there may be more to find."
      />
    ) : view === "songs" && releases.length > 0 ? (
      <Message
        icon="albums-outline"
        title="No songs by that name"
        body="Some albums match, though."
        action="See albums"
        onAction={() => setView("albums")}
      />
    ) : (
      <Message
        icon="musical-notes-outline"
        title="Nothing found"
        body={
          availability === "download"
            ? "The connected catalogues hold openly licensed music, so many well-known songs aren't here. Try a genre, a mood or fewer words."
            : "Try fewer words, or a different filter."
        }
      />
    );

  const shared = {
    ListHeaderComponent: header,
    ListFooterComponent: footer || undefined,
    ListEmptyComponent: empty,
    onEndReached: more,
    onEndReachedThreshold: 0.4,
    keyboardShouldPersistTaps: "handled" as const,
    contentContainerStyle: styles.results,
    initialNumToRender: 10,
    windowSize: 7,
  };

  if (view === "albums") {
    return (
      <FlatList<Release>
        {...shared}
        key="albums"
        data={releases}
        keyExtractor={(release) => release.id}
        renderItem={({ item }) => <ReleaseRow release={item} />}
      />
    );
  }
  if (view === "artists") {
    return (
      <FlatList
        {...shared}
        key="artists"
        data={artists}
        keyExtractor={([key]) => key}
        renderItem={({ item: [, artist] }) => (
          <ArtistRow
            source={artist.source}
            name={artist.name}
            reference={artist.reference!}
            artworkUrl={artist.artworkUrl}
          />
        )}
      />
    );
  }
  return (
    <FlatList<Track>
      {...shared}
      key="songs"
      testID="search-results"
      data={tracks}
      keyExtractor={(track) => track.id}
      renderItem={({ item, index }) => (
        <TrackRow
          track={item}
          onPress={() => void player.playTracks(tracks, index)}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: GUTTER,
    paddingRight: 8,
    gap: 4,
  },
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    paddingLeft: 14,
    borderRadius: 14,
    backgroundColor: colours.raised,
  },
  input: {
    flex: 1,
    paddingHorizontal: 10,
    color: colours.text,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  filters: { paddingTop: 12, gap: 8 },
  chips: { paddingHorizontal: GUTTER, gap: 8 },
  line: { flexDirection: "row", alignItems: "center", paddingRight: 8 },
  lineMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 50,
    paddingLeft: GUTTER,
  },
  recentTitle: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: GUTTER,
    paddingTop: 20,
    paddingBottom: 8,
  },
  views: { flexDirection: "row", gap: 24, paddingHorizontal: GUTTER },
  view: {
    minHeight: 48,
    justifyContent: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  viewSelected: { borderBottomColor: colours.amber },
  results: { paddingBottom: 32 },
  notices: { padding: GUTTER, gap: 10, alignItems: "flex-start" },
});
