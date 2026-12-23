import { BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque/700Bold";
import { Figtree_400Regular } from "@expo-google-fonts/figtree/400Regular";
import { Figtree_500Medium } from "@expo-google-fonts/figtree/500Medium";
import { Figtree_600SemiBold } from "@expo-google-fonts/figtree/600SemiBold";
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from "@react-navigation/bottom-tabs";
import { DarkTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  ArtistScreen,
  CollectionScreen,
  GenreScreen,
  ReleaseScreen,
} from "../screens/CatalogScreens";
import { DiscoverScreen } from "../screens/DiscoverScreen";
import { DownloadsScreen } from "../screens/DownloadsScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { LibraryScreen } from "../screens/LibraryScreen";
import {
  GroupScreen,
  HistoryScreen,
  PlaylistScreen,
  SongsScreen,
} from "../screens/LibraryScreens";
import { PlayerScreen } from "../screens/PlayerScreen";
import { SearchScreen } from "../screens/SearchScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { StorageScreen } from "../screens/StorageScreen";
import { TrackScreen } from "../screens/TrackScreen";
import { Icon, Message, Text, type IconName } from "../ui/base";
import { MiniPlayer } from "../ui/MiniPlayer";
import type { RootParams, TabParams } from "../ui/navigation";
import { Overlays } from "../ui/Overlays";
import { colours, fonts } from "../ui/theme";
import { startServices } from "./services";
import { useDownloads } from "./stores";

void SplashScreen.preventAutoHideAsync();

const Tab = createBottomTabNavigator<TabParams>();
const Stack = createNativeStackNavigator<RootParams>();

const TAB_ICONS: Record<keyof TabParams, [IconName, IconName]> = {
  Home: ["home-outline", "home"],
  Discover: ["compass-outline", "compass"],
  Search: ["search-outline", "search"],
  Downloads: ["arrow-down-circle-outline", "arrow-down-circle"],
  Library: ["library-outline", "library"],
};

function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const active = useDownloads(
    ({ records }) =>
      Object.values(records).filter(
        ({ status }) => status === "running" || status === "queued",
      ).length,
  );
  return (
    <View>
      <MiniPlayer />
      <View style={[styles.tabs, { paddingBottom: insets.bottom }]}>
        {state.routes.map((route, index) => {
          const name = route.name as keyof TabParams;
          const selected = state.index === index;
          const badge = name === "Downloads" && active > 0;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={
                badge ? `${name}, ${active} in progress` : name
              }
              testID={`tab-${name}`}
              android_ripple={{
                color: colours.line,
                borderless: true,
                radius: 36,
              }}
              onPress={() => navigation.navigate(name)}
              style={styles.tab}
            >
              <Icon
                name={TAB_ICONS[name][selected ? 1 : 0]}
                size={23}
                colour={selected ? colours.amber : colours.muted}
              />
              {badge && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{active}</Text>
                </View>
              )}
              <Text
                maxFontSizeMultiplier={1.2}
                numberOfLines={1}
                style={[styles.tabLabel, selected && styles.tabSelected]}
              >
                {name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Tabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: "fade",
        sceneStyle: { backgroundColor: colours.background },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Discover" component={DiscoverScreen} />
      <Tab.Screen name="Search" component={SearchScreen} />
      <Tab.Screen name="Downloads" component={DownloadsScreen} />
      <Tab.Screen name="Library" component={LibraryScreen} />
    </Tab.Navigator>
  );
}

const THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colours.amber,
    background: colours.background,
    card: colours.surface,
    text: colours.text,
    border: colours.line,
  },
};

export function App() {
  const [fontsReady, fontError] = useFonts({
    BricolageGrotesque_700Bold,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
  });
  const [services, setServices] = useState<"starting" | "ready" | "failed">(
    "starting",
  );
  useEffect(() => {
    startServices().then(
      () => setServices("ready"),
      () => setServices("failed"),
    );
  }, []);

  const ready = (fontsReady || fontError !== null) && services !== "starting";
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {services === "failed" ? (
        <View style={styles.failure}>
          <Message
            icon="alert-circle-outline"
            title="AJ Studio couldn't start"
            body="Your saved music couldn't be read. Close the app fully and open it again. If it keeps happening, check that this phone has free storage."
          />
        </View>
      ) : (
        <NavigationContainer theme={THEME}>
          <Stack.Navigator
            screenOptions={{
              headerShown: false,
              animation: "slide_from_right",
              contentStyle: { backgroundColor: colours.background },
            }}
          >
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen
              name="Player"
              component={PlayerScreen}
              options={{ animation: "slide_from_bottom" }}
            />
            <Stack.Screen name="Track" component={TrackScreen} />
            <Stack.Screen name="Release" component={ReleaseScreen} />
            <Stack.Screen name="Genre" component={GenreScreen} />
            <Stack.Screen name="Collection" component={CollectionScreen} />
            <Stack.Screen name="Artist" component={ArtistScreen} />
            <Stack.Screen name="Playlist" component={PlaylistScreen} />
            <Stack.Screen name="Songs" component={SongsScreen} />
            <Stack.Screen name="Group" component={GroupScreen} />
            <Stack.Screen name="History" component={HistoryScreen} />
            <Stack.Screen name="Storage" component={StorageScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
          </Stack.Navigator>
          <Overlays />
        </NavigationContainer>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    backgroundColor: colours.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colours.line,
  },
  tab: {
    flex: 1,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  tabLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 15,
    color: colours.muted,
  },
  tabSelected: { color: colours.amber },
  badge: {
    position: "absolute",
    top: 5,
    left: "56%",
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colours.amber,
  },
  badgeText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 14,
    color: colours.onAmber,
  },
  failure: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: colours.background,
  },
});
