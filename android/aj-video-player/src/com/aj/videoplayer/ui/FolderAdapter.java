package com.aj.videoplayer.ui;

import android.content.Context;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.ImageView;
import android.widget.TextView;

import com.aj.videoplayer.R;
import com.aj.videoplayer.data.ThumbnailLoader;
import com.aj.videoplayer.model.Video;
import com.aj.videoplayer.util.Format;

import java.util.List;

public class FolderAdapter extends BaseAdapter {
    public static class Folder {
        public final String name;
        public final List<Video> videos;
        public long totalSize;

        public Folder(String name, List<Video> videos) {
            this.name = name;
            this.videos = videos;
            for (Video v : videos) totalSize += v.sizeBytes;
        }
    }

    private final Context ctx;
    private final ThumbnailLoader thumbs;
    private final List<Folder> folders;

    public FolderAdapter(Context ctx, ThumbnailLoader thumbs, List<Folder> folders) {
        this.ctx = ctx;
        this.thumbs = thumbs;
        this.folders = folders;
    }

    @Override
    public int getCount() {
        return folders.size();
    }

    @Override
    public Folder getItem(int position) {
        return folders.get(position);
    }

    @Override
    public long getItemId(int position) {
        return folders.get(position).name.hashCode();
    }

    @Override
    public View getView(int position, View convert, ViewGroup parent) {
        View v = convert;
        Holder h;
        if (v == null) {
            v = View.inflate(ctx, R.layout.item_folder, null);
            h = new Holder(v);
            v.setTag(h);
        } else h = (Holder) v.getTag();
        Folder f = folders.get(position);
        h.name.setText(f.name);
        h.meta.setText(f.videos.size() + (f.videos.size() == 1 ? " video" : " videos")
                + " · " + Format.size(f.totalSize));
        if (!f.videos.isEmpty()) thumbs.load(h.thumb, f.videos.get(0));
        else h.thumb.setImageResource(R.drawable.thumb_placeholder);
        return v;
    }

    private static class Holder {
        final ImageView thumb;
        final TextView name, meta;

        Holder(View v) {
            thumb = v.findViewById(R.id.folder_thumb);
            name = v.findViewById(R.id.folder_name);
            meta = v.findViewById(R.id.folder_meta);
        }
    }
}
