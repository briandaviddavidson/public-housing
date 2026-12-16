# Build notes

## Goal and starting prompt

> /data-story find information on public housing data and see what you can build

Built with Claude over one evening (Dec 15, 2026), following the data-story
workflow: plan, source, fetch, transform, findings, charts, ship.

## Rough time by phase

| Phase | Time |
|---|---|
| Source research and plan | ~20 min |
| Scaffold, fetch script, theme | ~20 min |
| Getting the data (network blocks, browser extraction) | ~45 min |
| Transform, findings, spot-checks | ~30 min |
| Charts 1–6 and the lookup | ~75 min |
| Deploy to /housing/ | ~15 min |

## What the AI got wrong, and how it was caught

- **The original headline was false.** The first draft said "America stopped
  building public housing." Computing units by decade opened showed about
  98,000 units still standing opened in 1990 or later, mostly replacements for
  demolished developments. The headline became "What’s Left of Public Housing,"
  with the decline stated as computed numbers.
- **The fetch script reported success on empty files.** huduser.gov returned
  HTTP 200 with 0-byte bodies; the script didn't treat that as a failure and
  saved 0-byte "downloads." Caught when the raw folder came back with no
  spreadsheets. Empty bodies now throw, and the Picture data is extracted in a
  real browser instead, then verified field by field (22 years, 0 differences).
- **The 2025 national total could have been double-counted.** That year HUD
  added "PH, MTW" and "PH, non-MTW" sub-rows beside the total row; summing all
  public housing rows would have reported ~1.7 million units. Only the total
  row is used.
- **Two "peak" figures disagreed** (HUD's ~1.4 million vs CBPP's 1.3 million).
  The 1996 file shows why: Indian Housing (67,744 units) was then counted
  alongside public housing. The story excludes it throughout.
- **HUD's "0 months" waits** for 1,126 developments (most of NYCHA) would have
  shown as instant move-ins. Treated as not available.
- **Charts were first drawn before the page knew its width**, so on a phone the
  first chart rendered at desktop size and shrank to unreadable. Charts now draw
  once mounted and redraw on resize.

## Key decisions

- **Two HUD sources, cross-checked.** The eGIS buildings layer (active plus
  demolition/disposition pipeline units = 847,464) matches the Picture 2025
  national total (848,351) within 0.1%.
- **"No longer public housing," not "lost."** Many units left the program
  through RAD conversions and still house low-income tenants under other
  subsidies; the copy says so.
- **Year opened = HUD's date of full availability**, not construction date,
  which is blank for 35,622 buildings and in the future for 190.
- **SVG map, no API key.** Puerto Rico's agency is the second largest, so the
  map uses an Albers projection with territory insets rather than plain
  AlbersUSA, which drops Puerto Rico.
- **Lookup runs in the page.** Search text and location never leave the
  browser; the 6,000-row developments file loads as a separate chunk.
- **Agency-level 2009 vs 2025 history was left out** for now: it is available
  only from HUD USER, which needs the browser route, and the lookup works from
  the richer per-development data.
