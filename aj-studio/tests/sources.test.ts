import { parseRelease, textClause } from "../src/catalog/archive";
import { parseUploads } from "../src/catalog/ccmixter";
import { durationMs, parseLooseJson } from "../src/catalog/http";
import { parseTracks } from "../src/catalog/jamendo";
import { parseResults } from "../src/catalog/openverse";

// Shapes copied from live answers in December 2026, cut down to what is read.

const CC_BY_NC = "http://creativecommons.org/licenses/by-nc/3.0/";

describe("Internet Archive", () => {
  const files = [
    { name: "cover.jpg", source: "original", format: "JPEG" },
    {
      name: "02 - Two.flac",
      source: "original",
      format: "Flac",
      title: "Two",
      track: "2",
      length: "200.5",
      md5: "f2",
    },
    {
      name: "02 - Two.mp3",
      source: "derivative",
      original: "02 - Two.flac",
      format: "VBR MP3",
      size: "4000",
      md5: "m2",
    },
    {
      name: "02 - Two_64kb.mp3",
      source: "derivative",
      original: "02 - Two.flac",
      format: "64Kbps MP3",
      size: "1000",
      md5: "l2",
    },
    {
      name: "01_first_song.mp3",
      source: "original",
      format: "VBR MP3",
      track: "1/2",
      length: "03:20",
      md5: "m1",
    },
    { name: "hidden.mp3", format: "VBR MP3", private: "true" },
  ];
  const metadata = {
    title: "An Album",
    creator: ["One", "Two"],
    subject: "jazz; piano",
    licenseurl: CC_BY_NC,
    collection: ["netlabels"],
    date: "2012-03-21",
  };

  test("groups formats into songs and picks the full-quality MP3", () => {
    const release = parseRelease("album", { metadata, files });
    expect(release).toMatchObject({
      artist: "One, Two",
      genre: "Jazz",
      year: "2012",
      access: "download",
    });
    expect(release.tracks.map((t) => t.title)).toEqual(["first song", "Two"]);
    expect(release.tracks[1]).toMatchObject({
      id: "archive:album/02 - Two.flac",
      downloadUrl: "https://archive.org/download/album/02%20-%20Two.mp3",
      md5: "m2",
      sizeBytes: 4000,
      durationMs: 200_500,
      access: "download",
    });
  });

  test("streaming-only concerts never get a download link", () => {
    for (const restriction of [
      { "access-restricted-item": "true" },
      { collection: ["etree", "stream_only"] },
    ]) {
      const release = parseRelease("show", {
        metadata: { ...metadata, ...restriction },
        files,
      });
      expect(release.access).toBe("preview");
      expect(release.tracks.every((t) => t.downloadUrl === null)).toBe(true);
    }
  });

  test("an item without a licence is preview-only", () => {
    const { licenseurl: _, ...unlicensed } = metadata;
    const release = parseRelease("x", { metadata: unlicensed, files });
    expect(release.tracks[0]).toMatchObject({
      access: "preview",
      downloadUrl: null,
    });
  });

  test("an item without audio has no tracks", () => {
    const release = parseRelease("x", { metadata, files: files.slice(0, 1) });
    expect(release.tracks).toEqual([]);
  });

  test("search text can't break out of the query", () => {
    expect(textClause('a") OR collection:(x')).toBe(
      "(title:a OR creator:a OR subject:a) AND (title:collection OR creator:collection OR subject:collection) AND (title:x OR creator:x OR subject:x)",
    );
    expect(textClause("AND !!")).toBeNull();
  });
});

