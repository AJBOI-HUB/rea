import React, {useEffect, useRef} from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, {Defs, RadialGradient, Rect, Stop} from 'react-native-svg';
import {colors, font, layout, radius, spacing, sourceMeta} from '../../theme';
import type {MusicSource} from '../../types/music';
import {Icon, type IconName} from './Icon';

export function FadeInView({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translate = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {toValue: 1, duration: 380, delay, useNativeDriver: true}),
      Animated.spring(translate, {toValue: 0, friction: 8, tension: 60, delay, useNativeDriver: true}),
    ]).start();
  }, [delay, opacity, translate]);

  return <Animated.View style={[{opacity, transform: [{translateY: translate}]}, style]}>{children}</Animated.View>;
}

export function AmbientBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="ajGlow" cx="50%" cy="8%" r="65%">
            <Stop offset="0" stopColor={colors.gold} stopOpacity="0.16" />
            <Stop offset="0.55" stopColor={colors.goldDeep} stopOpacity="0.05" />
            <Stop offset="1" stopColor={colors.bg} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="ajGlow2" cx="85%" cy="30%" r="45%">
            <Stop offset="0" stopColor="#7C5CFF" stopOpacity="0.08" />
            <Stop offset="1" stopColor={colors.bg} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ajGlow)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ajGlow2)" />
      </Svg>
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  size = 'md',
  fullWidth,
  style,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled: !!isDisabled, busy: !!loading}}
      onPress={isDisabled ? undefined : onPress}
      style={({pressed}) => [
        styles.button,
        size === 'sm' && styles.buttonSm,
        size === 'lg' && styles.buttonLg,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'ghost' && styles.ghost,
        variant === 'danger' && styles.danger,
        variant === 'outline' && styles.outline,
        fullWidth && {alignSelf: 'stretch'},
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'primary' ? colors.black : colors.gold} />
      ) : (
        <>
          {icon ? (
            <Icon
              name={icon}
              size={size === 'sm' ? 15 : 18}
              color={variant === 'primary' ? colors.black : variant === 'danger' ? colors.white : colors.gold}
            />
          ) : null}
          <Text
            style={[
              styles.buttonText,
              size === 'sm' && styles.buttonTextSm,
              variant === 'primary' && styles.primaryText,
              variant === 'danger' && styles.dangerText,
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  tone = 'gold',
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  tone?: 'gold' | 'muted';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{selected: !!selected}}
      onPress={onPress}
      style={({pressed}) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && {opacity: 0.8},
      ]}
    >
      {icon ? (
        <Icon
          name={icon}
          size={13}
          color={selected ? colors.black : tone === 'gold' ? colors.gold : colors.textMuted}
        />
      ) : null}
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function SourceBadge({
  source,
  compact,
  showKind,
}: {
  source: MusicSource;
  compact?: boolean;
  showKind?: boolean;
}) {
  const meta = sourceMeta[source];
  return (
    <View style={[styles.sourceBadge, {borderColor: `${meta.color}55`, backgroundColor: `${meta.color}1A`}]}>
      <View style={[styles.sourceDot, {backgroundColor: meta.color}]} />
      <Text style={[styles.sourceText, {color: meta.color}]} numberOfLines={1}>
        {compact ? meta.short : meta.label}
      </Text>
      {showKind ? (
        <Icon
          name={meta.kind === 'downloadable' ? 'download' : 'youtube'}
          size={11}
          color={meta.color}
        />
      ) : null}
    </View>
  );
}

export function ProgressBar({
  value,
  color = colors.gold,
  height = 4,
  indeterminate,
  trackColor = colors.surfaceHigh,
}: {
  value: number;
  color?: string;
  height?: number;
  indeterminate?: boolean;
  trackColor?: string;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View style={[styles.progressTrack, {height, backgroundColor: trackColor}]}>
      <View
        style={[
          styles.progressFill,
          {
            width: indeterminate ? '40%' : `${clamped * 100}%`,
            backgroundColor: color,
          },
        ]}
      />
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{flex: 1}}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {actionLabel ? (
        <Pressable onPress={onAction} hitSlop={layout.hitSlop} style={styles.sectionAction}>
          <Text style={styles.sectionActionText}>{actionLabel}</Text>
          <Icon name="chevron-right" size={13} color={colors.gold} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon = 'sparkle',
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon name={icon} size={26} color={colors.gold} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {description ? <Text style={styles.emptyDescription}>{description}</Text> : null}
      {action ? <View style={{marginTop: spacing.lg}}>{action}</View> : null}
    </View>
  );
}

export function Divider({style}: {style?: StyleProp<ViewStyle>}) {
  return <View style={[styles.divider, style]} />;
}

export function Stat({label, value, icon}: {label: string; value: string; icon?: IconName}) {
  return (
    <View style={styles.stat}>
      {icon ? <Icon name={icon} size={16} color={colors.gold} /> : null}
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    minHeight: 46,
  },
  buttonSm: {minHeight: 36, paddingHorizontal: spacing.md, paddingVertical: spacing.sm},
  buttonLg: {minHeight: 54, paddingHorizontal: spacing.xl},
  primary: {backgroundColor: colors.gold},
  secondary: {backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border},
  ghost: {backgroundColor: 'transparent'},
  outline: {backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.goldLine},
  danger: {backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: `${colors.danger}55`},
  disabled: {opacity: 0.45},
  pressed: {transform: [{scale: 0.985}], opacity: 0.9},
  buttonText: {
    color: colors.text,
    fontSize: font.sizes.body,
    fontWeight: font.weights.semibold,
    letterSpacing: 0.2,
  },
  buttonTextSm: {fontSize: font.sizes.small},
  primaryText: {color: colors.black},
  dangerText: {color: colors.danger},
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {backgroundColor: colors.gold, borderColor: colors.gold},
  chipText: {color: colors.textMuted, fontSize: font.sizes.small, fontWeight: font.weights.medium},
  chipTextSelected: {color: colors.black, fontWeight: font.weights.semibold},
  sourceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.xs,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  sourceDot: {width: 5, height: 5, borderRadius: 3},
  sourceText: {fontSize: 9.5, fontWeight: font.weights.semibold, letterSpacing: 0.4, textTransform: 'uppercase'},
  progressTrack: {borderRadius: radius.pill, overflow: 'hidden', width: '100%'},
  progressFill: {height: '100%', borderRadius: radius.pill},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: font.sizes.subtitle,
    fontWeight: font.weights.bold,
    letterSpacing: 0.2,
  },
  sectionSubtitle: {color: colors.textDim, fontSize: font.sizes.small, marginTop: 2},
  sectionAction: {flexDirection: 'row', alignItems: 'center', gap: 2, paddingBottom: 2},
  sectionActionText: {color: colors.gold, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  empty: {alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.xl},
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLine,
    marginBottom: spacing.md,
  },
  emptyTitle: {color: colors.text, fontSize: font.sizes.subtitle, fontWeight: font.weights.semibold, textAlign: 'center'},
  emptyDescription: {
    color: colors.textMuted,
    fontSize: font.sizes.body,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 21,
    maxWidth: 320,
  },
  divider: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.sm},
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 2,
  },
  statValue: {color: colors.text, fontSize: font.sizes.subtitle, fontWeight: font.weights.bold},
  statLabel: {color: colors.textDim, fontSize: font.sizes.tiny, textTransform: 'uppercase', letterSpacing: 0.6},
});
