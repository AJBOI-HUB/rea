import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, font, spacing} from '../../theme';
import {Icon, type IconName} from './Icon';
import {AmbientBackground} from './primitives';

export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  right,
  onBack,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onBack?: () => void;
}) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <View style={styles.backButton}>
          <Icon name="arrow-left" size={20} color={colors.text} />
        </View>
      ) : null}
      <View style={{flex: 1}}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Screen({
  children,
  header,
  scroll = true,
  contentContainerStyle,
  refreshControl,
  bottomInset = 120,
  style,
}: {
  children: React.ReactNode;
  header?: React.ReactNode;
  scroll?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  bottomInset?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const padding = {
    paddingTop: insets.top + spacing.sm,
    paddingBottom: bottomInset + insets.bottom,
  };

  return (
    <View style={[styles.root, style]}>
      <AmbientBackground />
      {scroll ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.content, padding, contentContainerStyle]}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
        >
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, padding, contentContainerStyle]}>
          {header}
          {children}
        </View>
      )}
    </View>
  );
}

export function Section({
  title,
  subtitle,
  action,
  onAction,
  children,
  style,
}: {
  title: string;
  subtitle?: string;
  action?: string;
  onAction?: () => void;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.section, style]}>
      <View style={styles.sectionHeader}>
        <View style={{flex: 1}}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
        </View>
        {action ? (
          <Text style={styles.sectionAction} onPress={onAction}>
            {action}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function IconBubble({
  icon,
  color = colors.gold,
  size = 38,
}: {
  icon: IconName;
  color?: string;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.iconBubble,
        {width: size, height: size, borderRadius: size / 2, borderColor: `${color}44`, backgroundColor: `${color}14`},
      ]}
    >
      <Icon name={icon} size={size * 0.44} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.bg},
  scroll: {flex: 1},
  content: {paddingHorizontal: 0},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  eyebrow: {
    color: colors.gold,
    fontSize: 10,
    fontWeight: font.weights.bold,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  title: {color: colors.text, fontSize: font.sizes.heading, fontWeight: font.weights.bold, letterSpacing: -0.3},
  subtitle: {color: colors.textMuted, fontSize: font.sizes.small, marginTop: 3},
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
  sectionSubtitle: {color: colors.textDim, fontSize: font.sizes.small, marginTop: 2},
  sectionAction: {color: colors.gold, fontSize: font.sizes.small, fontWeight: font.weights.semibold},
  iconBubble: {alignItems: 'center', justifyContent: 'center', borderWidth: 1},
});
