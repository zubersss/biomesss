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

def valley(name):
    with ZipFile(sys.argv[2]) as w:
        report = json.loads(w.read('valley-wind.json'))
        assert report['source'] == '2d5a09575ce309298a8a5aaea6383ac4229f3ad6'
        data = w.read(name)
        assert hashlib.sha256(data).hexdigest() == report['sha256'][name]
        width = 512**2 * 4
        half = width + 3 * 256**2 * 4
        assert len(data) == 2*half
        # Both ground layers in the GPU field, upper six slices sampled by
        # the pilot and wake simulation on the CPU.
        return (delta(data[:width] + data[half:half+width],4),
                delta(data[width:half] + data[half+width:],4),report)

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
        if len(sys.argv)>2:
            low,high,stats = valley(f'wind_{biome}.bin')
            # Continue the delta chain from the final world texel so the
            # browser decodes all three ground fields in one pass.
            first_field = base[start:start+wind**2*4]
            last = np.frombuffer(first_field,dtype=np.uint8).reshape(-1,4).sum(axis=0,dtype=np.uint8)
            encoded = first_field + (np.frombuffer(low[:4],dtype=np.uint8)-last).tobytes() + low[4:] + high
            version = 3
        else:
            encoded = base[start:start+wind**2*layers*4]
            version = 2
        if len(sys.argv)>3:
            with ZipFile(sys.argv[3]) as sun:
                path = f'sunpath_{biome}.bin'
                report_sun = json.loads(sun.read('sunpath.json'))
                profile = sun.read(path)
                assert report_sun['source']==report['source']
                assert hashlib.sha256(profile).hexdigest()==report_sun['sha256'][path]
                assert len(profile)==512**2+1024**2
                encoded += profile
                version = 4
        body = (raw[:4] + struct.pack('<I',version) + raw[8:64] + delta(raw[64:end],8) +
                delta(raw[end:],4) + encoded)
        packed = gzip.compress(body, compresslevel=6, mtime=0)
        (assets / f'radiance_{biome}.bin.gz').write_bytes(packed)
        print(biome, len(packed), 'bytes')
    (Path(__file__).parent / 'colab/results/lighting.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf8',newline='\n')
    if len(sys.argv)>2:
        (Path(__file__).parent / 'colab/results/valley-wind.json').write_text(json.dumps(stats, indent=2)+'\n',encoding='utf8',newline='\n')
    if len(sys.argv)>3:
        (Path(__file__).parent / 'colab/results/sunpath.json').write_text(json.dumps(report_sun,indent=2)+'\n',encoding='utf8',newline='\n')
