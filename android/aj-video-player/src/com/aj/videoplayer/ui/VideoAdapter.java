package com.aj.videoplayer.ui;

import android.app.AlertDialog;
import android.content.Context;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.TextView;

import com.aj.videoplayer.R;
import com.aj.videoplayer.data.LibraryStore;
import com.aj.videoplayer.data.ThumbnailLoader;
import com.aj.videoplayer.model.Video;
import com.aj.videoplayer.util.Format;

import java.util.List;

/** Adapter for video grids with thumbnails, favourite toggle and vault actions. */
public class VideoAdapter extends BaseAdapter {
    public interface Callbacks {
        void onPlay(Video v);
        void onFavouriteChanged(Video v, boolean favourite);
        void onVaultExport(Video v);
        void onVaultDelete(Video v);
        void onImportToVault(Video v);
    }

    private final Context ctx;
    private final ThumbnailLoader thumbs;
    private final LibraryStore store;
    private final Callbacks cb;
    private final int layoutRes;
    private List<Video> items;

    public VideoAdapter(Context ctx, ThumbnailLoader thumbs, LibraryStore store,
                        List<Video> items, Callbacks cb, int layoutRes) {
        this.ctx = ctx;
        this.thumbs = thumbs;
        this.store = store;
        this.items = items;
        this.cb = cb;
        this.layoutRes = layoutRes;
    }

    public void setItems(List<Video> items) {
        this.items = items;
        notifyDataSetChanged();
    }

    @Override
    public int getCount() {
        return items.size();
    }

    @Override
    public Video getItem(int position) {
        return items.get(position);
    }

    @Override
    public long getItemId(int position) {
        return items.get(position).id;
    }

    @Override
    public View getView(int position, View convert, ViewGroup parent) {
        View v = convert;
        ViewHolder h;
        if (v == null || !(v.getTag() instanceof ViewHolder)) {
            v = View.inflate(ctx, layoutRes, null);
            h = new ViewHolder(v);
            v.setTag(h);
        } else {
            h = (ViewHolder) v.getTag();
        }
        final Video item = items.get(position);
        final String key = item.vault ? "vault_" + item.vaultId : String.valueOf(item.id);
        thumbs.load(h.thumb, item);
        h.name.setText(item.name);
        String meta = Format.size(item.sizeBytes)
                + (item.resolution().isEmpty() ? "" : "  ·  " + item.resolution())
                + (item.vault ? "  ·  ENCRYPTED" : item.folder != null ? "  ·  " + item.folder : "");
        h.meta.setText(meta);
        h.duration.setText(item.durationMs > 0 ? Format.time(item.durationMs) : "--:--");
        if (!item.vault && item.resumeMs > 1500) {
            h.resume.setVisibility(View.VISIBLE);
            h.resume.setText("Resume " + Format.time(item.resumeMs));
        } else {
            h.resume.setVisibility(View.GONE);
        }

        if (item.vault) {
            h.fav.setVisibility(View.GONE);
            h.export.setVisibility(View.VISIBLE);
            h.delete.setVisibility(View.VISIBLE);
            h.export.setOnClickListener(x -> cb.onVaultExport(item));
            h.delete.setOnClickListener(x -> cb.onVaultDelete(item));
        } else {
            h.export.setVisibility(View.GONE);
            h.delete.setVisibility(View.GONE);
            h.fav.setVisibility(View.VISIBLE);
            boolean fav = store.isFavourite(key);
            h.fav.setImageResource(fav ? R.drawable.ic_heart : R.drawable.ic_heart_border);
            h.fav.setOnClickListener(x -> {
                boolean now = !store.isFavourite(key);
                store.setFavourite(key, now);
                item.favourite = now;
                h.fav.setImageResource(now ? R.drawable.ic_heart : R.drawable.ic_heart_border);
                cb.onFavouriteChanged(item, now);
            });
        }

        v.setOnClickListener(x -> cb.onPlay(item));
        v.setOnLongClickListener(x -> {
            showItemMenu(item);
            return true;
        });
        return v;
    }

    private void showItemMenu(Video item) {
        String[] actions = item.vault
                ? new String[]{"Play encrypted video", "Export decrypted copy", "Delete permanently", "Details"}
                : new String[]{"Play", store.isFavourite(String.valueOf(item.id)) ? "Remove from favourites" : "Add to favourites",
                        "Import into Private Vault", "Details"};
        new AlertDialog.Builder(ctx)
                .setTitle(item.name)
                .setItems(actions, (d, which) -> {
                    if (item.vault) {
                        if (which == 0) cb.onPlay(item);
                        else if (which == 1) cb.onVaultExport(item);
                        else if (which == 2) cb.onVaultDelete(item);
                        else showDetails(item);
                    } else {
                        if (which == 0) cb.onPlay(item);
                        else if (which == 1) {
                            boolean now = !store.isFavourite(String.valueOf(item.id));
                            store.setFavourite(String.valueOf(item.id), now);
                            cb.onFavouriteChanged(item, now);
                        } else if (which == 2) cb.onImportToVault(item);
                        else showDetails(item);
                    }
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void showDetails(Video item) {
        String details = "Name: " + item.name
                + "\nFolder: " + (item.vault ? "Encrypted Private Vault" : item.folder)
                + "\nDuration: " + Format.time(item.durationMs)
                + "\nSize: " + Format.size(item.sizeBytes)
                + "\nResolution: " + (item.resolution().isEmpty() ? "Unknown" : item.resolution())
                + "\nAdded: " + Format.date(item.dateAdded)
                + (item.vault ? "\nEncryption: AES-256-GCM · Android Keystore" : "");
        new AlertDialog.Builder(ctx).setTitle("Video details").setMessage(details)
                .setPositiveButton("OK", null).show();
    }

    private static class ViewHolder {
        final ImageView thumb;
        final ImageButton fav, export, delete;
        final TextView name, meta, duration, resume;

        ViewHolder(View v) {
            thumb = v.findViewById(R.id.item_thumb);
            fav = v.findViewById(R.id.item_fav);
            export = v.findViewById(R.id.item_export);
            delete = v.findViewById(R.id.item_delete);
            name = v.findViewById(R.id.item_name);
            meta = v.findViewById(R.id.item_meta);
            duration = v.findViewById(R.id.item_duration);
            resume = v.findViewById(R.id.item_resume);
        }
    }
}
