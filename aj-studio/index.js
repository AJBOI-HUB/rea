/**
 * @format
 */

import React from 'react';
import {AppRegistry, ScrollView, StyleSheet, Text, View} from 'react-native';
import {name as appName} from './app.json';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0B0D',
    padding: 24,
    justifyContent: 'center',
  },
  title: {
    color: '#E8B44A',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
  },
  message: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 16,
  },
  stackBox: {
    backgroundColor: '#16161A',
    borderRadius: 10,
    padding: 12,
    maxHeight: 340,
  },
  stack: {
    color: '#9A9AA5',
    fontSize: 11,
    lineHeight: 16,
    fontFamily: 'monospace',
  },
});

/**
 * Shown when the app cannot even finish loading its own module graph. Without
 * this the app simply closes on launch and there is nothing to diagnose.
 */
function CrashScreen({error}: {error: unknown}) {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error && error.stack ? error.stack : '';
  return (
    <View style={styles.container}>
      <Text style={styles.title}>AJ STUDIO could not start</Text>
      <Text style={styles.message}>{message}</Text>
      <ScrollView style={styles.stackBox}>
        <Text style={styles.stack}>{stack || 'No stack trace available.'}</Text>
      </ScrollView>
    </View>
  );
}

let Root: React.ComponentType<{error?: unknown}>;

try {
  require('react-native-gesture-handler');

  // Must be registered before the app component so background/lock-screen
  // controls work.
  const TrackPlayer = require('react-native-track-player');
  const {playbackService} = require('./src/services/player/playbackService');
  (TrackPlayer.default ?? TrackPlayer).registerPlaybackService(playbackService);

  Root = require('./App').default;
} catch (error) {
  Root = (props: {error?: unknown}) => <CrashScreen error={error ?? props.error} />;
}

AppRegistry.registerComponent(appName, () => Root);
