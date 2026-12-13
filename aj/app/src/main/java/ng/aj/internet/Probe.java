package ng.aj.internet;

import java.io.*;
import java.net.*;
import java.util.*;
import java.util.function.*;

class Probe {

  static final String DEFAULT = "https://speed.cloudflare.com";

  static HttpURLConnection open(String url) throws IOException {
    HttpURLConnection c = (HttpURLConnection) URI.create(url).toURL().openConnection();
    c.setRequestProperty("User-Agent", "AJInternetIntelligence/1.0 (https://github.com/AJBOI-HUB/rea)");
    c.setConnectTimeout(8000);
    c.setReadTimeout(12000);
    c.setInstanceFollowRedirects(false);
    return c;
  }

  static byte[] read(InputStream in, int max) throws IOException {
    try (InputStream src = in; ByteArrayOutputStream b = new ByteArrayOutputStream()) {
      byte[] buf = new byte[16384];
      int n;
      while ((n = src.read(buf)) != -1) {
        if (n + b.size() > max) throw new IOException("Response too large");
        b.write(buf, 0, n);
      }
      return b.toByteArray();
    }
  }

  volatile boolean cancelled;
  volatile HttpURLConnection active;
  double down, up, ping, jitter, dns;
  final String host;

  Probe(String url) {
    host = Logic.endpoint(url);
  }

  void check() throws IOException {
    if (cancelled) throw new InterruptedIOException();
  }

  void cancel() {
    cancelled = true;
    HttpURLConnection c = active;
    if (c != null) new Thread(c::disconnect).start();
  }

  long transfer(int size, boolean post) throws IOException {
    return transfer(size, post, null);
  }

  // Report from actual received bytes; socket writes do not prove reception upstream.
  long transfer(int size, boolean post, BiConsumer<String, Double> progress) throws IOException {
    byte[] buf = new byte[16384];
    if (post) new Random().nextBytes(buf);
    HttpURLConnection c = open(host + (post ? "/__up" : "/__down?bytes=" + size));
    active = c;
    try {
      check();
      c.setUseCaches(false);
      c.setRequestProperty("Accept-Encoding", "identity");
      if (post) {
        c.setDoOutput(true);
        c.setFixedLengthStreamingMode(size);
        c.setRequestProperty("Content-Type", "application/octet-stream");
      }
      long start = System.nanoTime();
      if (post) try (OutputStream out = c.getOutputStream()) {
        for (int i = 0; i < size; i += buf.length) {
          check();
          out.write(buf, 0, Math.min(size - i, buf.length));
        }
      }
      int status = c.getResponseCode();
      if (status < 200 || status >= 300) throw new IOException("HTTP " + status);
      int count = 0;
      long previous = start;
      try (InputStream in = c.getInputStream()) {
        int n;
        while ((n = in.read(buf)) != -1) {
          check();
          count += n;
          long now = System.nanoTime();
          if (progress != null && now - previous > 180000000L && count <= size) {
            progress.accept(
              "Downloading   " + (100L * count) / size + "%",
              Logic.rate(count, now - start)
            );
            previous = now;
          }
          if (count > (post ? 65536 : size)) throw new IOException("Unexpected response");
        }
      }
      if (!post && count != size) throw new IOException("Incomplete transfer");
      return System.nanoTime() - start;
    } finally {
      active = null;
      c.disconnect();
    }
  }

  void run(boolean lite, BiConsumer<String, Double> show) throws IOException {
    long t = System.nanoTime();
    InetAddress.getAllByName(URI.create(host).getHost());
    dns = (System.nanoTime() - t) / 1e6;
    double[] times = new double[4];
    for (int i = 0; i < 4; i++) {
      show.accept("Latency   " + (i + 1) + " / 4", -1d);
      times[i] = transfer(1, false) / 1e6;
      ping += times[i] / 4;
    }
    jitter = Logic.jitter(times);
    int size = lite ? 500000 : 4000000;
    show.accept("Downloading", -1d);
    down = Logic.rate(size, transfer(size, false, show));
    show.accept("Uploading • dial shows download", down);
    up = Logic.rate(size / 4, transfer(size / 4, true));
    check();
  }
}
