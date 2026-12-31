package com.aj.videoplayer;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.AlphaAnimation;
import android.view.animation.Animation;
import android.widget.Button;
import android.widget.EditText;
import android.widget.GridView;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import com.aj.videoplayer.data.LibraryStore;
import com.aj.videoplayer.data.MediaStoreScanner;
import com.aj.videoplayer.data.ThumbnailLoader;
import com.aj.videoplayer.model.Video;
import com.aj.videoplayer.player.PlayerActivity;
import com.aj.videoplayer.ui.FolderAdapter;
import com.aj.videoplayer.ui.VideoAdapter;
import com.aj.videoplayer.util.Format;
import com.aj.videoplayer.vault.VaultManager;

import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Main library shell: HOME | FOLDERS | RECENT | FAVOURITES | PRIVATE. */
public class MainActivity extends Activity implements VideoAdapter.Callbacks {

    private static final int REQ_PERMISSION = 100;
    private static final int REQ_IMPORT_VAULT = 501;
    private static final int REQ_EXPORT_VAULT = 502;
    private static final int REQ_BROWSE_FILE = 503;

    private static final int TAB_HOME = 0;
    private static final int TAB_FOLDERS = 1;
    private static final int TAB_RECENT = 2;
    private static final int TAB_FAV = 3;
    private static final int TAB_PRIVATE = 4;

