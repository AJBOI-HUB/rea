export type Genre = {
  id: string;
  name: string;
  /** Subject terms on the Internet Archive. */
  archive: string[];
  /** Tags on ccMixter, where words are joined with underscores. */
  ccmixter: string[];
  jamendo: string;
  colours: [string, string];
  /** Honest substitute when catalogues have little under the exact name. */
  related?: { label: string; archive: string[] };
};

export const GENRES: Genre[] = [
  {
    id: "afrobeats",
    name: "Afrobeats",
    archive: ["afrobeat", "afrobeats", "afropop"],
    ccmixter: ["afrobeat", "afro", "african"],
    jamendo: "afrobeat",
    colours: ["#B8541A", "#3A1708"],
    related: {
      label: "More African music",
      archive: ["african", "afro", "highlife"],
    },
  },
  {
    id: "amapiano",
    name: "Amapiano",
    archive: ["amapiano"],
    ccmixter: ["amapiano"],
    jamendo: "amapiano",
    colours: ["#8A6A12", "#2B2005"],
    related: {
      label: "Related: gqom, kwaito and African house",
      archive: ["gqom", "kwaito", "african house", "south african"],
    },
  },
  {
    id: "gospel",
    name: "Gospel",
    archive: ["gospel", "worship", "christian music"],
    ccmixter: ["gospel", "christian", "worship"],
    jamendo: "gospel",
    colours: ["#6C4A8C", "#1E1329"],
  },
  {
    id: "hiphop",
    name: "Hip-hop",
    archive: ["hip hop", "hip-hop", "hiphop"],
    ccmixter: ["hip_hop", "rap"],
    jamendo: "hiphop",
    colours: ["#A33327", "#2A0C09"],
  },
  {
    id: "rnb",
    name: "R&B",
    archive: ["rnb", "r&b", "soul"],
    ccmixter: ["rnb", "r_b", "soul"],
    jamendo: "rnb",
    colours: ["#93405F", "#260F18"],
  },
  {
    id: "pop",
    name: "Pop",
    archive: ["pop"],
    ccmixter: ["pop"],
    jamendo: "pop",
    colours: ["#C0527A", "#30121E"],
  },
  {
    id: "instrumental",
    name: "Instrumental",
    archive: ["instrumental"],
    ccmixter: ["instrumental"],
    jamendo: "instrumental",
    colours: ["#4C6B5B", "#111C17"],
  },
  {
    id: "electronic",
    name: "Electronic",
    archive: ["electronic", "electronica"],
    ccmixter: ["electronic", "electronica"],
    jamendo: "electronic",
    colours: ["#27688C", "#081A24"],
  },
  {
    id: "jazz",
    name: "Jazz",
    archive: ["jazz"],
    ccmixter: ["jazz"],
    jamendo: "jazz",
    colours: ["#8C5A2B", "#24160A"],
  },
  {
    id: "reggae",
    name: "Reggae",
    archive: ["reggae", "dub"],
    ccmixter: ["reggae", "dub"],
    jamendo: "reggae",
    colours: ["#4F7A32", "#131F0B"],
  },
  {
    id: "classical",
    name: "Classical",
    archive: ["classical", "classical music"],
    ccmixter: ["classical", "orchestral"],
    jamendo: "classical",
    colours: ["#7A7364", "#1E1C17"],
  },
];

export const genreById = (id: string) => GENRES.find((g) => g.id === id);

/** Maps a source's free-text tag to one of the app's genres. */
export function matchGenre(tags: string[]): string | null {
  const normal = tags.map((tag) => tag.toLowerCase().replace(/_/g, " ").trim());
  for (const genre of GENRES) {
    const names = [...genre.archive, ...genre.ccmixter, genre.jamendo].map(
      (name) => name.replace(/_/g, " "),
    );
    if (normal.some((tag) => names.includes(tag))) return genre.name;
  }
  return null;
}
