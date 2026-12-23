import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {MusicTrack} from '../types/music';
import {sourceMeta} from '../theme';
import {colors, font, radius, spacing} from '../theme';
import {formatBytes, formatDuration} from '../utils/format';
import {useServices} from './AppProviders';
import {usePlayer} from './PlayerContext';
import {navigate} from './navigationRef';
import {useToast} from './ToastProvider';
import {useLibraryVersion} from './AppProviders';
import {Artwork} from '../components/ui/Artwork';
import {Icon} from '../components/ui/Icon';
import {ActionSheet, Sheet} from '../components/ui/Sheet';
import {Button, SourceBadge} from '../components/ui/primitives';

interface TrackActionsValue {
  isFavourite: (trackId: string) => boolean;
  toggleFavourite: (track: MusicTrack) => Promise<void>;
  download: (track: MusicTrack) => void;
  confirmDownload: (track: MusicTrack) => Promise<void>;
  play: (track: MusicTrack) => Promise<void>;
  openActions: (track: MusicTrack) => void;
  addToPlaylist: (track: MusicTrack, playlistId: string) => Promise<void>;
  createPlaylistAndAdd: (track: MusicTrack, name: string) => Promise<void>;
}

const TrackActionsContext = createContext<TrackActionsValue | null>(null);

