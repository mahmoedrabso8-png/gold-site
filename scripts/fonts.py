# Cuts the two small text fonts that build.mjs puts inside every page out of the full Readex Pro files (OFL).
# Run by hand after changing the characters or weights:  pip install fonttools==4.67.0 brotli==1.2.1 && python3 scripts/fonts.py
import os, tempfile
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ARABIC = [0x60C, 0x61B, 0x61F, *range(0x621, 0x653), 0x670, 0x671, 0x200C, 0x200D, 0x200E, 0x200F]
LATIN = [*range(0x20, 0x7F), 0xA0, 0xA9, 0xAB, 0xBB, 0xB7, 0xD7, 0xF7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x2212]

for name, chars, features in [('arabic', ARABIC, ['*']), ('latin', LATIN, ['kern', 'mark', 'ccmp', 'locl', 'liga'])]:
    font = TTFont(f'site/fonts/readex-{name}.v1.woff2', recalcTimestamp=False)
    o = subset.Options()
    o.layout_features, o.hinting, o.name_IDs, o.notdef_outline = features, False, [1, 2, 13, 14], True
    s = subset.Subsetter(o)
    s.populate(unicodes=chars)
    s.subset(font)
    tmp = os.path.join(tempfile.mkdtemp(), 'x.ttf')
    font.save(tmp)
    font = instancer.instantiateVariableFont(TTFont(tmp, recalcTimestamp=False), {'wght': (400, 400, 650)})
    if 'STAT' in font: del font['STAT']
    font.flavor = 'woff2'
    out = f'site/fonts/ui-{name}.v1.woff2'
    font.save(out)
    print(out, os.path.getsize(out))
