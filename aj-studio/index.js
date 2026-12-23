/**
 * @format
 */

import 'react-native-gesture-handler';
import {AppRegistry} from 'react-native';
import TrackPlayer from 'react-native-track-player';
import App from './App';
import {name as appName} from './app.json';
import {playbackService} from './src/services/player/playbackService';

// Must be registered before the app component so background/lock-screen controls work.
TrackPlayer.registerPlaybackService(playbackService);

AppRegistry.registerComponent(appName, () => App);
