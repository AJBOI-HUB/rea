import { useNavigation } from "@react-navigation/native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useConnection } from "../app/stores";
import { IconButton, Icon, Text } from "./base";
import { MiniPlayer } from "./MiniPlayer";
import { colours, GUTTER } from "./theme";

/** Frame for the five main sections. */
export function TabScreen({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.tabHeader}>
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          {subtitle && <Text variant="detail">{subtitle}</Text>}
        </View>
        {action}
      </View>
      <OfflineNote />
      {children}
    </View>
  );
}

/** Frame for pages opened on top of a section. */
export function DetailScreen({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.detailHeader}>
        <IconButton
          icon="arrow-back"
          label="Back"
          testID="back"
          onPress={() => navigation.goBack()}
        />
        <Text variant="item" numberOfLines={1} style={styles.flex}>
          {title}
        </Text>
        {action}
      </View>
      <View style={styles.flex}>{children}</View>
      <MiniPlayer />
      <View style={{ height: insets.bottom }} />
    </View>
  );
}

function OfflineNote() {
  const offline = useConnection((state) => state.connection === "none");
  if (!offline) return null;
  return (
    <View style={styles.offline} accessibilityLiveRegion="polite">
      <Icon name="cloud-offline-outline" size={18} colour={colours.amber} />
      <Text variant="detail" style={styles.flex}>
        You're offline. Your downloads still play.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.background },
  flex: { flex: 1 },
  tabHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: GUTTER,
    paddingRight: 8,
    paddingTop: 14,
    paddingBottom: 10,
    minHeight: 62,
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    minHeight: 52,
  },
  offline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: GUTTER,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colours.surface,
  },
});
