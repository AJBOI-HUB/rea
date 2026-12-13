"""Check ZIP, DEX, ABI independence and Android resource alignment, not signing."""
import hashlib
import pathlib
import struct
import sys
import zipfile
import zlib

apk = pathlib.Path(sys.argv[1])
raw = apk.read_bytes()
with zipfile.ZipFile(apk) as archive:
    assert archive.testzip() is None
    assert 'AndroidManifest.xml' in archive.namelist()
    assert not any(path.startswith('lib/') for path in archive.namelist())
    res = archive.getinfo('resources.arsc')
    assert res.compress_type == zipfile.ZIP_STORED
    start = res.header_offset
    assert (start + 30 + sum(struct.unpack_from('<HH', raw, start + 26))) % 4 == 0
    dex = archive.read('classes.dex')
    assert dex.startswith(b'dex\n') and b'Lng/aj/internet/Main;' in dex
    assert zlib.adler32(dex[12:]) == struct.unpack_from('<I', dex, 8)[0]
    assert hashlib.sha1(dex[32:]).digest() == dex[12:32]
print('ZIP, resources, DEX and ABI checks passed')
print(len(raw), 'bytes, SHA-256:', hashlib.sha256(raw).hexdigest())
