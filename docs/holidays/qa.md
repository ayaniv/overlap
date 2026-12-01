# Holiday face verification

The task is `overlap-holidays`, direction D. All screenshots use the Neo dark theme. The app has no light theme.

| Scene | UTC instant | Tel Aviv |
| --- | --- | --- |
| Normal day, SF 11:06 AM | 2026-12-01 19:06:23 | 9:06 PM |
| Normal day, SF 12:06 PM | 2026-12-01 20:06:23 | 10:06 PM |
| Hanukkah night 1 | 2026-12-04 16:30:23 | 6:30 PM |
| Hanukkah night 5 | 2026-12-08 16:30:23 | 6:30 PM |
| Christmas Eve | 2026-12-24 19:06:23 | 9:06 PM |
| Christmas Day | 2026-12-25 20:46:23 | 10:46 PM |
| Yom Kippur | 2026-09-21 12:00:23 | 3:00 PM |

Before screenshots use the branch's unchanged starting commit. After screenshots use the implementation, at 1440×1000 in Chrome with reduced motion. A 390×844 portrait screenshot checks the existing enlarged mobile layout. The original theme was checked separately for circles and plain holiday names.

Verification commands:

```sh
npm run lint
npx tsc -b
NODE_OPTIONS=--no-experimental-webstorage npm test
VITE_THEME=neo npm run build
npm run build
ALLOW_NO_ANALYTICS=1 npm run build:extension
```

Node 26 requires the test flag above because its global localStorage conflicts with jsdom. The repository requests Node 24. Lint reports the two existing Fast Refresh warnings in the analytics and logger providers.

The browser check uses keyboard scrubbing to cross the 18:00 Hanukkah boundary and checks Find overlap on Christmas. Unit tests cover geometry, orbit length, seven/eight-ring behavior, local holiday boundaries, observed days, table coverage, Hebrew dates, country persistence, closure precedence, and the hanukkiah.

The extension check disables analytics explicitly because this worktree has no PostHog environment values.

The PR revision removes the home outline glow, uses short city codes, and formats times with uppercase AM/PM. Chrome checks 140 labels across one to seven rings, with `WWW` codes and times at 12:59 AM, 9:59 AM, 10:00 AM, 11:06 AM, and 12:06 PM. Each glyph box stays within its fixed slot; the code/time gap is 14 SVG units. Box positions and dimensions stay equal to two decimal places across those time changes. Geometry tests check the slots against all full ring outlines, the orbit, and dots, including six-unit clearance for home meeting dots.

Christmas Eve and Christmas Day close US offices on their local dates. Closed US and Israeli offices have no working arc or glow. Their labels are dim and their dots are hollow. The Christmas scenes show five small, soft stars. New Year's Eve stays festive; December 31, 2027 is still closed for the observed New Year's Day holiday.
