import TrackPlayer, {Event} from 'react-native-track-player';

/**
 * Background playback service registered from index.js.
 *
 * Track Player runs this in a foreground service with a media notification, so
 * downloaded tracks keep playing with lock-screen and Bluetooth controls. It is
 * only ever fed local file:// URLs — never YouTube streams.
 */
export async function playbackService(): Promise<void> {
  TrackPlayer.addEventListener(Event.RemotePlay, () => {
    void TrackPlayer.play();
  });
  TrackPlayer.addEventListener(Event.RemotePause, () => {
    void TrackPlayer.pause();
  });
  TrackPlayer.addEventListener(Event.RemoteNext, () => {
    void TrackPlayer.skipToNext();
  });
  TrackPlayer.addEventListener(Event.RemotePrevious, () => {
    void TrackPlayer.skipToPrevious();
  });
  TrackPlayer.addEventListener(Event.RemoteStop, () => {
    void TrackPlayer.stop();
  });
  TrackPlayer.addEventListener(Event.RemoteSeek, event => {
    const position = (event as {position?: number}).position;
    if (typeof position === 'number') void TrackPlayer.seekTo(position);
  });
  TrackPlayer.addEventListener(Event.RemoteDuck, event => {
    const duck = event as {permanent?: boolean; paused?: boolean};
    if (duck.permanent || duck.paused) {
      void TrackPlayer.pause();
    } else {
      void TrackPlayer.play();
    }
  });
  TrackPlayer.addEventListener(Event.PlaybackQueueEnded, () => {
    // Repeat modes are handled natively; stop cleanly when the queue ends.
    void TrackPlayer.stop();
  });
}
