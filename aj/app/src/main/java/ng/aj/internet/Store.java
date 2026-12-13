package ng.aj.internet;

import android.content.*;
import android.database.Cursor;
import android.database.sqlite.*;
import java.util.*;
import org.json.*;

final class Store extends SQLiteOpenHelper {

  Store(Context context) {
    super(context, "aj.db", null, 1);
  }

  public void onCreate(SQLiteDatabase db) {
    db.execSQL("CREATE TABLE records(kind TEXT, id TEXT, body TEXT NOT NULL, PRIMARY KEY(kind,id))");
  }

  public void onUpgrade(SQLiteDatabase db, int oldV, int newV) {
    throw new IllegalStateException();
  }

  void save(String kind, String id, JSONObject value) {
    getWritableDatabase().execSQL("INSERT OR REPLACE INTO records VALUES(?,?,?)", new Object[] {
      kind,
      id,
      value.toString(),
    });
  }

  void remove(String kind, String id) {
    getWritableDatabase().delete("records", "kind=? AND id=?", new String[] { kind, id });
  }

  List<JSONObject> list(String kind, int max) {
    List<JSONObject> rows = new ArrayList<>();
    try (
      Cursor c = getReadableDatabase().rawQuery(
        "SELECT body FROM records WHERE kind=? ORDER BY id DESC LIMIT ?",
        new String[] { kind, "" + max }
      )
    ) {
      while (c.moveToNext())
        try {
          rows.add(new JSONObject(c.getString(0)));
        } catch (JSONException ignored) {}
    }
    return rows;
  }

  static JSONObject data(Object... pairs) {
    JSONObject j = new JSONObject();
    try {
      for (int i = 0; i < pairs.length; i += 2) j.put((String) pairs[i], pairs[i + 1]);
    } catch (JSONException e) {
      throw new IllegalArgumentException(e);
    }
    return j;
  }
}
