import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {DownloadJob} from '../types/download';
import type {MusicTrack} from '../types/music';
import {colors, font, radius, spacing} from '../theme';
import {formatDuration, formatProgress} from '../utils/format';
import {Artwork} from './ui/Artwork';
import {Icon} from './ui/Icon';
import {ProgressBar, SourceBadge} from './ui/primitives';

export function DownloadControl({
  job,
  downloadable,
  onDownload,
  onPause,
  onResume,
  onRetry,
  onCancel,
  size = 34,
}: {
  job?: DownloadJob;
  downloadable: boolean;
  onDownload?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onRetry?: () => void;
  onCancel?: () => void;
  size?: number;
}) {
  const progress = job ? formatProgress(job.bytesWritten, job.totalBytes) : 0;

  if (job) {
    if (job.status === 'completed') {
      return (
        <View style={[styles.circle, styles.completed, {width: size, height: size, borderRadius: size / 2}]}>
          <Icon name="check" size={size * 0.5} color={colors.success} />
        </View>
      );
    }
    if (job.status === 'downloading' || job.status === 'connecting' || job.status === 'verifying') {
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pause download"
          onPress={onPause}
          style={[styles.circle, styles.progressCircle, {width: size, height: size, borderRadius: size / 2}]}
        >
          <View style={[styles.progressArc, {borderColor: colors.gold, borderTopColor: 'transparent'}]} />
          <Text style={styles.percent}>{Math.round(progress * 100)}</Text>
        </Pressable>
      );
    }
    if (job.status === 'paused' || job.status === 'queued') {
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={job.status === 'queued' ? 'Cancel download' : 'Resume download'}
          onPress={job.status === 'queued' ? onCancel : onResume}
          style={[styles.circle, styles.paused, {width: size, height: size, borderRadius: size / 2}]}
        >
          <Icon name={job.status === 'queued' ? 'close' : 'play'} size={size * 0.42} color={colors.gold} />
        </Pressable>
      );
    }
    if (job.status === 'failed' || job.status === 'cancelled') {
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry download"
          onPress={onRetry}
          style={[styles.circle, styles.failed, {width: size, height: size, borderRadius: size / 2}]}
        >
          <Icon name="refresh" size={size * 0.45} color={colors.danger} />
        </Pressable>
      );
    }
  }

  if (!downloadable) {
    return (
      <View style={[styles.circle, styles.disabled, {width: size, height: size, borderRadius: size / 2}]}>
        <Icon name="youtube" size={size * 0.45} color={colors.textDim} />
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Download track"
      onPress={onDownload}
      style={[styles.circle, styles.download, {width: size, height: size, borderRadius: size / 2}]}
    >
      <Icon name="download" size={size * 0.45} color={colors.gold} />
    </Pressable>
  );
}