describe("ccMixter", () => {
  const upload = {
    upload_id: 71607,
    upload_name: "Snow &amp; Date",
    upload_extra: { usertags: "instrumental,jazz", nsfw: false },
    upload_tags: ",remix,audio,mp3,jazz,",
    user_name: "texasradiofish",
    user_real_name: "Texas Radio Fish",
    file_page_url: "https://ccmixter.org/files/texasradiofish/71607",
    license_url: CC_BY_NC,
    upload_date_format: "Wed, Dec 23, 2026 @ 1:32 AM",
    files: [
      {
        file_format_info: { "media-type": "archive", "default-ext": "zip" },
        download_url: "https://ccmixter.org/content/a.zip",
      },
      {
        file_format_info: {
          "media-type": "audio",
          "default-ext": "mp3",
          ps: "3:49",
        },
        download_url: "http://ccmixter.org/content/a.mp3",
        file_rawsize: 9172158,
      },
    ],
  };

  test("reads the mix and skips archives", () => {
    expect(parseUploads([upload])[0]).toMatchObject({
      id: "ccmixter:71607",
      title: "Snow & Date",
      artist: "Texas Radio Fish",
      genre: "Jazz",
      year: "2026",
      durationMs: 229_000,
      downloadUrl: "https://ccmixter.org/content/a.mp3",
      sizeBytes: 9172158,
      access: "download",
    });
  });

  test("retired licences are preview-only", () => {
    const [found] = parseUploads([
      {
        ...upload,
        license_url: "http://creativecommons.org/licenses/sampling+/1.0/",
      },
    ]);
    expect(found).toMatchObject({ access: "preview", downloadUrl: null });
  });

  test("skips adult uploads, broken rows and wrong shapes", () => {
    expect(
      parseUploads([{ ...upload, upload_extra: { nsfw: true } }, {}, null]),
    ).toEqual([]);
    expect(parseUploads("nope")).toEqual([]);
  });
});

describe("Jamendo", () => {
  const result = {
    id: "168",
    name: "J'm'e FPM",
    duration: 183,
    artist_id: "7",
    artist_name: "TriFace",
    album_name: "Premiers Jets",
    album_id: "24",
    license_ccurl: "http://creativecommons.org/licenses/by-sa/3.0/",
    audio: "https://prod-1.storage.jamendo.com/?trackid=168&format=mp32",
    audiodownload:
      "https://prod-1.storage.jamendo.com/download/track/168/mp32/",
    audiodownload_allowed: true,
    shareurl: "https://www.jamendo.com/track/168",
  };
  const answer = (changes: object) =>
    parseTracks({
      headers: { status: "success", code: 0 },
      results: [{ ...result, ...changes }],
    })[0];

  test("respects the artist's download switch", () => {
    expect(answer({})).toMatchObject({ access: "download" });
    expect(
      answer({ audiodownload_allowed: false, audiodownload: "" }),
    ).toMatchObject({ access: "preview", downloadUrl: null });
    // A missing flag is not permission.
    expect(answer({ audiodownload_allowed: undefined })?.access).toBe(
      "preview",
    );
  });

  test("explains a rejected key", () => {
    expect(() =>
      parseTracks({ headers: { status: "failed", code: 5 }, results: [] }),
    ).toThrow("rejected the access key");
  });
});

test("Openverse results are never downloadable", () => {
  const [found] = parseResults({
    results: [
      {
        id: "u",
        title: "T",
        creator: "C",
        url: "https://prod-1.storage.jamendo.com/?trackid=1",
        foreign_landing_url: "https://www.jamendo.com/track/1",
        license_url: "https://creativecommons.org/licenses/by/3.0/",
        duration: 1000,
      },
    ],
  });
  expect(found).toMatchObject({ access: "preview", downloadUrl: null });
});

test("reads JSON with raw control characters and stray escapes", () => {
  expect(parseLooseJson('{"a":"one\ntwo","b":"it\\\'s"}')).toEqual({
    a: "one two",
    b: "it\\'s",
  });
});

test("reads every duration format", () => {
  expect(durationMs("4:08")).toBe(248_000);
  expect(durationMs("1:02:03")).toBe(3_723_000);
  expect(durationMs("248.21")).toBe(248_210);
  expect(durationMs("soon")).toBeNull();
});
