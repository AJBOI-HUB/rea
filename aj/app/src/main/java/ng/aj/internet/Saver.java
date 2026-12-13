package ng.aj.internet;

import static ng.aj.internet.Main.*;

import android.app.usage.*;
import android.content.*;
import android.graphics.*;
import android.net.*;
import android.provider.*;
import android.widget.*;
import java.io.*;
import java.time.*;
import org.json.*;

class Saver {

  final Main m;
  long today = -1,
    month = -1,
    background = -1,
    device = -1;
  boolean loading;

  Saver(Main m) {
    this.m = m;
  }

  long midnight(LocalDate day) {
    return day.atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
  }

  long bytes(long start, long end, int state) {
    long sum = 0;
    NetworkStatsManager manager = m.getSystemService(NetworkStatsManager.class);
    for (int k : new int[] { ConnectivityManager.TYPE_MOBILE, ConnectivityManager.TYPE_WIFI })
      try (
        NetworkStats stats = manager.queryDetailsForUidTagState(
          k,
          null,
          start,
          end,
          android.os.Process.myUid(),
          NetworkStats.Bucket.TAG_NONE,
          state
        )
      ) {
        NetworkStats.Bucket b = new NetworkStats.Bucket();
        while (stats.hasNextBucket()) {
          stats.getNextBucket(b);
          sum += b.getRxBytes() + b.getTxBytes();
        }
      }
    return sum;
  }

  long[] usage(long start, long end) {
    long total = bytes(start, end, NetworkStats.Bucket.STATE_ALL);
    long bg = -1;
    try {
      bg = bytes(start, end, NetworkStats.Bucket.STATE_DEFAULT);
    } catch (RuntimeException unsupported) {}
    return new long[] { total, bg };
  }

  void load(Runnable done) {
    int id = m.epoch;
    boolean details = m.page == 2;
    m.pool.execute(() -> {
      LocalDate day = LocalDate.now();
      long now = System.currentTimeMillis();
      long[] daily = { -1, -1 };
      long monthly = -1,
        total = -1;
      java.util.List<JSONObject> rows = new java.util.ArrayList<>();
      try {
        daily = usage(midnight(day), now);
        rows.add(Store.data("date", day.toString(), "bytes", daily[0], "background", daily[1]));
        if (details) {
          monthly = bytes(midnight(day.withDayOfMonth(1)), now, NetworkStats.Bucket.STATE_ALL);
          for (int i = 1; i < 7; i++) {
            LocalDate d = day.minusDays(i);
            long[] past = usage(midnight(d), midnight(d.plusDays(1)));
            rows.add(Store.data("date", d.toString(), "bytes", past[0], "background", past[1]));
          }
          long sum = 0;
          for (int type : new int[] { 0, 1 }) {
            NetworkStats.Bucket b = m
              .getSystemService(NetworkStatsManager.class)
              .querySummaryForDevice(type, null, midnight(day), now);
            sum += b.getRxBytes() + b.getTxBytes();
          }
          total = sum;
        }
      } catch (Exception ignored) {}
      long[] result = { daily[0], daily[1], monthly, total };
      m.ui(() -> {
        if (id != m.epoch) return;
        today = result[0];
        if (today >= 10000000) m.notifyUsage(day.toString());
        background = result[1];
        month = result[2];
        device = result[3];
        try {
          for (JSONObject r : rows) m.store.save("usage", r.optString("date"), r);
        } catch (RuntimeException ex) {
          m.toast("Cannot store history");
        }
        done.run();
      });
    });
  }

