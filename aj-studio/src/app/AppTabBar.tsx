import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import {Artwork} from '../components/ui/Artwork';
import {Icon, type IconName} from '../components/ui/Icon';
import {ProgressBar, SourceBadge} from '../components/ui/primitives';
import {usePlayer} from './PlayerContext';
import {navigate} from './navigationRef';
import {colors, font, radius, spacing} from '../theme';

const TAB_ICONS: Record<string, {icon: IconName; label: string}> = {
  Home: {icon: 'home', label: 'Home'},
  Discover: {icon: 'compass', label: 'Discover'},
  Search: {icon: 'search', label: 'Search'},
  Downloads: {icon: 'download', label: 'Downloads'},
  Library: {icon: 'library', label: 'Library'},
};

export function MiniPlayer() {
  const {local, youtube, youtubePlaying, toggle, next} = usePlayer();
  const track = local?.track ?? youtube;
  if (!track) return null;

  const progress = local && local.duration > 0 ? local.position / local.duration : 0;
  const isPlaying = local ? local.isPlaying : youtubePlaying;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Now playing ${track.title}`}
      onPress={() => navigate('Player')}
      style={({pressed}) => [styles.mini, pressed && styles.pressed]}
    >
      <Artwork uri={track.artwork} title={track.title} artist={track.artist} size={42} borderRadius={radius.xs} />
      <View style={styles.miniInfo}>
        <Text style={styles.miniTitle} numberOfLines={1}>
          {track.title}
        </Text>
        <View style={styles.miniMeta}>
          <SourceBadge source={track.source} compact />
          <Text style={styles.miniArtist} numberOfLines={1}>
            {track.artist}
          </Text>
        </View>
        {local ? (
          <View style={styles.miniProgress}>
            <ProgressBar value={progress} height={2} />
          </View>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        hitSlop={8}
        onPress={event => {
          event.stopPropagation();
          void toggle();
        }}
        style={styles.miniButton}
      >
        <Icon name={isPlaying ? 'pause' : 'play'} size={18} color={colors.black} />
      </Pressable>
      {local ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next track"
          hitSlop={8}
          onPress={event => {
            event.stopPropagation();
            void next();
          }}
          style={styles.miniButtonGhost}
        >
          <Icon name="next" size={17} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export function AppTabBar({state, navigation}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrap, {paddingBottom: Math.max(insets.bottom, 8)}]} pointerEvents="box-none">
      <View style={styles.inner}>
        <MiniPlayer />
        <View style={styles.bar}>
          {state.routes.map((route, index) => {
            const meta = TAB_ICONS[route.name] ?? {icon: 'music' as IconName, label: route.name};
            const focused = state.index === index;
            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };
            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityState={focused ? {selected: true} : {}}
                accessibilityLabel={meta.label}
                onPress={onPress}
                style={styles.tab}
              >
                <View style={[styles.tabIcon, focused && styles.tabIconActive]}>
                  <Icon
                    name={meta.icon}
                    size={20}
                    color={focused ? colors.gold : colors.textDim}
                    strokeWidth={focused ? 2 : 1.7}
                  />
                </View>
                <Text style={[styles.tabLabel, focused && styles.tabLabelActive]}>{meta.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10,10,12,0.96)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  inner: {paddingHorizontal: spacing.sm},
  mini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  pressed: {opacity: 0.85},
  miniInfo: {flex: 1, gap: 3},
  miniTitle: {color: colors.text, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  miniMeta: {flexDirection: 'row', alignItems: 'center', gap: 6},
  miniArtist: {color: colors.textMuted, fontSize: 10.5, flexShrink: 1},
  miniProgress: {marginTop: 2},
  miniButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniButtonGhost: {width: 32, height: 32, alignItems: 'center', justifyContent: 'center'},
  bar: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2},
  tab: {flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4},
  tabIcon: {
    width: 38,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconActive: {backgroundColor: colors.goldSoft},
  tabLabel: {color: colors.textDim, fontSize: 9.5, fontWeight: font.weights.medium, letterSpacing: 0.2},
  tabLabelActive: {color: colors.gold, fontWeight: font.weights.semibold},
});
