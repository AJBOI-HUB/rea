package ng.aj.internet;

import static android.Manifest.permission.ACCESS_COARSE_LOCATION;
import static ng.aj.internet.Main.*;
import static ng.aj.internet.Store.data;

import android.app.AlertDialog;
import android.content.*;
import android.location.*;
import android.net.Uri;
import android.os.*;
import android.widget.*;
import java.net.*;
import java.util.*;
import org.json.*;

class Discover {

  Main m;
  double lat = 9.08,
    lon = 7.4;
  int zoom = 12;
  Location me;
  MapView map;
  List<JSONObject> results = new ArrayList<>(),
    saved;
  String message = "Start with a place name, map centre or coordinates. No automatic scans.";
  TextView status, centre;
  LinearLayout list;
  boolean busy;
  LocationManager manager;
  LocationListener listener;
  Handler timer = new Handler(Looper.getMainLooper());

  Discover(Main m) {
    this.m = m;
    manager = m.getSystemService(LocationManager.class);
  }

  String coord(double a, double b) {
    return String.format(Locale.US, "%.5f, %.5f", a, b);
  }

  void render() {
    LinearLayout l = m.card();
    m.tag(l, "PUBLIC WI-FI   /   3 KM");
    m.note(
      l,
      "Place names use Android geocoding. Search shares your chosen area with Overpass. Confirm public access and any fees with the venue."
    );
    EditText field = m.field(l, "Town, area or latitude, longitude");
    m.primary(m.btn(l, "Search for hotspots", () -> search(field.getText().toString().trim())));
    m.btn(l, "Use approximate location", () -> {
      if (m.granted(ACCESS_COARSE_LOCATION)) locate();
      else m.confirm(
        "Find nearby places",
        "Approximate location centres the map and searches the surrounding area. You can enter a town instead.",
        () -> m.requestPermissions(new String[] { ACCESS_COARSE_LOCATION }, 1)
      );
    });
    status = m.note(l, message);
    LinearLayout geo = m.card();
    m.title(geo, "Hotspot explorer");
    centre = m.note(geo, "");
    map = new MapView(this);
    geo.addView(map, -1, m.dp(244));
    m.note(geo, "Drag to pan • tap a pin for details\nBlue: device   /   Cyan: found   /   Gold: saved");
    TextView credit = m.text(geo, "© OpenStreetMap contributors · ODbL ↗", 13, CYAN);
    credit.setOnClickListener(v -> m.link("https://www.openstreetmap.org/copyright"));
    LinearLayout row = m.box(geo, true);
    for (int step : new int[] { -1, 1 }) {
      Button b = m.btn(row, step < 0 ? "− Zoom" : "+ Zoom", () -> {
        zoom = Math.max(4, Math.min(18, zoom + step));
        update();
      });
      b.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
    }
    if (!map.tiles) m.btn(geo, "Load streets from OpenStreetMap", () -> {
      map.tiles = true;
      map.invalidate();
    });
    m.btn(geo, "Search map centre", () -> search(""));
    m.btn(geo, "Add verified place at centre", this::add);
    list = m.box(m.body, false);
    update();
  }

  void update() {
    centre.setText(coord(lat, lon) + "   ·   z" + zoom);
    status.setText(message);
    saved = m.store.list("spot", -1);
    map.invalidate();
    list.removeAllViews();
    section("Saved on device", saved);
    section("Search results", results);
  }

  double distance(JSONObject o) {
    float[] d = new float[1];
    Location.distanceBetween(lat, lon, o.optDouble("lat"), o.optDouble("lon"), d);
    return d[0] / 1000;
  }

  boolean nearby() {
    for (JSONObject o : results) if (distance(o) < 3) return true;
    return false;
  }

  void section(String name, List<JSONObject> items) {
    m.title(list, name + "   /   " + items.size());
    if (items.isEmpty()) m.note(
      list,
      name.startsWith("Saved")
        ? "Save a result or verify a public venue yourself."
        : "No reports here yet. Coverage is incomplete."
    );
    items.sort(Comparator.comparingDouble(this::distance));
    for (JSONObject o : items) {
      Button b = m.btn(
        list,
        o.optString("name") + "   ·   " + f(distance(o)) + " km from centre\n" + o.optString("access"),
        () -> detail(o)
      );
      b.setMaxLines(3);
    }
  }

  void detail(JSONObject o) {
    String id = o.optString("id");
    boolean stored = false;
    for (JSONObject s : saved) if (id.equals(s.optString("id"))) stored = true;
    boolean remove = stored;
    String point = coord(o.optDouble("lat"), o.optDouble("lon"));
    new AlertDialog.Builder(m)
      .setTitle(o.optString("name"))
      .setMessage(
        point +
          "\n" +
          o.optString("access") +
          "\n" +
          o.optString("source") +
          "\nLast verified: " +
          o.optString("verified")
      )
      .setPositiveButton(remove ? "Remove" : "Save", (d, i) -> {
        if (remove) m.store.remove("spot", id);
        else m.store.save("spot", id, o);
        update();
      })
      .setNegativeButton("Directions", (d, i) ->
        m.link("https://www.google.com/maps/dir/?api=1&destination=" + Uri.encode(point))
      )
      .setNeutralButton("Centre", (d, i) -> {
        lat = o.optDouble("lat");
        lon = o.optDouble("lon");
        zoom = 16;
        update();
        m.scroll.smoothScrollTo(0, ((android.view.View) map.getParent()).getTop());
      })
      .show();
  }

