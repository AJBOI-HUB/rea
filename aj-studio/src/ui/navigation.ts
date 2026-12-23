import type { NavigatorScreenParams } from "@react-navigation/native";

import type { Release, SourceId } from "../domain/types";

export type TabParams = {
  Home: undefined;
  Discover: undefined;
  Search: undefined;
  Downloads: undefined;
  Library: undefined;
};

export type RootParams = {
  Tabs: NavigatorScreenParams<TabParams>;
  Player: undefined;
  Track: { trackId: string };
  Release: { release: Release };
  Genre: { genreId: string };
  Collection: { collectionId: string };
  Artist: { source: SourceId; reference: string; name: string };
  Playlist: { playlistId: number };
  Songs: { list: "favourites" | "recent" };
  Group: { by: "artist" | "album"; name?: string };
  History: undefined;
  Storage: undefined;
  Settings: undefined;
};

declare global {
  // oxlint-disable-next-line typescript/no-namespace -- React Navigation's API
  namespace ReactNavigation {
    interface RootParamList extends RootParams {}
  }
}
