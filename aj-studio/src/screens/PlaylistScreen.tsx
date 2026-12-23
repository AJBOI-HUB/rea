import React, {useState} from 'react';
import {Alert, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {useRoute} from '@react-navigation/native';
import {useDownloadJobs, useLibraryVersion, useServices} from '../app/AppProviders';
import {usePlayer} from '../app/PlayerContext';
import {useToast} from '../app/ToastProvider';
import {navigate} from '../app/navigationRef';
import {Screen, ScreenHeader} from '../components/ui/Screen';
import {Icon} from '../components/ui/Icon';
import {Sheet} from '../components/ui/Sheet';
import {Button, EmptyState} from '../components/ui/primitives';
import {TrackRow} from '../components/TrackRow';
import {FlatList} from 'react-native';
import type {MusicTrack} from '../types/music';
import {formatBytes, formatDuration} from '../utils/format';
import {colors, font, radius, spacing} from '../theme';

export function PlaylistScreen() {
  const route = useRoute();
  const playlistId = (route.params as {playlistId?: string} | undefined)?.playlistId;
  const {library, downloadEngine} = useServices();
  const player = usePlayer();
  const toast = useToast();
  const version = useLibraryVersion();
  const jobs = useDownloadJobs();
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const playlist = playlistId ? library.getPlaylist(playlistId) : undefined;

  const trackMap = (() => {
    const map = new Map<string, MusicTrack>();
    for (const job of jobs) map.set(job.track.id, job.track);
    for (const track of library.getFavouriteTracks()) map.set(track.id, track);
    for (const entry of library.getRecent()) map.set(entry.track.id, entry.track);
    return map;
  })();
  void version;

  const tracks: MusicTrack[] = playlist
    ? playlist.trackIds
        .map(id => library.getTrack(id) ?? trackMap.get(id))
        .filter((track): track is MusicTrack => Boolean(track))
    : [];

  const totalDuration = tracks.reduce((sum, track) => sum + (track.durationSec ?? 0), 0);

  const openEdit = () => {
    if (!playlist) return;
    setName(playlist.name);
    setDescription(playlist.description ?? '');
    setEditOpen(true);
  };

  const saveEdit = async () => {
    if (!playlist) return;
    await library.renamePlaylist(playlist.id, name, description);
    setEditOpen(false);
    toast.show('Playlist updated', 'success');
  };

  const deletePlaylist = () => {
    if (!playlist) return;
    Alert.alert('Delete playlist?', `“${playlist.name}” will be removed. Downloaded files are not deleted.`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void library.deletePlaylist(playlist.id).then(() => {
            toast.show('Playlist deleted', 'info');
            navigate('Main');
          });
        },
      },
    ]);
  };

  const playAll = async () => {
    const items = tracks
      .map(track => {
        const job = downloadEngine
          .getJobs()
          .find(entry => entry.track.id === track.id && entry.status === 'completed' && entry.path);
        return job?.path ? {track, path: job.path} : undefined;
      })
      .filter((item): item is {track: MusicTrack; path: string} => Boolean(item));
    if (items.length === 0) {
      toast.show('Download these tracks first to play the playlist offline', 'info');
      return;
    }
    await player.playLocal(items, 0);
    navigate('Player');
  };

  if (!playlist) {
    return (
      <Screen>
        <ScreenHeader title="Playlist" onBack={() => navigate('Main')} />
        <EmptyState icon="queue" title="Playlist not found" description="It may have been deleted." />
      </Screen>
    );
  }

  return (
    <Screen scroll={false} bottomInset={150}>
      <ScreenHeader
        eyebrow="Playlist"
        title={playlist.name}
        subtitle={`${tracks.length} track${tracks.length === 1 ? '' : 's'} · ${formatDuration(totalDuration)}`}
        onBack={() => navigate('Main')}
        right={
          <Pressable accessibilityRole="button" onPress={openEdit} hitSlop={8} style={styles.editButton}>
            <Icon name="edit" size={17} color={colors.textMuted} />
          </Pressable>
        }
      />

      <View style={styles.hero}>
        <View style={styles.heroArt}>
          <Icon name="queue" size={30} color={colors.gold} />
        </View>
        <View style={{flex: 1}}>
          <Text style={styles.heroTitle} numberOfLines={2}>
            {playlist.name}
          </Text>
          <Text style={styles.heroMeta}>
            {tracks.length} tracks · {formatDuration(totalDuration)} ·{' '}
            {formatBytes(
              tracks.reduce((sum, track) => sum + (track.download?.sizeBytes ?? 0), 0),
            )}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Button label="Play" icon="play" onPress={() => void playAll()} />
        <Button label="Add tracks" icon="plus" variant="secondary" onPress={() => navigate('Search')} />
        <Pressable accessibilityRole="button" onPress={deletePlaylist} style={styles.deleteButton}>
          <Icon name="trash" size={17} color={colors.danger} />
        </Pressable>
      </View>

      {tracks.length === 0 ? (
        <EmptyState
          icon="queue"
          title="This playlist is empty"
          description="Use the ••• menu on any track and choose “Add to playlist”."
          action={<Button label="Find tracks" icon="search" onPress={() => navigate('Search')} />}
        />
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({item, index}) => (
            <TrackRow
              track={item}
              onPress={() => void player.playLocal(
                (() => {
                  const job = downloadEngine
                    .getJobs()
                    .find(entry => entry.track.id === item.id && entry.status === 'completed' && entry.path);
                  return job?.path ? [{track: item, path: job.path}] : [];
                })(),
              )}
              rightSlot={
                <View style={styles.rowActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Move up"
                    disabled={index === 0}
                    onPress={() => void library.movePlaylistTrack(playlist.id, index, index - 1)}
                    style={[styles.rowButton, index === 0 && styles.disabled]}
                  >
                    <Icon name="chevron-down" size={15} color={colors.textMuted} style={{transform: [{rotate: '180deg'}]}} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Move down"
                    disabled={index === tracks.length - 1}
                    onPress={() => void library.movePlaylistTrack(playlist.id, index, index + 1)}
                    style={[styles.rowButton, index === tracks.length - 1 && styles.disabled]}
                  >
                    <Icon name="chevron-down" size={15} color={colors.textMuted} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove from playlist"
                    onPress={() => void library.removeTrackFromPlaylist(playlist.id, item.id)}
                    style={styles.rowButton}
                  >
                    <Icon name="close" size={15} color={colors.danger} />
                  </Pressable>
                </View>
              }
            />
          )}
        />
      )}

      <Sheet visible={editOpen} onClose={() => setEditOpen(false)} title="Edit playlist">
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Playlist name"
          placeholderTextColor={colors.textDim}
          style={styles.input}
          maxLength={60}
        />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Description (optional)"
          placeholderTextColor={colors.textDim}
          style={[styles.input, styles.textarea]}
          maxLength={200}
          multiline
        />
        <Button label="Save changes" icon="check" disabled={!name.trim()} onPress={() => void saveEdit()} fullWidth />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  editButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroArt: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldSoft,
  },
  heroTitle: {color: colors.text, fontSize: font.sizes.title, fontWeight: font.weights.bold},
  heroMeta: {color: colors.textDim, fontSize: font.sizes.small, marginTop: 3},
  actions: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: spacing.md},
  deleteButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: `${colors.danger}44`,
  },
  list: {paddingHorizontal: spacing.xs, paddingTop: spacing.md, paddingBottom: 40},
  rowActions: {flexDirection: 'row', gap: 1},
  rowButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  disabled: {opacity: 0.3},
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
  textarea: {minHeight: 80, textAlignVertical: 'top'},
});
