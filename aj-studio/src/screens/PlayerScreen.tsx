import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AppState,
  Linking,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import YoutubeIframe, {PLAYER_STATES} from 'react-native-youtube-iframe';
import {useDownloadJobs, useLibraryVersion, useServices} from '../app/AppProviders';
import {usePlayer} from '../app/PlayerContext';
import {useToast} from '../app/ToastProvider';
import {useTrackActions} from '../app/TrackActionsProvider';
import {goBack, navigate} from '../app/navigationRef';
import {ScreenHeader} from '../components/ui/Screen';
import {Icon} from '../components/ui/Icon';
import {Artwork} from '../components/ui/Artwork';
import {EmptyState, ProgressBar, SourceBadge} from '../components/ui/primitives';
import {buildWatchUrl, checkPlayback} from '../services/youtube/youtubePlayback';
import {formatBytes, formatDuration} from '../utils/format';
import {colors, font, radius, spacing} from '../theme';

export function PlayerScreen() {
  const {
    youtube,
    youtubePlaying,
    setYouTubePlaying,
    local,
    toggle,
    next,
    previous,
    seek,
    repeat,
    cycleRepeat,
    shuffle,
    toggleShuffle,
    queue,
    currentIndex,
    skipTo,
    stopYouTube,
  } = usePlayer();
  const {downloadEngine} = useServices();
  const actions = useTrackActions();
  const toast = useToast();
  const jobs = useDownloadJobs();
  useLibraryVersion();

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active' && youtube) {
        // YouTube playback is foreground-only by policy.
        setYouTubePlaying(false);
      }
    });
    return () => subscription.remove();
  }, [setYouTubePlaying, youtube]);

  if (youtube) {
    return (
      <YouTubePlayer
        track={youtube}
        playing={youtubePlaying}
        setPlaying={setYouTubePlaying}
        onClose={() => {
          stopYouTube();
          goBack();
        }}
        onOpenSource={() => void Linking.openURL(buildWatchUrl(youtube.sourceId))}
      />
    );
  }

  if (local) {
    const job = jobs.find(entry => entry.track.id === local.track.id);
    return (
      <View style={styles.root}>
        <ScreenHeader
          eyebrow={local.track.source === 'youtube' ? 'YouTube' : 'Offline playback'}
          title="Now playing"
          onBack={() => goBack()}
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More options"
              onPress={() => actions.openActions(local.track)}
              style={styles.headerButton}
            >
              <Icon name="more" size={18} color={colors.textMuted} />
            </Pressable>
          }
        />

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.artworkWrap}>
            <Artwork
              uri={local.track.artwork}
              title={local.track.title}
              artist={local.track.artist}
              size={280}
              borderRadius={radius.xl}
              style={styles.artwork}
            />
          </View>

          <View style={styles.titleBlock}>
            <View style={styles.titleRow}>
              <SourceBadge source={local.track.source} showKind />
              <View style={styles.offlineBadge}>
                <Icon name="check" size={10} color={colors.success} />
                <Text style={styles.offlineText}>Offline</Text>
              </View>
            </View>
            <Text style={styles.trackTitle} numberOfLines={2}>
              {local.track.title}
            </Text>
            <Text style={styles.trackArtist} numberOfLines={1}>
              {local.track.artist}
              {local.track.album ? ` · ${local.track.album}` : ''}
            </Text>
          </View>

          <View style={styles.seekBlock}>
            <SeekBar
              position={local.position}
              duration={local.duration || local.track.durationSec || 0}
              onSeek={value => void seek(value)}
            />
            <View style={styles.seekTimes}>
              <Text style={styles.seekTime}>{formatDuration(local.position)}</Text>
              <Text style={styles.seekTime}>{formatDuration(local.duration || local.track.durationSec)}</Text>
            </View>
          </View>

          <View style={styles.controls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
              onPress={() => void toggleShuffle()}
              style={styles.controlSmall}
            >
              <Icon name="shuffle" size={20} color={shuffle ? colors.gold : colors.textMuted} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous" onPress={() => void previous()} style={styles.control}>
              <Icon name="previous" size={26} color={colors.text} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={local.isPlaying ? 'Pause' : 'Play'}
              onPress={() => void toggle()}
              style={styles.playButton}
            >
              <Icon name={local.isPlaying ? 'pause' : 'play'} size={26} color={colors.black} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Next" onPress={() => void next()} style={styles.control}>
              <Icon name="next" size={26} color={colors.text} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Repeat ${repeat}`}
              onPress={() => void cycleRepeat()}
              style={styles.controlSmall}
            >
              <Icon
                name={repeat === 'track' ? 'repeat-one' : 'repeat'}
                size={20}
                color={repeat === 'off' ? colors.textMuted : colors.gold}
              />
            </Pressable>
          </View>

          <View style={styles.progressLine}>
            <ProgressBar
              value={local.duration > 0 ? local.position / local.duration : 0}
              height={3}
              color={colors.gold}
            />
          </View>

          {local.track.download ? (
            <View style={styles.licenceCard}>
              <View style={styles.licenceRow}>
                <Icon name="info" size={14} color={colors.gold} />
                <Text style={styles.licenceTitle}>{local.track.download.licenseName}</Text>
              </View>
              <Text style={styles.licenceText}>{local.track.download.attribution}</Text>
              <Text style={styles.licenceMeta}>
                {local.track.download.format.toUpperCase()} ·{' '}
                {formatBytes(job?.sizeBytes ?? local.track.download.sizeBytes)}
              </Text>
            </View>
          ) : null}

          <View style={styles.queueSection}>
            <View style={styles.queueHeader}>
              <Text style={styles.queueTitle}>Queue</Text>
              <Text style={styles.queueMeta}>
                {queue.length} track{queue.length === 1 ? '' : 's'} · {repeat === 'off' ? 'repeat off' : `repeat ${repeat}`}
              </Text>
            </View>
            {queue.map((item, index) => (
              <Pressable
                key={`${item.track.id}-${index}`}
                accessibilityRole="button"
                onPress={() => void skipTo(index)}
                style={[styles.queueRow, index === currentIndex && styles.queueRowActive]}
              >
                <Text style={[styles.queueIndex, index === currentIndex && styles.queueIndexActive]}>
                  {index === currentIndex ? (
                    <Icon name={local.isPlaying ? 'pause' : 'play'} size={11} color={colors.gold} />
                  ) : (
                    index + 1
                  )}
                </Text>
                <Artwork uri={item.track.artwork} title={item.track.title} artist={item.track.artist} size={34} />
                <View style={{flex: 1}}>
                  <Text style={[styles.queueTitleText, index === currentIndex && styles.queueTitleActive]} numberOfLines={1}>
                    {item.track.title}
                  </Text>
                  <Text style={styles.queueArtist} numberOfLines={1}>
                    {item.track.artist}
                  </Text>
                </View>
                <Text style={styles.queueDuration}>{formatDuration(item.track.durationSec)}</Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const completed = downloadEngine
                .getJobs()
                .find(entry => entry.track.id === local.track.id && entry.status === 'completed');
              if (completed) {
                void downloadEngine.remove(completed.id).then(() => {
                  toast.show('Download deleted', 'info');
                  goBack();
                });
              }
            }}
            style={styles.deleteDownload}
          >
            <Icon name="trash" size={15} color={colors.danger} />
            <Text style={styles.deleteText}>Delete this download</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScreenHeader eyebrow="Player" title="Nothing playing" onBack={() => goBack()} />
      <EmptyState
        icon="music"
        title="Pick something to play"
        description="YouTube results open in the official embedded player. Downloaded tracks play natively, offline."
        action={
          <View style={styles.emptyActions}>
            <Pressable accessibilityRole="button" style={styles.emptyButton} onPress={() => navigate('Search')}>
              <Icon name="search" size={16} color={colors.black} />
              <Text style={styles.emptyButtonText}>Search</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={[styles.emptyButton, styles.emptyButtonSecondary]}
              onPress={() => navigate('Downloads')}
            >
              <Icon name="download" size={16} color={colors.gold} />
              <Text style={[styles.emptyButtonText, {color: colors.gold}]}>Downloads</Text>
            </Pressable>
          </View>
        }
      />
    </View>
  );
}

function YouTubePlayer({
  track,
  playing,
  setPlaying,
  onClose,
  onOpenSource,
}: {
  track: import('../types/music').MusicTrack;
  playing: boolean;
  setPlaying: (value: boolean) => void;
  onClose: () => void;
  onOpenSource: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const playable = checkPlayback(track);

  return (
    <View style={styles.root}>
      <ScreenHeader
        eyebrow="YouTube"
        title="Official player"
        onBack={onClose}
        right={
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.headerButton}>
            <Icon name="close" size={18} color={colors.textMuted} />
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.youtubeContent} showsVerticalScrollIndicator={false}>
        <View style={styles.playerFrame}>
          {playable.playable && !error ? (
            <YoutubeIframe
              videoId={track.sourceId}
              height={220}
              play={playing}
              useLocalHTML
              initialPlayerParams={{
                controls: true,
                rel: false,
              }}
              webViewProps={{
                allowsFullscreenVideo: true,
                mediaPlaybackRequiresUserAction: false,
                originWhitelist: ['*'],
              }}
              onChangeState={state => {
                if (state === PLAYER_STATES.PLAYING) setPlaying(true);
                if (state === PLAYER_STATES.PAUSED || state === PLAYER_STATES.ENDED) setPlaying(false);
                if (state === PLAYER_STATES.UNSTARTED && error) setError(null);
              }}
              onError={message => {
                setError(message);
                setPlaying(false);
              }}
            />
          ) : (
            <View style={styles.playerLoading}>
              <Icon name="youtube" size={28} color={colors.gold} />
              <Text style={styles.playerLoadingText}>
                {error ?? playable.reason ?? 'This video cannot be played in the app.'}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.youtubeInfo}>
          <View style={styles.titleRow}>
            <SourceBadge source="youtube" />
            <View style={styles.streamBadge}>
              <Icon name="cast" size={11} color={colors.info} />
              <Text style={styles.streamText}>Streaming</Text>
            </View>
          </View>
          <Text style={styles.trackTitle} numberOfLines={3}>
            {track.title}
          </Text>
          <Text style={styles.trackArtist} numberOfLines={1}>
            {track.channelTitle ?? track.artist}
          </Text>
          {track.publishedAt ? (
            <Text style={styles.published}>Published {track.publishedAt.slice(0, 10)}</Text>
          ) : null}
        </View>

        <View style={styles.youtubeActions}>
          <Pressable accessibilityRole="button" onPress={() => setPlaying(!playing)} style={styles.youtubePlay}>
            <Icon name={playing ? 'pause' : 'play'} size={17} color={colors.black} />
            <Text style={styles.youtubePlayText}>{playing ? 'Pause' : 'Play'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onOpenSource} style={styles.youtubeOpen}>
            <Icon name="external" size={16} color={colors.gold} />
            <Text style={styles.youtubeOpenText}>Watch on YouTube</Text>
          </Pressable>
        </View>

        <View style={styles.policyCard}>
          <Text style={styles.policyTitle}>YouTube playback rules</Text>
          <Text style={styles.policyText}>
            Playback uses YouTube's official embedded player. Ads, playback restrictions and
            attribution are preserved. Audio pauses when the app leaves the foreground and YouTube
            media is never downloaded or converted.
          </Text>
        </View>

        <View style={styles.youtubeLegal}>
          <Icon name="info" size={13} color={colors.textDim} />
          <Text style={styles.youtubeLegalText}>
            Video provided by {track.channelTitle ?? track.artist} on YouTube. AJ STUDIO does not
            host or modify this content.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function SeekBar({
  position,
  duration,
  onSeek,
}: {
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const box = useRef({x: 0, width: 0});
  const containerRef = useRef<View>(null);

  const fraction = duration > 0 ? Math.min(1, Math.max(0, (drag ?? position) / duration)) : 0;

  const measure = () => {
    containerRef.current?.measureInWindow((x, _y, w) => {
      box.current = {x, width: w};
    });
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (_event, gesture) => {
          measure();
          const w = box.current.width || 1;
          const value = Math.max(0, Math.min(1, (gesture.moveX - box.current.x) / w));
          setDrag(value * duration);
        },
        onPanResponderMove: (_event, gesture) => {
          const w = box.current.width || 1;
          const value = Math.max(0, Math.min(1, (gesture.moveX - box.current.x) / w));
          setDrag(value * duration);
        },
        onPanResponderRelease: () => {
          if (drag != null) onSeek(drag);
          setDrag(null);
        },
      }),
    [drag, duration, onSeek],
  );

  return (
    <View
      ref={containerRef}
      style={styles.seekTouch}
      onLayout={measure}
      {...panResponder.panHandlers}
    >
      <View style={styles.seekTrack}>
        <View style={[styles.seekFill, {width: `${fraction * 100}%`}]} />
      </View>
      <View style={[styles.seekThumb, {left: `${fraction * 100}%`}]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.bg},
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
  content: {paddingHorizontal: spacing.lg, paddingBottom: 60, alignItems: 'center'},
  artworkWrap: {alignItems: 'center', marginTop: spacing.sm, marginBottom: spacing.xl},
  artwork: {shadowColor: colors.gold, shadowOpacity: 0.18, shadowRadius: 40, elevation: 12},
  titleBlock: {width: '100%', gap: 4},
  titleRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 6},
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.xs,
    backgroundColor: colors.successSoft,
  },
  offlineText: {color: colors.success, fontSize: 9, fontWeight: font.weights.bold, textTransform: 'uppercase', letterSpacing: 0.4},
  streamBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.xs,
    backgroundColor: `${colors.info}18`,
  },
  streamText: {color: colors.info, fontSize: 9, fontWeight: font.weights.bold, textTransform: 'uppercase', letterSpacing: 0.4},
  trackTitle: {color: colors.text, fontSize: 24, fontWeight: font.weights.bold, letterSpacing: -0.3},
  trackArtist: {color: colors.textMuted, fontSize: font.sizes.body, marginTop: 2},
  published: {color: colors.textDim, fontSize: font.sizes.tiny, marginTop: 4},
  seekBlock: {width: '100%', marginTop: spacing.xl},
  seekTouch: {height: 34, justifyContent: 'center'},
  seekTrack: {height: 4, borderRadius: 2, backgroundColor: colors.surfaceHigh, overflow: 'hidden'},
  seekFill: {height: '100%', backgroundColor: colors.gold, borderRadius: 2},
  seekThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.gold,
    top: 10,
    marginLeft: -7,
  },
  seekTimes: {flexDirection: 'row', justifyContent: 'space-between', marginTop: 2},
  seekTime: {color: colors.textDim, fontSize: 10, fontVariant: ['tabular-nums']},
  controls: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginTop: spacing.lg, paddingHorizontal: spacing.sm},
  control: {width: 52, height: 52, alignItems: 'center', justifyContent: 'center'},
  controlSmall: {width: 40, height: 40, alignItems: 'center', justifyContent: 'center'},
  playButton: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.gold,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 8,
  },
  progressLine: {width: '100%', marginTop: spacing.lg, opacity: 0.6},
  licenceCard: {
    width: '100%',
    marginTop: spacing.xl,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 4,
  },
  licenceRow: {flexDirection: 'row', alignItems: 'center', gap: 5},
  licenceTitle: {color: colors.text, fontSize: font.sizes.small, fontWeight: font.weights.bold},
  licenceText: {color: colors.textMuted, fontSize: 10.5, lineHeight: 16},
  licenceMeta: {color: colors.textDim, fontSize: 9.5},
  queueSection: {width: '100%', marginTop: spacing.xl},
  queueHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm},
  queueTitle: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.bold},
  queueMeta: {color: colors.textDim, fontSize: 10},
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  queueRowActive: {backgroundColor: colors.goldSoft},
  queueIndex: {width: 18, color: colors.textDim, fontSize: 10, textAlign: 'center', fontVariant: ['tabular-nums']},
  queueIndexActive: {color: colors.gold},
  queueTitleText: {color: colors.text, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  queueTitleActive: {color: colors.gold},
  queueArtist: {color: colors.textDim, fontSize: 10},
  queueDuration: {color: colors.textDim, fontSize: 9.5, fontVariant: ['tabular-nums']},
  deleteDownload: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: spacing.xl,
    paddingVertical: spacing.sm,
  },
  deleteText: {color: colors.danger, fontSize: font.sizes.small},
  emptyActions: {flexDirection: 'row', gap: spacing.sm},
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
  },
  emptyButtonSecondary: {backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.goldLine},
  emptyButtonText: {color: colors.black, fontSize: font.sizes.small, fontWeight: font.weights.bold},
  youtubeContent: {paddingHorizontal: spacing.lg, paddingBottom: 60},
  playerFrame: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.sm,
  },
  playerLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  playerLoadingText: {color: colors.textMuted, fontSize: font.sizes.small, textAlign: 'center'},
  youtubeInfo: {marginTop: spacing.lg, gap: 4},
  youtubeActions: {flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg},
  youtubePlay: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.gold,
  },
  youtubePlayText: {color: colors.black, fontSize: font.sizes.body, fontWeight: font.weights.bold},
  youtubeOpen: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.surface,
  },
  youtubeOpenText: {color: colors.gold, fontSize: font.sizes.body, fontWeight: font.weights.bold},
  policyCard: {
    marginTop: spacing.xl,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 4,
  },
  policyTitle: {color: colors.text, fontSize: font.sizes.small, fontWeight: font.weights.bold},
  policyText: {color: colors.textMuted, fontSize: 10.5, lineHeight: 16},
  youtubeLegal: {flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: spacing.md},
  youtubeLegalText: {color: colors.textDim, fontSize: 9.5, lineHeight: 14, flex: 1},
});