export function TrackActionsProvider({children}: {children: ReactNode}) {
  const {downloadEngine, library} = useServices();
  const player = usePlayer();
  const toast = useToast();
  const version = useLibraryVersion();
  const [licenceTrack, setLicenceTrack] = useState<MusicTrack | null>(null);
  const [actionsTrack, setActionsTrack] = useState<MusicTrack | null>(null);
  const [playlistPickerTrack, setPlaylistPickerTrack] = useState<MusicTrack | null>(null);
  const [newPlaylistTrack, setNewPlaylistTrack] = useState<MusicTrack | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const isFavourite = useCallback(
    (trackId: string) => {
      void version;
      return library.isFavourite(trackId);
    },
    [library, version],
  );

  const toggleFavourite = useCallback(
    async (track: MusicTrack) => {
      const active = await library.toggleFavourite(track);
      toast.show(active ? 'Added to favourites' : 'Removed from favourites', 'success');
    },
    [library, toast],
  );

  const play = useCallback(
    async (track: MusicTrack) => {
      void library.recordPlay(track);
      if (track.source === 'youtube') {
        player.playYouTube(track);
        navigate('Player');
        return;
      }
      const job = downloadEngine
        .getJobs()
        .find(item => item.track.id === track.id && item.status === 'completed' && item.path);
      if (job?.path) {
        await player.playLocal([{track, path: job.path}]);
        navigate('Player');
        return;
      }
      if (track.download) {
        toast.show('Download this track to listen offline', 'info');
        setLicenceTrack(track);
        return;
      }
      toast.show('This track has no playable source', 'error');
    },
    [downloadEngine, library, player, toast],
  );

  const download = useCallback(
    (track: MusicTrack) => {
      if (track.source === 'youtube') {
        toast.show('YouTube media cannot be downloaded in AJ STUDIO', 'error');
        return;
      }
      if (!track.download) {
        toast.show('Streaming only — this source does not permit downloads', 'error');
        return;
      }
      setLicenceTrack(track);
    },
    [toast],
  );

  const confirmDownload = useCallback(
    async (track: MusicTrack) => {
      setLicenceTrack(null);
      try {
        const result = await downloadEngine.enqueue(track);
        toast.show(
          result.duplicate ? 'Already in your download queue' : 'Added to download queue',
          'success',
        );
      } catch (error) {
        toast.show(error instanceof Error ? error.message : 'Could not start download', 'error');
      }
    },
    [downloadEngine, toast],
  );

  const openActions = useCallback((track: MusicTrack) => setActionsTrack(track), []);

  const addToPlaylist = useCallback(
    async (track: MusicTrack, playlistId: string) => {
      await library.addTrackToPlaylist(playlistId, track);
      toast.show('Added to playlist', 'success');
    },
    [library, toast],
  );

  const createPlaylistAndAdd = useCallback(
    async (track: MusicTrack, name: string) => {
      const playlist = await library.createPlaylist(name);
      await library.addTrackToPlaylist(playlist.id, track);
      toast.show(`Added to “${playlist.name}”`, 'success');
      setNewPlaylistTrack(null);
      setNewPlaylistName('');
    },
    [library, toast],
  );

  const value = useMemo<TrackActionsValue>(
    () => ({
      isFavourite,
      toggleFavourite,
      download,
      confirmDownload,
      play,
      openActions,
      addToPlaylist,
      createPlaylistAndAdd,
    }),
    [
      isFavourite,
      toggleFavourite,
      download,
      confirmDownload,
      play,
      openActions,
      addToPlaylist,
      createPlaylistAndAdd,
    ],
  );

  const playlists = library.getPlaylists();

  return (
    <TrackActionsContext.Provider value={value}>
      {children}

      <Sheet
        visible={Boolean(licenceTrack)}
        onClose={() => setLicenceTrack(null)}
        title="Download licence"
        subtitle="AJ STUDIO only downloads files the catalogue explicitly permits."
        scrollable
      >
        {licenceTrack ? (
          <View style={styles.licenceBody}>
            <View style={styles.licenceHeader}>
              <Artwork uri={licenceTrack.artwork} title={licenceTrack.title} artist={licenceTrack.artist} size={58} />
              <View style={{flex: 1}}>
                <Text style={styles.licenceTitle} numberOfLines={2}>
                  {licenceTrack.title}
                </Text>
                <Text style={styles.licenceArtist} numberOfLines={1}>
                  {licenceTrack.artist}
                </Text>
                <View style={styles.licenceBadges}>
                  <SourceBadge source={licenceTrack.source} />
                  <Text style={styles.licenceMeta}>
                    {licenceTrack.download?.format.toUpperCase()} · {formatDuration(licenceTrack.durationSec)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.licenceCard}>
              <Text style={styles.licenceLabel}>Licence</Text>
              <Text style={styles.licenceValue}>{licenceTrack.download?.licenseName}</Text>
              <Text style={styles.licenceLabel}>Attribution required</Text>
              <Text style={styles.licenceAttribution}>{licenceTrack.download?.attribution}</Text>
              <Text style={styles.licenceLabel}>File</Text>
              <Text style={styles.licenceValue}>
                {licenceTrack.download?.format.toUpperCase()}
                {licenceTrack.download?.sizeBytes ? ` · ${formatBytes(licenceTrack.download.sizeBytes)}` : ''}
              </Text>
              <Text style={styles.licenceLabel}>Source</Text>
              <Text style={styles.licenceValue} numberOfLines={1}>
                {hostOf(licenceTrack.download?.url)}
              </Text>
            </View>

            <Text style={styles.licenceNote}>
              Keep the attribution with the file if you share it. Downloads are stored in app-specific
              storage and play offline. YouTube results are never downloaded.
            </Text>

            <View style={styles.licenceActions}>
              <Button label="Download" icon="download" onPress={() => void confirmDownload(licenceTrack)} fullWidth />
              <Button
                label="Open source page"
                variant="secondary"
                icon="external"
                onPress={() => void Linking.openURL(licenceTrack.sourceUrl)}
                fullWidth
              />
            </View>
          </View>
        ) : null}
      </Sheet>

      <ActionSheet
        visible={Boolean(actionsTrack)}
        onClose={() => setActionsTrack(null)}
        title={actionsTrack ? `${actionsTrack.title} — ${actionsTrack.artist}` : undefined}
        actions={
          actionsTrack
            ? [
                {
                  label: 'Play',
                  icon: 'play',
                  onPress: () => void play(actionsTrack),
                },
                {
                  label: isFavourite(actionsTrack.id) ? 'Remove from favourites' : 'Add to favourites',
                  icon: isFavourite(actionsTrack.id) ? 'heart-filled' : 'heart',
                  onPress: () => void toggleFavourite(actionsTrack),
                },
                {
                  label: 'Add to playlist',
                  icon: 'plus',
                  onPress: () => setPlaylistPickerTrack(actionsTrack),
                },
                {
                  label: actionsTrack.download ? 'Download for offline' : 'Streaming only',
                  icon: 'download',
                  disabled: !actionsTrack.download,
                  description: actionsTrack.download
                    ? `${actionsTrack.download.licenseName} · ${actionsTrack.download.format.toUpperCase()}`
                    : 'This source does not permit downloads',
                  onPress: () => download(actionsTrack),
                },
                {
                  label: 'Open source page',
                  icon: 'external',
                  onPress: () => void Linking.openURL(actionsTrack.sourceUrl),
                },
                {
                  label: 'Share',
                  icon: 'cast',
                  onPress: () =>
                    void Share.share({
                      message: `${actionsTrack.title} — ${actionsTrack.artist}\n${actionsTrack.sourceUrl}`,
                    }),
                },
              ]
            : []
        }
      />

      <Sheet
        visible={Boolean(playlistPickerTrack)}
        onClose={() => setPlaylistPickerTrack(null)}
        title="Add to playlist"
        subtitle={playlistPickerTrack ? playlistPickerTrack.title : undefined}
        scrollable
      >
        {playlists.length === 0 ? (
          <Text style={styles.emptyPlaylists}>No playlists yet. Create your first one below.</Text>
        ) : null}
        {playlists.map(playlist => (
          <Pressable
            key={playlist.id}
            style={styles.playlistRow}
            onPress={() => {
              if (playlistPickerTrack) void addToPlaylist(playlistPickerTrack, playlist.id);
              setPlaylistPickerTrack(null);
            }}
          >
            <View style={styles.playlistIcon}>
              <Icon name="queue" size={17} color={colors.gold} />
            </View>
            <View style={{flex: 1}}>
              <Text style={styles.playlistName} numberOfLines={1}>
                {playlist.name}
              </Text>
              <Text style={styles.playlistMeta}>
                {playlist.trackIds.length} track{playlist.trackIds.length === 1 ? '' : 's'}
              </Text>
            </View>
            <Icon name="chevron-right" size={16} color={colors.textDim} />
          </Pressable>
        ))}
        <Button
          label="New playlist"
          icon="plus"
          variant="secondary"
          onPress={() => {
            setNewPlaylistTrack(playlistPickerTrack);
            setPlaylistPickerTrack(null);
          }}
          fullWidth
          style={{marginTop: spacing.md}}
        />
      </Sheet>

      <Sheet visible={Boolean(newPlaylistTrack)} onClose={() => setNewPlaylistTrack(null)} title="New playlist">
        <TextInput
          value={newPlaylistName}
          onChangeText={setNewPlaylistName}
          placeholder="Playlist name"
          placeholderTextColor={colors.textDim}
          style={styles.input}
          autoFocus
          maxLength={60}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (newPlaylistTrack && newPlaylistName.trim()) {
              void createPlaylistAndAdd(newPlaylistTrack, newPlaylistName);
            }
          }}
        />
        <Button
          label="Create & add"
          icon="plus"
          disabled={!newPlaylistName.trim()}
          onPress={() => {
            if (newPlaylistTrack && newPlaylistName.trim()) {
              void createPlaylistAndAdd(newPlaylistTrack, newPlaylistName);
            }
          }}
          fullWidth
        />
      </Sheet>
    </TrackActionsContext.Provider>
  );
}

