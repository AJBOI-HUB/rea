import React, {useCallback, useState} from 'react';
import {Alert, Pressable, StyleSheet, Text, View} from 'react-native';
import RNFS from 'react-native-fs';
import {useFocusEffect} from '@react-navigation/native';
import {useDownloadJobs, useServices} from '../app/AppProviders';
import {useToast} from '../app/ToastProvider';
import {Screen, ScreenHeader} from '../components/ui/Screen';
import {Icon} from '../components/ui/Icon';
import {Artwork} from '../components/ui/Artwork';
import {EmptyState, ProgressBar, SourceBadge} from '../components/ui/primitives';
import {summariseStorage} from '../services/library/libraryLogic';
import {formatBytes} from '../utils/format';
import {colors, font, radius, spacing} from '../theme';

interface FsInfo {
  totalSpace: number;
  freeSpace: number;
}

export function StorageScreen() {
  const {downloadEngine} = useServices();
  const jobs = useDownloadJobs();
  const toast = useToast();
  const [fsInfo, setFsInfo] = useState<FsInfo | null>(null);

  const completed = jobs.filter(job => job.status === 'completed');
  const storage = summariseStorage(completed);

  const refresh = useCallback(async () => {
    try {
      const info = await RNFS.getFSInfo();
      setFsInfo({totalSpace: info.totalSpace, freeSpace: info.freeSpace});
    } catch {
      setFsInfo(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const deleteOne = (id: string, title: string) => {
    Alert.alert('Delete download?', `“${title}” will be removed from this device.`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void downloadEngine.remove(id),
      },
    ]);
  };

  const deleteAll = () => {
    Alert.alert('Delete all downloads?', 'Every downloaded file will be removed from this device.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete all',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            for (const job of jobs) await downloadEngine.remove(job.id);
            toast.show('Storage cleared', 'info');
          })();
        },
      },
    ]);
  };

  const usedRatio = fsInfo && fsInfo.totalSpace > 0 ? storage.totalBytes / fsInfo.totalSpace : 0;

  return (
    <Screen
      scroll
      bottomInset={40}
      header={
        <ScreenHeader
          eyebrow="Storage"
          title="Storage manager"
          subtitle="Verified downloads stored on this device"
        />
      }
    >
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.usedValue}>{formatBytes(storage.totalBytes)}</Text>
            <Text style={styles.usedLabel}>used by AJ STUDIO</Text>
          </View>
          <View style={styles.heroIcon}>
            <Icon name="storage" size={22} color={colors.gold} />
          </View>
        </View>
        <View style={styles.bar}>
          <ProgressBar value={Math.max(usedRatio, 0.002)} height={8} />
        </View>
        <View style={styles.barMeta}>
          <Text style={styles.barMetaText}>
            {fsInfo
              ? `${formatBytes(fsInfo.freeSpace)} free of ${formatBytes(fsInfo.totalSpace)} on device`
              : 'Device storage unavailable'}
          </Text>
          <Text style={styles.barMetaText}>{storage.trackCount} files</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>By format</Text>
        {storage.byFormat.length === 0 ? (
          <Text style={styles.emptyFormats}>No downloads yet.</Text>
        ) : (
          <View style={styles.formatList}>
            {storage.byFormat.map(item => (
              <View key={item.format} style={styles.formatRow}>
                <View style={styles.formatBadge}>
                  <Text style={styles.formatBadgeText}>{item.format.toUpperCase()}</Text>
                </View>
                <View style={{flex: 1}}>
                  <Text style={styles.formatLabel}>
                    {item.count} file{item.count === 1 ? '' : 's'}
                  </Text>
                  <ProgressBar
                    value={storage.totalBytes > 0 ? item.bytes / storage.totalBytes : 0}
                    height={3}
                    trackColor={colors.surfaceHigh}
                  />
                </View>
                <Text style={styles.formatSize}>{formatBytes(item.bytes)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Downloaded files</Text>
          {completed.length > 0 ? (
            <Pressable accessibilityRole="button" onPress={deleteAll} hitSlop={8}>
              <Text style={styles.deleteAll}>Delete all</Text>
            </Pressable>
          ) : null}
        </View>

        {completed.length === 0 ? (
          <EmptyState
            icon="storage"
            title="Nothing stored yet"
            description="Downloads are verified audio files saved to app-specific storage. They play without internet."
          />
        ) : (
          <View style={styles.list}>
            {completed.map(job => (
              <View key={job.id} style={styles.row}>
                <Artwork uri={job.track.artwork} title={job.track.title} artist={job.track.artist} size={44} />
                <View style={{flex: 1, gap: 2}}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {job.track.title}
                  </Text>
                  <Text style={styles.rowArtist} numberOfLines={1}>
                    {job.track.artist}
                  </Text>
                  <View style={styles.rowMeta}>
                    <SourceBadge source={job.track.source} compact />
                    <Text style={styles.rowMetaText}>
                      {job.track.download?.format.toUpperCase()} · {formatBytes(job.sizeBytes ?? job.bytesWritten)}
                    </Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${job.track.title}`}
                  onPress={() => deleteOne(job.id, job.track.title)}
                  style={styles.deleteButton}
                >
                  <Icon name="trash" size={16} color={colors.danger} />
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.note}>
        <Text style={styles.noteText}>
          Files live in app-specific external storage (Android/data/com.ajstudio/files/AJStudio/
          Downloads). They survive restarts and reboots, need no storage permission, and are removed
          when the app is uninstalled.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldLine,
    backgroundColor: colors.surface,
    gap: spacing.md,
  },
  heroTop: {flexDirection: 'row', alignItems: 'center'},
  usedValue: {color: colors.text, fontSize: 30, fontWeight: font.weights.bold, letterSpacing: -0.5},
  usedLabel: {color: colors.textMuted, fontSize: font.sizes.small, marginTop: 2},
  heroIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldSoft,
  },
  bar: {marginTop: spacing.xs},
  barMeta: {flexDirection: 'row', justifyContent: 'space-between'},
  barMetaText: {color: colors.textDim, fontSize: 10},
  section: {marginTop: spacing.xl},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: font.sizes.subtitle,
    fontWeight: font.weights.bold,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  deleteAll: {color: colors.danger, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  formatList: {paddingHorizontal: spacing.lg, gap: spacing.md},
  formatRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  formatBadge: {
    minWidth: 44,
    alignItems: 'center',
    paddingVertical: 5,
    borderRadius: radius.xs,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLine,
  },
  formatBadgeText: {color: colors.gold, fontSize: 9.5, fontWeight: font.weights.bold, letterSpacing: 0.5},
  formatLabel: {color: colors.textMuted, fontSize: 10.5, marginBottom: 4},
  formatSize: {color: colors.text, fontSize: font.sizes.small, fontWeight: font.weights.semibold, fontVariant: ['tabular-nums']},
  emptyFormats: {color: colors.textDim, fontSize: font.sizes.small, paddingHorizontal: spacing.lg},
  list: {paddingHorizontal: spacing.lg, gap: spacing.xs},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowTitle: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold},
  rowArtist: {color: colors.textMuted, fontSize: font.sizes.tiny},
  rowMeta: {flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2},
  rowMetaText: {color: colors.textDim, fontSize: 9},
  deleteButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerSoft,
  },
  note: {marginHorizontal: spacing.lg, marginTop: spacing.xl, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border},
  noteText: {color: colors.textDim, fontSize: 10, lineHeight: 15},
});
