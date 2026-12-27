# Makes test/joins.woff2: python3 test/joins.py test/joins.woff2 (needs fonttools and brotli)
# A font of boxes, to tell from a dot's colour what was joined. '=' and '>' alone are a low bar; '=>' by calt is
# an empty glyph and one that fills both cells; '=<' by liga is one glyph of two cells, filled as well.
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
W=600
def box(x0,y0,x1,y1):
    p=TTGlyphPen(None); p.moveTo((x0,y0)); p.lineTo((x0,y1)); p.lineTo((x1,y1)); p.lineTo((x1,y0)); p.closePath(); return p.glyph()
empty=TTGlyphPen(None).glyph()
g={'.notdef':empty,'space':empty,'zero':box(100,0,500,700),'equal':box(0,0,W,100),'greater':box(0,0,W,100),'less':box(0,0,W,100),'gap':empty,'arrow':box(-W,0,W,700),'pair':box(0,0,2*W,700)}
adv={k:(2*W if k=='pair' else W,0) for k in g}
fb=FontBuilder(1000,isTTF=True); fb.setupGlyphOrder(list(g)); fb.setupCharacterMap({32:'space',48:'zero',60:'less',61:'equal',62:'greater'})
fb.setupGlyf(g); fb.setupHorizontalMetrics({k:(a,g[k].xMin if hasattr(g[k],'xMin') else 0) for k,(a,_) in adv.items()})
fb.setupHorizontalHeader(ascent=800,descent=-200); fb.setupNameTable({'familyName':'Joins','styleName':'Regular'}); fb.setupOS2(sTypoAscender=800,sTypoDescender=-200,usWinAscent=800,usWinDescent=200); fb.setupPost(keepGlyphNames=False)
addOpenTypeFeaturesFromString(fb.font,"""
lookup GAP { sub equal by gap; } GAP; lookup ARROW { sub greater by arrow; } ARROW;
feature calt { sub equal' lookup GAP greater; sub gap greater' lookup ARROW; } calt;
feature liga { sub equal less by pair; } liga;""")
fb.font['head'].created=fb.font['head'].modified=0
fb.font.flavor = 'woff2'
fb.save(sys.argv[1])
