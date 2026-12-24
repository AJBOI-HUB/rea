import React, {useState} from 'react';
import {ActivityIndicator, Image, StyleSheet, Text, View, type StyleProp, type ViewStyle} from 'react-native';
import {colors, font, radius} from '../../theme';
import {initials} from '../../utils/format';
import {Icon} from './Icon';

interface ArtworkProps {
  uri?: string;
  size?: number;
  borderRadius?: number;
  title?: string;
  artist?: string;
  style?: StyleProp<ViewStyle>;
  showLoader?: boolean;
}

export function Artwork({
  uri,
  size = 52,
  borderRadius = radius.sm,
  title,
  artist,
  style,
  showLoader = true,
}: ArtworkProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const showImage = Boolean(uri) && !failed;

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: colors.surfaceRaised,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {showImage ? (
        <>
          <Image
            source={{uri: uri as string}}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            onLoadEnd={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
          {showLoader && !loaded ? (
            <View style={[StyleSheet.absoluteFill, styles.loader]}>
              <ActivityIndicator size="small" color={colors.gold} />
            </View>
          ) : null}
        </>
      ) : (
        <View style={styles.fallback}>
          <Text style={styles.initials}>{initials(`${artist ?? ''} ${title ?? ''}`)}</Text>
          <Icon name="music" size={Math.max(12, size * 0.26)} color={colors.gold} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loader: {alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh},
  fallback: {alignItems: 'center', justifyContent: 'center', gap: 2, padding: 4},
  initials: {
    color: colors.text,
    fontSize: font.sizes.small,
    fontWeight: font.weights.bold,
    letterSpacing: 0.5,
  },
});
