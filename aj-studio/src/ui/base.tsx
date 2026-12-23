import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { memo, type ComponentProps, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text as NativeText,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from "react-native";

import { colours, fonts, GUTTER } from "./theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

const variants = StyleSheet.create({
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 37,
    color: colours.text,
    letterSpacing: -0.6,
  },
  heading: {
    fontFamily: fonts.display,
    fontSize: 21,
    lineHeight: 26,
    color: colours.text,
    letterSpacing: -0.2,
  },
  item: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 21,
    color: colours.text,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colours.text,
  },
  detail: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 19,
    color: colours.muted,
  },
});

export function Text({
  variant = "body",
  style,
  ...props
}: TextProps & { variant?: keyof typeof variants }) {
  return (
    <NativeText
      maxFontSizeMultiplier={1.5}
      {...props}
      style={[variants[variant], style]}
    />
  );
}

export function Icon({
  name,
  size = 22,
  colour = colours.text,
}: {
  name: IconName;
  size?: number;
  colour?: string;
}) {
  return <Ionicons name={name} size={size} color={colour} />;
}

export function IconButton({
  icon,
  label,
  onPress,
  size = 22,
  colour,
  testID,
  disabled = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  colour?: string;
  testID?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: colours.line, borderless: true, radius: 24 }}
      style={[styles.iconButton, disabled && styles.disabled]}
    >
      <Icon name={icon} size={size} {...(colour ? { colour } : {})} />
    </Pressable>
  );
}

export function Button({
  label,
  icon,
  onPress,
  tone = "primary",
  disabled = false,
  testID,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  tone?: "primary" | "quiet" | "danger";
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const colour = {
    primary: colours.onAmber,
    quiet: colours.text,
    danger: colours.danger,
  }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      android_ripple={{ color: "#00000033" }}
      style={[
        styles.button,
        tone === "primary" ? styles.primary : styles.quiet,
        disabled && styles.disabled,
        style,
      ]}
    >
      {icon && <Icon name={icon} size={18} colour={colour} />}
      <Text variant="item" style={{ color: colour }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      testID={testID}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text
        style={[
          { fontFamily: fonts.medium },
          selected && { color: colours.onAmber },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const GROOVES = [0.86, 0.66, 0.46];

/**
 * Shows the source's artwork. Where a source has none, a plain record stands
 * in so nothing pretends to be the artist's cover.
 */
export const Artwork = memo(function Artwork({
  uri,
  size,
  round = false,
  radius = 8,
}: {
  uri: string | null | undefined;
  size: number;
  round?: boolean;
  radius?: number;
}) {
  const borderRadius = round ? size / 2 : radius;
  return (
    <View
      style={[styles.artwork, { width: size, height: size, borderRadius }]}
      importantForAccessibility="no-hide-descendants"
    >
      {GROOVES.map((scale) => (
        <View
          key={scale}
          style={[
            styles.groove,
            {
              width: size * scale,
              height: size * scale,
              borderRadius: size,
            },
          ]}
        />
      ))}
      <View
        style={{
          width: size * 0.22,
          height: size * 0.22,
          borderRadius: size,
          backgroundColor: colours.amber,
        }}
      />
      {uri ? (
        <Image
          source={uri}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="disk"
          recyclingKey={uri}
          transition={180}
        />
      ) : null}
    </View>
  );
});

export function SectionTitle({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.sectionTitle}>
      <View style={styles.flex}>
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {detail ? <Text variant="detail">{detail}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function Loading({ label = "Loading music" }: { label?: string }) {
  return (
    <View style={styles.loading} accessibilityLabel={label}>
      <ActivityIndicator color={colours.amber} />
      <Text variant="detail">{label}</Text>
    </View>
  );
}

export function Message({
  icon,
  title,
  body,
  action,
  onAction,
}: {
  icon: IconName;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.message}>
      <Icon name={icon} size={34} colour={colours.amber} />
      <Text variant="heading" style={styles.centred}>
        {title}
      </Text>
      <Text style={[styles.centred, { color: colours.muted }]}>{body}</Text>
      {action && onAction ? (
        <Button
          label={action}
          onPress={onAction}
          style={styles.messageButton}
        />
      ) : null}
    </View>
  );
}

export function ProgressBar({
  value,
  style,
}: {
  /** 0 to 1, or null when the size is unknown. */
  value: number | null;
  style?: StyleProp<ViewStyle>;
}) {
  const width = `${Math.round(Math.min(1, Math.max(0, value ?? 0)) * 100)}%`;
  return (
    <View accessibilityRole="progressbar" style={[styles.progress, style]}>
      <View
        style={{
          width: width as `${number}%`,
          height: "100%",
          backgroundColor: colours.amber,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.4 },
  button: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    overflow: "hidden",
  },
  primary: { backgroundColor: colours.amber },
  quiet: { backgroundColor: colours.raised },
  chip: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    justifyContent: "center",
    backgroundColor: colours.raised,
  },
  chipSelected: { backgroundColor: colours.amber },
  artwork: {
    backgroundColor: "#1B1815",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  groove: {
    position: "absolute",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: "#3A342D",
  },
  sectionTitle: {
    paddingHorizontal: GUTTER,
    marginTop: 32,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  loading: {
    paddingVertical: 40,
    alignItems: "center",
    gap: 12,
  },
  message: {
    paddingHorizontal: 36,
    paddingVertical: 48,
    alignItems: "center",
    gap: 10,
  },
  messageButton: { marginTop: 12 },
  centred: { textAlign: "center" },
  progress: {
    height: 3,
    borderRadius: 2,
    backgroundColor: colours.line,
    overflow: "hidden",
  },
});
