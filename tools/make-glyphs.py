"""Erzeugt src/render/glyphs.ts aus der Notenschrift Bravura (nur bei Bedarf nötig).

uv run --with fonttools python tools/make-glyphs.py Bravura.otf > src/render/glyphs.ts
"""
import sys

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

GLYPHS = {
    'headWhole': 0xE0A2, 'headHalf': 0xE0A3, 'headBlack': 0xE0A4,
    'flag8Up': 0xE240, 'flag8Down': 0xE241,
    'flag16Up': 0xE242, 'flag16Down': 0xE243,
    'rest1': 0xE4E3, 'rest2': 0xE4E4, 'rest4': 0xE4E5,
    'rest8': 0xE4E6, 'rest16': 0xE4E7, 'rest32': 0xE4E8,
    'flat': 0xE260, 'natural': 0xE261, 'sharp': 0xE262,
    'dot': 0xE1E7, 'clef': 0xE050,
    **{f'digit{i}': 0xE080 + i for i in range(10)},
}

font = TTFont(sys.argv[1])
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
unit = font['head'].unitsPerEm / 4  # ein Linienabstand


def num(v):
    return f'{v:.3f}'.rstrip('0').rstrip('.').replace('-0.', '-.') if abs(v) >= 0.0005 else '0'


print('// Erzeugt mit tools/make-glyphs.py. Einheit: Linienabstand, y nach unten, Ursprung wie in SMuFL.')
print('// Umrisse aus Bravura, Copyright © Steinberg Media Technologies GmbH, SIL Open Font License 1.1 (siehe licenses/).')
print('export const GLYPHS = {')
for name, code in GLYPHS.items():
    pen = SVGPathPen(glyphs, ntos=num)
    glyphs[cmap[code]].draw(TransformPen(pen, (1 / unit, 0, 0, -1 / unit, 0, 0)))
    bounds = BoundsPen(glyphs)
    glyphs[cmap[code]].draw(bounds)
    left, right = bounds.bounds[0] / unit, bounds.bounds[2] / unit
    print(f"  {name}: {{ left: {num(left)}, right: {num(right)}, d: '{pen.getCommands()}' }},")
print('} as const;')
print('export type GlyphName = keyof typeof GLYPHS;')
