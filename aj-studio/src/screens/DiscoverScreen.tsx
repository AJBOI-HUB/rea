import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { useMemo } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { catalog } from "../app/services";
import { COLLECTIONS } from "../catalog/catalog";
import { GENRES } from "../domain/genres";
import type { SourceId } from "../domain/types";
import { Artwork, Icon, SectionTitle, Text } from "../ui/base";
import { ReleaseShelf } from "../ui/music";
import { TabScreen } from "../ui/Screen";
import { colours, fonts, GUTTER } from "../ui/theme";
import { useLoad } from "../ui/useLoad";

type ArtistCard = {
  key: string;
  name: string;
  source: SourceId;
  reference: string;
  artworkUrl: string | null;
};

export function DiscoverScreen() {
  const navigation = useNavigation();
  const tracks = useLoad("new-tracks", () => catalog.newTracks());
  const packs = useLoad("packs", () => catalog.packs());

  const artists = useMemo(() => {
    const cards: ArtistCard[] = [
      ...(packs.data ?? []).map((release) => ({
        name: release.artist,
        source: release.source,
        reference: release.artist,
        artworkUrl: release.artworkUrl,
      })),
      ...(tracks.data ?? []).map((track) => ({
        name: track.artist,
        source: track.source,
        reference: track.artistRef ?? track.artist,
        artworkUrl: track.artworkUrl,
      })),
    ].map((card) => ({ ...card, key: `${card.source}:${card.reference}` }));
    return [...new Map(cards.map((card) => [card.key, card])).values()].filter(
      (card) => !/^(unknown|various)/i.test(card.name),
    );
  }, [packs.data, tracks.data]);

  return (
    <TabScreen title="Discover">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.genres}>
          {GENRES.map((genre) => (
            <Pressable
              key={genre.id}
              accessibilityRole="button"
              accessibilityLabel={genre.name}
              testID={`genre-${genre.id}`}
              onPress={() =>
                navigation.navigate("Genre", { genreId: genre.id })
              }
              style={({ pressed }) => [styles.genre, pressed && styles.pressed]}
            >
              <LinearGradient
                colors={genre.colours}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.genreFill}
              >
                <Text style={styles.genreName}>{genre.name}</Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>
        {artists.length > 0 && (
          <>
            <SectionTitle title="Artists to explore" />
            <FlatList
              horizontal
              data={artists}
              keyExtractor={(artist) => artist.key}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.shelf}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.name}
                  onPress={() =>
                    navigation.navigate("Artist", {
                      source: item.source,
                      reference: item.reference,
                      name: item.name,
                    })
                  }
                  style={styles.artist}
                >
                  <Artwork uri={item.artworkUrl} size={96} round />
                  <Text numberOfLines={2} style={styles.artistName}>
                    {item.name}
                  </Text>
                </Pressable>
              )}
            />
          </>
        )}
        <SectionTitle title="Collections" />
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
            <View style={styles.flex}>
              <Text variant="item">{collection.title}</Text>
              <Text variant="detail">{collection.subtitle}</Text>
            </View>
            <Icon name="chevron-forward" size={18} colour={colours.muted} />
          </Pressable>
        ))}
        {packs.data && packs.data.length > 0 && (
          <>
            <SectionTitle
              title="Music packs"
              detail="Whole albums you can save in one tap"
            />
            <ReleaseShelf releases={packs.data} />
          </>
        )}
      </ScrollView>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32 },
  genres: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: GUTTER,
    paddingTop: 6,
  },
  genre: {
    flexBasis: "47%",
    flexGrow: 1,
    height: 84,
    borderRadius: 14,
    overflow: "hidden",
  },
  genreFill: { flex: 1, padding: 14, justifyContent: "flex-end" },
  genreName: { fontFamily: fonts.display, fontSize: 19, lineHeight: 24 },
  pressed: { opacity: 0.75 },
  shelf: { paddingHorizontal: GUTTER, gap: 16 },
  artist: { width: 96, alignItems: "center", gap: 8 },
  artistName: {
    textAlign: "center",
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 18,
  },
  collection: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: GUTTER,
    paddingVertical: 12,
  },
});
