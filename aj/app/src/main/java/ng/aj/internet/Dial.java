package ng.aj.internet;

import android.animation.*;
import android.graphics.*;
import android.view.*;
import java.util.Locale;

final class Dial extends View {

  Main m;
  Paint p = new Paint(3);
  double rate = -1;
  float sweep;
  ValueAnimator anim;

  Dial(Main m) {
    super(m);
    this.m = m;
  }

  void set(double value) {
    rate = value;
    setContentDescription(value < 0 ? "No measurement" : value + " megabits per second");
    if (anim != null) anim.cancel();
    anim = ValueAnimator.ofFloat(
      sweep,
      (float) (Math.min(1, Math.log10(1 + Math.max(0, value)) / 3) * 240)
    );
    anim.setDuration(680);
    anim.addUpdateListener(a -> {
      sweep = (float) a.getAnimatedValue();
      invalidate();
    });
    anim.start();
  }

  protected void onDraw(Canvas c) {
    float x = getWidth() / 2f,
      y = getHeight() * .63f,
      r = Math.min(x * .84f, y * .9f);
    c.translate(x, y);
    p.setStyle(Paint.Style.STROKE);
    p.setStrokeCap(Paint.Cap.ROUND);
    p.setStrokeWidth(m.dp(2));
    for (int i = 0; i <= 60; i++) {
      c.save();
      c.rotate(150 + i * 4);
      p.setColor(i * 4 <= sweep && rate >= 0 ? Main.CYAN : 0xff355374);
      c.drawLine(r, 0, r - m.dp(i % 5 == 0 ? 10 : 5), 0, p);
      c.restore();
    }
    r -= m.dp(20);
    p.setStrokeWidth(m.dp(8));
    p.setColor(0xff223a59);
    c.drawArc(-r, -r, r, r, 150, 240, false, p);
    p.setShader(new LinearGradient(-r, 0, r, 0, 0xff2265ff, Main.CYAN, Shader.TileMode.CLAMP));
    c.drawArc(-r, -r, r, r, 150, sweep, false, p);
    p.setShader(null);
    p.setStyle(Paint.Style.FILL);
    p.setTextAlign(Paint.Align.CENTER);
    p.setTextSize(r * .47f);
    p.setTypeface(Typeface.create("sans-serif-medium", 0));
    p.setColor(Color.WHITE);
    c.drawText(rate < 0 ? "—" : String.format(Locale.US, "%.1f", rate), 0, 0, p);
    p.setTextSize(m.dp(12));
    p.setColor(Main.CYAN);
    c.drawText("Mbps", 0, m.dp(23), p);
  }
}
