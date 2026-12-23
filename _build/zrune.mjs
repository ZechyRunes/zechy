// Draws the Z and X used in carved names into client/fonts/zrune.otf, on the same grid as the runes. The historical forms look like
// marks used by extremist groups, so both letters get a plain shape. Run: node _build/zrune.mjs
import ot from 'opentype.js'; import fs from 'node:fs';
const shape = (...loops) => { const p = new ot.Path(); for (const l of loops) { l.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.close(); } return p; };
const Z = shape([[80, 0], [80, 89], [425, 625], [80, 625], [80, 719], [560, 719], [560, 630], [215, 94], [560, 94], [560, 0]]);
// an hourglass: an X closed at the top and bottom, so it cannot be read as the rune for G
const X = shape([[80, 0], [80, 94], [262, 359], [80, 625], [80, 719], [560, 719], [560, 625], [378, 359], [560, 94], [560, 0]], [[196, 625], [320, 444], [444, 625]], [[196, 94], [444, 94], [320, 275]]);
const g = (name, unicode, path) => new ot.Glyph({ name, unicode, advanceWidth: 640, path });
const font = new ot.Font({ familyName: 'ZRune', styleName: 'Regular', unitsPerEm: 1000, ascender: 1069, descender: -293, glyphs: [new ot.Glyph({ name: '.notdef', advanceWidth: 640, path: new ot.Path() }), g('Z', 0x16ce, Z), g('X', 0x16ea, X)] });
fs.writeFileSync('client/fonts/zrune.otf', Buffer.from(font.toArrayBuffer()));
