import React, {useCallback, useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useDownloadJobs, useLibraryVersion, useServices} from '../app/AppProviders';
import {navigate} from '../app/navigationRef';
import {Screen, ScreenHeader} from '../components/ui/Screen';
import {Icon} from '../components/ui/Icon';
import {Artwork} from '../components/ui/Artwork';
import {Button, FadeInView, SourceBadge, Stat} from '../components/ui/primitives';
import {TrackCarousel} from '../components/TrackList';
import {GENRES, type MusicTrack} from '../types/music';
import {unifiedSearch} from '../services/search/unifiedSearch';
import {summariseStorage, deriveArtists} from '../services/library/libraryLogic';
import {formatBytes, formatRelativeTime} from '../utils/format';
import {colors, font, genreMeta, radius, spacing} from '../theme';

export function HomeScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const {library, youtube} = useServices();
  const version = useLibraryVersion();
  const jobs = useDownloadJobs();
  const [editorial, setEditorial] = useState<MusicTrack[]>([]);
  const [spotlight, setSpotlight] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const completed = jobs.filter(job => job.status === 'completed');
  const recent = library.getRecent();
  const favourites = library.getFavouriteTracks();
  const playlists = library.getPlaylists();
  const storage = summariseStorage(completed);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalogue, youtubeResult] = await Promise.all([
        unifiedSearch({text: 'afrobeats', genre: 'afrobeats', source: 'downloadable', limit: 12}),
        youtube.isConfigured()
          ? youtube.search({query: 'afrobeats official video', limit: 8}).catch(() => null)
          : Promise.resolve(null),
      ]);
      setEditorial(catalogue.tracks);
      setSpotlight(youtubeResult?.tracks ?? []);
      if (catalogue.tracks.length === 0 && catalogue.errors.length > 0) {
        setError(catalogue.errors.map(item => item.message).join(' · '));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load music');
    } finally {
      setLoading(false);
    }
  }, [youtube]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      void load();
    });
    return unsubscribe;
  }, [navigation, load]);

  void version;
  void route;

  return (
    <Screen
      scroll
      bottomInset={150}
      header={
        <ScreenHeader
          eyebrow="AJ STUDIO"
          title="Your studio"
          subtitle="Discover. Listen. Download. Anywhere."
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              onPress={() => navigate('Settings')}
              style={styles.settings}
            >
              <Icon name="settings" size={19} color={colors.textMuted} />
            </Pressable>
          }
        />
      }
    >
      <FadeInView style={styles.heroWrap}>
        <View style={styles.hero}>
          <View style={styles.heroGlow} />
          <Text style={styles.brand}>AJ STUDIO</Text>
          <Text style={styles.tagline}>DISCOVER. LISTEN. DOWNLOAD. ANYWHERE.</Text>
          <Text style={styles.heroCopy}>
            YouTube discovery with the official embedded player, plus legal independent music you can
            keep and play offline.
          </Text>
          <View style={styles.heroStats}>
            <Stat icon="download" label="Ready offline" value={`${storage.trackCount}`} />
            <Stat icon="heart" label="Favourites" value={`${favourites.length}`} />
            <Stat icon="queue" label="Playlists" value={`${playlists.length}`} />
          </View>
          <View style={styles.heroActions}>
            <Button label="Discover music" icon="compass" onPress={() => navigate('Discover')} />
            <Button
              label="Search"
              icon="search"
              variant="secondary"
              onPress={() => navigate('Search')}
            />
          </View>
        </View>
      </FadeInView>

      <FadeInView delay={60}>
        <View style={styles.offlineStrip}>
          <View style={styles.offlineIcon}>
            <Icon name="wifi" size={16} color={colors.success} />
          </View>
          <View style={{flex: 1}}>
            <Text style={styles.offlineTitle}>
              {storage.trackCount > 0
                ? `${storage.trackCount} track${storage.trackCount === 1 ? '' : 's'} available offline`
                : 'Your offline library is empty'}
            </Text>
            <Text style={styles.offlineSub}>
              {storage.trackCount > 0
                ? `${formatBytes(storage.totalBytes)} stored on this device`
                : 'Download legally licensed tracks to listen without internet'}
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => navigate('Downloads')} hitSlop={8}>
            <Icon name="chevron-right" size={18} color={colors.gold} />
          </Pressable>
        </View>
      </FadeInView>

      {recent.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={{flex: 1}}>
              <Text style={styles.sectionTitle}>Continue listening</Text>
              <Text style={styles.sectionSubtitle}>Picked up where you left off</Text>
            </View>
            <Text style={styles.sectionAction} onPress={() => navigate('Library')}>
              Library
            </Text>
          </View>
          <TrackCarousel tracks={recent.slice(0, 10).map(entry => entry.track)} />
        </View>
      ) : null}

      {completed.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={{flex: 1}}>
              <Text style={styles.sectionTitle}>Your downloads</Text>
              <Text style={styles.sectionSubtitle}>
                {storage.trackCount} tracks · {formatBytes(storage.totalBytes)}
              </Text>
            </View>
            <Text style={styles.sectionAction} onPress={() => navigate('Downloads')}>
              Manage
            </Text>
          </View>
          <TrackCarousel tracks={completed.map(job => job.track)} />
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={{flex: 1}}>
            <Text style={styles.sectionTitle}>Genres for you</Text>
            <Text style={styles.sectionSubtitle}>Afrobeats, Amapiano, Gospel and more</Text>
          </View>
        </View>
        <View style={styles.genreGrid}>
          {GENRES.map(genre => (
            <Pressable
              key={genre}
              accessibilityRole="button"
              style={({pressed}) => [styles.genreCard, pressed && {opacity: 0.8}]}
              onPress={() => navigate('Discover', {genre})}
            >
              <Text style={styles.genreEmoji}>{genreMeta[genre].emoji}</Text>
              <Text style={styles.genreLabel}>{genreMeta[genre].label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={{flex: 1}}>
            <Text style={styles.sectionTitle}>Fresh from legal catalogues</Text>
            <Text style={styles.sectionSubtitle}>Independent artists · CC licensed · downloadable</Text>
          </View>
        </View>
        {loading ? (
          <View style={styles.skeletonRow}>
            {[0, 1, 2].map(index => (
              <View key={index} style={styles.skeletonCard} />
            ))}
          </View>
        ) : editorial.length > 0 ? (
          <TrackCarousel tracks={editorial} />
        ) : (
          <View style={styles.catalogueEmpty}>
            <Icon name="info" size={18} color={colors.textMuted} />
            <Text style={styles.catalogueEmptyText}>
              {error ?? 'No catalogue results yet. Pull to refresh or try a search.'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={{flex: 1}}>
            <Text style={styles.sectionTitle}>YouTube spotlight</Text>
            <Text style={styles.sectionSubtitle}>Official embedded playback · no downloads</Text>
          </View>
        </View>
        {spotlight.length > 0 ? (
          <TrackCarousel tracks={spotlight} />
        ) : (
          <View style={styles.setupCard}>
            <View style={styles.setupIcon}>
              <Icon name="youtube" size={20} color={colors.gold} />
            </View>
            <View style={{flex: 1}}>
              <Text style={styles.setupTitle}>Connect YouTube Data API</Text>
              <Text style={styles.setupText}>
                Add YOUTUBE_API_KEY to .env to search real videos and play them with YouTube's official
                embedded player.
              </Text>
            </View>
            <Button label="Setup" size="sm" variant="secondary" onPress={() => navigate('Settings')} />
          </View>
        )}
      </View>

      {deriveArtists([...completed.map(job => job.track), ...favourites]).length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={{flex: 1}}>
              <Text style={styles.sectionTitle}>Artists in your library</Text>
            </View>
          </View>
          <View style={styles.artistRow}>
            {deriveArtists([...completed.map(job => job.track), ...favourites])
              .slice(0, 6)
              .map(artist => (
                <Pressable
                  key={artist.name}
                  accessibilityRole="button"
                  style={styles.artist}
                  onPress={() => navigate('Library')}
                >
                  <Artwork uri={artist.artwork} title={artist.name} artist={artist.name} size={62} borderRadius={31} />
                  <Text style={styles.artistName} numberOfLines={1}>
                    {artist.name}
                  </Text>
                </Pressable>
              ))}
          </View>
        </View>
      ) : null}

      {recent.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitleInline}>Recently played</Text>
          <View style={styles.recentList}>
            {recent.slice(0, 5).map(entry => (
              <View key={entry.track.id} style={styles.recentRow}>
                <Artwork uri={entry.track.artwork} title={entry.track.title} artist={entry.track.artist} size={34} />
                <View style={{flex: 1}}>
                  <Text style={styles.recentTitle} numberOfLines={1}>
                    {entry.track.title}
                  </Text>
                  <Text style={styles.recentArtist} numberOfLines={1}>
                    {entry.track.artist}
                  </Text>
                </View>
                <SourceBadge source={entry.track.source} compact />
                <Text style={styles.recentTime}>{formatRelativeTime(entry.playedAt)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.legal}>
        <Text style={styles.legalText}>
          AJ STUDIO never downloads, rips or converts YouTube media. Downloads come only from
          catalogues that explicitly permit them, with licence and attribution shown before saving.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  settings: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroWrap: {paddingHorizontal: spacing.lg},
  hero: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    top: -70,
    right: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: colors.goldSoft,
  },
  brand: {
    color: colors.gold,
    fontSize: font.sizes.micro,
    fontWeight: font.weights.heavy,
    letterSpacing: 3.4,
  },
  tagline: {
    color: colors.text,
    fontSize: 21,
    fontWeight: font.weights.bold,
    letterSpacing: 0.2,
    marginTop: spacing.sm,
    lineHeight: 27,
  },
  heroCopy: {color: colors.textMuted, fontSize: font.sizes.small, lineHeight: 19, marginTop: spacing.sm},
  heroStats: {flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg},
  heroActions: {flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg},
  offlineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  offlineIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.successSoft,
  },
  offlineTitle: {color: colors.text, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  offlineSub: {color: colors.textDim, fontSize: 10.5, marginTop: 1},
  section: {marginTop: spacing.xl},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  sectionTitle: {color: colors.text, fontSize: font.sizes.subtitle, fontWeight: font.weights.bold},
  sectionSubtitle: {color: colors.textDim, fontSize: font.sizes.small, marginTop: 2},
  sectionAction: {color: colors.gold, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  sectionTitleInline: {
    color: colors.text,
    fontSize: font.sizes.subtitle,
    fontWeight: font.weights.bold,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  genreGrid: {flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.md, gap: spacing.sm},
  genreCard: {
    width: '23.5%',
    aspectRatio: 1,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  genreEmoji: {fontSize: 18},
  genreLabel: {color: colors.textMuted, fontSize: 9.5, fontWeight: font.weights.medium},
  skeletonRow: {flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg},
  skeletonCard: {width: 148, height: 148, borderRadius: radius.md, backgroundColor: colors.surfaceRaised},
  catalogueEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  catalogueEmptyText: {color: colors.textMuted, fontSize: font.sizes.small, flex: 1, lineHeight: 18},
  setupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.goldSoft,
  },
  setupIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  setupTitle: {color: colors.text, fontSize: font.sizes.small, fontWeight: font.weights.bold},
  setupText: {color: colors.textMuted, fontSize: 10.5, lineHeight: 15, marginTop: 2},
  artistRow: {flexDirection: 'row', gap: spacing.lg, paddingHorizontal: spacing.lg},
  artist: {alignItems: 'center', width: 68, gap: 6},
  artistName: {color: colors.textMuted, fontSize: 10, textAlign: 'center'},
  recentList: {paddingHorizontal: spacing.lg, gap: spacing.sm},
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  recentTitle: {color: colors.text, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  recentArtist: {color: colors.textDim, fontSize: 10.5},
  recentTime: {color: colors.textDim, fontSize: 9.5},
  legal: {marginHorizontal: spacing.lg, marginTop: spacing.xl, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border},
  legalText: {color: colors.textDim, fontSize: 10, lineHeight: 15},
});
