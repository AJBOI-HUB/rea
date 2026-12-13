package ng.aj.internet;

import java.net.*;
import java.util.*;

final class Logic {

  static String endpoint(String s) {
    URI u = URI.create(s.trim());
    if (
      !"https".equals(u.getScheme()) ||
      u.getHost() == null ||
      u.getPort() == 0 ||
      u.getPort() > 65535 ||
      u.getUserInfo() != null ||
      u.getQuery() != null ||
      u.getFragment() != null ||
      (!u.getPath().isEmpty() && !u.getPath().equals("/"))
    ) throw new IllegalArgumentException();
    return "https://" + u.getAuthority();
  }

  static double rate(long bytes, long nanos) {
    return (bytes * 8000d) / Math.max(1, nanos);
  }

  static double jitter(double[] samples) {
    double j = 0;
    for (int i = 1; i < samples.length; i++) j += Math.abs(samples[i] - samples[i - 1]);
    return j / (samples.length - 1);
  }

  static String provider(String name) {
    String s = name.toLowerCase(Locale.ROOT);
    if (s.contains("mtn")) return "MTN";
    if (s.contains("airtel")) return "Airtel";
    if (s.contains("glo")) return "Glo";
    if (s.contains("9mobile") || s.contains("etisalat") || s.contains("t2mobile")) return "9mobile";
    return name;
  }

  static String generation(int t) {
    switch (t) {
      case 20:
        return "5G";
      case 13:
      case 19:
        return "4G";
      case 1:
      case 2:
      case 4:
      case 7:
      case 11:
      case 16:
        return "2G";
      case 3:
      case 5:
      case 6:
      case 8:
      case 9:
      case 10:
      case 12:
      case 14:
      case 15:
      case 17:
        return "3G";
      default:
        return "Mobile";
    }
  }

  static boolean valid(double lat, double lon) {
    return Math.abs(lat) <= 85 && Math.abs(lon) <= 180;
  }

  static String advice(
    boolean online,
    boolean metered,
    boolean nearby,
    boolean lite,
    long usage,
    int losses,
    double dns,
    double down,
    double best
  ) {
    if (!online) return "Check airplane mode or sign in to the Wi-Fi portal, then retry.";
    if (losses > 1) return "Repeated network changes. Stay in one spot and recheck the signal.";
    if (
      dns > 400
    ) return "Slow DNS lookup. Check Private DNS settings and repeat before switching networks.";
    if (
      metered && nearby
    ) return "There’s a hotspot near your last search. Confirm access and trust with the venue before switching.";
    if (usage >= 10000000) return "AJ has used at least 10 MB today. Limit repeat tests and map loads.";
    if (
      down > 0 && down < best / 2
    ) return "Below half your recent best on this network. Try a different spot or test later.";
    if (down > 0 && down < 3) return "Try 360p video and pause large downloads until speeds improve.";
    if (metered) return lite
      ? "Keep autoplay off on this metered link. Compare data plans before renewing."
      : "Enable light tests to spend less data on this metered connection.";
    return down < 0
      ? "Run an analysis to check transfer rates, latency and DNS."
      : "Use this unmetered connection for offline downloads and updates.";
  }
}
