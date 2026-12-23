// Draws the Z used in carved names into client/fonts/zrune.otf, on the same grid as the runes. Run: node _build/zrune.mjs
import ot from 'opentype.js'; import fs from 'node:fs';
const path = new ot.Path(); [[80, 0], [80, 89], [425, 625], [80, 625], [80, 719], [560, 719], [560, 630], [215, 94], [560, 94], [560, 0]].forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); path.close();
const font = new ot.Font({ familyName: 'ZRune', styleName: 'Regular', unitsPerEm: 1000, ascender: 1069, descender: -293, glyphs: [new ot.Glyph({ name: '.notdef', advanceWidth: 640, path: new ot.Path() }), new ot.Glyph({ name: 'Z', unicode: 0x16ce, advanceWidth: 640, path })] });
fs.writeFileSync('client/fonts/zrune.otf', Buffer.from(font.toArrayBuffer()));
