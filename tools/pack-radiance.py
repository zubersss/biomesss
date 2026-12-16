"""Repack verified Colab BMRT data in place of the older per-biome BMWP download."""
from pathlib import Path
from zipfile import ZipFile
import hashlib, json, gzip, struct, sys
import numpy as np

assets = Path(__file__).resolve().parents[1] / 'site/assets/aaa'
def delta(data, stride):
    a = np.frombuffer(data, dtype=np.uint8).copy()
    a[stride:] -= a[:-stride]
    return a.tobytes()

with ZipFile(sys.argv[1]) as archive:
    report = json.loads(archive.read('lighting.json'))
    assert report['source'] == '2d5a09575ce309298a8a5aaea6383ac4229f3ad6'
    for biome in ['snow', 'prairie', 'desert', 'jungle']:
        name = 'radiance_' + biome + '.raw'
        raw = archive.read(name)
        assert hashlib.sha256(raw).hexdigest() == report['sha256'][name]
        assert struct.unpack_from('<4s6I',raw) == (b'BMRT',1,512,1024,32,9216,3072)
        assert raw[40:56].rstrip(b'\0') == biome.encode()
        end = 64 + 8 * (512**2 + 1024**2)
        assert len(raw) == end + 4 * 32**3
        base = gzip.decompress((assets / f'worldpack_{biome}.bin.gz').read_bytes())
        tag, ver, flags, gi, wind, layers, lut = struct.unpack_from('<4s6I', base)
        assert tag == b'BMWP' and flags & 16 and (ver, gi, wind, layers, lut) == (2,1024,512,4,32)
        start = 64 + 8 * gi**2
        body = (raw[:4] + struct.pack('<I',2) + raw[8:64] + delta(raw[64:end],8) +
                delta(raw[end:],4) + base[start:start + wind**2 * layers * 4])
        packed = gzip.compress(body, compresslevel=6, mtime=0)
        (assets / f'radiance_{biome}.bin.gz').write_bytes(packed)
        print(biome, len(packed), 'bytes')
    (Path(__file__).parent / 'colab/results/lighting.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf8',newline='\n')
