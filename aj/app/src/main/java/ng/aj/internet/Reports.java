package ng.aj.internet;

import static ng.aj.internet.Main.*;

import android.graphics.*;
import android.view.*;
import android.widget.*;
import java.util.*;
import org.json.*;

final class Reports {

  final Main m;

  Reports(Main m) {
    this.m = m;
  }

  static class Plan {

    int provider, price;
    double gb;
    String extra;

    Plan(int p, int cost, double allowance, String bonus) {
      provider = p;
      price = cost;
      gb = allowance;
      extra = bonus;
    }

    double unit() {
      return price / gb;
    }
  }

  static final String[] links = {
    "https://www.mtn.ng/data-plans-overview/",
    "https://www.airtel.com.ng/data/data_offers/data_plans",
    "https://www.gloworld.com/ng/glo-revised-data-bundles",
    "https://t2mobile.com.ng/",
  };

  void plans() {
    LinearLayout l = m.card();
    m.title(l, "30-day bundles");
    m.note(
      l,
      "Offline snapshot • prices and extras not live verified. Check eligibility with the provider. Ranked by main GB only; night and app bonuses excluded."
    );
    EditText budget = m.field(l, "Maximum price in ₦ (optional)");
    budget.setInputType(2);
    LinearLayout list = m.box(null, false);
    Runnable sort = () -> {
      int max;
      try {
        String s = budget.getText().toString();
        max = s.isEmpty() ? Integer.MAX_VALUE : Integer.parseInt(s);
      } catch (Exception e) {
        m.toast("Enter a valid naira amount");
        return;
      }
      list.removeAllViews();
      String bonus = "2 GB YouTube night + 200 MB social";
      Plan[] plans = {
        new Plan(0, 7500, 20, "Monthly"),
        new Plan(0, 9000, 25, "Monthly"),
        new Plan(0, 11000, 36, "Monthly"),
        new Plan(1, 6000, 18, bonus),
        new Plan(1, 8000, 25, bonus),
        new Plan(1, 10000, 35, bonus),
        new Plan(2, 1500, 2.2, "+3 GB night"),
        new Plan(2, 3000, 8.5, "+2 GB night"),
        new Plan(2, 5000, 14.5, "+2 GB night"),
        new Plan(2, 10000, 38, "+4 GB night"),
      };
      Arrays.sort(plans, Comparator.comparingDouble(Plan::unit));
      boolean first = true;
      for (Plan p : plans) {
        if (p.price > max) continue;
        if (first) m.tag(list, "LOWEST ₦ / GB IN THIS LIST");
        first = false;
        m.title(list, providers[p.provider] + "   ·   " + f(p.gb) + " GB   ·   ₦" + p.price);
        m.note(
          list,
          "₦" +
            f(p.unit()) +
            " / GB   ·   30 days\n" +
            p.extra +
            "\nSource reviewed 13 Dec 2026 • unverified"
        );
        m.btn(list, UriHost(links[p.provider]) + "  ↗", () -> m.link(links[p.provider]));
        m.text(list, "", 6, MUTE);
      }
      if (first) m.note(list, "No matching packages in this snapshot.");
    };
    m.btn(l, "Compare within budget", sort);
    l.addView(list, -1, -2);
    sort.run();
    m.note(l, "9mobile / T2 • comparable current offers unavailable.");
    m.btn(l, "Check T2 offers  ↗", () -> m.link(links[3]));
  }

  String UriHost(String s) {
    return android.net.Uri.parse(s).getHost();
  }

  void render() {
    LinearLayout l = m.card();
    m.tag(l, "PERSONAL BENCHMARKS");
    m.title(l, "Provider comparison");
    m.note(
      l,
      "Latest 100 tests • mobile means, not a national ranking. Different servers, payloads and locations affect results."
    );
    for (String p : providers) {
      double d = 0,
        u = 0,
        lat = 0;
      int n = 0;
      for (JSONObject t : m.tests)
        if (p.equals(t.optString("network"))) {
          n++;
          d += t.optDouble("down");
          u += t.optDouble("up");
          lat += t.optDouble("ping");
        }
      m.text(l, p + "    /    " + (n == 0 ? "No readings" : n + " tests"), 15, WHITE);
      if (n > 0) m.note(l, "↓ " + f(d / n) + "   ↑ " + f(u / n) + " Mbps   ·   " + f(lat / n) + " ms");
    }
    m.btn(l, "Export all records (JSON)", m::export);
    LinearLayout h = m.card();
    m.title(h, "Test history");
    if (m.tests.isEmpty()) m.note(h, "Run Connectivity Analysis from Home to start your timeline.");
    else {
      m.tag(h, "DOWNLOAD   /   OLDEST TO NEWEST");
      h.addView(
        new View(m) {
          protected void onDraw(Canvas c) {
            Paint p = new Paint(1);
            p.setShader(new LinearGradient(0, 0, 0, getHeight(), CYAN, BLUE, Shader.TileMode.CLAMP));
            double peak = .001;
            for (JSONObject t : m.tests) peak = Math.max(peak, t.optDouble("down"));
            float w = getWidth() / (float) m.tests.size();
            for (int i = 0; i < m.tests.size(); i++) {
              float x = getWidth() - (i + 1) * w;
              c.drawRoundRect(
                x + w * .1f,
                getHeight() * (float) (1 - m.tests.get(i).optDouble("down") / peak),
                x + w * .9f,
                getHeight(),
                4,
                4,
                p
              );
            }
          }
        },
        -1,
        m.dp(82)
      );
    }
    LinearLayout records = m.box(h, false);
    Button more = m.btn(h, "More readings", () -> {});
    Runnable load = () -> {
      int n = records.getChildCount();
      for (int i = n; i < Math.min(n + 5, m.tests.size()); i++) {
        JSONObject t = m.tests.get(i);
        LinearLayout item = m.box(records, false);
        m.text(item, t.optString("network") + "  ·  " + date(t.optLong("time")), 15, WHITE);
        m.note(
          item,
          "↓ " +
            f(t.optDouble("down")) +
            "   ↑ " +
            f(t.optDouble("up")) +
            " Mbps   /   " +
            f(t.optDouble("ping")) +
            " ms\nDNS " +
            f(t.optDouble("dns")) +
            " ms   ·   jitter " +
            f(t.optDouble("jitter")) +
            " ms\n" +
            t.optString("type") +
            "   ·   " +
            t.optString("signal") +
            "\n" +
            UriHost(t.optString("server")) +
            "   /   " +
            (t.optBoolean("light") ? "Light" : "Standard")
        );
      }
      if (records.getChildCount() >= m.tests.size()) more.setVisibility(8);
    };
    more.setOnClickListener(v -> load.run());
    load.run();
    plans();
  }
}
