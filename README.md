# What’s Left of Public Housing

A data story about America's public housing stock, from HUD's own records: how
far it has shrunk since its mid-1990s peak, how old the buildings are, where
they are, who lives there now, and a lookup for the developments near you.

Live at [briandaviddavidson.com/housing/](https://briandaviddavidson.com/housing/).

## Run it

```sh
npm install
npm run dev        # http://localhost:3000/housing/
npm run build      # static site in build/
npm test
```

Processed data and `data/findings.json` are committed, so the build needs no
network or keys.

## Refresh the data

```sh
npm run fetch-data   # HUD eGIS buildings + developments layers -> data/raw/ (cached)
npm run transform    # -> data/processed/, data/quality-report.md
npm run findings     # -> data/findings.json (every caption number comes from here)
```

**HUD USER (Picture of Subsidized Households) blocks scripted downloads**: it
answers Node and curl with HTTP 200 and an empty body. The national series is
kept in `data/extracts/picture_public_housing_us.json`. To refresh it, open
<https://www.huduser.gov/portal/datasets/assthsg.html> in a browser, paste
`scripts/browser/picture-extract.js` into the console, run
`await pictureExtract()`, and update the `modern` block with the result.

## Environment

None required. `.env.example` lists an optional Google Maps key, reserved for a
future Google map; the page currently draws its own SVG map.

## Sources

See [data/SOURCES.md](data/SOURCES.md). All data is from the U.S. Department of
Housing and Urban Development and is in the public domain. Data problems and
how each was handled are in [data/quality-report.md](data/quality-report.md);
how it was built is in [docs/BUILD_NOTES.md](docs/BUILD_NOTES.md).
