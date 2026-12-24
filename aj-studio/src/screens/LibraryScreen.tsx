import React, {useCallback, useMemo, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {useDownloadJobs, useLibraryVersion, useServices} from '../app/AppProviders';
import {navigate} from '../app/navigationRef';
import {Screen, ScreenHeader} from '../components/ui/Screen';
import {Icon} from '../components/ui/Icon';
import {Artwork} from '../components/ui/Artwork';
import {Sheet} from '../components/ui/Sheet';
import {Button, EmptyState} from '../components/ui/primitives';
import {TrackList} from '../components/TrackList';
import {LibraryTab} from '../types/library';
import {deriveAlbums, deriveArtists} from '../services/library/libraryLogic';
import type {AlbumSummary} from '../services/library/libraryLogic';
import {formatRelativeTime} from '../utils/format';
import {colors, font, radius, spacing} from '../theme';

const TABS: {id: LibraryTab; label: string; icon: 'download' | 'heart' | 'queue' | 'clock' | 'music' | 'folder'}[] = [
  {id: 'downloads', label: 'Downloads', icon: 'download'},
  {id: 'favourites', label: 'Favourites', icon: 'heart'},
  {id: 'playlists', label: 'Playlists', icon: 'queue'},
  {id: 'recent', label: 'Recent', icon: 'clock'},
  {id: 'artists', label: 'Artists', icon: 'music'},
  {id: 'albums', label: 'Albums', icon: 'folder'},
];

export function LibraryScreen() {
  const {library} = useServices();
  const version = useLibraryVersion();
  const jobs = useDownloadJobs();
  const [tab, setTab] = useState<LibraryTab>('downloads');
  const [newPlaylistOpen, setNewPlaylistOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const completed = useMemo(() => jobs.filter(job => job.status === 'completed'), [jobs]);
  const favourites = library.getFavouriteTracks();
  const playlists = library.getPlaylists();
  const recent = library.getRecent();
  const allTracks = useMemo(
    () => [...completed.map(job => job.track), ...favourites, ...recent.map(entry => entry.track)],
    [completed, favourites, recent],
  );
  const artists = useMemo(() => deriveArtists(allTracks), [allTracks]);
  const albums = useMemo(() => deriveAlbums(allTracks), [allTracks]);
  const [openAlbum, setOpenAlbum] = useState<AlbumSummary | null>(null);

  const createPlaylist = useCallback(async () => {
    if (!newPlaylistName.trim()) return;
    const playlist = await library.createPlaylist(newPlaylistName);
    setNewPlaylistName('');
    setNewPlaylistOpen(false);
    navigate('Playlist', {playlistId: playlist.id});
  }, [library, newPlaylistName]);

  void version;

  const counts: Record<LibraryTab, number> = {
    downloads: completed.length,
    favourites: favourites.length,
    playlists: playlists.length,
    recent: recent.length,
    artists: artists.length,
    albums: albums.length,
  };

  return (
    <Screen scroll={false} bottomInset={150}>
      <ScreenHeader
        eyebrow="Your music"
        title="Library"
        subtitle={`${completed.length} offline · ${favourites.length} favourites · ${playlists.length} playlists`}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create playlist"
            onPress={() => setNewPlaylistOpen(true)}
            style={styles.headerButton}
          >
            <Icon name="plus" size={19} color={colors.gold} />
          </Pressable>
        }
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        style={styles.tabsScroll}
      >
        {TABS.map(item => (
          <Pressable
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{selected: tab === item.id}}
            onPress={() => setTab(item.id)}
            style={[styles.tab, tab === item.id && styles.tabActive]}
          >
            <Icon name={item.icon} size={14} color={tab === item.id ? colors.black : colors.textMuted} />
            <Text style={[styles.tabText, tab === item.id && styles.tabTextActive]}>{item.label}</Text>
            <Text style={[styles.tabCount, tab === item.id && styles.tabCountActive]}>
              {counts[item.id]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.body}>
        {tab === 'downloads' ? (
          completed.length > 0 ? (
            <TrackList tracks={completed.map(job => job.track)} contentContainerStyle={styles.list} />
          ) : (
            <EmptyState
              icon="download"
              title="No offline music"
              description="Download legally licensed tracks and they will appear here, ready without internet."
              action={<Button label="Find music" icon="compass" onPress={() => navigate('Discover')} />}
            />
          )
        ) : null}

        {tab === 'favourites' ? (
          favourites.length > 0 ? (
            <TrackList tracks={favourites} contentContainerStyle={styles.list} />
          ) : (
            <EmptyState
              icon="heart"
              title="No favourites yet"
              description="Tap the heart on any track to keep it close. Favourites sync to your library instantly."
              action={<Button label="Discover" icon="compass" variant="secondary" onPress={() => navigate('Discover')} />}
            />
          )
        ) : null}

        {tab === 'playlists' ? (
          <ScrollView
            contentContainerStyle={styles.playlistScroll}
            showsVerticalScrollIndicator={false}
          >
            <Pressable
              accessibilityRole="button"
              style={styles.newPlaylist}
              onPress={() => setNewPlaylistOpen(true)}
            >
              <View style={styles.newPlaylistIcon}>
                <Icon name="plus" size={20} color={colors.gold} />
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.newPlaylistTitle}>New playlist</Text>
                <Text style={styles.newPlaylistSub}>Collect tracks from any source</Text>
              </View>
              <Icon name="chevron-right" size={17} color={colors.textDim} />
            </Pressable>

            {playlists.map(playlist => (
              <Pressable
                key={playlist.id}
                accessibilityRole="button"
                style={({pressed}) => [styles.playlistCard, pressed && {opacity: 0.85}]}
                onPress={() => navigate('Playlist', {playlistId: playlist.id})}
              >
                <View style={styles.playlistArt}>
                  <Icon name="queue" size={22} color={colors.gold} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={styles.playlistName} numberOfLines={1}>
                    {playlist.name}
                  </Text>
                  <Text style={styles.playlistMeta}>
                    {playlist.trackIds.length} track{playlist.trackIds.length === 1 ? '' : 's'} ·{' '}
                    {formatRelativeTime(playlist.updatedAt)}
                  </Text>
                </View>
                <Icon name="chevron-right" size={17} color={colors.textDim} />
              </Pressable>
            ))}

            {playlists.length === 0 ? (
              <EmptyState
                icon="queue"
                title="Build a playlist"
                description="Create a playlist, then add tracks from Search or Discover using the ••• menu."
              />
            ) : null}
          </ScrollView>
        ) : null}

        {tab === 'recent' ? (
          recent.length > 0 ? (
            <View style={{flex: 1}}>
              <View style={styles.recentHeader}>
                <Text style={styles.recentHeaderText}>
                  {recent.length} recently played · stored on this device
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void library.clearRecent()}
                  hitSlop={8}
                >
                  <Text style={styles.clearRecent}>Clear</Text>
                </Pressable>
              </View>
              <TrackList tracks={recent.map(entry => entry.track)} contentContainerStyle={styles.list} />
            </View>
          ) : (
            <EmptyState
              icon="clock"
              title="Nothing played yet"
              description="Your listening history appears here after you play a track."
            />
          )
        ) : null}

        {tab === 'artists' ? (
          artists.length > 0 ? (
            <ScrollView contentContainerStyle={styles.artists} showsVerticalScrollIndicator={false}>
              {artists.map(artist => (
                <Pressable
                  key={artist.name}
                  accessibilityRole="button"
                  style={styles.artist}
                  onPress={() => navigate('Search', {query: artist.name})}
                >
                  <Artwork uri={artist.artwork} title={artist.name} artist={artist.name} size={88} borderRadius={44} />
                  <Text style={styles.artistName} numberOfLines={1}>
                    {artist.name}
                  </Text>
                  <Text style={styles.artistMeta}>{artist.trackCount} tracks</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <EmptyState
              icon="music"
              title="No artists yet"
              description="Artists from your downloads, favourites and history will be collected here."
            />
          )
        ) : null}

        {tab === 'albums' ? (
          albums.length > 0 ? (
            <ScrollView contentContainerStyle={styles.artists} showsVerticalScrollIndicator={false}>
              {albums.map(album => (
                <Pressable
                  key={`${album.name}::${album.artist}`}
                  accessibilityRole="button"
                  style={styles.artist}
                  onPress={() => setOpenAlbum(album)}
                >
                  <Artwork
                    uri={album.artwork}
                    title={album.name}
                    artist={album.artist}
                    size={88}
                    borderRadius={radius.md}
                  />
                  <Text style={styles.artistName} numberOfLines={1}>
                    {album.name}
                  </Text>
                  <Text style={styles.artistMeta} numberOfLines={1}>
                    {album.artist} · {album.trackCount}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <EmptyState
              icon="folder"
              title="No albums yet"
              description="Albums are collected from your downloads, favourites and history."
            />
          )
        ) : null}
      </View>

      <Sheet
        visible={openAlbum !== null}
        onClose={() => setOpenAlbum(null)}
        title={openAlbum ? `${openAlbum.name}` : 'Album'}
      >
        <Text style={styles.albumSheetMeta}>
          {openAlbum ? `${openAlbum.artist} · ${openAlbum.trackCount} tracks` : ''}
        </Text>
        {openAlbum ? (
          <TrackList
            tracks={allTracks.filter(track => openAlbum.trackIds.includes(track.id))}
            contentContainerStyle={styles.albumSheetList}
          />
        ) : null}
      </Sheet>

      <Sheet visible={newPlaylistOpen} onClose={() => setNewPlaylistOpen(false)} title="New playlist">
        <TextInput
          value={newPlaylistName}
          onChangeText={setNewPlaylistName}
          placeholder="Playlist name"
          placeholderTextColor={colors.textDim}
          style={styles.input}
          autoFocus
          maxLength={60}
          onSubmitEditing={() => void createPlaylist()}
        />
        <Button
          label="Create playlist"
          icon="plus"
          disabled={!newPlaylistName.trim()}
          onPress={() => void createPlaylist()}
          fullWidth
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLine,
  },
  tabsScroll: {flexGrow: 0},
  tabs: {paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.sm},
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: {backgroundColor: colors.gold, borderColor: colors.gold},
  tabText: {color: colors.textMuted, fontSize: font.sizes.small, fontWeight: font.weights.medium},
  tabTextActive: {color: colors.black, fontWeight: font.weights.semibold},
  tabCount: {color: colors.textDim, fontSize: 9.5},
  tabCountActive: {color: 'rgba(0,0,0,0.55)'},
  body: {flex: 1},
  list: {paddingHorizontal: spacing.xs},
  playlistScroll: {paddingHorizontal: spacing.lg, paddingBottom: 40, gap: spacing.sm},
  newPlaylist: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.goldLine,
    backgroundColor: colors.goldSoft,
  },
  newPlaylistIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  newPlaylistTitle: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.bold},
  newPlaylistSub: {color: colors.textMuted, fontSize: font.sizes.tiny, marginTop: 2},
  playlistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  playlistArt: {
    width: 46,
    height: 46,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldSoft,
  },
  playlistName: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold},
  playlistMeta: {color: colors.textDim, fontSize: font.sizes.tiny, marginTop: 2},
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  recentHeaderText: {color: colors.textDim, fontSize: font.sizes.tiny},
  clearRecent: {color: colors.gold, fontSize: font.sizes.small},
  artists: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
    gap: spacing.lg,
    justifyContent: 'space-between',
    paddingBottom: 40,
  },
  artist: {width: '30%', alignItems: 'center', gap: 5},
  artistName: {color: colors.text, fontSize: font.sizes.small, fontWeight: font.weights.semibold, textAlign: 'center'},
  artistMeta: {color: colors.textDim, fontSize: 9.5},
  albumSheetMeta: {color: colors.textMuted, fontSize: font.sizes.small, marginBottom: spacing.sm},
  albumSheetList: {paddingBottom: spacing.md},
  input: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: font.sizes.body,
    marginBottom: spacing.md,
  },
});
