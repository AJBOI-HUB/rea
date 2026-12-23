import React from 'react';
import Svg, {Circle, Line, Path, Polyline, Rect} from 'react-native-svg';
import type {StyleProp, ViewStyle} from 'react-native';
import {colors} from '../../theme';

export type IconName =
  | 'home'
  | 'compass'
  | 'search'
  | 'download'
  | 'library'
  | 'play'
  | 'pause'
  | 'next'
  | 'previous'
  | 'shuffle'
  | 'repeat'
  | 'repeat-one'
  | 'heart'
  | 'heart-filled'
  | 'plus'
  | 'more'
  | 'chevron-right'
  | 'chevron-down'
  | 'close'
  | 'check'
  | 'refresh'
  | 'trash'
  | 'settings'
  | 'youtube'
  | 'external'
  | 'wifi'
  | 'clock'
  | 'list'
  | 'edit'
  | 'folder'
  | 'alert'
  | 'info'
  | 'music'
  | 'stop'
  | 'cast'
  | 'queue'
  | 'storage'
  | 'arrow-left'
  | 'sparkle';

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}

const PATHS: Record<IconName, React.ReactNode> = {
  home: (
    <>
      <Path d="M3 10.5 12 3l9 7.5V21H3z" />
      <Path d="M9 21v-6h6v6" />
    </>
  ),
  compass: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  search: (
    <>
      <Circle cx="11" cy="11" r="7" />
      <Line x1="16.5" y1="16.5" x2="21" y2="21" />
    </>
  ),
  download: (
    <>
      <Path d="M12 3v12" />
      <Path d="m7 10 5 5 5-5" />
      <Path d="M4 21h16" />
    </>
  ),
  library: (
    <>
      <Path d="M4 4v16" />
      <Path d="M9 4v16" />
      <Path d="m14 5 5 15" />
    </>
  ),
  play: <Path d="M8 5v14l11-7z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <Rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
      <Rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  next: (
    <>
      <Path d="M6 5v14l9-7z" />
      <Line x1="18" y1="5" x2="18" y2="19" />
    </>
  ),
  previous: (
    <>
      <Path d="M18 5v14l-9-7z" />
      <Line x1="6" y1="5" x2="6" y2="19" />
    </>
  ),
  shuffle: (
    <>
      <Path d="M3 6h3.5c1.5 0 2.5.7 3.4 2l4.2 8c.9 1.3 1.9 2 3.4 2H21" />
      <Path d="m18 15 3 3-3 3" />
      <Path d="M3 18h3.5c1.5 0 2.5-.7 3.4-2" />
      <Path d="M14 8c.9-1.3 1.9-2 3.5-2H21" />
      <Path d="m18 3 3 3-3 3" />
    </>
  ),
  repeat: (
    <>
      <Path d="M17 2.5 21 6l-4 3.5" />
      <Path d="M3 11V9a3 3 0 0 1 3-3h15" />
      <Path d="M7 21.5 3 18l4-3.5" />
      <Path d="M21 13v2a3 3 0 0 1-3 3H3" />
    </>
  ),
  'repeat-one': (
    <>
      <Path d="M17 2.5 21 6l-4 3.5" />
      <Path d="M3 11V9a3 3 0 0 1 3-3h15" />
      <Path d="M7 21.5 3 18l4-3.5" />
      <Path d="M21 13v2a3 3 0 0 1-3 3H3" />
      <Path d="M11 10.5h1v3" />
    </>
  ),
  heart: <Path d="M12 20s-7-4.4-7-9.2A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7 3.8C19 15.6 12 20 12 20z" />,
  'heart-filled': (
    <Path
      d="M12 20s-7-4.4-7-9.2A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7 3.8C19 15.6 12 20 12 20z"
      fill="currentColor"
      stroke="none"
    />
  ),
  plus: (
    <>
      <Line x1="12" y1="5" x2="12" y2="19" />
      <Line x1="5" y1="12" x2="19" y2="12" />
    </>
  ),
  more: (
    <>
      <Circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <Circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <Circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  'chevron-right': <Polyline points="9 5 16 12 9 19" />,
  'chevron-down': <Polyline points="5 9 12 16 19 9" />,
  close: (
    <>
      <Line x1="6" y1="6" x2="18" y2="18" />
      <Line x1="18" y1="6" x2="6" y2="18" />
    </>
  ),
  check: <Polyline points="4 12 9 17 20 6" />,
  refresh: (
    <>
      <Path d="M20 11a8 8 0 1 0-2.3 6.3" />
      <Polyline points="20 4 20 11 13 11" />
    </>
  ),
  trash: (
    <>
      <Path d="M4 7h16" />
      <Path d="M9 7V4h6v3" />
      <Path d="M6 7l1 13h10l1-13" />
      <Line x1="10" y1="11" x2="10" y2="17" />
      <Line x1="14" y1="11" x2="14" y2="17" />
    </>
  ),
  settings: (
    <>
      <Circle cx="12" cy="12" r="3.2" />
      <Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
    </>
  ),
  youtube: (
    <>
      <Rect x="2.5" y="5.5" width="19" height="13" rx="4" />
      <Path d="m10 9.5 5 2.5-5 2.5z" />
    </>
  ),
  external: (
    <>
      <Path d="M14 4h6v6" />
      <Path d="M20 4 11 13" />
      <Path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </>
  ),
  wifi: (
    <>
      <Path d="M2.5 8.5a15 15 0 0 1 19 0" />
      <Path d="M5.5 12a10.5 10.5 0 0 1 13 0" />
      <Path d="M8.7 15.4a5.6 5.6 0 0 1 6.6 0" />
      <Circle cx="12" cy="19" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  clock: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Polyline points="12 7 12 12 16 14" />
    </>
  ),
  list: (
    <>
      <Line x1="8" y1="6" x2="21" y2="6" />
      <Line x1="8" y1="12" x2="21" y2="12" />
      <Line x1="8" y1="18" x2="21" y2="18" />
      <Circle cx="4" cy="6" r="1" fill="currentColor" stroke="none" />
      <Circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" />
      <Circle cx="4" cy="18" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  edit: (
    <>
      <Path d="M4 20h4L20 8l-4-4L4 16z" />
      <Path d="m14 6 4 4" />
    </>
  ),
  folder: (
    <>
      <Path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </>
  ),
  alert: (
    <>
      <Path d="M12 3 2.5 20h19z" />
      <Line x1="12" y1="9" x2="12" y2="14" />
      <Circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none" />
    </>
  ),
  info: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Line x1="12" y1="11" x2="12" y2="16" />
      <Circle cx="12" cy="8" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  music: (
    <>
      <Path d="M9 18V5l10-2v13" />
      <Circle cx="6.5" cy="18" r="2.5" />
      <Circle cx="16.5" cy="16" r="2.5" />
    </>
  ),
  stop: <Rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none" />,
  cast: (
    <>
      <Path d="M3 18a3 3 0 0 1 3 3" />
      <Path d="M3 14a7 7 0 0 1 7 7" />
      <Path d="M3 10a11 11 0 0 1 11 11" />
      <Path d="M21 5H5a2 2 0 0 0-2 2v1" />
      <Path d="M21 5v14h-5" />
    </>
  ),
  queue: (
    <>
      <Line x1="4" y1="6" x2="15" y2="6" />
      <Line x1="4" y1="12" x2="15" y2="12" />
      <Line x1="4" y1="18" x2="11" y2="18" />
      <Path d="M18 9v8" />
      <Path d="M14 13h8" />
    </>
  ),
  storage: (
    <>
      <Rect x="3" y="5" width="18" height="6" rx="2" />
      <Rect x="3" y="13" width="18" height="6" rx="2" />
      <Circle cx="7" cy="8" r="0.9" fill="currentColor" stroke="none" />
      <Circle cx="7" cy="16" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  'arrow-left': (
    <>
      <Line x1="20" y1="12" x2="4" y2="12" />
      <Polyline points="10 6 4 12 10 18" />
    </>
  ),
  sparkle: (
    <>
      <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <Path d="M18 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
    </>
  ),
};

export function Icon({
  name,
  size = 22,
  color = colors.text,
  strokeWidth = 1.8,
  style,
}: IconProps) {
  return (
    <Svg
      style={style}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </Svg>
  );
}
