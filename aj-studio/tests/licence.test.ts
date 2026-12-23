import { downloadBlocker } from "../src/domain/access";
import { matchGenre } from "../src/domain/genres";
import { parseLicence } from "../src/domain/licence";
import { previewTrack, track } from "./support/track";

test.each([
  ["http://creativecommons.org/licenses/by-nc/3.0/", "CC BY-NC 3.0"],
  ["https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0"],
  ["https://creativecommons.org/publicdomain/zero/1.0/", "CC0 1.0"],
  ["http://creativecommons.org/licenses/publicdomain/", "Public domain"],
])("%s is open", (url, name) => {
  expect(parseLicence(url)).toMatchObject({ open: true, name });
});

test.each([
  null,
  "",
  "https://example.com/licenses/by/4.0/",
  "https://creativecommons.org.example.com/licenses/by/4.0/",
  "http://creativecommons.org/licenses/sampling+/1.0/",
  "http://creativecommons.org/licenses/nc-sampling+/1.0/",
])("%s is not treated as open", (url) => {
  expect(parseLicence(url).open).toBe(false);
});

test("a licensed track from its own source can be downloaded", () => {
  expect(downloadBlocker(track("a"))).toBeNull();
});

test("preview-only tracks are blocked with the source's reason", () => {
  expect(downloadBlocker(previewTrack("a"))).toBe("Streaming only.");
});

test.each([
  ["no open licence", { licence: parseLicence(null) }],
  ["another host", { downloadUrl: "https://example.com/a.mp3" }],
  ["a lookalike host", { downloadUrl: "https://notarchive.org/a.mp3" }],
  ["plain http", { downloadUrl: "http://archive.org/a.mp3" }],
  ["host in credentials", { downloadUrl: "https://archive.org@evil.com/a" }],
  ["Openverse", { source: "openverse" as const }],
])("blocks %s even if marked downloadable", (_, changes) => {
  expect(downloadBlocker(track("a", changes))).not.toBeNull();
});

test("maps source tags to genres", () => {
  expect(matchGenre(["guitar", "hip_hop"])).toBe("Hip-hop");
  expect(matchGenre(["R&B"])).toBe("R&B");
  expect(matchGenre(["spoken word"])).toBeNull();
});
