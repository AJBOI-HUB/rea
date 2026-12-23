import React, {useCallback, useMemo} from 'react';
import {Alert, Pressable, StyleSheet, Text, View} from 'react-native';
import {useDownloadJobs, useServices} from '../app/AppProviders';
import {useTrackActions} from '../app/TrackActionsProvider';
import {navigate} from '../app/navigationRef';
import {Screen, ScreenHeader} from '../components/ui/Screen';
import {Icon} from '../components/ui/Icon';
import {Artwork} from '../components/ui/Artwork';
import {Button, EmptyState, ProgressBar, SourceBadge, Stat} from '../components/ui/primitives';
import {isActiveStatus, DOWNLOAD_STATUS_LABEL, type DownloadJob} from '../types/download';
import {summariseStorage} from '../services/library/libraryLogic';
import {formatBytes, formatProgress, formatRelativeTime} from '../utils/format';
import {colors, font, radius, spacing} from '../theme';

export function DownloadsScreen() {
  const jobs = useDownloadJobs();
  const {downloadEngine} = useServices();
  const actions = useTrackActions();

  const active = useMemo(() => jobs.filter(job => isActiveStatus(job.status)), [jobs]);
  const failed = useMemo(
    () => jobs.filter(job => job.status === 'failed' || job.status === 'cancelled'),
    [jobs],
  );
  const completed = useMemo(() => jobs.filter(job => job.status === 'completed'), [jobs]);
  const storage = summariseStorage(completed);

  const removeDownload = useCallback(
    (job: DownloadJob) => {
      Alert.alert(
        'Delete download?',
        `“${job.track.title}” will be removed from this device. You can download it again later.`,
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              void downloadEngine.remove(job.id);
            },
          },
        ],
      );
    },
    [downloadEngine],
  );

  const clearFinished = useCallback(() => {
    Alert.alert('Clear finished downloads?', 'This removes completed, failed and cancelled records from the list. Completed files stay on disk until you delete them.', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Clear', onPress: () => void downloadEngine.clearFinished()},
    ]);
  }, [downloadEngine]);

  return (
    <Screen
      scroll
      bottomInset={150}
      header={
        <ScreenHeader
          eyebrow="Offline"
          title="Downloads"
          subtitle="Legal catalogue files saved to this device"
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Storage manager"
              onPress={() => navigate('Storage')}
              style={styles.headerButton}
            >
              <Icon name="storage" size={18} color={colors.textMuted} />
            </Pressable>
          }
        />
      }
    >
      <View style={styles.storageCard}>
        <View style={styles.storageTop}>
          <View style={{flex: 1}}>
            <Text style={styles.storageValue}>{formatBytes(storage.totalBytes)}</Text>
            <Text style={styles.storageLabel}>used by {storage.trackCount} downloaded tracks</Text>
          </View>
          <Button label="Manage" size="sm" variant="secondary" onPress={() => navigate('Storage')} />
        </View>
        <View style={styles.statsRow}>
          <Stat label="Tracks" value={`${storage.trackCount}`} icon="music" />
          <Stat label="Formats" value={`${storage.byFormat.length}`} icon="folder" />
          <Stat label="Queue" value={`${active.length}`} icon="queue" />
        </View>
        {storage.byFormat.length > 0 ? (
          <View style={styles.formatRow}>
            {storage.byFormat.map(item => (
              <View key={item.format} style={styles.formatPill}>
                <Text style={styles.formatText}>
                  {item.format.toUpperCase()} · {item.count} · {formatBytes(item.bytes)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {active.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={{flex: 1}}>
              <Text style={styles.sectionTitle}>Download queue</Text>
              <Text style={styles.sectionSubtitle}>
                Pause keeps the partial file — resume continues from the exact byte
              </Text>
            </View>
            <Text style={styles.sectionCount}>{active.length}</Text>
          </View>
          <View style={styles.list}>
            {active.map(job => (
              <ActiveDownloadRow
                key={job.id}
                job={job}
                onPause={() => void downloadEngine.pause(job.id)}
                onResume={() => void downloadEngine.resume(job.id)}
                onCancel={() => void downloadEngine.cancel(job.id)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {failed.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={{flex: 1}}>
              <Text style={styles.sectionTitle}>Needs attention</Text>
              <Text style={styles.sectionSubtitle}>Retry, or cancel to free the partial file</Text>
            </View>
          </View>
          <View style={styles.list}>
            {failed.map(job => (
              <FailedDownloadRow
                key={job.id}
                job={job}
                onRetry={() => void downloadEngine.retry(job.id)}
                onRemove={() => void downloadEngine.remove(job.id)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {completed.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={{flex: 1}}>
              <Text style={styles.sectionTitle}>Ready offline</Text>
              <Text style={styles.sectionSubtitle}>
                {completed.length} verified files · {formatBytes(storage.totalBytes)}
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={clearFinished} hitSlop={8}>
              <Text style={styles.clear}>Clear list</Text>
            </Pressable>
          </View>
          <View style={styles.list}>
            {completed.map(job => (
              <CompletedDownloadRow
                key={job.id}
                job={job}
                onPlay={() => void actions.play(job.track)}
                onMore={() => actions.openActions(job.track)}
                onDelete={() => removeDownload(job)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {jobs.length === 0 ? (
        <EmptyState
          icon="download"
          title="No downloads yet"
          description="Search the legal catalogues, check the licence, then download to listen without internet."
          action={
            <Button label="Discover music" icon="compass" onPress={() => navigate('Discover')} />
          }
        />
      ) : null}

      <View style={styles.note}>
        <Text style={styles.noteText}>
          Downloads use HTTP Range requests and are verified against a real audio container before
          they are added to your library. YouTube is never included.
        </Text>
      </View>
    </Screen>
  );
}

function ActiveDownloadRow({
  job,
  onPause,
  onResume,
  onCancel,
}: {
  job: DownloadJob;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
}) {
  const progress = formatProgress(job.bytesWritten, job.totalBytes);
  const paused = job.status === 'paused' || job.status === 'queued';
  return (
    <View style={styles.activeRow}>
      <Artwork uri={job.track.artwork} title={job.track.title} artist={job.track.artist} size={46} />
      <View style={{flex: 1, gap: 5}}>
        <View style={styles.activeTop}>
          <Text style={styles.activeTitle} numberOfLines={1}>
            {job.track.title}
          </Text>
          <Text style={styles.activeStatus}>{DOWNLOAD_STATUS_LABEL[job.status]}</Text>
        </View>
        <Text style={styles.activeArtist} numberOfLines={1}>
          {job.track.artist} · {job.track.download?.licenseName ?? 'Licensed'}
        </Text>
        <ProgressBar value={progress} height={4} indeterminate={job.status === 'connecting'} />
        <View style={styles.activeMeta}>
          <Text style={styles.activeMetaText}>
            {formatBytes(job.bytesWritten)}
            {job.totalBytes ? ` / ${formatBytes(job.totalBytes)}` : ''}
          </Text>
          <Text style={styles.activeMetaText}>{Math.round(progress * 100)}%</Text>
          {job.attempts > 1 ? <Text style={styles.activeMetaText}>attempt {job.attempts}</Text> : null}
        </View>
      </View>
      <View style={styles.rowActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? 'Resume download' : 'Pause download'}
          onPress={paused ? onResume : onPause}
          style={styles.rowButton}
        >
          <Icon name={paused ? 'play' : 'pause'} size={16} color={colors.gold} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel download"
          onPress={onCancel}
          style={styles.rowButton}
        >
          <Icon name="close" size={16} color={colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

function FailedDownloadRow({
  job,
  onRetry,
  onRemove,
}: {
  job: DownloadJob;
  onRetry: () => void;
  onRemove: () => void;
}) {
  return (
    <View style={styles.failedRow}>
      <View style={styles.failedIcon}>
        <Icon name="alert" size={17} color={colors.danger} />
      </View>
      <View style={{flex: 1}}>
        <Text style={styles.failedTitle} numberOfLines={1}>
          {job.track.title}
        </Text>
        <Text style={styles.failedError} numberOfLines={2}>
          {job.error ?? 'Download failed'}
        </Text>
        <Text style={styles.failedMeta}>
          {job.track.artist} · attempt {job.attempts}/{job.maxAttempts}
        </Text>
      </View>
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryButton}>
        <Icon name="refresh" size={15} color={colors.gold} />
        <Text style={styles.retryText}>Retry</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onRemove} hitSlop={8} style={{padding: 4}}>
        <Icon name="trash" size={16} color={colors.textDim} />
      </Pressable>
    </View>
  );
}

function CompletedDownloadRow({
  job,
  onPlay,
  onMore,
  onDelete,
}: {
  job: DownloadJob;
  onPlay: () => void;
  onMore: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={styles.completedRow}>
      <Pressable accessibilityRole="button" onPress={onPlay} style={styles.completedPlay}>
        <Artwork uri={job.track.artwork} title={job.track.title} artist={job.track.artist} size={46} />
        <View style={styles.playOverlay}>
          <Icon name="play" size={13} color={colors.black} />
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onPlay} style={{flex: 1, gap: 3}}>
        <Text style={styles.completedTitle} numberOfLines={1}>
          {job.track.title}
        </Text>
        <Text style={styles.completedArtist} numberOfLines={1}>
          {job.track.artist}
        </Text>
        <View style={styles.completedMeta}>
          <SourceBadge source={job.track.source} compact />
          <Text style={styles.completedMetaText}>
            {job.track.download?.format.toUpperCase()} · {formatBytes(job.sizeBytes ?? job.bytesWritten)}
          </Text>
          <Text style={styles.completedMetaText}>{formatRelativeTime(job.finishedAt)}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onMore} hitSlop={8} style={styles.rowButton}>
        <Icon name="more" size={18} color={colors.textMuted} />
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onDelete} hitSlop={8} style={styles.rowButton}>
        <Icon name="trash" size={16} color={colors.textDim} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  headerButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  storageCard: {
    marginHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.md,
  },
  storageTop: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  storageValue: {color: colors.text, fontSize: 30, fontWeight: font.weights.bold, letterSpacing: -0.5},
  storageLabel: {color: colors.textMuted, fontSize: font.sizes.small, marginTop: 2},
  statsRow: {flexDirection: 'row', gap: spacing.sm},
  formatRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  formatPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.xs,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  formatText: {color: colors.textMuted, fontSize: 9.5},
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
  sectionSubtitle: {color: colors.textDim, fontSize: font.sizes.small, marginTop: 2, lineHeight: 17},
  sectionCount: {
    color: colors.gold,
    fontSize: font.sizes.small,
    fontWeight: font.weights.bold,
    minWidth: 26,
    textAlign: 'center',
    paddingVertical: 3,
    borderRadius: 13,
    backgroundColor: colors.goldSoft,
  },
  clear: {color: colors.gold, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  list: {paddingHorizontal: spacing.lg, gap: spacing.sm},
  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  activeTop: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  activeTitle: {flex: 1, color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold},
  activeStatus: {color: colors.gold, fontSize: 9.5, fontWeight: font.weights.bold, textTransform: 'uppercase', letterSpacing: 0.5},
  activeArtist: {color: colors.textMuted, fontSize: 10.5},
  activeMeta: {flexDirection: 'row', gap: spacing.md},
  activeMetaText: {color: colors.textDim, fontSize: 9.5, fontVariant: ['tabular-nums']},
  rowActions: {flexDirection: 'row', gap: 2},
  rowButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  failedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: `${colors.danger}33`,
  },
  failedIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  failedTitle: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold},
  failedError: {color: colors.danger, fontSize: 10.5, marginTop: 2},
  failedMeta: {color: colors.textDim, fontSize: 9.5, marginTop: 2},
  retryButton: {flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 6},
  retryText: {color: colors.gold, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  completedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  completedPlay: {position: 'relative'},
  playOverlay: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completedTitle: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold},
  completedArtist: {color: colors.textMuted, fontSize: font.sizes.small},
  completedMeta: {flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2},
  completedMetaText: {color: colors.textDim, fontSize: 9.5},
  note: {marginHorizontal: spacing.lg, marginTop: spacing.xl, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border},
  noteText: {color: colors.textDim, fontSize: 10, lineHeight: 15},
});
