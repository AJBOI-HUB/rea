import React, {useCallback, useEffect, useState} from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect, useRoute} from '@react-navigation/native';
import {useLibraryVersion} from '../app/AppProviders';
import {useTrackActions} from '../app/TrackActionsProvider';
import {Screen, ScreenHeader} from '../components/ui/Screen';
import {Icon} from '../components/ui/Icon';
import {Chip, EmptyState, SourceBadge} from '../components/ui/primitives';
import {TrackCarousel, TrackList} from '../components/TrackList';
import {GENRES, type GenreId, type MusicTrack, type ProviderResult} from '../types/music';
import {unifiedSearch} from '../services/search/unifiedSearch';
import {providerSummary} from '../services/search/unifiedSearch';
import {colors, font, genreMeta, radius, spacing} from '../theme';

export function DiscoverScreen() {
  const route = useRoute();
  const initial = (route.params as {genre?: GenreId} | undefined)?.genre;
  const [genre, setGenre] = useState<GenreId | 'all'>(initial ?? 'all');
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [sources, setSources] = useState<ProviderResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const actions = useTrackActions();
  useLibraryVersion();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await unifiedSearch({
        text: genre === 'all' ? 'trending' : genreMeta[genre].label,
        genre,
        source: 'all',
        limit: 30,
      });
      setTracks(result.tracks);
      setSources(result.bySource);
      if (result.tracks.length === 0) {
        setError(result.errors[0]?.message ?? 'No results for this genre yet.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load discoveries');
    } finally {
      setLoading(false);
    }
  }, [genre]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    void load();
  }, [load]);

  const youtubeTracks = tracks.filter(track => track.source === 'youtube');
  const downloadTracks = tracks.filter(track => Boolean(track.download));
  const otherTracks = tracks.filter(track => track.source !== 'youtube' && !track.download);

  return (
    <Screen scroll={false} bottomInset={150}>
      <ScreenHeader
        eyebrow="Discover"
        title={genre === 'all' ? 'Find your next favourite' : genreMeta[genre].label}
        subtitle="YouTube videos and legally downloadable music, side by side"
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={styles.chipScroll}
      >
        <Chip label="All genres" selected={genre === 'all'} onPress={() => setGenre('all')} />
        {GENRES.map(item => (
          <Chip
            key={item}
            label={`${genreMeta[item].emoji} ${genreMeta[item].label}`}
            selected={genre === item}
            onPress={() => setGenre(item)}
          />
        ))}
      </ScrollView>

      <View style={styles.sourceRow}>
        {sources.map(result => (
          <View key={result.source} style={styles.sourcePill}>
            <SourceBadge source={result.source} compact />
            <Text style={styles.sourceStatus} numberOfLines={1}>
              {providerSummary(result)}
            </Text>
          </View>
        ))}
      </View>

      {loading ? (
        <View style={styles.skeleton}>
          {[0, 1, 2, 3].map(index => (
            <View key={index} style={styles.skeletonRow}>
              <View style={styles.skeletonArt} />
              <View style={{flex: 1, gap: 6}}>
                <View style={styles.skeletonLine} />
                <View style={[styles.skeletonLine, {width: '55%'}]} />
              </View>
            </View>
          ))}
        </View>
      ) : tracks.length === 0 ? (
        <EmptyState
          icon="compass"
          title="Nothing here yet"
          description={error ?? 'Try another genre or search for a specific artist.'}
          action={<Chip label="Try Afrobeats" selected onPress={() => setGenre('afrobeats')} />}
        />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {youtubeTracks.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <Icon name="youtube" size={16} color={colors.gold} />
                  <Text style={styles.sectionTitle}>YouTube picks</Text>
                </View>
                <Text style={styles.sectionMeta}>{youtubeTracks.length} videos</Text>
              </View>
              <TrackCarousel
                tracks={youtubeTracks.slice(0, 10)}
                onSelect={track => actions.play(track)}
              />
            </View>
          ) : null}

          {downloadTracks.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <Icon name="download" size={16} color={colors.gold} />
                  <Text style={styles.sectionTitle}>Legal downloads</Text>
                </View>
                <Text style={styles.sectionMeta}>{downloadTracks.length} tracks</Text>
              </View>
              <TrackCarousel
                tracks={downloadTracks.slice(0, 10)}
                onSelect={track => actions.play(track)}
              />
            </View>
          ) : null}

          {otherTracks.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <Icon name="music" size={16} color={colors.gold} />
                  <Text style={styles.sectionTitle}>More from the catalogues</Text>
                </View>
                <Text style={styles.sectionMeta}>{otherTracks.length} tracks</Text>
              </View>
              <TrackList tracks={otherTracks.slice(0, 12)} contentContainerStyle={styles.list} />
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorCard}>
              <Icon name="alert" size={16} color={colors.warning} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.note}>
            <Text style={styles.noteText}>
              YouTube results play in the official embedded player and can never be downloaded.
              Catalogue results show their licence and attribution before any download starts.
            </Text>
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: {paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.sm},
  chipScroll: {flexGrow: 0},
  sourceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sourceStatus: {color: colors.textDim, fontSize: 9, maxWidth: 90},
  scroll: {flex: 1},
  content: {paddingBottom: 40, paddingTop: spacing.sm},
  section: {marginBottom: spacing.xl},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  sectionTitleRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  sectionTitle: {color: colors.text, fontSize: font.sizes.subtitle, fontWeight: font.weights.bold},
  sectionMeta: {color: colors.textDim, fontSize: 10},
  list: {paddingHorizontal: spacing.xs},
  skeleton: {paddingHorizontal: spacing.lg, gap: spacing.md, paddingTop: spacing.md},
  skeletonRow: {flexDirection: 'row', gap: spacing.md, alignItems: 'center'},
  skeletonArt: {width: 50, height: 50, borderRadius: radius.sm, backgroundColor: colors.surfaceRaised},
  skeletonLine: {height: 12, borderRadius: 6, backgroundColor: colors.surfaceRaised},
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: `${colors.warning}44`,
    backgroundColor: `${colors.warning}12`,
  },
  errorText: {color: colors.warning, fontSize: font.sizes.small, flex: 1},
  note: {marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border},
  noteText: {color: colors.textDim, fontSize: 10, lineHeight: 15},
});
