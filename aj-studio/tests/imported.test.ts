import {
  cleanTag,
  trackFromImport,
  type ImportedFile,
} from "../src/domain/imported";

const file = (tags: Partial<ImportedFile> = {}): ImportedFile => ({
  fileName: "phone-abc.mp3",
  md5: "abc",
  bytes: 10,
  durationMs: 1000,
  title: null,
  artist: null,
  album: null,
  genre: null,
  year: null,
  artworkFile: null,
  ...tags,
});

test.each([
  ["Calm Down (Example.com)", "Calm Down"],
  ["Calm Down | www.example.com.ng", "Calm Down"],
  ["[Example.com] Calm Down", "Calm Down"],
  ["www.example.com - Calm Down", "Calm Down"],
  ["Example.com", null],
  ["  ", null],
  ["will.i.am", "will.i.am"],
  ["Mr. Money (feat. Someone)", "Mr. Money (feat. Someone)"],
  ["Ye - Remix", "Ye - Remix"],
])("tag %j is shown as %j", (tag, shown) => {
  expect(cleanTag(tag)).toBe(shown);
});

test("tags win over the file name", () => {
  const track = trackFromImport(
    file({ title: "Song", artist: "Singer", year: "2024-05-01" }),
    "Other - Name.mp3",
  );
  expect(track).toMatchObject({
    title: "Song",
    artist: "Singer",
    year: "2024",
    streamUrl: null,
    downloadUrl: null,
  });
});

test.each([
  ["Singer_-_Song.mp3", "Song", "Singer"],
  ["Singer - Song (Example.com).mp3", "Song", "Singer"],
  ["03 - Song.mp3", "Song", "Unknown artist"],
  ["voice note.m4a", "voice note", "Unknown artist"],
])("without tags, %j is read as a name", (name, title, artist) => {
  expect(trackFromImport(file(), name)).toMatchObject({ title, artist });
});
