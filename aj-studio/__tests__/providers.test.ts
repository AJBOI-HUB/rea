import {parseJamendo} from '../src/services/catalogs/jamendo';
import {parseOpenverse} from '../src/services/catalogs/openverse';
import {parseFreeMusicArchive} from '../src/services/catalogs/freeMusicArchive';
import {
  buildArchiveDownload,
  parseArchiveSearch,
  pickArchiveAudioFile,
} from '../src/services/catalogs/internetArchive';
import {parseCcMixter} from '../src/services/catalogs/ccMixter';

describe('Jamendo parser', () => {
  it('maps tracks with a legal download offer', () => {
    const tracks = parseJamendo({
      headers: {status: 'success'},
      results: [
        {
          id: 1,
          name: 'Golden Hour',
          duration: '210',
          artist_name: 'AJ Studio',
          album_name: 'Lagos',
          album_image: 'https://img/1.jpg',
          audio: 'https://stream/1',
          audio_download: 'https://dl/1.mp3?token=abc',
          license_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
          musicinfo: {tags: ['afrobeats'], genres: ['afrobeats']},
        },
      ],
    });
    expect(tracks).toHaveLength(1);
    expect(tracks[0].id).toBe('jamendo:1');
    expect(tracks[0].kind).toBe('downloadable');
    expect(tracks[0].download?.format).toBe('mp3');
    expect(tracks[0].download?.licenseName).toBe('CC BY-SA 4.0');
    expect(tracks[0].download?.attribution).toContain('Jamendo');
    expect(tracks[0].download?.attribution).toContain('Golden Hour');
  });

  it('marks tracks without a download URL as streaming only', () => {
    const [track] = parseJamendo({
      results: [{id: 2, name: 'Stream only', artist_name: 'Artist', audio: 'https://stream/2'}],
    });
    expect(track.kind).toBe('streaming');
    expect(track.download).toBeUndefined();
    expect(track.note).toContain('Streaming only');
  });
});

describe('Openverse parser', () => {
  it('maps openly licensed audio', () => {
    const [track] = parseOpenverse({
      results: [
        {
          id: 'open-1',
          title: 'Sunrise',
          creator: 'Open Artist',
          url: 'https://audio/1.mp3',
          thumbnail: 'https://thumb/1.jpg',
          license: 'by-sa',
          license_version: '4.0',
          license_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
          attribution: 'Open Artist — Sunrise, CC BY-SA 4.0',
          duration: 200,
          filesize: 123456,
          filetype: 'mp3',
          tags: [{name: 'electronic'}],
        },
      ],
    });
    expect(track.source).toBe('openverse');
    expect(track.download?.sizeBytes).toBe(123456);
    expect(track.download?.licenseName).toBe('CC BY-SA 4.0');
    expect(track.download?.format).toBe('mp3');
    expect(track.tags).toContain('electronic');
  });
});

describe('Free Music Archive parser', () => {
  it('supports the FMA track_ field aliases', () => {
    const [track] = parseFreeMusicArchive({
      results: [
        {
          track_id: 'fma-1',
          track_title: 'Archive Groove',
          track_artist_name: 'FMA Artist',
          track_album_title: 'Archive',
          track_genre: 'Hip-hop',
          track_file: 'https://fma/1.mp3',
          track_license: 'https://creativecommons.org/licenses/by/3.0/',
        },
      ],
    });
    expect(track.source).toBe('fma');
    expect(track.download?.licenseName).toBe('CC BY 3.0');
    expect(track.kind).toBe('downloadable');
  });

  it('does not offer a download when no file URL is supplied', () => {
    const [track] = parseFreeMusicArchive({results: [{track_id: '2', track_title: 'No file'}]});
    expect(track.download).toBeUndefined();
    expect(track.kind).toBe('streaming');
  });
});

describe('Internet Archive parser', () => {
  it('parses advancedsearch documents', () => {
    const docs = parseArchiveSearch({response: {docs: [{identifier: 'id1', title: 'T'}]}});
    expect(docs[0].identifier).toBe('id1');
  });

  it('prefers an MP3 derivative over the FLAC original', () => {
    const file = pickArchiveAudioFile([
      {name: 'song.flac', format: 'Flac', size: '1000000'},
      {name: 'song.mp3', format: 'VBR MP3', size: '500000'},
    ]);
    expect(file?.name).toBe('song.mp3');
  });

  it('builds a download offer only when a licence is present', () => {
    const offer = buildArchiveDownload('id1', {name: 'song.mp3', size: '500000'}, 'https://creativecommons.org/licenses/by/4.0/');
    expect(offer?.url).toBe('https://archive.org/download/id1/song.mp3');
    expect(offer?.sizeBytes).toBe(500000);
    expect(offer?.licenseName).toBe('CC BY 4.0');
    expect(buildArchiveDownload('id1', {name: 'song.mp3'}, undefined)).toBeUndefined();
  });
});

describe('ccMixter parser', () => {
  it('maps upload files and licences', () => {
    const [track] = parseCcMixter({
      children: [
        {
          upload_id: 'cc-1',
          upload_name: 'Remix',
          upload_artist: 'Remixer',
          upload_extra: 'https://creativecommons.org/licenses/by/3.0/',
          files: [{file_name: 'remix.mp3', file_url: 'https://ccmixter/remix.mp3', file_size: '2048'}],
        },
      ],
    });
    expect(track.source).toBe('ccmixter');
    expect(track.download?.url).toBe('https://ccmixter/remix.mp3');
    expect(track.download?.licenseName).toBe('CC BY 3.0');
    expect(track.download?.sizeBytes).toBe(2048);
  });

  it('handles an array payload and missing licences', () => {
    const [track] = parseCcMixter([
      {upload_id: 'cc-2', upload_name: 'No licence', files: [{file_url: 'https://ccmixter/x.mp3'}]},
    ]);
    expect(track.download).toBeUndefined();
    expect(track.kind).toBe('streaming');
  });
});