function hostOf(url?: string): string {
  if (!url) return '—';
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function useTrackActions(): TrackActionsValue {
  const context = useContext(TrackActionsContext);
  if (!context) throw new Error('useTrackActions must be used inside TrackActionsProvider');
  return context;
}

export const TRACK_ACTION_SOURCE_META = sourceMeta;

const styles = StyleSheet.create({
  licenceBody: {gap: spacing.md, paddingBottom: spacing.md},
  licenceHeader: {flexDirection: 'row', gap: spacing.md, alignItems: 'center'},
  licenceTitle: {color: colors.text, fontSize: font.sizes.subtitle, fontWeight: font.weights.bold},
  licenceArtist: {color: colors.textMuted, fontSize: font.sizes.small, marginTop: 2},
  licenceBadges: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm},
  licenceMeta: {color: colors.textDim, fontSize: font.sizes.tiny},
  licenceCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 3,
  },
  licenceLabel: {
    color: colors.gold,
    fontSize: 9,
    fontWeight: font.weights.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: spacing.sm,
  },
  licenceValue: {color: colors.text, fontSize: font.sizes.body},
  licenceAttribution: {color: colors.textMuted, fontSize: font.sizes.small, lineHeight: 19},
  licenceNote: {color: colors.textDim, fontSize: font.sizes.tiny, lineHeight: 17},
  licenceActions: {gap: spacing.sm},
  emptyPlaylists: {color: colors.textMuted, fontSize: font.sizes.body, paddingVertical: spacing.md},
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  playlistIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldSoft,
  },
  playlistName: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold},
  playlistMeta: {color: colors.textDim, fontSize: font.sizes.tiny, marginTop: 1},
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
