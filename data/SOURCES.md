# Sources

All data comes from the U.S. Department of Housing and Urban Development (HUD).
Works of the U.S. federal government are in the public domain (17 U.S.C. § 105).
HUD USER also states that the Picture of Subsidized Households material "is neither
private nor copyrighted and may be copied."

`npm run fetch-data` records exact retrieval times in `data/raw/**/_meta.json` and
`data/raw/picture/_manifest.json`.

## 1. Public Housing Buildings (HUD eGIS)

- What: one row per public housing building, with construction date, date of full
  availability (DOFA), building type, units, occupancy, RAD conversion flags, geocoded
  location and averaged resident characteristics.
- API: `https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Public_Housing_Buildings/FeatureServer/0`
- Catalog: https://catalog.data.gov/dataset/public-housing-buildings
- Updated: quarterly. Layer last edited 2026-11-17 when this project was started.
- Verified: 2026-12-15, field list read from the live layer.
- Notes: resident characteristics are suppressed as `-4` when 10 or fewer households
  reported. Use only geocode levels `R` and `4` for exact map points.

## 2. Public Housing Developments (HUD eGIS)

- What: one point per development (the building with the most units represents it).
- API: `https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Public_Housing_Developments/FeatureServer/0`
- Catalog: https://catalog.data.gov/dataset/public-housing-developments
- Updated: quarterly. Layer last edited 2026-10-23 when this project was started.
- Verified: 2026-12-15.

## 3. Picture of Subsidized Households (HUD USER, PD&R)

- What: annual summaries of HUD-assisted households by program, at national, state,
  housing agency (PHA), project and other levels.
- Page: https://www.huduser.gov/portal/datasets/assthsg.html
- Years used: 2004–2008 and 2009–latest (`.xlsx`, discovered from the page), plus the
  legacy 1977, 1993, 1996, 1997, 1998 and 2000 editions (`.zip`).
- Verified: 2026-12-15; 2025 was the latest year listed.
- An API exists (https://www.huduser.gov/portal/dataset/picture-api.html) but requires an
  account token; the downloadable files cover everything needed, so it isn't used.

## 4. County population (U.S. Census Bureau, Population Estimates Program)

- What: total resident population by county, used for the map's "per 1,000 residents" shading.
- Files: `co-est{vintage}-alldata.csv` (U.S. counties, POPESTIMATE{vintage}), `cc-est{vintage}-agesex-72.csv`
  (Puerto Rico municipios, latest YEAR code), and `co-est2021-alldata.csv` for Connecticut's 8 former
  counties, which the map's outlines still use (newer vintages report Connecticut's 9 planning regions).
- Folder: https://www2.census.gov/programs-surveys/popest/datasets/
- Vintage used: 2025 (July 1, 2025). Retrieved 2026-12-16 with `npm run fetch-population`.
- No key needed. The Census data API (api.census.gov) now requires a key for every request, so it isn't used.
- Not covered: the U.S. Virgin Islands and Pacific territories; those counties are hatched on the map.
- License: U.S. government work, public domain.

## 5. County boundaries

- us-atlas 3.0.1 (`counties-10m.json`), derived from the Census Bureau's cartographic boundary files. ISC license.

## Context figures (cited in text, not charted)

- HUD PD&R: public housing stock peaked at about 1.4 million units in the mid-1990s and
  has declined by more than 500,000 since. https://huduser.gov/PORTAL/node/10809
- CBPP Policy Basics: "from 1.3 million in the mid-1990s to 860,000 in 2026."
  https://www.cbpp.org/research/policy-basics-public-housing
- NLIHC 2025 Advocates' Guide, citing HUD's PIH Data Dashboard: 883,877 public housing
  units as of Dec 7, 2024. https://nlihc.org/sites/default/files/AG-2025/4-42_Public-Housing.pdf
- HUD, "Reflections on 10 Years of Public Housing Conversions": ~200,000 units
  converted through RAD and RAD/Section 18 blends.
  https://www.hud.gov/sites/dfiles/Housing/documents/RAD_10-Years_Letter.pdf
