import {
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  deriveAlbums,
  deriveArtists,
  movePlaylistTrack,
  recordRecent,
  removeTrackFromPlaylist,
  renamePlaylist,
  summariseStorage,
  toggleFavourite,
} from '../src/services/library/libraryLogic';
import type {MusicTrack} from '../src/types/music';

const track = (id: string, overrides: Partial<MusicTrack> = {}): MusicTrack => ({
  id,
  source: 'jamendo',
  sourceId: id,
  title: `Song ${id}`,
  artist: 'AJ Studio',
  album: 'Album A',
  durationSec: 180,
  sourceUrl: 'https://example.com',
  kind: 'downloadable',
  download: {
    url: `https://cdn/${id}.mp3`,
    format: 'mp3',
    sizeBytes: 1000,
    licenseName: 'CC BY',
    attribution: 'x',
    allowsDownload: true,
  },
  ...overrides,
});

describe('playlist rules', () => {
  it('creates a trimmed playlist and rejects empty names', () => {
    const playlist = createPlaylist('  Lagos Nights  ', 1000);
    expect(playlist.name).toBe('Lagos Nights');
    expect(playlist.trackIds).toEqual([]);
    expect(() => createPlaylist('   ')).toThrow();
  });

  it('adds without duplicates and removes tracks', () => {
    let playlists = [createPlaylist('Mix', 1000)];
    playlists = addTrackToPlaylist(playlists, playlists[0].id, 'a');
    playlists = addTrackToPlaylist(playlists, playlists[0].id, 'a');
    expect(playlists[0].trackIds).toEqual(['a']);
    playlists = addTrackToPlaylist(playlists, playlists[0].id, 'b', 0);
    expect(playlists[0].trackIds).toEqual(['b', 'a']);
    playlists = removeTrackFromPlaylist(playlists, playlists[0].id, 'a');
    expect(playlists[0].trackIds).toEqual(['b']);
  });

  it('moves, renames and deletes playlists', () => {
    let playlists = [createPlaylist('Mix', 1000)];
    playlists = addTrackToPlaylist(playlists, playlists[0].id, 'a');
    playlists = addTrackToPlaylist(playlists, playlists[0].id, 'b');
    playlists = movePlaylistTrack(playlists, playlists[0].id, 0, 1);
    expect(playlists[0].trackIds).toEqual(['b', 'a']);
    playlists = renamePlaylist(playlists, playlists[0].id, 'Renamed', 'desc');
    expect(playlists[0].name).toBe('Renamed');
    expect(playlists[0].description).toBe('desc');
    playlists = deletePlaylist(playlists, playlists[0].id);
    expect(playlists).toHaveLength(0);
  });
});

describe('favourites and recents', () => {
  it('toggles favourites', () => {
    const item = track('a');
    const first = toggleFavourite([], item, 10);
    expect(first.active).toBe(true);
    expect(first.favourites).toHaveLength(1);
    const second = toggleFavourite(first.favourites, item, 20);
    expect(second.active).toBe(false);
    expect(second.favourites).toHaveLength(0);
  });

  it('records recents newest-first without duplicates and caps the list', () => {
    let recent = recordRecent([], track('a'), 1);
    recent = recordRecent(recent, track('b'), 2);
    recent = recordRecent(recent, track('a'), 3);
    expect(recent.map(entry => entry.track.id)).toEqual(['a', 'b']);
    for (let i = 0; i < 70; i += 1) {
      recent = recordRecent(recent, track(`t${i}`), 100 + i);
    }
    expect(recent).toHaveLength(60);
  });
});

describe('derived collections', () => {
  it('groups artists and albums', () => {
    const tracks = [
      track('a', {artist: 'Ayo', album: 'Lagos'}),
      track('b', {artist: 'Ayo', album: 'Lagos'}),
      track('c', {artist: 'Zuri', album: 'Abuja'}),
    ];
    const artists = deriveArtists(tracks);
    expect(artists[0].name).toBe('Ayo');
    expect(artists[0].trackCount).toBe(2);
    const albums = deriveAlbums(tracks);
    expect(albums[0].name).toBe('Lagos');
    expect(albums[0].trackCount).toBe(2);
  });

  it('summarises storage by format', () => {
    const summary = summariseStorage([
      {track: track('a'), sizeBytes: 1000},
      {track: track('b', {download: {url: 'x', format: 'flac', licenseName: 'CC', attribution: 'x', allowsDownload: true}}), sizeBytes: 5000},
    ]);
    expect(summary.trackCount).toBe(2);
    expect(summary.totalBytes).toBe(6000);
    expect(summary.byFormat.find(item => item.format === 'mp3')?.bytes).toBe(1000);
  });
});
