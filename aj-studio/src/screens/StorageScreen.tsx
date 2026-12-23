import { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";

import { deleteDownloads, storageInfo } from "../app/services";
import { openDialog, useDownloads } from "../app/stores";
import type { Track } from "../domain/types";
import { Button, Icon, Message, ProgressBar, Text } from "../ui/base";
import { formatBytes, formatDate, plural } from "../ui/format";
import { DetailScreen } from "../ui/Screen";
import { colours, GUTTER } from "../ui/theme";

function afterDeleting(tracks: Track[]): string {
  const own = tracks.filter((track) => track.source === "phone").length;
  return [
    own < tracks.length &&
      "Downloaded songs need the internet to download again.",
    own > 0 &&
      "For songs you added yourself, the original files aren't touched.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function StorageScreen() {
  const records = useDownloads((state) => state.records);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [space, setSpace] = useState<{
    freeBytes: number;
    totalBytes: number;
  } | null>(null);
  const files = Object.values(records)
    .filter((record) => record.status === "completed")
    .sort((a, b) => b.bytes - a.bytes);
  const used = files.reduce((total, record) => total + record.bytes, 0);

  useEffect(() => {
    void storageInfo().then(setSpace);
  }, [files.length]);

  const chosen = files.filter((record) => selected.has(record.track.id));
  const chosenBytes = chosen.reduce((total, record) => total + record.bytes, 0);
  const everything = chosen.length === files.length;
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };
  const confirmDelete = () =>
    openDialog({
      kind: "confirm",
      title: `Delete ${plural(chosen.length, "song")}?`,
      body: `This frees ${formatBytes(chosenBytes)}. ${afterDeleting(chosen.map((record) => record.track))}`,
      action: "Delete",
      onConfirm: () => {
        setSelected(new Set());
        void deleteDownloads(chosen.map((record) => record.track.id));
      },
    });

  return (
    <DetailScreen
      title="Storage"
      action={
        files.length > 0 && (
          <Button
            label={everything ? "Select none" : "Select all"}
            tone="quiet"
            onPress={() =>
              setSelected(
                new Set(everything ? [] : files.map(({ track }) => track.id)),
              )
            }
          />
        )
      }
    >
      <FlatList
        data={files}
        extraData={selected}
        keyExtractor={(record) => record.track.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.summary}>
            <Text variant="title" testID="storage-used">
              {formatBytes(used)}
            </Text>
            <Text style={{ color: colours.muted }}>
              {plural(files.length, "saved track")}
              {space && `, ${formatBytes(space.freeBytes)} free on this phone`}
            </Text>
            {space && (
              <ProgressBar
                value={1 - space.freeBytes / space.totalBytes}
                style={styles.meter}
              />
            )}
          </View>
        }
        ListEmptyComponent={
          <Message
            icon="server-outline"
            title="No songs to manage"
            body="File sizes appear here once you save some music."
          />
        }
        renderItem={({ item }) => {
          const checked = selected.has(item.track.id);
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={`${item.track.title}, ${formatBytes(item.bytes)}`}
              testID="storage-row"
              android_ripple={{ color: colours.raised }}
              onPress={() => toggle(item.track.id)}
              style={styles.row}
            >
              <Icon
                name={checked ? "checkbox" : "square-outline"}
                colour={checked ? colours.amber : colours.muted}
              />
              <View style={styles.flex}>
                <Text variant="item" numberOfLines={1}>
                  {item.track.title}
                </Text>
                <Text variant="detail" numberOfLines={1}>
                  {`${item.track.artist}  ·  ${formatDate(item.completedAt ?? 0)}`}
                </Text>
              </View>
              <Text variant="detail">{formatBytes(item.bytes)}</Text>
            </Pressable>
          );
        }}
      />
      {chosen.length > 0 && (
        <View style={styles.bar}>
          <Button
            label={`Delete ${plural(chosen.length, "track")} (${formatBytes(chosenBytes)})`}
            icon="trash-outline"
            tone="danger"
            testID="delete-selected"
            onPress={confirmDelete}
          />
        </View>
      )}
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32 },
  summary: { paddingHorizontal: GUTTER, paddingBottom: 20 },
  meter: { marginTop: 14, height: 6, borderRadius: 3 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 60,
    paddingHorizontal: GUTTER,
  },
  bar: { paddingHorizontal: GUTTER, paddingVertical: 10 },
});
