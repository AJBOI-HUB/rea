package ng.aj.internet;

import static java.lang.Math.*;

import android.graphics.*;
import android.util.LruCache;
import android.view.*;
import java.io.*;
import java.net.*;
import java.util.*;
import org.json.JSONObject;

class MapView extends View {

  final Discover d;
  final Main m;
  final int size;
  boolean tiles, drag;
  float tx, ty;
  Paint pen = new Paint(3);
  LruCache<String, Bitmap> cache = new LruCache<>(24);
  Set<String> pending = new HashSet<>(),
    failed = new HashSet<>();

  MapView(Discover d) {
    super(d.m);
    this.d = d;
    m = d.m;
    size = m.dp(256);
    tiles = m.prefs.getBoolean("tiles", false);
  }

  double world() {
    return size * (double) (1 << d.zoom);
  }

  double x(double lon) {
    return (world() * (lon + 180)) / 360;
  }

  double y(double lat) {
    return (world() * (1 - log(tan(PI / 4 + toRadians(lat) / 2)) / PI)) / 2;
  }

  float px(double lon) {
    return (float) (x(lon) - x(d.lon) + getWidth() / 2);
  }

  float py(double lat) {
    return (float) (y(lat) - y(d.lat) + getHeight() / 2);
  }

  void load(String key) {
    if (pending.size() > 10 || failed.contains(key) || !pending.add(key)) return;
    m.pool.execute(() -> {
      try {
        File dir = new File(m.getCacheDir(), "map");
        dir.mkdirs();
        File f = new File(dir, key.replace('/', '_'));
        Bitmap image = BitmapFactory.decodeFile(f.getPath());
        if (image == null || System.currentTimeMillis() - f.lastModified() > 604800000L) {
          HttpURLConnection c = Probe.open("https://tile.openstreetmap.org/" + key + ".png");
          try {
            if (image != null) c.setIfModifiedSince(f.lastModified());
            if (c.getResponseCode() == 304) f.setLastModified(System.currentTimeMillis());
            else {
              byte[] bytes = Probe.read(c.getInputStream(), 512000);
              Bitmap decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
              if (decoded == null) throw new IOException();
              image = decoded;
              try (FileOutputStream out = new FileOutputStream(f)) {
                out.write(bytes);
              }
              File[] all = dir.listFiles();
              if (all != null && all.length > 180) {
                Arrays.sort(all, Comparator.comparingLong(File::lastModified));
                for (int j = 0; j < all.length - 160; j++) all[j].delete();
              }
            }
          } finally {
            c.disconnect();
          }
        }
        cache.put(key, image);
        m.ui(() -> {
          pending.remove(key);
          invalidate();
        });
      } catch (Exception e) {
        m.ui(() -> {
          pending.remove(key);
          failed.add(key);
          invalidate();
        });
      }
    });
  }

  void pin(Canvas c, double lat, double lon, int color) {
    float a = px(lon),
      b = py(lat);
    pen.setColor(0xff041028);
    c.drawCircle(a, b, m.dp(8), pen);
    pen.setColor(color);
    c.drawCircle(a, b, m.dp(6), pen);
  }

  protected void onDraw(Canvas c) {
    c.drawColor(0xff071329);
    pen.setColor(0xff1c3352);
    for (int i = 0; i < getWidth(); i += m.dp(32)) c.drawLine(i, 0, i, getHeight(), pen);
    for (int i = 0; i < getHeight(); i += m.dp(32)) c.drawLine(0, i, getWidth(), i, pen);
    double left = x(d.lon) - getWidth() / 2,
      top = y(d.lat) - getHeight() / 2;
    boolean missing = false;
    if (tiles) for (
      int a = max(0, (int) (left / size));
      a * size < left + getWidth() && a < 1 << d.zoom;
      a++
    ) for (int b = max(0, (int) (top / size)); b * size < top + getHeight() && b < 1 << d.zoom; b++) {
      String key = d.zoom + "/" + a + "/" + b;
      Bitmap image = cache.get(key);
      if (image == null) {
        missing = true;
        if (!drag) load(key);
      } else {
        int xx = (int) (a * size - left),
          yy = (int) (b * size - top);
        c.drawBitmap(image, null, new Rect(xx, yy, xx + size, yy + size), pen);
      }
    }
    for (JSONObject o : d.results) pin(c, o.optDouble("lat"), o.optDouble("lon"), Main.CYAN);
    for (JSONObject o : d.saved) pin(c, o.optDouble("lat"), o.optDouble("lon"), 0xffffbf40);
    if (d.me != null) pin(c, d.me.getLatitude(), d.me.getLongitude(), Main.BLUE);
    float h = getWidth() / 2,
      v = getHeight() / 2;
    pen.setColor(0xffee4676);
    pen.setStrokeWidth(m.dp(2));
    c.drawLine(h - 18, v, h + 18, v, pen);
    c.drawLine(h, v - 18, h, v + 18, pen);
    pen.setTextSize(m.dp(12));
    pen.setColor(0xff071329);
    c.drawRect(0, 0, m.dp(218), m.dp(24), pen);
    pen.setColor(Main.WHITE);
    c.drawText(
      !tiles
        ? "Low data • pins only"
        : missing
          ? failed.isEmpty()
            ? "Loading map…"
            : "Some tiles unavailable"
          : "© OpenStreetMap contributors",
      m.dp(6),
      m.dp(17),
      pen
    );
  }

  public boolean onTouchEvent(MotionEvent e) {
    float a = e.getX(),
      b = e.getY();
    switch (e.getActionMasked()) {
      case 0:
        tx = a;
        ty = b;
        getParent().requestDisallowInterceptTouchEvent(true);
        return true;
      case 2:
        if (drag || hypot(tx - a, ty - b) > m.dp(6)) {
          drag = true;
          d.lon = max(-180, min(180, d.lon + (360 * (tx - a)) / world()));
          d.lat = max(
            -85,
            min(85, toDegrees(atan(sinh(PI * (1 - (2 * (y(d.lat) + ty - b)) / world())))))
          );
          tx = a;
          ty = b;
          invalidate();
        }
        return true;
      case 1:
      case 3:
        if (!drag && e.getActionMasked() == 1) {
          List<JSONObject> all = new ArrayList<>(d.saved);
          all.addAll(d.results);
          for (JSONObject o : all)
            if (hypot(px(o.optDouble("lon")) - a, py(o.optDouble("lat")) - b) < m.dp(16)) {
              d.detail(o);
              break;
            }
        }
        drag = false;
        d.update();
        return true;
    }
    return true;
  }
}
