package ng.aj.internet;

import java.io.*;
import java.util.*;

class Checks {

  static int n;

  static void check(boolean pass) {
    if (!pass) throw new AssertionError("Check " + (n + 1));
    n++;
  }

  public static void main(String[] args) throws Exception {
    check(Logic.rate(1000000, 1000000000) == 8);
    check(Logic.jitter(new double[] { 12, 18, 15, 24 }) == 6);
    for (String s : new String[] {
      "http://example.org",
      "https://example.org:65536",
      "https://user@example.org",
      "https://host/path",
      "https://example.org?x=y",
      "",
      "https://a#b",
    }) {
      try {
        Logic.endpoint(s);
        throw new AssertionError();
      } catch (IllegalArgumentException expected) {
        n++;
      }
    }
    check(Logic.endpoint(Probe.DEFAULT + "/").equals(Probe.DEFAULT));
    check(Logic.valid(7, 3));
    check(!Logic.valid(Double.NaN, 3));
    check(!Logic.valid(7, 181));
    check("MTN".equals(Logic.provider("MTN NG")));
    check("9mobile".equals(Logic.provider("T2mobile")));
    check("Glo".equals(Logic.provider("Globacom")));
    check("Airtel".equals(Logic.provider("AIRTEL NG")));
    check(Logic.generation(13).equals("4G"));
    check(Logic.generation(20).equals("5G"));
    check(Logic.generation(3).equals("3G"));
    check(Logic.generation(1).equals("2G"));
    check(Logic.advice(false, false, false, true, -1, 0, -1, -1, 0).contains("airplane"));
    check(Logic.advice(true, true, false, true, 12000000, 0, 20, 1, 5).contains("10 MB"));
    check(Logic.advice(true, true, false, true, 1000, 0, 501, 1, 5).contains("DNS"));
    check(Logic.advice(true, true, false, true, 1000, 0, 5, 1, 5).contains("half"));
    for (boolean lite : new boolean[] { true, false }) {
      Probe p = new Probe(args[0]);
      List<String> stages = new ArrayList<>();
      p.run(lite, (s, v) -> stages.add(s));
      check(stages.size() >= 6 && stages.get(stages.size() - 1).startsWith("Uploading"));
      check(p.ping > 0 && p.jitter >= 0 && p.dns >= 0);
      check(p.down > 0 && p.up > 0);
    }
    Probe p = new Probe(args[0]);
    try {
      p.transfer(0, false);
      throw new AssertionError();
    } catch (IOException expected) {
      check(expected.getMessage().contains("400"));
    }
    try {
      p.run(true, (s, v) -> p.cancel());
      throw new AssertionError();
    } catch (InterruptedIOException expected) {
      n++;
    }
    try {
      new Probe("https://127.0.0.1:1").run(true, (s, v) -> {});
      throw new AssertionError();
    } catch (IOException expected) {
      n++;
    }
    try {
      Probe.read(new ByteArrayInputStream(new byte[10]), 9);
      throw new AssertionError();
    } catch (IOException expected) {
      n++;
    }
    System.out.println(n + " checks passed");
  }
}