  void render() {
    LinearLayout l = m.card();
    m.tag(l, "AJ   /   WI-FI + MOBILE");
    TextView amount = m.title(l, "Loading usage…"),
      info = m.note(
        l,
        "Android estimates can lag. Only complete time buckets may be counted. Background breakdown depends on Android support."
      );
    TextView alert = m.text(l, "", 14, CYAN);
    int uid = android.os.Process.myUid();
    long rx = TrafficStats.getUidRxBytes(uid),
      tx = TrafficStats.getUidTxBytes(uid);
    if (rx >= 0 && tx >= 0) m.note(l, "All links since boot   ·   ↓ " + mb(rx) + "  ↑ " + mb(tx));
    m.btn(l, "Refresh totals", () -> m.show(2));
    LinearLayout sys = m.card();
    m.title(sys, "Device totals");
    TextView deviceLabel = m.note(sys, "Checking access…");
    m.note(
      sys,
      "Optional Usage access lets AJ read device totals. Android grants broader access; AJ does not inspect individual apps."
    );
    m.btn(sys, "Manage usage access", () ->
      m.launch(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS), 13)
    );
    LinearLayout history = m.card();
    m.tag(history, "DAILY HISTORY   /   AJ");
    load(() -> {
      amount.setText(mb(today) + " today");
      info.append("\nMonth to date   ·   " + mb(month) + "\nBackground today   ·   " + mb(background));
      if (today >= 10000000 && m.prefs.getBoolean("alerts", true)) alert.setText(
        "High use • over 10 MB. Reduce tests and turn off map tiles."
      );
      else alert.setVisibility(8);
      deviceLabel.setText("Today   ·   " + mb(device));
      if (today < 0) m.note(history, "Usage records unavailable.");
      for (JSONObject r : m.store.list("usage", 14))
        m.note(history, r.optString("date") + "     " + mb(r.optLong("bytes")));
    });
    LinearLayout photo = m.card();
    m.title(photo, "Compress a photo");
    m.note(
      photo,
      "Make a JPEG up to 1280 px at 68% quality. Transparency becomes white. A new copy is saved to Pictures before sharing."
    );
    m.primary(
      m.btn(photo, "Choose an image", () ->
        m.launch(
          new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("image/*"),
          11
        )
      )
    );
    LinearLayout tips = m.card();
    m.title(tips, "Spend less data");
    m.toggle(tips, "Light tests", "lite", true);
    m.note(
      tips,
      "Turn off video autoplay, use reader mode, stream at 360p and download offline over trusted Wi-Fi. Android Data Saver limits background traffic on metered links."
    );
    m.btn(tips, "AJ background data settings", () ->
      m.launch(
        new Intent(
          Settings.ACTION_IGNORE_BACKGROUND_DATA_RESTRICTIONS_SETTINGS,
          Uri.parse("package:" + m.getPackageName())
        ),
        0
      )
    );
  }

  void compress(Uri uri) {
    if (loading) return;
    loading = true;
    m.toast("Compressing locally…");
    m.pool.execute(() -> {
      ContentResolver cr = m.getContentResolver();
      Uri dest = null;
      try {
        Bitmap src = ImageDecoder.decodeBitmap(ImageDecoder.createSource(cr, uri), (d, info, s) -> {
          int w = info.getSize().getWidth(),
            h = info.getSize().getHeight();
          double scale = Math.min(1, 1280d / Math.max(w, h));
          d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
          d.setTargetSize(Math.max(1, (int) (w * scale)), Math.max(1, (int) (h * scale)));
        });
        Bitmap target = Bitmap.createBitmap(src.getWidth(), src.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(target);
        c.drawColor(Color.WHITE);
        c.drawBitmap(src, 0, 0, null);
        src.recycle();
        ContentValues v = new ContentValues();
        v.put("_display_name", "AJ-" + System.currentTimeMillis() + ".jpg");
        v.put("mime_type", "image/jpeg");
        v.put("is_pending", 1);
        dest = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        try (OutputStream out = cr.openOutputStream(dest)) {
          if (!target.compress(Bitmap.CompressFormat.JPEG, 68, out)) throw new IOException();
        }
        target.recycle();
        v.clear();
        v.put("is_pending", 0);
        cr.update(dest, v, null, null);
        Uri output = dest;
        m.ui(() ->
          m.launch(
            Intent.createChooser(
              new Intent(Intent.ACTION_SEND)
                .setType("image/jpeg")
                .putExtra(Intent.EXTRA_STREAM, output)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),
              "Share JPEG"
            ),
            0
          )
        );
      } catch (Exception | OutOfMemoryError ex) {
        if (dest != null) try {
          cr.delete(dest, null, null);
        } catch (Exception ignored) {}
        m.ui(() -> m.toast("Image cannot be compressed. Check format and storage."));
      } finally {
        m.ui(() -> loading = false);
      }
    });
  }
}
