import React, {useCallback, useEffect, useState} from 'react';
import {Alert, Linking, Pressable, StyleSheet, Switch, Text, View} from 'react-native';
import {useDownloadJobs, useServices} from '../app/AppProviders';
import {useToast} from '../app/ToastProvider';
import {Screen, ScreenHeader} from '../components/ui/Screen';
import {Icon} from '../components/ui/Icon';
import {Button, Stat} from '../components/ui/primitives';
import {env, fmaConfigured, jamendoConfigured, redactKey, youtubeConfigured} from '../config/env';
import {YOUTUBE_POLICY} from '../services/youtube/youtubePlayback';
import {formatBytes} from '../utils/format';
import {summariseStorage} from '../services/library/libraryLogic';
import {colors, font, radius, spacing} from '../theme';

export function SettingsScreen() {
  const {settings, downloadEngine} = useServices();
  const toast = useToast();
  const jobs = useDownloadJobs();
  const [wifiOnly, setWifiOnly] = useState(settings.get().wifiOnlyDownloads);
  const [maxConcurrent, setMaxConcurrent] = useState(settings.get().maxConcurrentDownloads);
  const [recordHistory, setRecordHistory] = useState(settings.get().recordHistory);
  const [highQuality, setHighQuality] = useState(settings.get().highQualityArtwork);
  const [region, setRegion] = useState(settings.get().youtubeRegion);

  const completed = jobs.filter(job => job.status === 'completed');
  const storage = summariseStorage(completed);

  useEffect(() => {
    const unsubscribe = settings.subscribe(next => {
      setWifiOnly(next.wifiOnlyDownloads);
      setMaxConcurrent(next.maxConcurrentDownloads);
      setRecordHistory(next.recordHistory);
      setHighQuality(next.highQualityArtwork);
      setRegion(next.youtubeRegion);
    });
    return unsubscribe;
  }, [settings]);

  const update = useCallback(
    async (patch: Parameters<typeof settings.update>[0]) => {
      await settings.update(patch);
      if (patch.maxConcurrentDownloads) {
        toast.show('Applies to new downloads', 'info');
      }
    },
    [settings, toast],
  );

  const deleteAll = () => {
    Alert.alert(
      'Delete all downloads?',
      'Every downloaded file will be removed from this device. Playlists and favourites are kept.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete all',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              for (const job of jobs) {
                await downloadEngine.remove(job.id);
              }
              toast.show('All downloads deleted', 'info');
            })();
          },
        },
      ],
    );
  };

  return (
    <Screen
      scroll
      bottomInset={60}
      header={<ScreenHeader eyebrow="AJ STUDIO" title="Settings" subtitle="Configuration, storage and policies" />}
    >
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Music sources</Text>
        <View style={styles.card}>
          <SourceRow
            name="YouTube Data API v3"
            configured={youtubeConfigured()}
            detail={youtubeConfigured() ? `Key ${redactKey(env.youtubeApiKey)}` : 'Add YOUTUBE_API_KEY to .env'}
            note="Search + official embedded playback"
          />
          <View style={styles.divider} />
          <SourceRow
            name="Jamendo"
            configured={jamendoConfigured()}
            detail={jamendoConfigured() ? `Client ${redactKey(env.jamendoClientId)}` : 'Add JAMENDO_CLIENT_ID to .env'}
            note="Independent CC-licensed music with download URLs"
          />
          <View style={styles.divider} />
          <SourceRow
            name="Free Music Archive"
            configured={fmaConfigured()}
            detail={fmaConfigured() ? `Key ${redactKey(env.fmaApiKey)}` : 'Add FMA_API_KEY to .env'}
            note="Free Music Archive catalogue"
          />
          <View style={styles.divider} />
          <SourceRow
            name="Internet Archive"
            configured
            detail="No key required"
            note="Public domain and CC recordings"
          />
          <View style={styles.divider} />
          <SourceRow
            name="Openverse"
            configured
            detail="No key required"
            note="Openly licensed audio search"
          />
          <View style={styles.divider} />
          <SourceRow
            name="ccMixter"
            configured
            detail="No key required"
            note="Remix community uploads"
          />
        </View>
        <Text style={styles.hint}>
          Keys are compiled from .env at build time. Restrict the YouTube key to this Android package
          and SHA-1, or set AJ_PROXY_URL so it never ships in the APK.
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Downloads</Text>
        <View style={styles.card}>
          <ToggleRow
            label="Wi-Fi only"
            description="Pause new downloads on metered connections"
            value={wifiOnly}
            onValueChange={value => {
              setWifiOnly(value);
              void update({wifiOnlyDownloads: value});
            }}
          />
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={{flex: 1}}>
              <Text style={styles.rowLabel}>Concurrent downloads</Text>
              <Text style={styles.rowDescription}>How many files download at once</Text>
            </View>
            <View style={styles.segmented}>
              {[1, 2, 3].map(value => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  onPress={() => {
                    setMaxConcurrent(value);
                    void update({maxConcurrentDownloads: value});
                  }}
                  style={[styles.segment, maxConcurrent === value && styles.segmentActive]}
                >
                  <Text style={[styles.segmentText, maxConcurrent === value && styles.segmentTextActive]}>
                    {value}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={{flex: 1}}>
              <Text style={styles.rowLabel}>Storage used</Text>
              <Text style={styles.rowDescription}>
                {completed.length} verified files · {formatBytes(storage.totalBytes)}
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={deleteAll} style={styles.dangerButton}>
              <Icon name="trash" size={15} color={colors.danger} />
              <Text style={styles.dangerText}>Delete all</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Playback & library</Text>
        <View style={styles.card}>
          <ToggleRow
            label="Record listening history"
            description="Keeps a local “Recently played” list"
            value={recordHistory}
            onValueChange={value => {
              setRecordHistory(value);
              void update({recordHistory: value});
            }}
          />
          <View style={styles.divider} />
          <ToggleRow
            label="High quality artwork"
            description="Request larger thumbnails when available"
            value={highQuality}
            onValueChange={value => {
              setHighQuality(value);
              void update({highQualityArtwork: value});
            }}
          />
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={{flex: 1}}>
              <Text style={styles.rowLabel}>YouTube region</Text>
              <Text style={styles.rowDescription}>Optional region code for search relevance</Text>
            </View>
          </View>
          <View style={styles.regionRow}>
            {['', 'NG', 'US', 'GB', 'ZA', 'GH'].map(code => (
              <Pressable
                key={code || 'global'}
                accessibilityRole="button"
                onPress={() => {
                  setRegion(code);
                  void update({youtubeRegion: code});
                }}
                style={[styles.regionChip, region === code && styles.regionChipActive]}
              >
                <Text style={[styles.regionText, region === code && styles.regionTextActive]}>
                  {code || 'Global'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Playback policy</Text>
        <View style={styles.card}>
          <PolicyRow label="Player" value={YOUTUBE_POLICY.player} />
          <PolicyRow label="Downloads" value={YOUTUBE_POLICY.downloads} />
          <PolicyRow label="Background" value={YOUTUBE_POLICY.background} />
          <PolicyRow label="Ads" value={YOUTUBE_POLICY.ads} />
          <PolicyRow label="Attribution" value={YOUTUBE_POLICY.attribution} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Legal</Text>
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            style={styles.linkRow}
            onPress={() => void Linking.openURL('https://developers.google.com/youtube/terms/api-services-terms-of-service')}
          >
            <Icon name="youtube" size={17} color={colors.gold} />
            <Text style={styles.linkText}>YouTube API Services Terms of Service</Text>
            <Icon name="external" size={14} color={colors.textDim} />
          </Pressable>
          <View style={styles.divider} />
          <Pressable
            accessibilityRole="button"
            style={styles.linkRow}
            onPress={() => void Linking.openURL('https://creativecommons.org/licenses/')}
          >
            <Icon name="info" size={17} color={colors.gold} />
            <Text style={styles.linkText}>Creative Commons licence deeds</Text>
            <Icon name="external" size={14} color={colors.textDim} />
          </Pressable>
          <View style={styles.divider} />
          <View style={styles.legalNote}>
            <Text style={styles.legalText}>
              AJ STUDIO downloads only files that a catalogue explicitly permits. Each download shows
              its licence and attribution before it starts. YouTube audio and video are never
              downloaded, extracted or converted.
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <View style={styles.card}>
          <View style={styles.statsRow}>
            <Stat label="Version" value="1.0.0" icon="sparkle" />
            <Stat label="Package" value="com.ajstudio" icon="folder" />
          </View>
          <Text style={styles.hint}>
            Built with React Native {`0.76`} · TypeScript · op-sqlite · react-native-track-player ·
            official YouTube IFrame Player.
          </Text>
          <Button
            label="Open setup guide"
            variant="secondary"
            icon="external"
            onPress={() => void Linking.openURL('https://github.com/AJBOI-HUB/rea/blob/main/aj-studio/README.md')}
          />
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>AJ STUDIO · Discover. Listen. Download. Anywhere.</Text>
      </View>
    </Screen>
  );
}

function SourceRow({
  name,
  configured,
  detail,
  note,
}: {
  name: string;
  configured: boolean;
  detail: string;
  note: string;
}) {
  return (
    <View style={styles.row}>
      <View style={[styles.statusDot, {backgroundColor: configured ? colors.success : colors.textDim}]} />
      <View style={{flex: 1}}>
        <Text style={styles.rowLabel}>{name}</Text>
        <Text style={styles.rowDescription}>{note}</Text>
        <Text style={[styles.sourceDetail, {color: configured ? colors.success : colors.textDim}]}>
          {detail}
        </Text>
      </View>
    </View>
  );
}

function ToggleRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={{flex: 1}}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDescription}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{false: colors.surfaceHigh, true: colors.goldSoft}}
        thumbColor={value ? colors.gold : colors.textDim}
        ios_backgroundColor={colors.surfaceHigh}
      />
    </View>
  );
}

function PolicyRow({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.policyRow}>
      <Text style={styles.policyLabel}>{label}</Text>
      <Text style={styles.policyValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {marginBottom: spacing.xl, paddingHorizontal: spacing.lg},
  sectionTitle: {
    color: colors.text,
    fontSize: font.sizes.body,
    fontWeight: font.weights.bold,
    marginBottom: spacing.sm,
    letterSpacing: 0.2,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
  divider: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border},
  row: {flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs},
  rowLabel: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.semibold},
  rowDescription: {color: colors.textDim, fontSize: font.sizes.tiny, marginTop: 2, lineHeight: 15},
  sourceDetail: {fontSize: 9.5, marginTop: 3, fontWeight: font.weights.medium},
  statusDot: {width: 8, height: 8, borderRadius: 4},
  segmented: {flexDirection: 'row', gap: 3, backgroundColor: colors.surfaceHigh, padding: 3, borderRadius: radius.sm},
  segment: {width: 30, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 6},
  segmentActive: {backgroundColor: colors.gold},
  segmentText: {color: colors.textMuted, fontSize: font.sizes.small, fontWeight: font.weights.bold},
  segmentTextActive: {color: colors.black},
  dangerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerSoft,
  },
  dangerText: {color: colors.danger, fontSize: font.sizes.tiny, fontWeight: font.weights.semibold},
  regionRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  regionChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
  },
  regionChipActive: {backgroundColor: colors.gold, borderColor: colors.gold},
  regionText: {color: colors.textMuted, fontSize: font.sizes.tiny},
  regionTextActive: {color: colors.black, fontWeight: font.weights.bold},
  hint: {color: colors.textDim, fontSize: 10, lineHeight: 15, marginTop: spacing.sm},
  policyRow: {gap: 2, paddingVertical: spacing.xs},
  policyLabel: {color: colors.gold, fontSize: 9, fontWeight: font.weights.bold, textTransform: 'uppercase', letterSpacing: 0.8},
  policyValue: {color: colors.textMuted, fontSize: font.sizes.small, lineHeight: 17},
  linkRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm},
  linkText: {flex: 1, color: colors.text, fontSize: font.sizes.small},
  legalNote: {paddingTop: spacing.xs},
  legalText: {color: colors.textDim, fontSize: 10, lineHeight: 15},
  statsRow: {flexDirection: 'row', gap: spacing.sm},
  footer: {alignItems: 'center', paddingVertical: spacing.xl},
  footerText: {color: colors.textDim, fontSize: 10, letterSpacing: 0.6},
});
