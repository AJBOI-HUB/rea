import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';

interface Props {
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Renders the failure on screen instead of letting the app close silently.
 * Release builds have no red box, so without this a render error is invisible.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = {error: null};

  static getDerivedStateFromError(error: Error): State {
    return {error};
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.warn('[AJ STUDIO] render error', error.message, info.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.error) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>AJ STUDIO ran into a problem</Text>
          <Text style={styles.message}>{this.state.error.message}</Text>
          <ScrollView style={styles.stackBox}>
            <Text style={styles.stack}>
              {this.state.error.stack ?? 'No stack trace available.'}
            </Text>
          </ScrollView>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0B0D',
    padding: 24,
    justifyContent: 'center',
  },
  title: {color: '#E8B44A', fontSize: 20, fontWeight: '700', marginBottom: 12},
  message: {color: '#FFFFFF', fontSize: 15, lineHeight: 21, marginBottom: 16},
  stackBox: {backgroundColor: '#16161A', borderRadius: 10, padding: 12, maxHeight: 340},
  stack: {color: '#9A9AA5', fontSize: 11, lineHeight: 16, fontFamily: 'monospace'},
});
