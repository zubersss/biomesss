"""ground_build.py -- the ground pack from nothing: fetch the scans, prepare them, build the pack, check it.

    python3 -I tools/aaa/ground_build.py tools/aaa/ground_v4.json <work_dir> <out.bin>

<work_dir> is a scratch folder outside the repository (about 150 MB): the scans go to <work_dir>/src, the prepared
maps to <work_dir>/prep. The manifest's "_sources" say what to fetch (ground_fetch.py: Poly Haven and ambientCG only,
both CC0), its "_prep" what to prepare (each entry is the argument list of ground_v4_prep.py, paths under <work_dir>),
its "layers" what the pack holds (pack_ground.py). Every download is checked against the sha256 the manifest pins,
and the build stops at the first step that fails. The same manifest, the same scans and the same versions of numpy,
Pillow and libwebp (the manifest's "_built_with" names them) give the same file, byte for byte, and the last line
says whether it is the file the manifest's "_pack_sha256" names (the one shipped in site/assets/aaa).
Needs numpy, Pillow with WebP, and curl.
"""
import hashlib
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def run(args, cwd):
    print('+ ' + ' '.join(args[3:]), flush=True)
    r = subprocess.run(args, cwd=cwd)
    if r.returncode != 0:
        raise SystemExit('step failed (%d)' % r.returncode)


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    manifest, work, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]), os.path.abspath(sys.argv[3])
    os.makedirs(work, exist_ok=True)
    py = [sys.executable, '-I', '-B']    # -I: nothing from the folder it runs in; -B: no __pycache__ left behind
    run(py + [os.path.join(HERE, 'ground_fetch.py'), manifest, work], work)
    with open(manifest) as f:
        man = json.load(f)
    for step in man.get('_prep', []):
        if not step or not all(isinstance(a, str) for a in step) or any(os.path.isabs(a) or '..' in a.split('/') for a in step):
            raise SystemExit('a "_prep" entry must be a list of plain words and paths under the work folder: %r' % (step,))
        run(py + [os.path.join(HERE, 'ground_v4_prep.py'), HERE] + step, work)
    run(py + [os.path.join(HERE, 'pack_ground.py'), 'build', manifest, out, work], work)
    run(py + [os.path.join(HERE, 'pack_ground.py'), 'check', out], work)
    with open(out, 'rb') as f:
        got = hashlib.sha256(f.read()).hexdigest()
    want = man.get('_pack_sha256')
    if got == want:
        print('sha256 %s: the same file, byte for byte, as the manifest\'s "_pack_sha256"' % got)
    else:
        print('sha256 %s\nNOT the manifest\'s "_pack_sha256" (%s): if the manifest was changed, put the new one in, and the\n'
              'new "_recipe_sha256" that tools/tests/ground-pack.test.mjs then prints (the unit test holds the shipped file and\n'
              'the manifest to the two); if it was not changed, numpy, Pillow or libwebp differ from "_built_with"' % (got, want))


if __name__ == '__main__':
    main()
