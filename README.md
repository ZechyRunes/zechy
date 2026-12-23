# ZECHY

[zechyrunes.xyz](https://zechyrunes.xyz) · [X @ZechyRunes](https://x.com/ZechyRunes)

Turn your ZEC into Runes. ZECHY is a Runes launchpad for Zcash holders: bridge ZEC in, then launch, mint, swap and follow Runes on Bitcoin. SOL and any BTC wallet work too.

- **Launch.** Your browser makes a one-time key, shows one payment address, then signs the etching itself. The node holds the finished transaction and sends it after six blocks. It cannot change the name, the supply or who gets paid.
- **Mint.** One payment covers up to 20 mints, all signed in the browser.
- **Swap.** Every swap transaction is decoded in the page and compared with the quote before your wallet opens.
- **Bridge.** ZEC or SOL in, native BTC out, through NEAR Intents.
- **Also here:** Runes explorer, mint radar, shielded ZEC charts, creator scores, portfolio, holder points, comments.

## Run

```
npm start
```

Needs Node 22 or newer. Opens on port 8080, or `PORT`. No install step: the site ships with its libraries bundled in `client/vendor`.

## Settings

| Variable | What it does |
| --- | --- |
| `SITE_URL` | Public address, used in links and previews. The Dockerfile sets `https://zechyrunes.xyz` |
| `DATA_PATH` | Where launches and points are stored. Put it on a volume that survives deploys |
| `XVERSE_API_KEY` | Turns on swaps |
| `TOKEN_MINT` | Solana mint of $ZECHY. Turns on holder points |
| `SOLANA_RPC` | Solana RPC used to read balances |
| `UNISAT_API_KEY` | Raises the Runes index rate limit |
| `ONECLICK_JWT` | NEAR Intents partner token |
| `FEE_RECIPIENT`, `FEE_BPS` | Bridge fee, 25 basis points by default. Off until a recipient is set |
| `X_URL`, `GH_URL` | Footer links. Default to [@ZechyRunes](https://x.com/ZechyRunes) and [ZechyRunes](https://github.com/ZechyRunes) |

## Test

```
cd _build && npm install && cd ..
npm test
node test/flow.mjs
```

The first line installs the test and bundling tools. `flow.mjs` drives the pages in Chrome. `node _build/build.mjs` rebuilds `client/vendor`.

MIT license.
