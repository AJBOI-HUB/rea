"""Exercise Store's actual SQL on host SQLite, not the Android binding."""
import pathlib
import re
import sqlite3

source = pathlib.Path('app/src/main/java/ng/aj/internet/Store.java').read_text()
queries = re.findall(r'"((?:CREATE TABLE|INSERT OR REPLACE|SELECT body)[^"]+)"', source)
create, insert, select = queries
with sqlite3.connect(':memory:') as db:
    db.execute(create)
    db.executemany(insert, [('spot', '1', 'venue'), ('test', '1', 'first'), ('test', '2', 'next'), ('test', '1', 'update')])
    assert db.execute(select, ('test', -1)).fetchall() == [('next',), ('update',)]
    assert db.execute(select, ('test', 1)).fetchall() == [('next',)]
    assert db.execute(select, ('spot', 1)).fetchall() == [('venue',)]
    assert not db.execute(select, ("' OR 1=1 --", -1)).fetchall()
print('SQLite schema, replacement, order, limit, isolation and binding passed')