export interface TrackRowProps {
  track: MusicTrack;
  onPress?: () => void;
  onMore?: () => void;
  onToggleFavourite?: () => void;
  favourite?: boolean;
  job?: DownloadJob;
  onDownload?: () => void;
  onPauseDownload?: () => void;
  onResumeDownload?: () => void;
  onRetryDownload?: () => void;
  onCancelDownload?: () => void;
  showArtwork?: boolean;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export function TrackRow({
  track,
  onPress,
  onMore,
  onToggleFavourite,
  favourite,
  job,
  onDownload,
  onPauseDownload,
  onResumeDownload,
  onRetryDownload,
  onCancelDownload,
  showArtwork = true,
  subtitle,
  rightSlot,
}: TrackRowProps) {
  const downloading = job && ['queued', 'connecting', 'downloading', 'verifying', 'paused'].includes(job.status);
  const progress = job ? formatProgress(job.bytesWritten, job.totalBytes) : 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${track.title} by ${track.artist}`}
      onPress={onPress}
      style={({pressed}) => [styles.row, pressed && styles.pressed]}
    >
      {showArtwork ? (
        <View>
          <Artwork uri={track.artwork} title={track.title} artist={track.artist} size={50} />
          {job?.status === 'completed' ? (
            <View style={styles.offlineDot}>
              <Icon name="check" size={8} color={colors.black} strokeWidth={3} />
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle ?? track.artist}
        </Text>
        <View style={styles.metaRow}>
          <SourceBadge source={track.source} compact showKind />
          {track.album ? (
            <Text style={styles.album} numberOfLines={1}>
              {track.album}
            </Text>
          ) : null}
          <Text style={styles.duration}>{formatDuration(track.durationSec)}</Text>
        </View>
        {downloading ? (
          <View style={styles.downloadProgress}>
            <ProgressBar value={progress} height={3} />
          </View>
        ) : null}
      </View>
      <View style={styles.actions}>
        {onToggleFavourite ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={favourite ? 'Remove from favourites' : 'Add to favourites'}
            hitSlop={8}
            onPress={onToggleFavourite}
            style={styles.iconButton}
          >
            <Icon
              name={favourite ? 'heart-filled' : 'heart'}
              size={17}
              color={favourite ? colors.gold : colors.textDim}
            />
          </Pressable>
        ) : null}
        {rightSlot ?? (
          <DownloadControl
            job={job}
            downloadable={Boolean(track.download)}
            onDownload={onDownload}
            onPause={onPauseDownload}
            onResume={onResumeDownload}
            onRetry={onRetryDownload}
            onCancel={onCancelDownload}
          />
        )}
        {onMore ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="More options"
            hitSlop={8}
            onPress={onMore}
            style={styles.iconButton}
          >
            <Icon name="more" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

export function TrackCard({
  track,
  onPress,
  onPlay,
  job,
  onDownload,
  width = 148,
  artworkSize = 148,
}: {
  track: MusicTrack;
  onPress?: () => void;
  onPlay?: () => void;
  job?: DownloadJob;
  onDownload?: () => void;
  width?: number;
  artworkSize?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${track.title} by ${track.artist}`}
      onPress={onPress}
      style={({pressed}) => [styles.card, {width}, pressed && styles.pressed]}
    >
      <View>
        <Artwork
          uri={track.artwork}
          title={track.title}
          artist={track.artist}
          size={artworkSize}
          borderRadius={radius.md}
        />
        {job?.status === 'completed' ? (
          <View style={styles.cardOffline}>
            <Icon name="check" size={10} color={colors.black} strokeWidth={3} />
            <Text style={styles.cardOfflineText}>Offline</Text>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play ${track.title}`}
          onPress={onPlay}
          style={styles.cardPlay}
        >
          <Icon name="play" size={16} color={colors.black} />
        </Pressable>
        {track.download ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Download ${track.title}`}
            onPress={onDownload}
            style={styles.cardDownload}
          >
            <Icon
              name={job?.status === 'completed' ? 'check' : 'download'}
              size={13}
              color={job?.status === 'completed' ? colors.success : colors.gold}
            />
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {track.title}
      </Text>
      <Text style={styles.cardArtist} numberOfLines={1}>
        {track.artist}
      </Text>
      <View style={styles.cardBadge}>
        <SourceBadge source={track.source} compact />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
  },
  pressed: {backgroundColor: colors.surfaceRaised},
  info: {flex: 1, gap: 2},
  title: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold},
  subtitle: {color: colors.textMuted, fontSize: font.sizes.small},
  metaRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 3},
  album: {color: colors.textDim, fontSize: 10, flexShrink: 1},
  duration: {color: colors.textDim, fontSize: 10, fontVariant: ['tabular-nums']},
  actions: {flexDirection: 'row', alignItems: 'center', gap: spacing.xs},
  iconButton: {width: 30, height: 30, alignItems: 'center', justifyContent: 'center'},
  downloadProgress: {marginTop: 5, maxWidth: 180},
  circle: {alignItems: 'center', justifyContent: 'center', borderWidth: 1},
  download: {backgroundColor: colors.goldSoft, borderColor: colors.goldLine},
  disabled: {backgroundColor: colors.surfaceRaised, borderColor: colors.border},
  completed: {backgroundColor: colors.successSoft, borderColor: `${colors.success}55`},
  paused: {backgroundColor: colors.surfaceRaised, borderColor: colors.goldLine},
  failed: {backgroundColor: colors.dangerSoft, borderColor: `${colors.danger}55`},
  progressCircle: {backgroundColor: colors.surfaceRaised, borderColor: colors.border},
  progressArc: {position: 'absolute', top: 5, left: 5, right: 5, bottom: 5, borderRadius: 20, borderWidth: 1.5},
  percent: {color: colors.gold, fontSize: 8.5, fontWeight: font.weights.bold},
  offlineDot: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  card: {gap: 3},
  cardTitle: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold, marginTop: spacing.sm},
  cardArtist: {color: colors.textMuted, fontSize: font.sizes.small},
  cardBadge: {marginTop: 3},
  cardPlay: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardDownload: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardOffline: {
    position: 'absolute',
    left: 8,
    top: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.xs,
    backgroundColor: colors.success,
  },
  cardOfflineText: {color: colors.black, fontSize: 8.5, fontWeight: font.weights.bold, letterSpacing: 0.3},
});