  void add() {
    LinearLayout form = m.box(null, false);
    form.setPadding(45, 10, 45, 10);
    m.note(
      form,
      "Only record a venue where you confirmed public access. Stored locally, not published. Never enter passwords.\n" +
        coord(lat, lon)
    );
    EditText name = m.field(form, "Public venue name");
    Spinner spinner = new Spinner(m);
    spinner.setAdapter(
      new ArrayAdapter<String>(m, android.R.layout.simple_spinner_dropdown_item, new String[] {
        "Open",
        "Registration required",
        "Restricted",
      })
    );
    form.addView(spinner);
    new AlertDialog.Builder(m)
      .setTitle("Verified by me")
      .setView(form)
      .setPositiveButton("Confirm & save", (d, i) -> {
        String s = name.getText().toString().trim();
        if (s.isEmpty()) {
          m.toast("A venue name is required");
          return;
        }
        String id = UUID.randomUUID().toString();
        m.store.save(
          "spot",
          id,
          data(
            "id",
            id,
            "name",
            s,
            "access",
            spinner.getSelectedItem(),
            "lat",
            lat,
            "lon",
            lon,
            "source",
            "Personal confirmation",
            "verified",
            date(System.currentTimeMillis())
          )
        );
        update();
      })
      .setNegativeButton("Cancel", null)
      .show();
  }

  void cleanup() {
    timer.removeCallbacksAndMessages(null);
    if (listener != null) try {
      manager.removeUpdates(listener);
    } catch (RuntimeException ignored) {}
    listener = null;
  }

  void locate() {
    if (busy || listener != null) return;
    status.setText("Locating…");
    try {
      listener = new LocationListener() {
        public void onLocationChanged(Location loc) {
          cleanup();
          if (m.page != 1) return;
          me = loc;
          lat = loc.getLatitude();
          lon = loc.getLongitude();
          zoom = 13;
          search("");
        }

        public void onProviderDisabled(String s) {}

        public void onProviderEnabled(String s) {}

        public void onStatusChanged(String s, int i, Bundle b) {}
      };
      manager.requestSingleUpdate(LocationManager.NETWORK_PROVIDER, listener, Looper.getMainLooper());
      timer.postDelayed(this::unavailable, 15000);
    } catch (Exception e) {
      unavailable();
    }
  }

  void unavailable() {
    cleanup();
    status.setText("Location unavailable. Try a town or coordinates.");
  }

  void search(String input) {
    if (busy) {
      m.toast("Search already running");
      return;
    }
    busy = true;
    double a = lat,
      b = lon;
    message = "Searching OpenStreetMap…";
    status.setText(message);
    m.pool.execute(() -> {
      try {
        double x = a,
          y = b;
        if (!input.isEmpty()) {
          String[] parts = input.split(",");
          if (parts.length == 2 && input.matches("[0-9., +\\-]+")) {
            x = Double.parseDouble(parts[0]);
            y = Double.parseDouble(parts[1]);
          } else {
            List<Address> places = new Geocoder(m).getFromLocationName(input, 1);
            if (places == null || places.isEmpty()) throw new IllegalArgumentException();
            x = places.get(0).getLatitude();
            y = places.get(0).getLongitude();
          }
        }
        if (!Logic.valid(x, y)) throw new IllegalArgumentException();
        double cx = x,
          cy = y;
        m.ui(() -> {
          lat = cx;
          lon = cy;
          zoom = 13;
          results.clear();
          update();
        });
        String q =
          "[out:json][timeout:10];nwr(around:3000," +
          x +
          "," +
          y +
          ")[internet_access=wlan][name][access!~\"^(no|private)$\"];out center 40;";
        HttpURLConnection c = Probe.open(
          "https://overpass-api.de/api/interpreter?data=" + URLEncoder.encode(q, "UTF-8")
        );
        JSONObject response;
        try {
          response = new JSONObject(new String(Probe.read(c.getInputStream(), 1000000), "UTF-8"));
        } finally {
          c.disconnect();
        }
        JSONArray arr = response.getJSONArray("elements");
        List<JSONObject> found = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
          JSONObject o = arr.getJSONObject(i),
            pos = o.has("center") ? o.getJSONObject("center") : o,
            t = o.getJSONObject("tags");
          double la = pos.getDouble("lat"),
            lo = pos.getDouble("lon");
          if (!Logic.valid(la, lo)) continue;
          String access = t.optString("access"),
            fee = t.optString("internet_access:fee");
          String label =
            "customers".equals(access) || "yes".equals(fee)
              ? "Restricted / possible fee"
              : "no".equals(fee)
                ? "Reported free • login unknown"
                : "Access unverified";
          String id = o.getString("type") + "/" + o.getLong("id");
          found.add(
            data(
              "id",
              id,
              "name",
              t.getString("name"),
              "lat",
              la,
              "lon",
              lo,
              "access",
              label,
              "source",
              "OpenStreetMap • " + id,
              "verified",
              t.optString("check_date:internet_access", "Unknown")
            )
          );
        }
        m.ui(() -> {
          busy = false;
          results = found;
          message = found.isEmpty()
            ? "No mapped venues returned. Add a confirmed place or search elsewhere."
            : found.size() + " mapped venues • access not guaranteed";
          update();
        });
      } catch (Exception e) {
        m.ui(() -> {
          busy = false;
          message =
            e instanceof IllegalArgumentException
              ? "Place not found. Try latitude, longitude."
              : "Search unavailable. Check connectivity or try coordinates. Saved places remain accessible.";
          status.setText(message);
        });
      }
    });
  }
}
