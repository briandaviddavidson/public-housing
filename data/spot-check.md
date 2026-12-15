## Spot-check (2026-12-15)

Processed values compared against the live sources, not the cache:

- **Picture national series:** all 22 years (2004–2025) re-read from HUD USER's `.xlsx` files in a browser and compared field by field with `data/extracts/picture_public_housing_us.json`: 0 differences across 14 fields.
- **Five buildings** (OBJECTID 1, 40000, 88000, 131313, 176000) re-queried from the live eGIS layer: development code, ACC units, year opened (DOFA), building type and state all match the cached rows.
- **Known fact, Queensbridge Houses (Queens, NY):** the layer has 26 elevator buildings, 3,121 ACC units, all opened 1940. That matches the development's well-documented 26 buildings opened in 1939–40, still the largest public housing development in the country.
- **Cross-source total:** buildings layer active + demo/dispo pipeline ACC units = 847,464; Picture 2025 = 848,351 (difference 0.1%).
- **Known fact, peak definition:** Picture 1996 public (1,326,224) + Indian housing (67,744) = 1,393,968, consistent with HUD PD&R's "about 1.4 million units at the mid-1990s peak."