    private LibraryStore store;
    private ThumbnailLoader thumbs;
    private VaultManager vault;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());

    private List<Video> allVideos = new ArrayList<>();
    private List<FolderAdapter.Folder> folders = new ArrayList<>();
    private List<Video> vaultVideos = new ArrayList<>();
    private VideoAdapter homeAdapter, recentAdapter, favAdapter, folderDetailAdapter, vaultAdapter;
    private FolderAdapter folderAdapter;

    private GridView gridHome, gridFolders, gridFolderVideos, gridRecent, gridFav, gridVault;
    private View homeContainer, foldersContainer, folderDetailContainer, recentContainer,
            favContainer, privateContainer, emptyLibrary, permissionBanner, pinGate, vaultContent,
            continueCard, btnSectionBack, searchBar;
    private TextView sectionTitle, sectionMeta, emptyFolders, emptyRecent, emptyFav, emptyVault,
            continueName, pinTitle, pinSubtitle, pinNote;
    private Button btnPinAction, btnContinue;
    private EditText pinInput, pinConfirm, searchEdit;
    private ProgressBar continueProgress;
    private ImageView continueThumb;
    private Button[] navButtons;
    private final int[] navIcons = {
            R.drawable.ic_play, R.drawable.ic_folder, R.drawable.ic_refresh,
            R.drawable.ic_heart, R.drawable.ic_vault
    };
    private final String[] navLabels = {"HOME", "FOLDERS", "RECENT", "FAVOURITES", "PRIVATE"};

    private int currentTab = TAB_HOME;
    private String openFolder;
    private String query = "";
    private Video continueVideo;
    private Video pendingExport;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        store = new LibraryStore(this);
        thumbs = new ThumbnailLoader(this);
        vault = VaultManager.get();
        bind();
        buildNav();
        setupAdapters();
        setupActions();
        selectTab(TAB_HOME);
        showSplash();
        if (!MediaStoreScanner.hasPermission(this)) requestStoragePermission();
        rescan();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (currentTab == TAB_PRIVATE) refreshVaultGate();
        if (MediaStoreScanner.hasPermission(this)) rescan();
    }

    private void bind() {
        homeContainer = findViewById(R.id.home_container);
        foldersContainer = findViewById(R.id.folders_container);
        folderDetailContainer = findViewById(R.id.folder_detail_container);
        recentContainer = findViewById(R.id.recent_container);
        favContainer = findViewById(R.id.fav_container);
        privateContainer = findViewById(R.id.private_container);
        emptyLibrary = findViewById(R.id.empty_library);
        permissionBanner = findViewById(R.id.permission_banner);
        pinGate = findViewById(R.id.pin_gate);
        vaultContent = findViewById(R.id.vault_content);
        continueCard = findViewById(R.id.continue_card);
        btnSectionBack = findViewById(R.id.btn_section_back);
        searchBar = findViewById(R.id.search_bar);
        sectionTitle = findViewById(R.id.section_title);
        sectionMeta = findViewById(R.id.section_meta);
        emptyFolders = findViewById(R.id.empty_folders);
        emptyRecent = findViewById(R.id.empty_recent);
        emptyFav = findViewById(R.id.empty_fav);
        emptyVault = findViewById(R.id.empty_vault);
        continueName = findViewById(R.id.continue_name);
        continueThumb = findViewById(R.id.continue_thumb);
        continueProgress = findViewById(R.id.continue_progress);
        btnContinue = findViewById(R.id.btn_continue);
        pinTitle = findViewById(R.id.pin_title);
        pinSubtitle = findViewById(R.id.pin_subtitle);
        pinNote = findViewById(R.id.pin_note);
        pinInput = findViewById(R.id.pin_input);
        pinConfirm = findViewById(R.id.pin_confirm);
        btnPinAction = findViewById(R.id.btn_pin_action);
        gridHome = findViewById(R.id.grid_home);
        gridFolders = findViewById(R.id.grid_folders);
        gridFolderVideos = findViewById(R.id.grid_folder_videos);
        gridRecent = findViewById(R.id.grid_recent);
        gridFav = findViewById(R.id.grid_fav);
        gridVault = findViewById(R.id.grid_vault);
    }

    private void buildNav() {
        LinearLayout nav = findViewById(R.id.bottom_nav);
        navButtons = new Button[5];
        for (int i = 0; i < 5; i++) {
            final int tab = i;
            Button b = new Button(this);
            b.setText(navLabels[i]);
            b.setTextSize(10);
            b.setTextColor(getResources().getColor(R.color.aj_grey));
            b.setBackgroundColor(0);
            b.setPadding(0, 8, 0, 6);
            b.setGravity(Gravity.CENTER);
            b.setCompoundDrawablePadding(2);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.MATCH_PARENT, 1f);
            nav.addView(b, lp);
            b.setOnClickListener(v -> {
                openFolder = null;
                selectTab(tab);
            });
            navButtons[i] = b;
        }
        updateNavStyles();
    }

    private void updateNavStyles() {
        for (int i = 0; i < navButtons.length; i++) {
            Button b = navButtons[i];
            boolean active = i == currentTab;
            if (active) b.setBackgroundResource(R.drawable.nav_active_bg);
            else b.setBackgroundColor(0);
            b.setTextColor(getResources().getColor(active ? R.color.aj_purple_light : R.color.aj_grey));
            Drawable icon = getDrawable(navIcons[i]);
            if (icon != null) {
                icon = icon.mutate();
                icon.setTint(getResources().getColor(
                        active ? R.color.aj_purple_light : R.color.aj_grey_dark));
            }
            b.setCompoundDrawablesWithIntrinsicBounds(null, icon, null, null);
        }
    }

    private void setupAdapters() {
        // List mode uses compact rows that fit the phone; grid mode uses poster cards.
        int itemLayout = store.gridView() ? R.layout.item_video : R.layout.item_video_row;
        homeAdapter = new VideoAdapter(this, thumbs, store, new ArrayList<>(), this, itemLayout);
        recentAdapter = new VideoAdapter(this, thumbs, store, new ArrayList<>(), this, itemLayout);
        favAdapter = new VideoAdapter(this, thumbs, store, new ArrayList<>(), this, itemLayout);
        folderDetailAdapter = new VideoAdapter(this, thumbs, store, new ArrayList<>(), this, itemLayout);
        vaultAdapter = new VideoAdapter(this, thumbs, store, new ArrayList<>(), this, itemLayout);
        folderAdapter = new FolderAdapter(this, thumbs, folders);
        gridHome.setAdapter(homeAdapter);
        gridRecent.setAdapter(recentAdapter);
        gridFav.setAdapter(favAdapter);
        gridFolderVideos.setAdapter(folderDetailAdapter);
        gridVault.setAdapter(vaultAdapter);
        gridFolders.setAdapter(folderAdapter);
        applyGridColumns();
    }

    private void applyGridColumns() {
        int cols = store.gridView()
                ? (getResources().getConfiguration().screenWidthDp >= 600 ? 3 : 2)
                : 1;
        gridHome.setNumColumns(cols);
        gridRecent.setNumColumns(cols);
        gridFav.setNumColumns(cols);
        gridFolderVideos.setNumColumns(cols);
        gridVault.setNumColumns(cols);
        gridFolders.setNumColumns(cols);
        ((ImageButton) findViewById(R.id.btn_view)).setImageResource(
                store.gridView() ? R.drawable.ic_grid : R.drawable.ic_list);
    }

    private void setupActions() {
        findViewById(R.id.btn_search).setOnClickListener(v -> {
            searchBar.setVisibility(searchBar.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
            if (searchBar.getVisibility() == View.VISIBLE) searchEdit.requestFocus();
            else {
                query = "";
                searchEdit.setText("");
                refreshAll();
            }
        });
        searchEdit = findViewById(R.id.search_edit);
        searchEdit.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {
            }

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {
                query = s.toString().trim().toLowerCase();
                refreshAll();
            }

            @Override
            public void afterTextChanged(Editable s) {
            }
        });
        findViewById(R.id.btn_search_clear).setOnClickListener(v -> {
            searchEdit.setText("");
            query = "";
            searchBar.setVisibility(View.GONE);
            refreshAll();
        });
        findViewById(R.id.btn_sort).setOnClickListener(v -> openSortDialog());
        findViewById(R.id.btn_view).setOnClickListener(v -> {
            store.setGridView(!store.gridView());
            setupAdapters();
            refreshAll();
            toast(store.gridView() ? "Grid view" : "List view");
        });
        findViewById(R.id.btn_refresh).setOnClickListener(v -> {
            thumbs.clearCache();
            rescan();
            toast("Rescanning library…");
        });
        findViewById(R.id.btn_settings).setOnClickListener(v -> openSettingsDialog());
        btnSectionBack.setOnClickListener(v -> {
            openFolder = null;
            selectTab(TAB_FOLDERS);
        });
        findViewById(R.id.btn_grant).setOnClickListener(v -> requestStoragePermission());
        findViewById(R.id.btn_browse_files).setOnClickListener(v -> browseFiles());
        btnContinue.setOnClickListener(v -> {
            if (continueVideo != null) PlayerActivity.launch(this, continueVideo);
        });
        btnPinAction.setOnClickListener(v -> handlePinAction());
        findViewById(R.id.btn_vault_import).setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("video/*");
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try {
                startActivityForResult(Intent.createChooser(i, "Import videos into encrypted vault"), REQ_IMPORT_VAULT);
            } catch (Exception e) {
                toast("No file picker available");
            }
        });
        findViewById(R.id.btn_vault_lock).setOnClickListener(v -> {
            vault.lock();
            refreshVaultGate();
            toast("Vault locked");
        });
        findViewById(R.id.btn_vault_pin).setOnClickListener(v -> openChangePinDialog());
        findViewById(R.id.btn_clear_recent).setOnClickListener(v ->
                new AlertDialog.Builder(this)
                        .setTitle("Clear watch history")
                        .setMessage("Remove recent history and resume positions? Favourites and encrypted vault are kept.")
                        .setPositiveButton("Clear", (d, w) -> {
                            store.clearHistory();
                            refreshAll();
                            toast("History cleared");
                        })
                        .setNegativeButton("Cancel", null)
                        .show());

        gridFolders.setOnItemClickListener((p, v, pos, id) -> {
            FolderAdapter.Folder f = folderAdapter.getItem(pos);
            openFolder = f.name;
            sectionTitle.setText(f.name);
            btnSectionBack.setVisibility(View.VISIBLE);
            showOnly(folderDetailContainer);
            sectionMeta.setText(f.videos.size() + " videos");
            folderDetailAdapter.setItems(sortVideos(filter(f.videos)));
        });
    }

    private void showSplash() {
        View splash = findViewById(R.id.splash_overlay);
        ui.postDelayed(() -> {
            AlphaAnimation anim = new AlphaAnimation(1f, 0f);
            anim.setDuration(450);
            anim.setAnimationListener(new Animation.AnimationListener() {
                @Override
                public void onAnimationStart(Animation a) {
                }

                @Override
                public void onAnimationEnd(Animation a) {
                    splash.setVisibility(View.GONE);
                }

                @Override
                public void onAnimationRepeat(Animation a) {
                }
            });
            splash.startAnimation(anim);
        }, 750);
        // Hard fallback: never let the splash overlay trap the UI if the fade is interrupted.
        ui.postDelayed(() -> {
            splash.clearAnimation();
            splash.setVisibility(View.GONE);
        }, 1800);
    }

    private void requestStoragePermission() {
        String perm = Build.VERSION.SDK_INT >= 33
                ? android.Manifest.permission.READ_MEDIA_VIDEO
                : android.Manifest.permission.READ_EXTERNAL_STORAGE;
        requestPermissions(new String[]{perm}, REQ_PERMISSION);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] results) {
        super.onRequestPermissionsResult(req, perms, results);
        if (req == REQ_PERMISSION) {
            boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            if (granted) {
                permissionBanner.setVisibility(View.GONE);
                rescan();
            } else {
                permissionBanner.setVisibility(View.VISIBLE);
                toast("Storage permission denied — you can still browse files manually");
            }
        }
    }

    private void showOnly(View target) {
        for (View v : new View[]{homeContainer, foldersContainer, folderDetailContainer,
                recentContainer, favContainer, privateContainer}) {
            v.setVisibility(v == target ? View.VISIBLE : View.GONE);
        }
    }

    private void selectTab(int tab) {
        currentTab = tab;
        updateNavStyles();
        searchBar.setVisibility(View.GONE);
        query = "";
        searchEdit.setText("");
        btnSectionBack.setVisibility(View.GONE);
        switch (tab) {
            case TAB_HOME:
                sectionTitle.setText("Home");
                showOnly(homeContainer);
                break;
            case TAB_FOLDERS:
                sectionTitle.setText("Folders");
                showOnly(foldersContainer);
                break;
            case TAB_RECENT:
                sectionTitle.setText("Recent");
                showOnly(recentContainer);
                break;
            case TAB_FAV:
                sectionTitle.setText("Favourites");
                showOnly(favContainer);
                break;
            case TAB_PRIVATE:
                sectionTitle.setText("Private");
                showOnly(privateContainer);
                refreshVaultGate();
                return;
        }
        refreshAll();
    }

    // ---- Library loading & sorting ----
    private void rescan() {
        io.execute(() -> {
            final List<Video> scanned = MediaStoreScanner.scan(this);
            for (Video v : scanned) {
                store.applyState(v, String.valueOf(v.id));
            }
            runOnUiThread(() -> {
                allVideos = scanned;
                refreshAll();
                permissionBanner.setVisibility(
                        MediaStoreScanner.hasPermission(this) ? View.GONE : View.VISIBLE);
            });
        });
    }

    private List<Video> sortVideos(List<Video> input) {
        List<Video> list = new ArrayList<>(input);
        String mode = store.sortMode();
        Collections.sort(list, (a, b) -> {
            switch (mode) {
                case LibraryStore.SORT_NAME:
                    return a.name.compareToIgnoreCase(b.name);
                case LibraryStore.SORT_DURATION:
                    return Long.compare(b.durationMs, a.durationMs);
                case LibraryStore.SORT_SIZE:
                    return Long.compare(b.sizeBytes, a.sizeBytes);
                default:
                    return Long.compare(b.dateAdded, a.dateAdded);
            }
        });
        return list;
    }

    private List<Video> filter(List<Video> input) {
        if (query.isEmpty()) return input;
        List<Video> out = new ArrayList<>();
        for (Video v : input) {
            if ((v.name != null && v.name.toLowerCase().contains(query))
                    || (v.folder != null && v.folder.toLowerCase().contains(query))) out.add(v);
        }
        return out;
    }

    private void refreshAll() {
        if (isFinishing()) return;
        List<Video> sorted = sortVideos(allVideos);
        homeAdapter.setItems(filter(sorted));
        sectionMeta.setText(sorted.size() + (sorted.size() == 1 ? " video" : " videos"));

        // Folders
        Map<String, List<Video>> byFolder = new HashMap<>();
        for (Video v : sorted) {
            String f = v.folder != null && !v.folder.isEmpty() ? v.folder : "Internal storage";
            byFolder.computeIfAbsent(f, k -> new ArrayList<>()).add(v);
        }
        List<FolderAdapter.Folder> fList = new ArrayList<>();
        for (Map.Entry<String, List<Video>> e : byFolder.entrySet()) {
            fList.add(new FolderAdapter.Folder(e.getKey(), e.getValue()));
        }
        Collections.sort(fList, (a, b) -> a.name.compareToIgnoreCase(b.name));
        folders = fList;
        folderAdapter.notifyDataSetChanged();
        emptyFolders.setVisibility(fList.isEmpty() ? View.VISIBLE : View.GONE);

        // Folder detail
        if (openFolder != null) {
            for (FolderAdapter.Folder f : folders) {
                if (f.name.equals(openFolder)) {
                    folderDetailAdapter.setItems(filter(f.videos));
                    break;
                }
            }
        }

        // Recent
        List<Video> recent = new ArrayList<>();
        for (Video v : allVideos) if (v.lastPlayed > 0) recent.add(v);
        Collections.sort(recent, (a, b) -> Long.compare(b.lastPlayed, a.lastPlayed));
        recentAdapter.setItems(filter(recent));
        emptyRecent.setVisibility(recent.isEmpty() ? View.VISIBLE : View.GONE);

        // Favourites
        List<Video> favs = new ArrayList<>();
        for (Video v : sorted) if (v.favourite) favs.add(v);
        favAdapter.setItems(filter(favs));
        emptyFav.setVisibility(favs.isEmpty() ? View.VISIBLE : View.GONE);

        // Continue watching card
        continueVideo = null;
        for (Video v : allVideos) {
            if (v.resumeMs > 1500 && (continueVideo == null || v.lastPlayed > continueVideo.lastPlayed)) {
                continueVideo = v;
            }
        }
        if (continueVideo != null) {
            continueCard.setVisibility(View.VISIBLE);
            continueName.setText(continueVideo.name);
            thumbs.load(continueThumb, continueVideo);
            int pct = continueVideo.durationMs > 0
                    ? (int) (continueVideo.resumeMs * 100 / continueVideo.durationMs) : 0;
            continueProgress.setProgress(Math.max(1, Math.min(100, pct)));
            btnContinue.setText("Resume " + Format.time(continueVideo.resumeMs));
        } else {
            continueCard.setVisibility(View.GONE);
        }

        emptyLibrary.setVisibility(currentTab == TAB_HOME && sorted.isEmpty() ? View.VISIBLE : View.GONE);
        if (currentTab == TAB_PRIVATE) refreshVaultList();
    }

    // ---- VideoAdapter.Callbacks ----
    @Override
    public void onPlay(Video v) {
        if (v.vault) {
            if (!vault.isUnlocked()) {
                toast("Unlock the private vault first");
                selectTab(TAB_PRIVATE);
                return;
            }
        }
        PlayerActivity.launch(this, v);
    }

    @Override
    public void onFavouriteChanged(Video v, boolean favourite) {
        refreshAll();
        toast(favourite ? "Added to favourites" : "Removed from favourites");
    }

    @Override
    public void onVaultExport(Video v) {
        pendingExport = v;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("video/*");
        String name = v.name;
        if (!name.contains(".")) name += ".mp4";
        i.putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(Intent.createChooser(i, "Export decrypted video"), REQ_EXPORT_VAULT);
        } catch (Exception e) {
            toast("No file picker available");
        }
    }

    @Override
    public void onVaultDelete(Video v) {
        new AlertDialog.Builder(this)
                .setTitle("Delete private video?")
                .setMessage("Permanently delete \"" + v.name + "\" and its encrypted file? This cannot be undone.")
                .setPositiveButton("Delete", (d, w) -> {
                    io.execute(() -> {
                        try {
                            vault.deleteVideo(v.vaultId);
                            runOnUiThread(() -> {
                                refreshVaultList();
                                toast("Encrypted video deleted");
                            });
                        } catch (Exception e) {
                            runOnUiThread(() -> toast("Delete failed: " + e.getMessage()));
                        }
                    });
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    @Override
    public void onImportToVault(Video v) {
        if (!vault.hasPin()) {
            toast("Create a vault PIN first");
            selectTab(TAB_PRIVATE);
            return;
        }
        if (!vault.isUnlocked()) {
            toast("Unlock the private vault first");
            selectTab(TAB_PRIVATE);
            return;
        }
        doImportVault(Collections.singletonList(v.uri), Collections.singletonList(v));
    }

    private void browseFiles() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("video/*");
        try {
            startActivityForResult(Intent.createChooser(i, "Choose a video"), REQ_BROWSE_FILE);
        } catch (Exception e) {
            toast("No file picker available");
        }
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (result != RESULT_OK || data == null) return;
        if (req == REQ_IMPORT_VAULT) {
            List<Uri> uris = new ArrayList<>();
            if (data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                    uris.add(data.getClipData().getItemAt(i).getUri());
                }
            } else if (data.getData() != null) {
                uris.add(data.getData());
            }
            doImportVault(uris, null);
        } else if (req == REQ_EXPORT_VAULT && data.getData() != null && pendingExport != null) {
            final Uri dest = data.getData();
            final Video item = pendingExport;
            ProgressDialog pd = ProgressDialog.show(this, "Exporting", "Decrypting " + item.name + "…", true, false);
            io.execute(() -> {
                OutputStream out = null;
                try {
                    out = getContentResolver().openOutputStream(dest);
                    if (out == null) throw new java.io.IOException("Cannot open destination");
                    vault.exportVideo(item.vaultId, out);
                    runOnUiThread(() -> {
                        pd.dismiss();
                        toast("Exported decrypted video successfully");
                    });
                } catch (Exception e) {
                    runOnUiThread(() -> {
                        pd.dismiss();
                        toast("Export failed: " + e.getMessage());
                    });
                } finally {
                    if (out != null) try {
                        out.close();
                    } catch (Exception ignored) {
                    }
                }
            });
        } else if (req == REQ_BROWSE_FILE && data.getData() != null) {
            Uri uri = data.getData();
            Video v = new Video();
            v.uri = uri;
            v.name = queryDisplayName(uri);
            v.id = Math.abs(uri.toString().hashCode());
            v.thumbKey = "sa_" + v.id;
            PlayerActivity.launch(this, v);
        }
    }

    private void doImportVault(List<Uri> uris, List<Video> known) {
        if (uris.isEmpty()) return;
        if (!vault.isUnlocked()) {
            toast("Vault is locked");
            return;
        }
        ProgressDialog pd = ProgressDialog.show(this, "Encrypting",
                "Importing " + uris.size() + " video(s) into private vault…", true, false);
        io.execute(() -> {
            int ok = 0;
            String lastError = null;
            for (int i = 0; i < uris.size(); i++) {
                try {
                    Video info = known != null && i < known.size() ? known.get(i) : findVideoByUri(uris.get(i));
                    if (info == null) {
                        info = new Video();
                        info.name = queryDisplayName(uris.get(i));
                    }
                    vault.importVideo(uris.get(i), info);
                    ok++;
                } catch (Exception e) {
                    lastError = e.getMessage();
                }
            }
            final int count = ok;
            final String err = lastError;
            runOnUiThread(() -> {
                pd.dismiss();
                refreshVaultList();
                if (count > 0) toast(count + " video(s) encrypted and stored privately");
                else toast("Import failed" + (err != null ? ": " + err : ""));
            });
        });
    }

    private Video findVideoByUri(Uri uri) {
        for (Video v : allVideos) if (uri.equals(v.uri)) return v;
        return null;
    }

    private String queryDisplayName(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int i = c.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME);
                if (i >= 0) return c.getString(i);
            }
        } catch (Exception ignored) {
        }
        String last = uri.getLastPathSegment();
        return last != null ? last : "Video";
    }

    // ---- Private vault UI ----
    private void refreshVaultGate() {
        if (!vault.hasPin()) {
            pinGate.setVisibility(View.VISIBLE);
            vaultContent.setVisibility(View.GONE);
            pinTitle.setText("Create Your Vault PIN");
            pinSubtitle.setText("Videos are encrypted with AES-256-GCM protected by Android Keystore.");
            pinConfirm.setVisibility(View.VISIBLE);
            btnPinAction.setText("Create PIN");
            pinNote.setText("Your PIN is never stored in plain text. Vault locks automatically when the app backgrounds.");
            pinInput.setText("");
            pinConfirm.setText("");
        } else if (!vault.isUnlocked()) {
            pinGate.setVisibility(View.VISIBLE);
            vaultContent.setVisibility(View.GONE);
            pinTitle.setText("Unlock Private Vault");
            pinSubtitle.setText("Enter your PIN to decrypt and access your private videos.");
            pinConfirm.setVisibility(View.GONE);
            btnPinAction.setText("Unlock");
            pinNote.setText("Encrypted with AES-256-GCM · Android Keystore. PIN cannot be recovered.");
            pinInput.setText("");
        } else {
            pinGate.setVisibility(View.GONE);
            vaultContent.setVisibility(View.VISIBLE);
            refreshVaultList();
        }
    }

    private void refreshVaultList() {
        vaultVideos = sortVideos(vault.listVideos());
        vaultAdapter.setItems(filter(vaultVideos));
        emptyVault.setVisibility(vaultVideos.isEmpty() ? View.VISIBLE : View.GONE);
    }

    private void handlePinAction() {
        String pin = pinInput.getText().toString().trim();
        if (!vault.hasPin()) {
            String confirm = pinConfirm.getText().toString().trim();
            if (pin.length() < 4 || pin.length() > 8) {
                toast("PIN must be 4 to 8 digits");
                return;
            }
            if (!pin.equals(confirm)) {
                toast("PINs do not match");
                pinConfirm.setText("");
                return;
            }
            try {
                vault.setupPin(pin);
                pinInput.setText("");
                pinConfirm.setText("");
                refreshVaultGate();
                toast("Encrypted vault created");
            } catch (Exception e) {
                toast("Could not create vault: " + e.getMessage());
            }
        } else {
            if (vault.verifyPin(pin)) {
                pinInput.setText("");
                refreshVaultGate();
                toast("Vault unlocked");
            } else {
                pinInput.setText("");
                toast("Incorrect PIN");
            }
        }
    }

    private void openChangePinDialog() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(24, 12, 24, 12);
        EditText oldPin = new EditText(this);
        oldPin.setHint("Current PIN");
        oldPin.setInputType(android.text.InputType.TYPE_CLASS_NUMBER | android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        EditText newPin = new EditText(this);
        newPin.setHint("New PIN (4–8 digits)");
        newPin.setInputType(android.text.InputType.TYPE_CLASS_NUMBER | android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        EditText confirm = new EditText(this);
        confirm.setHint("Confirm new PIN");
        confirm.setInputType(android.text.InputType.TYPE_CLASS_NUMBER | android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        box.addView(oldPin);
        box.addView(newPin);
        box.addView(confirm);
        new AlertDialog.Builder(this)
                .setTitle("Change vault PIN")
                .setView(box)
                .setPositiveButton("Change", (d, w) -> {
                    String o = oldPin.getText().toString().trim();
                    String n = newPin.getText().toString().trim();
                    String c = confirm.getText().toString().trim();
                    if (n.length() < 4 || n.length() > 8 || !n.equals(c)) {
                        toast("New PINs must match and be 4–8 digits");
                        return;
                    }
                    try {
                        vault.changePin(o, n);
                        toast("PIN changed");
                    } catch (Exception e) {
                        toast(e.getMessage());
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    // ---- Menus ----
    private void openSortDialog() {
        String[] labels = {"Date added (newest)", "Name (A–Z)", "Longest duration", "Largest size"};
        String[] modes = {LibraryStore.SORT_DATE, LibraryStore.SORT_NAME,
                LibraryStore.SORT_DURATION, LibraryStore.SORT_SIZE};
        int cur = 0;
        for (int i = 0; i < modes.length; i++) if (modes[i].equals(store.sortMode())) cur = i;
        new AlertDialog.Builder(this)
                .setTitle("Sort videos")
                .setSingleChoiceItems(labels, cur, (d, which) -> {
                    store.setSortMode(modes[which]);
                    refreshAll();
                    toast("Sorted by " + labels[which]);
                    d.dismiss();
                })
                .show();
    }

    private void openSettingsDialog() {
        String[] items = {
                "Sort order…",
                "Default subtitle size…",
                "Default subtitle position…",
                "Remember playback position: " + (store.rememberPosition() ? "On" : "Off"),
                "Browse a video file (SAF)",
                "Clear thumbnail cache",
                "Clear watch history",
                vault.hasPin() ? "Change vault PIN…" : "Create vault PIN",
                "About AJ Video Player"
        };
        new AlertDialog.Builder(this)
                .setTitle("Settings")
                .setItems(items, (d, which) -> {
                    switch (which) {
                        case 0: openSortDialog(); break;
                        case 1: openSubtitleSizeDialog(); break;
                        case 2: openSubtitlePositionDialog(); break;
                        case 3:
                            store.setRememberPosition(!store.rememberPosition());
                            toast("Resume positions " + (store.rememberPosition() ? "enabled" : "disabled"));
                            break;
                        case 4: browseFiles(); break;
                        case 5:
                            thumbs.clearCache();
                            refreshAll();
                            toast("Thumbnail cache cleared");
                            break;
                        case 6:
                            store.clearHistory();
                            refreshAll();
                            toast("History cleared");
                            break;
                        case 7:
                            selectTab(TAB_PRIVATE);
                            if (vault.hasPin() && vault.isUnlocked()) openChangePinDialog();
                            break;
                        case 8:
                            new AlertDialog.Builder(this)
                                    .setTitle("AJ Video Player 1.0")
                                    .setMessage("Premium offline cinema for Android.\n\n"
                                            + "• Local MediaStore / SAF library\n"
                                            + "• Hardware-accelerated platform playback\n"
                                            + "• External SRT & embedded subtitles\n"
                                            + "• AES-256-GCM encrypted vault backed by Android Keystore\n\n"
                                            + "No internet access, accounts, ads or subscriptions. All data stays on this device.")
                                    .setPositiveButton("OK", null)
                                    .show();
                            break;
                    }
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void openSubtitleSizeDialog() {
        String[] labels = {"Small", "Medium", "Large", "Extra large"};
        float[] scales = {0.75f, 1.0f, 1.35f, 1.75f};
        new AlertDialog.Builder(this)
                .setTitle("Default subtitle size")
                .setSingleChoiceItems(labels, 1, (d, which) -> {
                    store.setSubtitleScale(scales[which]);
                    toast("Subtitle size: " + labels[which]);
                    d.dismiss();
                })
                .show();
    }

    private void openSubtitlePositionDialog() {
        String[] labels = {"Bottom", "Centre", "Top"};
        new AlertDialog.Builder(this)
                .setTitle("Default subtitle position")
                .setSingleChoiceItems(labels, store.subtitlePosition(), (d, which) -> {
                    store.setSubtitlePosition(which);
                    toast("Subtitle position: " + labels[which]);
                    d.dismiss();
                })
                .show();
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onBackPressed() {
        if (searchBar.getVisibility() == View.VISIBLE) {
            searchBar.setVisibility(View.GONE);
            query = "";
            searchEdit.setText("");
            refreshAll();
        } else if (openFolder != null) {
            openFolder = null;
            selectTab(TAB_FOLDERS);
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        io.shutdownNow();
        super.onDestroy();
    }
}
