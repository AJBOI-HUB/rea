package ng.aj.internet;

import static android.Manifest.permission.*;
import static ng.aj.internet.Store.data;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.net.*;
import android.os.*;
import android.provider.Settings;
import android.telephony.*;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public class Main extends Activity {

  static final int CYAN = 0xff59e3ff,
    WHITE = 0xfff1f7ff,
    MUTE = 0xffa0b5ce,
    BLUE = 0xff2164ef;
  static final String[] tabs = { "Home", "Discover", "Data Saver", "Intelligence", "Settings" },
    providers = { "MTN", "Airtel", "Glo", "9mobile" };
  static final int[] icons = {
    R.drawable.tab0,
    R.drawable.tab1,
    R.drawable.tab2,
    R.drawable.tab3,
    R.drawable.tab4,
  };
  Store store;
  SharedPreferences prefs;
  ConnectivityManager cm;
  ExecutorService pool = Executors.newFixedThreadPool(3);
  ScrollView scroll;
  LinearLayout body, bar;
  int page, losses, epoch;
  boolean registered;
  Probe task;
  Network testNet;
  String status = "",
    operator,
    type,
    signal;
  boolean online, cell;
  Dial dial;
  TextView phase, connection, advisor;
  Button start;
  List<JSONObject> tests;
  Discover discover;
  Saver saver;

  String endpoint() {
    return prefs.getString("host", Probe.DEFAULT);
  }

  boolean lite() {
    return prefs.getBoolean("lite", true);
  }

  int dp(float v) {
    return Math.round(v * getResources().getDisplayMetrics().density);
  }

  static String f(double n) {
    return String.format(Locale.US, "%.1f", n);
  }

  static String date(long t) {
    return java.text.DateFormat.getDateTimeInstance(2, 3).format(new Date(t));
  }

  static String mb(long n) {
    return n < 0 ? "Unavailable" : String.format(Locale.US, "%.2f MB", n / 1e6);
  }

  void toast(String s) {
    Toast.makeText(this, s, Toast.LENGTH_LONG).show();
  }

  void ui(Runnable r) {
    runOnUiThread(() -> {
      if (!isDestroyed() && !isFinishing()) r.run();
    });
  }

  void launch(Intent i, int code) {
    try {
      if (code == 0) startActivity(i);
      else startActivityForResult(i, code);
    } catch (Exception e) {
      toast("No compatible app or setting available.");
    }
  }

  void link(String url) {
    launch(new Intent(Intent.ACTION_VIEW, Uri.parse(url)), 0);
  }

  void confirm(String title, String msg, Runnable r) {
    new AlertDialog.Builder(this)
      .setTitle(title)
      .setMessage(msg)
      .setNegativeButton("Cancel", null)
      .setPositiveButton("Continue", (d, i) -> r.run())
      .show();
  }

  GradientDrawable bg(int a, int b, int radius) {
    GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] { a, b });
    d.setCornerRadius(dp(radius));
    return d;
  }

  LinearLayout box(ViewGroup parent, boolean row) {
    LinearLayout l = new LinearLayout(this);
    l.setOrientation(row ? 0 : 1);
    if (parent != null) parent.addView(l, -1, -2);
    return l;
  }

  LinearLayout card() {
    LinearLayout l = box(body, false);
    GradientDrawable d = bg(0xff122540, 0xff0b162a, 20);
    d.setStroke(dp(1), 0xff20354f);
    l.setBackground(d);
    l.setPadding(dp(16), dp(12), dp(16), dp(14));
    ((LinearLayout.LayoutParams) l.getLayoutParams()).bottomMargin = dp(14);
    return l;
  }

  TextView text(ViewGroup parent, String s, int size, int color) {
    TextView t = new TextView(this);
    t.setText(s);
    t.setTextColor(color);
    t.setTextSize(size);
    t.setPadding(0, dp(4), 0, dp(5));
    t.setLineSpacing(dp(2), 1);
    if (color != MUTE) t.setTypeface(Typeface.create("sans-serif-medium", 0));
    parent.addView(t, -1, -2);
    return t;
  }

  TextView title(ViewGroup p, String s) {
    return text(p, s, 18, WHITE);
  }

  TextView note(ViewGroup p, String s) {
    return text(p, s, 14, MUTE);
  }

  TextView tag(ViewGroup p, String s) {
    TextView t = text(p, s, 11, CYAN);
    t.setLetterSpacing(.12f);
    return t;
  }

  Button btn(LinearLayout p, String label, Runnable r) {
    Button b = new Button(this);
    b.setText(label);
    b.setAllCaps(false);
    b.setTextColor(WHITE);
    b.setTextSize(14);
    b.setMinHeight(dp(48));
    b.setBackground(
      new RippleDrawable(
        android.content.res.ColorStateList.valueOf(0x4059e3ff),
        bg(0xff1b395f, 0xff173051, 14),
        null
      )
    );
    b.setOnClickListener(v -> r.run());
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
    lp.topMargin = dp(8);
    p.addView(b, lp);
    return b;
  }

  void primary(Button b) {
    b.setBackground(
      new RippleDrawable(
        android.content.res.ColorStateList.valueOf(0x55ffffff),
        bg(0xff1951eb, 0xff007fb7, 14),
        null
      )
    );
  }

  EditText field(LinearLayout p, String hint) {
    EditText e = new EditText(this);
    e.setHint(hint);
    e.setHintTextColor(MUTE);
    e.setTextColor(WHITE);
    e.setSingleLine();
    e.setTextSize(15);
    e.setFilters(new InputFilter[] { new InputFilter.LengthFilter(160) });
    p.addView(e, -1, -2);
    return e;
  }

  void toggle(LinearLayout p, String label, String key, boolean def) {
    Switch s = new Switch(this);
    s.setText(label);
    s.setTextColor(WHITE);
    s.setChecked(prefs.getBoolean(key, def));
    s.setMinHeight(dp(52));
    s.setOnCheckedChangeListener((v, on) -> {
      prefs.edit().putBoolean(key, on).apply();
      if (key.equals("black")) show(page);
    });
    p.addView(s, -1, -2);
  }

  protected void onCreate(Bundle state) {
    super.onCreate(state);
    prefs = getSharedPreferences("prefs", 0);
    store = new Store(getApplicationContext());
    cm = getSystemService(ConnectivityManager.class);
    discover = new Discover(this);
    saver = new Saver(this);
    LinearLayout root = box(null, false);
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      root.setOnApplyWindowInsetsListener((v, insets) -> {
        Insets i = insets.getInsets(
          WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()
        );
        v.setPadding(i.left, i.top, i.right, i.bottom);
        return WindowInsets.CONSUMED;
      });
    } else root.setFitsSystemWindows(true);
    root.setBackgroundColor(0xff060c19);
    scroll = new ScrollView(this);
    root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
    body = box(scroll, false);
    body.setPadding(dp(17), dp(18), dp(17), dp(18));
    bar = box(root, true);
    bar.setPadding(0, dp(10), 0, dp(6));
    setContentView(root);
    show(state == null ? 0 : state.getInt("tab"));
  }

  protected void onSaveInstanceState(Bundle b) {
    super.onSaveInstanceState(b);
    b.putInt("tab", page);
  }

  void show(int tab) {
    epoch++;
    page = tab;
    bar.removeAllViews();
    body.removeAllViews();
    scroll.scrollTo(0, 0);
    scroll.setBackground(
      prefs.getBoolean("black", false) ? new ColorDrawable(Color.BLACK) : bg(0xff0d2040, 0xff040914, 0)
    );
    for (int i = 0; i < 5; i++) {
      final int k = i,
        color = tab == i ? CYAN : MUTE;
      LinearLayout item = box(null, false);
      item.setGravity(Gravity.CENTER);
      bar.addView(item, new LinearLayout.LayoutParams(0, -2, 1));
      ImageView icon = new ImageView(this);
      icon.setImageResource(icons[k]);
      icon.setColorFilter(color);
      item.addView(icon, dp(23), dp(23));
      TextView t = text(item, tabs[i], 11, color);
      t.setGravity(Gravity.CENTER);
      t.setMaxLines(2);
      item.setSelected(k == page);
      item.setOnClickListener(v -> show(k));
    }
    LinearLayout logo = box(body, true);
    logo.setGravity(Gravity.CENTER_VERTICAL);
    ImageView mark = new ImageView(this);
    mark.setImageResource(R.drawable.logo);
    logo.addView(mark, dp(27), dp(27));
    tag(logo, "   INTERNET INTELLIGENCE");
    TextView h = text(body, tab == 0 ? "Network overview" : tabs[tab], 27, WHITE);
    h.setPadding(0, dp(9), 0, dp(16));
    tests = store.list("test", 100);
    readNetwork();
    switch (tab) {
      case 0:
        home();
        break;
      case 1:
        discover.render();
        break;
      case 2:
        saver.render();
        break;
      case 3:
        new Reports(this).render();
        break;
      case 4:
        settings();
    }
    body.setAlpha(.35f);
    body.animate().alpha(1).setDuration(180).start();
  }

  boolean granted(String p) {
    return checkSelfPermission(p) == 0;
  }

  void readNetwork() {
    NetworkCapabilities n = cm.getNetworkCapabilities(cm.getActiveNetwork());
    online = n != null && n.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    cell = false;
    operator = "";
    signal = "Signal unavailable";
    type = "Offline";
    if (n == null) return;
    if (n.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) type = "VPN";
    else if (n.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
      type = "Wi-Fi";
      int s = n.getSignalStrength();
      if (s < 0 && s > -150) signal = s + " dBm";
    } else if (n.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
      type = "Mobile";
      cell = true;
      try {
        TelephonyManager tm = getSystemService(TelephonyManager.class);
        int sub = SubscriptionManager.getDefaultDataSubscriptionId();
        if (sub >= 0) tm = tm.createForSubscriptionId(sub);
        operator = Logic.provider(tm.getNetworkOperatorName());
        if (granted(READ_PHONE_STATE)) type = Logic.generation(tm.getDataNetworkType());
        SignalStrength s = tm.getSignalStrength();
        if (s != null) signal = "Signal level " + s.getLevel() + "/4";
      } catch (RuntimeException ignored) {}
    } else type = n.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) ? "Ethernet" : "Other";
  }

  String network() {
    return cell ? (operator.isEmpty() ? "Mobile" : operator) : type;
  }

  String networkLine() {
    return (
      (online ? "●   Online" : type.equals("Offline") ? "○   Offline" : "○   Internet unconfirmed") +
      "   /   " +
      type +
      (operator.isEmpty() ? "" : "   ·   " + operator) +
      "\n" +
      signal +
      "   ·   " +
      losses +
      " default link losses this session"
    );
  }

  String advice() {
    double dns = -1,
      down = -1,
      best = 0;
    for (JSONObject t : tests)
      if (network().equals(t.optString("network"))) {
        if (down < 0) {
          dns = t.optDouble("dns");
          down = t.optDouble("down");
        }
        best = Math.max(best, t.optDouble("down"));
      }
    return Logic.advice(
      online,
      cm.isActiveNetworkMetered(),
      discover.nearby(),
      lite(),
      saver.today,
      losses,
      dns,
      down,
      best
    );
  }

  void home() {
    LinearLayout l = card();
    connection = text(l, networkLine(), 14, WHITE);
    dial = new Dial(this);
    l.addView(dial, -1, dp(200));
    phase = tag(l, "");
    phase.setGravity(Gravity.CENTER);
    JSONObject last = tests.isEmpty() ? null : tests.get(0);
    dial.set(task != null || last == null ? -1 : last.optDouble("down"));
    LinearLayout row = box(l, true);
    String[] labels = { "↓ Down", "↑ Up", "Latency" };
    String[] keys = { "down", "up", "ping" };
    for (int i = 0; i < 3; i++) {
      LinearLayout q = box(null, false);
      row.addView(q, new LinearLayout.LayoutParams(0, -2, 1));
      text(q, labels[i], 12, MUTE).setGravity(17);
      text(q, last == null ? "—" : f(last.optDouble(keys[i])), 20, WHITE).setGravity(17);
      text(q, i == 2 ? "ms" : "Mbps", 12, MUTE).setGravity(17);
    }
    if (last != null) note(
      l,
      "Last result   ·   " +
        last.optString("network") +
        "   ·   " +
        date(last.optLong("time")) +
        "\nJitter " +
        f(last.optDouble("jitter")) +
        " ms   ·   DNS " +
        f(last.optDouble("dns")) +
        " ms"
    );
    start = btn(l, "", this::analyze);
    primary(start);
    progress();
    note(
      l,
      (lite() ? "0.63" : "5") +
        " MB payload + overhead   ·   " +
        Uri.parse(endpoint()).getHost() +
        "\nHTTP estimates • packet loss not measured"
    );
    LinearLayout a = card();
    tag(a, "SMART ADVISOR");
    advisor = text(a, advice(), 16, WHITE);
    TextView used = note(a, "Checking AJ usage…");
    saver.load(() -> {
      used.setText("AJ today   ·   " + mb(saver.today));
      advisor.setText(advice());
    });
    btn(a, "View history & compare plans  →", () -> show(3));
    if (cell && !granted(READ_PHONE_STATE)) btn(a, "Identify mobile generation", this::phone);
  }

  void progress() {
    if (page != 0) return;
    phase.setText(
      task == null
        ? status.isEmpty()
          ? tests.isEmpty()
            ? "READY TO TEST"
            : "LAST DOWNLOAD"
          : status
        : status
    );
    start.setText(task == null ? "CONNECTIVITY ANALYSIS" : "Stop analysis");
  }

  void analyze() {
    if (task != null) {
      stop("Stopped");
      return;
    }
    testNet = cm.getActiveNetwork();
    if (testNet == null) {
      toast("Offline. Connect to a network and retry.");
      return;
    }
    readNetwork();
    String net = network(),
      kind = type,
      level = signal;
    boolean light = lite();
    Probe p = new Probe(endpoint());
    task = p;
    status = "Resolving DNS";
    progress();
    dial.set(-1);
    pool.execute(() -> {
      try {
        p.run(light, (s, v) ->
          ui(() -> {
            if (task == p) {
              status = s;
              progress();
              if (page == 0) dial.set(v);
            }
          })
        );
        ui(() -> {
          if (task != p) return;
          if (!testNet.equals(cm.getActiveNetwork())) {
            stop("Network changed • retry");
            return;
          }
          long time = System.currentTimeMillis();
          task = null;
          try {
            store.save(
              "test",
              "" + time,
              data(
                "time",
                time,
                "network",
                net,
                "type",
                kind,
                "signal",
                level,
                "down",
                p.down,
                "up",
                p.up,
                "ping",
                p.ping,
                "jitter",
                p.jitter,
                "dns",
                p.dns,
                "server",
                p.host,
                "light",
                light,
                "sessionLosses",
                losses
              )
            );
            status = "LAST DOWNLOAD";
            if (page == 0 || page == 3) show(page);
            else toast("Analysis saved");
          } catch (RuntimeException e) {
            stop("Could not save result");
          }
        });
      } catch (Exception ex) {
        ui(() -> {
          if (task == p) stop("Test failed • check server or connection");
        });
      }
    });
  }

  void stop(String s) {
    if (task != null) task.cancel();
    task = null;
    status = s;
    if (page == 0) {
      progress();
      dial.set(tests.isEmpty() ? -1 : tests.get(0).optDouble("down"));
    } else toast(s);
  }

  final ConnectivityManager.NetworkCallback callback = new ConnectivityManager.NetworkCallback() {
    public void onLost(Network n) {
      ui(() -> {
        losses++;
        if (task != null && n.equals(testNet)) stop("Network interrupted");
        refresh();
      });
    }

    public void onCapabilitiesChanged(Network n, NetworkCapabilities c) {
      ui(() -> refresh());
    }
  };

  void refresh() {
    readNetwork();
    if (page == 0) {
      connection.setText(networkLine());
      advisor.setText(advice());
    }
  }

  protected void onStart() {
    super.onStart();
    try {
      cm.registerDefaultNetworkCallback(callback);
      registered = true;
    } catch (RuntimeException ex) {
      toast("Live network callbacks unavailable");
    }
    refresh();
  }

  protected void onStop() {
    discover.cleanup();
    if (registered) cm.unregisterNetworkCallback(callback);
    registered = false;
    if (task != null) stop("Stopped in background");
    super.onStop();
  }

  protected void onDestroy() {
    discover.cleanup();
    pool.shutdownNow();
    store.close();
    super.onDestroy();
  }

  void phone() {
    confirm(
      "Mobile generation",
      "Phone state lets Android report the data radio type. AJ does not read phone numbers. Decline to keep the generic Mobile label.",
      () -> requestPermissions(new String[] { READ_PHONE_STATE }, 2)
    );
  }

  public void onRequestPermissionsResult(int id, String[] p, int[] result) {
    super.onRequestPermissionsResult(id, p, result);
    if (result.length == 0 || result[0] != 0) {
      toast("Permission declined. Manual search and basic tests still work.");
      return;
    }
    if (id == 1) discover.locate();
    else if (id == 3) allowAlerts(true);
    else refresh();
  }

  void allowAlerts(boolean enabled) {
    prefs.edit().putBoolean("notify", enabled).apply();
    if (!enabled) getSystemService(NotificationManager.class).cancel(7);
    show(4);
  }

  void notifyUsage(String day) {
    if (
      !prefs.getBoolean("notify", false) ||
      day.equals(prefs.getString("notified", "")) ||
      (Build.VERSION.SDK_INT >= 33 && !granted(POST_NOTIFICATIONS))
    ) return;
    NotificationManager n = getSystemService(NotificationManager.class);
    if (!n.areNotificationsEnabled()) return;
    n.createNotificationChannel(
      new NotificationChannel("usage", "Usage alerts", NotificationManager.IMPORTANCE_DEFAULT)
    );
    n.notify(
      7,
      new Notification.Builder(this, "usage")
        .setSmallIcon(R.drawable.tab2)
        .setContentTitle("AJ high data usage")
        .setContentText("AJ used at least 10 MB today. Try lighter tests.")
        .setAutoCancel(true)
        .setContentIntent(
          PendingIntent.getActivity(this, 0, new Intent(this, Main.class), PendingIntent.FLAG_IMMUTABLE)
        )
        .build()
    );
    prefs.edit().putString("notified", day).apply();
  }

  void settings() {
    LinearLayout l = card();
    tag(l, "PREFERENCES");
    toggle(l, "True black theme", "black", false);
    toggle(l, "Light tests", "lite", true);
    toggle(l, "Load map tiles on Discover", "tiles", false);
    toggle(l, "High usage in-app alerts", "alerts", true);
    boolean notify = prefs.getBoolean("notify", false);
    note(
      l,
      "Optional notification once a day if AJ has used at least 10 MB when you open Home or Data Saver. No scheduled transfers."
    );
    btn(l, notify ? "Disable usage notifications" : "Enable usage notifications", () -> {
      if (!notify && Build.VERSION.SDK_INT >= 33 && !granted(POST_NOTIFICATIONS)) requestPermissions(
        new String[] { POST_NOTIFICATIONS },
        3
      );
      else allowAlerts(!notify);
    });
    if (notify) btn(l, "Android notification settings", () ->
      launch(
        new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(
          Settings.EXTRA_APP_PACKAGE,
          getPackageName()
        ),
        0
      )
    );
    LinearLayout srv = card();
    title(srv, "Test server");
    note(
      srv,
      "Use a trusted HTTPS origin with compatible /__down and /__up routes. Never enter keys or credentials. Leave blank to reset."
    );
    EditText e = field(srv, Probe.DEFAULT);
    e.setText(endpoint());
    btn(srv, "Save endpoint", () -> {
      try {
        String s = e.getText().toString().trim();
        prefs
          .edit()
          .putString("host", s.isEmpty() ? Probe.DEFAULT : Logic.endpoint(s))
          .apply();
        e.setText(endpoint());
        toast("Server saved");
      } catch (Exception x) {
        toast("Use https://host with no path or credentials.");
      }
    });
    LinearLayout privacy = card();
    title(privacy, "Privacy & permissions");
    btn(privacy, "Privacy policy", () ->
      new AlertDialog.Builder(this)
        .setTitle("Your information")
        .setMessage(
          "AJ keeps test results, usage summaries, preferences and saved coordinates locally. No accounts, ads, analytics or passwords. Phone state is optional for radio type. Usage access enables device totals only. Approximate location is optional.\n\nTests send generated bytes to the chosen endpoint. Search uses Android geocoding and sends an area to Overpass. Optional tiles send map areas to OpenStreetMap and cache locally. These services see your IP. Directions, plan links and sharing open external apps subject to their own policies.\n\nExports include saved places. Deleting app data does not remove files you exported, shared images or Android system usage records."
        )
        .setPositiveButton("Close", null)
        .show()
    );
    btn(privacy, "Mobile radio permission", this::phone);
    btn(privacy, "Manage Android permissions", () ->
      launch(
        new Intent(
          Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
          Uri.parse("package:" + getPackageName())
        ),
        0
      )
    );
    btn(privacy, "Export personal report", this::export);
    btn(privacy, "Clear app data", () ->
      confirm(
        "Delete AJ data?",
        "Permanently erase history, saved places, cache and settings. AJ will close.",
        () -> {
          if (!getSystemService(ActivityManager.class).clearApplicationUserData()) toast(
            "Use Android Settings → Storage → Clear data"
          );
        }
      )
    );
    LinearLayout about = card();
    tag(about, "ABOUT   /   1.0");
    title(about, "AJ INTERNET INTELLIGENCE");
    note(
      about,
      "CONNECT SMARTER. SPEND LESS. STAY CONNECTED.\nIndependent network tools. No free mobile data generation or unauthorized access."
    );
  }

  void export() {
    launch(
      new Intent(Intent.ACTION_CREATE_DOCUMENT)
        .setType("application/json")
        .addCategory(Intent.CATEGORY_OPENABLE)
        .putExtra(Intent.EXTRA_TITLE, "AJ-report.json"),
      10
    );
  }

  protected void onActivityResult(int code, int result, Intent i) {
    super.onActivityResult(code, result, i);
    if (code == 13 && page == 2) {
      show(2);
      return;
    }
    if (result != RESULT_OK || i == null || i.getData() == null) return;
    Uri uri = i.getData();
    if (!"content".equals(uri.getScheme())) {
      toast("Choose a document provider");
      return;
    }
    if (code == 11) saver.compress(uri);
    if (code == 10) pool.execute(() -> {
      try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
        JSONObject report = new JSONObject();
        for (String k : new String[] { "test", "spot", "usage" })
          report.put(k, new JSONArray(store.list(k, -1)));
        report.put("preferences", new JSONObject(prefs.getAll()));
        out.write(report.toString(2).getBytes("UTF-8"));
        ui(() -> toast("Report written"));
      } catch (Exception ex) {
        ui(() -> toast("Export failed. Check free space."));
      }
    });
  }
}
