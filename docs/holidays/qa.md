# Holiday face verification

The task is `overlap-holidays`, direction D. All screenshots use the Neo dark theme. The app has no light theme.

| Scene | UTC instant | Tel Aviv |
| --- | --- | --- |
| Normal day | 2026-12-01 14:00:23 | 16:00 |
| Hanukkah night 1 | 2026-12-04 16:30:23 | 18:30 |
| Hanukkah night 5 | 2026-12-08 16:30:23 | 18:30 |
| Christmas Day | 2026-12-25 15:00:23 | 17:00 |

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

The PR revision removes the home outline glow, uses short city codes, and formats times with uppercase AM/PM. Chrome measurements of the BOS label at 9:59 AM, 10:00 AM, and 12:00 PM keep its x/y position and height identical; width differs by less than 0.0001 SVG units. The unit test also checks both label anchors and fixed slot lengths.
