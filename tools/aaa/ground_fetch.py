"""ground_fetch.py -- downloads the scans a ground manifest names, so the pack can be built again from nothing.

    python3 -I tools/aaa/ground_fetch.py <manifest.json> <work_dir>

The manifest's "_sources" list says what to fetch and where it goes under <work_dir>:
    {"dir": "src/s0_Ground055S", "from": "ambientcg", "id": "Ground055S", "file": "Ground055S_1K-JPG.zip",
     "sha256": {"Ground055S_1K-JPG.zip": "..."}}
    {"dir": "src/s2_x", "from": "polyhaven", "id": "x", "res": "1k", "format": "jpg", "maps": ["Diffuse", "Rough", "AO"],
     "sha256": {"x_diff_1k.jpg": "...", ...}}
Only two libraries are allowed, both CC0 (public domain): Poly Haven (api.polyhaven.com for the list of files,
dl.polyhaven.org for the files) and ambientCG (ambientcg.com, which answers with a redirect to its storage host,
acg-download.struffelproductions.com when this was written). Only https is followed, at most three redirects, and
no file over 64 MB. EVERY downloaded file must match the sha256 the manifest pins for it: a file that does not is
deleted and counted as a problem (so a changed or swapped upload cannot reach the pack without a word); an entry
without a pin is a problem too, and the hash found is printed to be put in. Poly Haven's files are also checked
against the md5 its API gives. Each scan goes into its own directory; a zip is opened here and only its pictures
(.jpg, .png) are written out, under names made of plain characters.
Nothing about this project or its people is sent: a plain User-Agent and the asset's id, no more.
A file already there and matching its pin is left alone, so the script can be run again.
"""
import hashlib
import json
import os
import subprocess
import sys
import urllib.parse
import zipfile

UA = 'texture-fetch/1.0'
PICTURES = ('.jpg', '.jpeg', '.png')
MAX_BYTES = 64_000_000


def plain(s, extra=''):
    return bool(s) and all(c.isalnum() or c in '_-' + extra for c in s)


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def curl(url, out):
    """-> (ok, message). Downloads to out + '.part' and renames, so a broken download never passes for a file."""
    part = out + '.part'
    r = subprocess.run(['curl', '-q', '-g', '-sS', '-f', '-L', '--proto', '=https', '--proto-redir', '=https',
                        '--max-redirs', '3', '--max-filesize', str(MAX_BYTES), '-A', UA, '--retry', '3',
                        '--max-time', '300', '-o', part, url], capture_output=True, text=True)
    if r.returncode != 0:
        if os.path.exists(part):
            os.remove(part)
        return False, r.stderr.strip()
    os.replace(part, out)
    return True, ''


def pinned(path, pins, name):
    """-> None if the file matches its pin, else the message (a file that differs is deleted)."""
    got = sha256(path)
    want = pins.get(name) if isinstance(pins, dict) else None
    if want is None:
        return 'NO PIN (sha256 %s: put it in the manifest)' % got
    if got != want:
        os.remove(path)
        return 'SHA256 DIFFERS (deleted; found %s)' % got
    return None


def polyhaven(src, dest):
    aid, res, fmt = src['id'], src.get('res', '1k'), src.get('format', 'jpg')
    if not plain(aid) or not plain(res) or fmt not in ('jpg', 'png'):
        return ['BAD ENTRY']
    listing = os.path.join(dest, '.files.json')
    if not os.path.exists(listing):
        ok, err = curl('https://api.polyhaven.com/files/' + aid, listing)
        if not ok:
            return ['LIST FAILED ' + err]
    try:
        with open(listing) as f:
            files = json.load(f)
        entries = [(m, files.get(m, {}).get(res, {}).get(fmt)) for m in src['maps']]
        for m, e in entries:
            if e is not None and not (isinstance(e.get('url'), str) and isinstance(e.get('md5'), str)):
                raise ValueError('no url or md5 for ' + m)
    except Exception as e:          # a web page, a changed API: not kept
        os.remove(listing)
        return ['LIST UNREADABLE (deleted): %s' % e]
    out = []
    for m, e in entries:
        if not e:
            out.append(m + ': MISSING')
            continue
        u = urllib.parse.urlparse(e['url'])
        name = os.path.basename(u.path)
        if (u.scheme != 'https' or u.hostname != 'dl.polyhaven.org' or u.query or u.fragment
                or not all(plain(p, '.') for p in u.path.split('/') if p) or not name.endswith('.' + fmt)):
            out.append(m + ': REFUSED (host or name)')
            continue
        path = os.path.join(dest, name)
        if not os.path.exists(path):
            ok, err = curl(e['url'], path)
            if not ok:
                out.append(m + ': FAILED ' + err)
                continue
        with open(path, 'rb') as f:
            md5 = hashlib.md5(f.read()).hexdigest()
        if md5 != e['md5']:
            os.remove(path)
            out.append(m + ': MD5 DIFFERS (deleted)')
            continue
        bad = pinned(path, src.get('sha256'), name)
        out.append('%s: %s' % (m, bad or 'ok'))
    return out


def ambientcg(src, dest):
    aid, name = src['id'], src['file']
    if not plain(aid) or not plain(name, '.') or not name.endswith('.zip') or not name.startswith(aid + '_'):
        return ['BAD ENTRY']
    z = os.path.join(dest, name)
    if not os.path.exists(z):
        ok, err = curl('https://ambientcg.com/get?file=' + name, z)
        if not ok:
            return ['FAILED ' + err]
    bad = pinned(z, src.get('sha256'), name)
    if bad:
        return [bad]
    try:
        zf = zipfile.ZipFile(z)
    except Exception as e:  # not a zip: the library answered with a page
        os.remove(z)
        return ['NOT A ZIP (deleted): %s' % e]
    wrote, skipped = 0, []
    for i in zf.infolist():
        base = os.path.basename(i.filename)
        if not base or not base.lower().endswith(PICTURES):
            continue
        if i.file_size > MAX_BYTES:
            skipped.append(base)
            continue
        safe = ''.join(c for c in base if c.isalnum() or c in '._-')
        with zf.open(i) as a, open(os.path.join(dest, safe), 'wb') as b:
            b.write(a.read())
        wrote += 1
    if skipped:
        return ['SKIPPED (over 64 MB): ' + ', '.join(skipped)]
    return ['%d pictures' % wrote] if wrote else ['NO PICTURE IN THE ZIP']


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    manifest, work = sys.argv[1], os.path.abspath(sys.argv[2])
    with open(manifest) as f:
        sources = json.load(f).get('_sources')
    if not sources:
        raise SystemExit('%s has no "_sources" list' % manifest)
    bad = 0
    for src in sources:
        d = src['dir']
        if os.path.isabs(d) or '..' in d.split('/') or not all(plain(p, '.') for p in d.split('/')):
            print(d, 'REFUSED (directory)')
            bad += 1
            continue
        dest = os.path.join(work, d)
        os.makedirs(dest, exist_ok=True)
        got = polyhaven(src, dest) if src['from'] == 'polyhaven' else ambientcg(src, dest) if src['from'] == 'ambientcg' else ['UNKNOWN LIBRARY']
        print('%-34s %-10s %s' % (d, src['from'], '; '.join(got)))
        bad += sum(1 for g in got if not (g.endswith(': ok') or g.endswith(' pictures')))
    print('done, %d problem%s' % (bad, '' if bad == 1 else 's'))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
