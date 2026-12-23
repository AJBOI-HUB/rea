/**
 * AJ STUDIO design system.
 * Deep-black canvas, charcoal surfaces and an amber/gold signature accent.
 */

export const colors = {
  bg: '#070708',
  bgAlt: '#0A0A0C',
  surface: '#101013',
  surfaceRaised: '#16161B',
  surfaceHigh: '#1D1D24',
  border: '#26262E',
  borderStrong: '#35353F',
  text: '#F7F3E9',
  textMuted: '#A6A096',
  textDim: '#6E6961',
  gold: '#E9B44C',
  goldBright: '#F6CB72',
  goldDeep: '#B98A2E',
  goldSoft: 'rgba(233, 180, 76, 0.13)',
  goldLine: 'rgba(233, 180, 76, 0.32)',
  success: '#4ADE80',
  successSoft: 'rgba(74, 222, 128, 0.14)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  warning: '#FBBF24',
  info: '#7DD3FC',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.62)',
  scrim: 'rgba(7, 7, 8, 0.72)',
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  huge: 40,
} as const;

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;

export const font = {
  // System sans keeps the APK lean and crisp on Android (Roboto / device default).
  family: undefined as string | undefined,
  display: 'serif' as string | undefined,
  sizes: {
    micro: 10,
    tiny: 11,
    small: 12,
    body: 14,
    subtitle: 16,
    title: 20,
    heading: 26,
    hero: 34,
    mega: 44,
  },
  weights: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    heavy: '800' as const,
  },
};

export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 8},
    elevation: 6,
  },
  gold: {
    shadowColor: colors.gold,
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: {width: 0, height: 6},
    elevation: 8,
  },
  soft: {
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 4},
    elevation: 3,
  },
};

export const layout = {
  screenPadding: 18,
  tabBarHeight: 66,
  miniPlayerHeight: 66,
  hitSlop: {top: 10, bottom: 10, left: 10, right: 10},
};

/** Source presentation metadata — every result is labelled by its origin. */
export const sourceMeta = {
  youtube: {
    label: 'YouTube',
    short: 'YT',
    color: '#FF4E45',
    kind: 'streaming' as const,
    caption: 'Official embedded player',
  },
  jamendo: {
    label: 'Jamendo',
    short: 'JM',
    color: '#FF8A3D',
    kind: 'downloadable' as const,
    caption: 'Independent music, CC licensed',
  },
  fma: {
    label: 'Free Music Archive',
    short: 'FMA',
    color: '#2DD4BF',
    kind: 'downloadable' as const,
    caption: 'Free Music Archive',
  },
  internetarchive: {
    label: 'Internet Archive',
    short: 'IA',
    color: '#7DD3FC',
    kind: 'downloadable' as const,
    caption: 'Public domain & CC recordings',
  },
  ccmixter: {
    label: 'ccMixter',
    short: 'CC',
    color: '#C084FC',
    kind: 'downloadable' as const,
    caption: 'Remix community',
  },
  openverse: {
    label: 'Openverse',
    short: 'OV',
    color: '#F472B6',
    kind: 'downloadable' as const,
    caption: 'Openly licensed audio',
  },
} as const;

export const genreMeta = {
  afrobeats: {label: 'Afrobeats', emoji: '🌍'},
  amapiano: {label: 'Amapiano', emoji: '🎹'},
  gospel: {label: 'Gospel', emoji: '✨'},
  hiphop: {label: 'Hip-hop', emoji: '🎤'},
  rnb: {label: 'R&B', emoji: '🌙'},
  pop: {label: 'Pop', emoji: '💫'},
  instrumental: {label: 'Instrumental', emoji: '🎻'},
  electronic: {label: 'Electronic', emoji: '🎛️'},
} as const;
