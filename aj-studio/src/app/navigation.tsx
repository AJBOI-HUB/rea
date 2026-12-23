import React from 'react';
import {NavigationContainer, DefaultTheme} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {AppTabBar} from './AppTabBar';
import {navigationRef} from './navigationRef';
import {HomeScreen} from '../screens/HomeScreen';
import {DiscoverScreen} from '../screens/DiscoverScreen';
import {SearchScreen} from '../screens/SearchScreen';
import {DownloadsScreen} from '../screens/DownloadsScreen';
import {LibraryScreen} from '../screens/LibraryScreen';
import {PlaylistScreen} from '../screens/PlaylistScreen';
import {PlayerScreen} from '../screens/PlayerScreen';
import {SettingsScreen} from '../screens/SettingsScreen';
import {StorageScreen} from '../screens/StorageScreen';
import {colors, font} from '../theme';

export type MainTabParamList = {
  Home: undefined;
  Discover: {genre?: string} | undefined;
  Search: {query?: string} | undefined;
  Downloads: undefined;
  Library: undefined;
};

export type RootStackParamList = {
  Main: undefined;
  Player: undefined;
  Playlist: {playlistId: string};
  Settings: undefined;
  Storage: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const navigationTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.gold,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.gold,
  },
  fonts: DefaultTheme.fonts,
};

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={props => <AppTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: {backgroundColor: colors.bg},
        tabBarShowLabel: false,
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

export function RootNavigator() {
  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: {backgroundColor: colors.bg},
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="Main" component={MainTabs} />
        <Stack.Screen
          name="Player"
          component={PlayerScreen}
          options={{presentation: 'fullScreenModal', animation: 'slide_from_bottom'}}
        />
        <Stack.Screen name="Playlist" component={PlaylistScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Storage" component={StorageScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export const appFont = font;
