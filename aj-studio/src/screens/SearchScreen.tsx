import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useServices} from '../app/AppProviders';
import {Screen, ScreenHeader} from '../components/ui/Screen';
import {Icon} from '../components/ui/Icon';
import {Chip, EmptyState, SourceBadge} from '../components/ui/primitives';
import {TrackList} from '../components/TrackList';
import {GENRES, type GenreId, type MusicTrack, type ProviderResult, type SourceFilter} from '../types/music';
import type {SearchHistoryEntry} from '../types/library';
import {unifiedSearch, providerSummary} from '../services/search/unifiedSearch';
import {fetchSuggestions} from '../services/youtube/suggestions';
import {useDebouncedValue} from '../hooks/useDebouncedValue';
import {colors, font, genreMeta, radius, spacing} from '../theme';

const SOURCE_FILTERS: {id: SourceFilter; label: string; icon: 'compass' | 'youtube' | 'download'}[] = [
  {id: 'all', label: 'All sources', icon: 'compass'},
  {id: 'youtube', label: 'YouTube', icon: 'youtube'},
  {id: 'downloadable', label: 'Downloadable', icon: 'download'},
];

export function SearchScreen() {
  const {searchHistory} = useServices();
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [genre, setGenre] = useState<GenreId | 'all'>('all');
  const [source, setSource] = useState<SourceFilter>('all');
  const [history, setHistory] = useState<SearchHistoryEntry[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [bySource, setBySource] = useState<ProviderResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const requestId = useRef(0);

  const debounced = useDebouncedValue(text, 320);

  const refreshHistory = useCallback(async () => {
    setHistory(await searchHistory.list(10));
  }, [searchHistory]);

  useFocusEffect(
    useCallback(() => {
      void refreshHistory();
    }, [refreshHistory]),
  );

  useEffect(() => {
    let cancelled = false;
    if (debounced.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    void fetchSuggestions(debounced).then(result => {
      if (!cancelled) setSuggestions(result);
    });
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  const runSearch = useCallback(
    async (query: string, nextGenre: GenreId | 'all', nextSource: SourceFilter) => {
      const cleaned = query.trim();
      if (!cleaned) return;
      const id = ++requestId.current;
      setSubmitted(cleaned);
      setHasSearched(true);
      setShowSuggestions(false);
      setLoading(true);
      setError(null);
      Keyboard.dismiss();
      try {
        await searchHistory.add(cleaned);
        void refreshHistory();
        const result = await unifiedSearch({text: cleaned, genre: nextGenre, source: nextSource, limit: 40});
        if (id !== requestId.current) return;
        setTracks(result.tracks);
        setBySource(result.bySource);
        if (result.tracks.length === 0) {
          setError(result.errors[0]?.message ?? 'No results found. Try different keywords.');
        }
      } catch (cause) {
        if (id !== requestId.current) return;
        setError(cause instanceof Error ? cause.message : 'Search failed');
        setTracks([]);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [refreshHistory, searchHistory],
  );

  const onSubmit = () => {
    if (text.trim()) void runSearch(text, genre, source);
  };

  const applySuggestion = (value: string) => {
    setText(value);
    void runSearch(value, genre, source);
  };

  const onGenreChange = (next: GenreId | 'all') => {
    setGenre(next);
    if (submitted) void runSearch(submitted, next, source);
  };

  const onSourceChange = (next: SourceFilter) => {
    setSource(next);
    if (submitted) void runSearch(submitted, genre, next);
  };

  const visibleSuggestions = useMemo(() => {
    if (text.trim().length < 2) return history.map(entry => entry.query);
    return suggestions.length > 0 ? suggestions : history.map(entry => entry.query).slice(0, 4);
  }, [history, suggestions, text]);

  return (
    <Screen scroll={false} bottomInset={150}>
      <ScreenHeader
        eyebrow="Search"
        title="Search everything"
        subtitle="Songs, artists, albums, remixes and live performances"
      />

      <View style={styles.searchWrap}>
        <View style={styles.searchBar}>
          <Icon name="search" size={18} color={colors.gold} />
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={value => {
              setText(value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            onSubmitEditing={onSubmit}
            placeholder="Songs, artists, albums, moods…"
            placeholderTextColor={colors.textDim}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            editable={!loading}
          />
          {text.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
              onPress={() => {
                setText('');
                setSuggestions([]);
                inputRef.current?.focus();
              }}
            >
              <Icon name="close" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={onSubmit} style={styles.goButton}>
            {loading ? (
              <ActivityIndicator size="small" color={colors.black} />
            ) : (
              <Icon name="search" size={16} color={colors.black} strokeWidth={2.4} />
            )}
          </Pressable>
        </View>

        {showSuggestions && visibleSuggestions.length > 0 ? (
          <View style={styles.suggestions}>
            <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight: 260}}>
              {visibleSuggestions.map(value => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  style={styles.suggestionRow}
                  onPress={() => applySuggestion(value)}
                >
                  <Icon
                    name={text.trim().length >= 2 ? 'sparkle' : 'clock'}
                    size={14}
                    color={colors.textDim}
                  />
                  <Text style={styles.suggestionText} numberOfLines={1}>
                    {value}
                  </Text>
                  <Icon name="chevron-right" size={13} color={colors.textDim} />
                </Pressable>
              ))}
            </ScrollView>
            {history.length > 0 && text.trim().length < 2 ? (
              <Pressable
                accessibilityRole="button"
                style={styles.clearHistory}
                onPress={() => {
                  void searchHistory.clear().then(refreshHistory);
                }}
              >
                <Text style={styles.clearHistoryText}>Clear history</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.filters}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {SOURCE_FILTERS.map(item => (
            <Chip
              key={item.id}
              label={item.label}
              icon={item.icon}
              selected={source === item.id}
              onPress={() => onSourceChange(item.id)}
            />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Chip label="All genres" selected={genre === 'all'} onPress={() => onGenreChange('all')} />
          {GENRES.map(item => (
            <Chip
              key={item}
              label={genreMeta[item].label}
              selected={genre === item}
              onPress={() => onGenreChange(item)}
            />
          ))}
        </ScrollView>
      </View>

      {hasSearched && !loading ? (
        <View style={styles.statusRow}>
          {bySource.map(result => (
            <View key={result.source} style={styles.statusPill}>
              <SourceBadge source={result.source} compact />
              <Text style={styles.statusText} numberOfLines={1}>
                {providerSummary(result)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.gold} />
          <Text style={styles.loadingText}>Searching YouTube and legal catalogues…</Text>
        </View>
      ) : hasSearched ? (
        tracks.length > 0 ? (
          <TrackList
            tracks={tracks}
            contentContainerStyle={styles.list}
            ListHeaderComponent={
              <View style={styles.resultHeader}>
                <Text style={styles.resultTitle}>
                  {tracks.length} results for “{submitted}”
                </Text>
                <Text style={styles.resultSub}>Tap a result to play · long-press the ••• menu for more</Text>
              </View>
            }
          />
        ) : (
          <EmptyState
            icon="search"
            title="No results"
            description={error ?? 'Try a different spelling or switch the source filter.'}
            action={
              <Chip
                label="Search all sources"
                selected
                onPress={() => {
                  onSourceChange('all');
                  onGenreChange('all');
                }}
              />
            }
          />
        )
      ) : (
        <View style={styles.start}>
          <Text style={styles.startTitle}>Start with a mood</Text>
          <View style={styles.startChips}>
            {['Afrobeats', 'Amapiano', 'Gospel', 'Lo-fi instrumental', 'Live performance', 'Remix'].map(
              suggestion => (
                <Pressable
                  key={suggestion}
                  accessibilityRole="button"
                  style={styles.startChip}
                  onPress={() => {
                    setText(suggestion);
                    void runSearch(suggestion, 'all', 'all');
                  }}
                >
                  <Icon name="sparkle" size={13} color={colors.gold} />
                  <Text style={styles.startChipText}>{suggestion}</Text>
                </Pressable>
              ),
            )}
          </View>

          {history.length > 0 ? (
            <View style={styles.history}>
              <View style={styles.historyHeader}>
                <Text style={styles.historyTitle}>Recent searches</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void searchHistory.clear().then(refreshHistory);
                  }}
                >
                  <Text style={styles.historyClear}>Clear</Text>
                </Pressable>
              </View>
              {history.map(entry => (
                <Pressable
                  key={entry.id}
                  accessibilityRole="button"
                  style={styles.historyRow}
                  onPress={() => applySuggestion(entry.query)}
                >
                  <Icon name="clock" size={14} color={colors.textDim} />
                  <Text style={styles.historyText} numberOfLines={1}>
                    {entry.query}
                  </Text>
                  <Icon name="chevron-right" size={13} color={colors.textDim} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchWrap: {paddingHorizontal: spacing.lg, zIndex: 10},
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    height: 50,
  },
  input: {flex: 1, color: colors.text, fontSize: font.sizes.body, paddingVertical: 0},
  goButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestions: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  suggestionText: {flex: 1, color: colors.text, fontSize: font.sizes.body},
  clearHistory: {padding: spacing.md, alignItems: 'center'},
  clearHistoryText: {color: colors.textDim, fontSize: font.sizes.small},
  filters: {marginTop: spacing.md, gap: spacing.sm},
  filterRow: {paddingHorizontal: spacing.lg, gap: spacing.sm},
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusText: {color: colors.textDim, fontSize: 9, maxWidth: 100},
  loading: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl},
  loadingText: {color: colors.textMuted, fontSize: font.sizes.small, textAlign: 'center'},
  list: {paddingHorizontal: spacing.xs},
  resultHeader: {paddingHorizontal: spacing.sm, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: 2},
  resultTitle: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.bold},
  resultSub: {color: colors.textDim, fontSize: 10.5},
  start: {paddingHorizontal: spacing.lg, paddingTop: spacing.lg},
  startTitle: {color: colors.text, fontSize: font.sizes.subtitle, fontWeight: font.weights.bold},
  startChips: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md},
  startChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  startChipText: {color: colors.textMuted, fontSize: font.sizes.small},
  history: {marginTop: spacing.xl},
  historyHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  historyTitle: {color: colors.text, fontSize: font.sizes.body, fontWeight: font.weights.bold},
  historyClear: {color: colors.gold, fontSize: font.sizes.small},
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  historyText: {flex: 1, color: colors.text, fontSize: font.sizes.body},
});
