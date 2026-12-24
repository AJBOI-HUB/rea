import React, {useMemo} from 'react';
import {FlatList, ScrollView, StyleSheet, View, type ListRenderItemInfo} from 'react-native';
import {useDownloadJobs, useLibraryVersion} from '../app/AppProviders';
import {useTrackActions} from '../app/TrackActionsProvider';
import {getAppServices} from '../services/appServices';
import type {DownloadJob} from '../types/download';
import type {MusicTrack} from '../types/music';
import {TrackCard, TrackRow, type TrackRowProps} from './TrackRow';

function useJobMap(): Map<string, DownloadJob> {
  const jobs = useDownloadJobs();
  return useMemo(() => {
    const next = new Map<string, DownloadJob>();
    for (const job of jobs) {
      const existing = next.get(job.track.id);
      if (!existing || existing.createdAt < job.createdAt) next.set(job.track.id, job);
    }
    return next;
  }, [jobs]);
}

interface TrackListProps {
  tracks: MusicTrack[];
  onSelect?: (track: MusicTrack) => void;
  ListHeaderComponent?: React.ComponentType | React.ReactElement | null;
  ListFooterComponent?: React.ComponentType | React.ReactElement | null;
  ListEmptyComponent?: React.ComponentType | React.ReactElement | null;
  contentContainerStyle?: object;
  showArtwork?: boolean;
  scrollEnabled?: boolean;
  extraRowProps?: Partial<TrackRowProps>;
}

export function TrackList({
  tracks,
  onSelect,
  ListHeaderComponent,
  ListFooterComponent,
  ListEmptyComponent,
  contentContainerStyle,
  showArtwork = true,
  scrollEnabled,
  extraRowProps,
}: TrackListProps) {
  const actions = useTrackActions();
  const jobMap = useJobMap();
  useLibraryVersion();

  const renderItem = ({item}: ListRenderItemInfo<MusicTrack>) => {
    const job = jobMap.get(item.id);
    const engine = () => getAppServices().downloadEngine;
    return (
      <TrackRow
        track={item}
        favourite={actions.isFavourite(item.id)}
        job={job}
        onPress={() => (onSelect ?? actions.play)(item)}
        onMore={() => actions.openActions(item)}
        onToggleFavourite={() => void actions.toggleFavourite(item)}
        onDownload={() => actions.download(item)}
        onPauseDownload={() => job && void engine().pause(job.id)}
        onResumeDownload={() => job && void engine().resume(job.id)}
        onRetryDownload={() => job && void engine().retry(job.id)}
        onCancelDownload={() => job && void engine().cancel(job.id)}
        showArtwork={showArtwork}
        {...extraRowProps}
      />
    );
  };

  return (
    <FlatList
      data={tracks}
      keyExtractor={item => item.id}
      renderItem={renderItem}
      ListHeaderComponent={ListHeaderComponent}
      ListFooterComponent={ListFooterComponent}
      ListEmptyComponent={ListEmptyComponent}
      contentContainerStyle={[styles.list, contentContainerStyle]}
      scrollEnabled={scrollEnabled}
      showsVerticalScrollIndicator={false}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      removeClippedSubviews={false}
    />
  );
}

export function TrackCarousel({
  tracks,
  onSelect,
  onPlay,
  width = 148,
  artworkSize,
}: {
  tracks: MusicTrack[];
  onSelect?: (track: MusicTrack) => void;
  onPlay?: (track: MusicTrack) => void;
  width?: number;
  artworkSize?: number;
}) {
  const actions = useTrackActions();
  const jobMap = useJobMap();
  useLibraryVersion();

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
      {tracks.map(track => (
        <TrackCard
          key={track.id}
          track={track}
          width={width}
          artworkSize={artworkSize ?? width}
          job={jobMap.get(track.id)}
          onPress={() => (onSelect ?? actions.play)(track)}
          onPlay={() => (onPlay ?? actions.play)(track)}
          onDownload={() => actions.download(track)}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {paddingHorizontal: 14, paddingBottom: 24},
  separator: {height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(38,38,46,0.6)'},
  carousel: {paddingHorizontal: 18, gap: 14, paddingVertical: 4},
});
