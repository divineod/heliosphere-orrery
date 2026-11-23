"""Assemble index.html from src/. Run from the repository root: python3 scripts/build.py"""
import os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src = lambda f: open(os.path.join(root, 'src', f), encoding='utf-8').read()
html = src('template.html')
core = src('core.js').replace("if (typeof module !== 'undefined') module.exports = Core;", "")
data = src('data.js').split('\n')[0]
for key, val in (('/*CSS*/', src('style.css')), ('/*DATA*/', data), ('/*CATALOG*/', src('catalog.js')), ('/*CORE*/', core), ('/*APP*/', src('app.js'))):
    assert key in html, key
    html = html.replace(key, val)
open(os.path.join(root, 'index.html'), 'w', encoding='utf-8').write(html)
print('index.html', len(html.encode()) // 1024, 'KB')
