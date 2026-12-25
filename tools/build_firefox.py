#!/usr/bin/env python3
"""Build the Firefox / Firefox for Android package of NullTools.

    python3 tools/build_firefox.py          ->  dist/nulltools-firefox-<version>.zip  (and .xpi copy)

Same code as the Chrome build; only the manifest differs (Firefox runs the background as an event page and wants an add-on id).
"""
import json, os, shutil, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_TOP = {'.git', '.github', 'dist', 'docs', 'tools', 'tests', 'icons8', 'icons8.json', 'node_modules', 'README.md', 'CHANGELOG.md', 'STORE.md', 'package.json', 'package-lock.json'}  # LICENSE is shipped inside the package
GECKO_ID = 'nulltools@martinfring.github.io'

def main():
    m = json.load(open(os.path.join(ROOT, 'manifest.json'), encoding='utf-8'))
    sw = m['background'].pop('service_worker')
    shared = ['shared/core.js', 'shared/bestiary.js', 'shared/deeds.js', 'shared/missions.js', 'shared/items.js', 'shared/home.js', 'shared/api.js', 'shared/pricebook.js', 'shared/playercontext.js', 'shared/mymarket.js', 'shared/bosses.js', 'shared/reminder.js']
    m['background'] = {'scripts': shared + [sw]}
    m['browser_specific_settings'] = {
        'gecko': {'id': GECKO_ID, 'strict_min_version': '140.0',
                  'data_collection_permissions': {'required': ['none']}},
        'gecko_android': {'strict_min_version': '142.0'},
    }
    out = os.path.join(ROOT, 'dist'); os.makedirs(out, exist_ok=True)
    name = f"nulltools-firefox-{m['version']}"
    path = os.path.join(out, name + '.zip')
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('manifest.json', json.dumps(m, indent=2, ensure_ascii=False))
        for dp, dn, fn in os.walk(ROOT):
            rel = os.path.relpath(dp, ROOT)
            dn[:] = [d for d in dn if not d.startswith('.')]
            if rel == '.': dn[:] = [d for d in dn if d not in SKIP_TOP and not d.startswith('.')]
            for f in fn:
                r = os.path.normpath(os.path.join(rel, f))
                if r in SKIP_TOP or r == 'manifest.json' or f.startswith('.'): continue
                z.write(os.path.join(dp, f), r)
    shutil.copyfile(path, os.path.join(out, name + '.xpi'))
    print(path)

if __name__ == '__main__':
    sys.exit(main())
