"""Convierte el texto "S/" (Inter ExtraBold) en un trazo SVG, para que el ícono no dependa de fuentes instaladas.
Uso: python3 glyphs.py  -> imprime el atributo d del path en un cuadro de 1000 unidades por em, con el origen en la línea base."""
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import json, sys

font = TTFont(sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf')
gs = font.getGlyphSet(); cmap = font.getBestCmap(); upm = font['head'].unitsPerEm
x = 0; tracking = -0.03 * upm
pen = SVGPathPen(gs)
for ch in 'S/':
    name = cmap[ord(ch)]
    # y hacia abajo como en SVG
    gs[name].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
    x += gs[name].width + tracking
x -= tracking
cap = font['OS/2'].sCapHeight
print(json.dumps({'d': pen.getCommands(), 'width': x, 'cap': cap, 'upm': upm}))
