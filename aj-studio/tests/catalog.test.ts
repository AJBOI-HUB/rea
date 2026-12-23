import { Catalog } from "../src/catalog/catalog";
import { Repository } from "../src/db/repository";
import { openTestDatabase } from "./support/database";

const LICENCE = "https://creativecommons.org/licenses/by/4.0/";

const ARCHIVE_SEARCH = {
  response: {
    docs: [
      {
        identifier: "blue",
        title: "Blue Album",
        creator: "Ada",
        licenseurl: LICENCE,
      },
      { identifier: "unlicensed", title: "Blue Two" },
    ],
  },
};
const ARCHIVE_ITEM = {
  metadata: { title: "Blue Album", creator: "Ada", licenseurl: LICENCE },
  files: [{ name: "Blue Song.mp3", format: "VBR MP3", title: "Blue Song" }],
};
const CCMIXTER = [
  {
    upload_id: 1,
    upload_name: "Blue",
    user_name: "bo",
    license_url: LICENCE,
    file_page_url: "https://ccmixter.org/files/bo/1",
    files: [
      {
        file_format_info: { "media-type": "audio", "default-ext": "mp3" },
        download_url: "https://ccmixter.org/content/bo/1.mp3",
      },
    ],
  },
];

let answers: Record<string, unknown>;
let requested: string[];
let now: number;

beforeEach(() => {
  now = 0;
  requested = [];
  answers = {
    "archive.org/advancedsearch": ARCHIVE_SEARCH,
    "archive.org/metadata": ARCHIVE_ITEM,
    "ccmixter.org": CCMIXTER,
  };
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    requested.push(url);
    const key = Object.keys(answers).find((part) => url.includes(part));
    if (!key) throw new TypeError("Network request failed");
    const answer = answers[key];
    return typeof answer === "number"
      ? new Response("", { status: answer })
      : new Response(JSON.stringify(answer));
  });
});
afterEach(() => jest.restoreAllMocks());

const open = () =>
  new Catalog(
    new Repository(openTestDatabase()),
    () => null,
    () => now,
  );

test("search combines sources and finds songs inside albums", async () => {
  const page = await open().search("blue", { availability: "download" });
  expect(page.tracks.map((t) => t.title).sort()).toEqual(["Blue", "Blue Song"]);
  expect(page.releases.map((r) => r.ref)).toEqual(["blue"]);
  expect(page.notices).toEqual([]);
});

test("one source failing leaves the others and says so", async () => {
  answers["ccmixter.org"] = 429;
  const page = await open().search("blue", { availability: "download" });
  expect(page.tracks).toHaveLength(1);
  expect(page.notices).toEqual([
    "ccMixter has reached its request limit. Try again later.",
  ]);
});

test("offline, an earlier answer is shown even when it is old", async () => {
  const catalog = open();
  await catalog.newReleases();
  answers = {};
  now = 1e12;
  expect(await catalog.newReleases()).toHaveLength(2);
  await expect(catalog.newTracks()).rejects.toThrow("can't be reached");
});

test("repeated searches are answered from the cache", async () => {
  const catalog = open();
  await catalog.search("blue", { availability: "download" });
  const count = requested.length;
  await catalog.search("blue", { availability: "download" });
  expect(requested).toHaveLength(count);
});
