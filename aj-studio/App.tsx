import React from 'react';
import {StatusBar} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {DownloadsProvider, LibraryProvider, ServicesProvider} from './src/app/AppProviders';
import {PlayerProvider} from './src/app/PlayerContext';
import {ToastProvider} from './src/app/ToastProvider';
import {TrackActionsProvider} from './src/app/TrackActionsProvider';
import {RootNavigator} from './src/app/navigation';
import {ErrorBoundary} from './src/components/ErrorBoundary';
import {colors} from './src/theme';

function App(): React.JSX.Element {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <GestureHandlerRootView style={{flex: 1, backgroundColor: colors.bg}}>
          <StatusBar barStyle="light-content" backgroundColor={colors.bg} translucent />
          <ServicesProvider>
            <PlayerProvider>
              <LibraryProvider>
                <DownloadsProvider>
                  <ToastProvider>
                    <TrackActionsProvider>
                      <RootNavigator />
                    </TrackActionsProvider>
                  </ToastProvider>
                </DownloadsProvider>
              </LibraryProvider>
            </PlayerProvider>
          </ServicesProvider>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

export default App;
