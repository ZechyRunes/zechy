// Renders client/og.png from the running site. Run: node _build/og.mjs
import p from 'puppeteer-core'; const b = await p.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11'] }), g = await b.newPage();
await g.setViewport({ width: 1200, height: 630 }); await g.goto((process.env.BASE || 'http://localhost:8404') + '/?shot=1');
await g.addStyleTag({ content: 'body>*:not(#scene):not(#og){display:none!important}#scene{height:630px!important;width:1560px!important;right:auto!important}#og{display:block!important;position:fixed;left:60px;bottom:30px;color:#e6ecea;font:400 54px/1.02 Glyphic,serif}#og small{display:block;font:500 25px/1.4 Hanken,"Hanken Grotesk",sans-serif;margin-top:10px}' });
await g.evaluate(() => { const d = document.createElement('div'); d.id = 'og'; d.innerHTML = 'Turn your ZEC<br>into Runes<small>The Runes launchpad for Zcash holders. zechyrunes.xyz</small>'; document.body.append(d); });
await new Promise((r) => setTimeout(r, 6500)); await g.screenshot({ path: 'client/og.png' }); await b.close();
