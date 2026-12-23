import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import { download, player, repository, toggleFavourite } from "../app/services";
import { openDialog, useDownloads, useLibrary } from "../app/stores";
import { downloadBlocker } from "../domain/access";
import { licenceTerms } from "../domain/licence";
import { SOURCE_NAMES } from "../domain/types";
import { Artwork, Button, Icon, IconButton, Message, Text } from "../ui/base";
import { formatBytes, formatTime } from "../ui/format";
import { artworkFor } from "../ui/music";
import type { RootParams } from "../ui/navigation";
import { DetailScreen } from "../ui/Screen";
import { colours, GUTTER } from "../ui/theme";

export function TrackScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootParams, "Track">) {
  const { width } = useWindowDimensions();
  const { trackId } = route.params;
  const track = repository.tracksById([trackId]).get(trackId);
  const record = useDownloads((state) => state.records[trackId]);
  const favourite = useLibrary((state) =>
    state.favourites.some((item) => item.id === trackId),
  );
  if (!track) {
    return (
      <DetailScreen title="Track">
        <Message
          icon="musical-notes-outline"
          title="Track not found"
          body="Go back and open it from the list again."
        />
      </DetailScreen>
    );
  }
  const blocker = downloadBlocker(track);
  const { licence } = track;
  // Added from the listener's own files, so no catalogue stands behind it.
  const own = track.source === "phone";
  const saved = record?.status === "completed";
  const bytes = saved ? record.bytes : track.sizeBytes;
  const catalogueFacts: [string, string][] = [
    ["Preview", track.streamUrl ? "Available" : "Not available"],
    [
      "Download",
      saved ? "Saved on this phone" : blocker ? "Not permitted" : "Available",
    ],
  ];
  const facts: [string, string][] = [
    ["Artist", track.artist],
    ["Album", track.album ?? "Single"],
    ["Genre", track.genre ?? "Not stated"],
    ["Year", track.year ?? "Not stated"],
    ["Length", track.durationMs ? formatTime(track.durationMs) : "Not stated"],
    [
      "File",
      `${track.fileExtension.toUpperCase()}${bytes ? `, ${formatBytes(bytes)}` : ""}`,
    ],
    ["Source", SOURCE_NAMES[track.source]],
    ...(own ? [] : catalogueFacts),
  ];

  return (
    <DetailScreen
      title=""
      action={
        <IconButton
          icon={favourite ? "heart" : "heart-outline"}
          label={favourite ? "Remove from favourites" : "Add to favourites"}
          colour={favourite ? colours.amber : colours.text}
          testID="favourite"
          onPress={() => toggleFavourite(track)}
        />
      }
    >
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.centre}>
          <Artwork
            uri={artworkFor(track)}
            size={Math.min(width * 0.6, 300)}
            radius={14}
          />
        </View>
        <View>
          <Text variant="title">{track.title}</Text>
          <Text style={{ color: colours.muted }}>{track.artist}</Text>
        </View>
        <View style={styles.actions}>
          <Button
            label="Play"
            icon="play"
            testID="track-play"
            disabled={!track.streamUrl && !saved}
            onPress={() => void player.playTracks([track])}
            style={styles.flex}
          />
          {!own && (
            <Button
              label={saved ? "Saved" : "Download"}
              icon={saved ? "checkmark" : "arrow-down"}
              tone="quiet"
              testID="track-download"
              disabled={blocker !== null || record !== undefined}
              onPress={() => void download(track)}
              style={styles.flex}
            />
          )}
        </View>
        <Button
          label="Add to playlist"
          icon="add"
          tone="quiet"
          onPress={() => openDialog({ kind: "addToPlaylist", tracks: [track] })}
        />
        {blocker && !(own && saved) && (
          <View style={styles.blocker} testID="preview-only">
            <Icon
              name={own ? "folder-open-outline" : "lock-closed-outline"}
              colour={colours.amber}
            />
            <Text style={styles.flex}>{blocker}</Text>
          </View>
        )}
        {!own && (
          <View>
            <Text variant="heading" style={styles.heading}>
              Licence
            </Text>
            <Text variant="item">{licence.name}</Text>
            {licenceTerms(licence, track.access === "download").map((term) => (
              <Text key={term} style={styles.term}>
                {term}
              </Text>
            ))}
            <Text variant="detail" style={styles.credit} selectable>
              {track.attribution}
            </Text>
            <View style={styles.links}>
              <Button
                label="Share credit"
                icon="share-social-outline"
                tone="quiet"
                onPress={() => void Share.share({ message: track.attribution })}
              />
              {licence.url && (
                <Button
                  label="Read licence"
                  tone="quiet"
                  onPress={() => void Linking.openURL(licence.url!)}
                />
              )}
            </View>
          </View>
        )}
        <View>
          <Text variant="heading" style={styles.heading}>
            Details
          </Text>
          {facts.map(([label, value]) => (
            <View key={label} style={styles.fact}>
              <Text variant="detail" style={styles.factLabel}>
                {label}
              </Text>
              <Text style={styles.flex}>{value}</Text>
            </View>
          ))}
        </View>
        <View style={styles.links}>
          {track.artistRef && (
            <Button
              label="More by this artist"
              tone="quiet"
              onPress={() =>
                navigation.push("Artist", {
                  source: track.source,
                  reference: track.artistRef!,
                  name: track.artist,
                })
              }
            />
          )}
          {!own && (
            <Button
              label={`Open on ${SOURCE_NAMES[track.source]}`}
              icon="open-outline"
              tone="quiet"
              onPress={() => void Linking.openURL(track.sourceUrl)}
            />
          )}
        </View>
      </ScrollView>
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: GUTTER, paddingBottom: 40, gap: 20 },
  centre: { alignItems: "center" },
  actions: { flexDirection: "row", gap: 12 },
  blocker: {
    flexDirection: "row",
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colours.surface,
  },
  heading: { marginBottom: 8 },
  term: { color: colours.muted, marginTop: 2 },
  credit: {
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colours.surface,
  },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  fact: {
    flexDirection: "row",
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colours.line,
  },
  factLabel: { width: 96, lineHeight: 22 },
});
