# Changelog

All notable changes to this project are logged here, one entry per merged pull request,
newest first. This file is auto-maintained: a GitHub Actions workflow
(`.github/workflows/update-changelog.yml`) appends a new entry automatically whenever a
PR merges into `main`. Manual edits to old entries are safe — only new entries are appended.

## 2026-12-16

- [#105](https://github.com/ayaniv/overlap/pull/105) Neo: the bare URL is the wall clock with the office cities

## 2026-08-18

- [#80](https://github.com/ayaniv/overlap/pull/80) Rename "Find Time" CTA to "Find overlap"

## 2026-08-16

- [#78](https://github.com/ayaniv/overlap/pull/78) Fix Chrome-iOS add-city bugs: silent desktop fallback, duplicate palette hues
- [#76](https://github.com/ayaniv/overlap/pull/76) Add CLAUDE.md: never bypass main's PR requirement

## 2026-08-09

- [#74](https://github.com/ayaniv/overlap/pull/74) Update README with live demo link and project info

## 2026-07-31

- [#71](https://github.com/ayaniv/overlap/pull/71) Seed ambient-idle state from portrait + isMobileOS, not screen/touch detection

## 2026-07-30

- [#69](https://github.com/ayaniv/overlap/pull/69) Hide the hint only on big screens rotated to portrait, not big screens generally
- [#66](https://github.com/ayaniv/overlap/pull/66) Big screens (wall displays) start in ambient/idle mode by default

## 2026-07-27

- [#64](https://github.com/ayaniv/overlap/pull/64) fix(find-time): Sydney's checkbox stayed disabled even with every other city unchecked

## 2026-07-26

- [#62](https://github.com/ayaniv/overlap/pull/62) Tick the clock's now state once a minute instead of once a second
- [#59](https://github.com/ayaniv/overlap/pull/59) Keep the portrait status line from wrapping onto two lines

## 2026-07-25

- [#58](https://github.com/ayaniv/overlap/pull/58) Fix mobile Safari/WebKit UI glitches during the scrub-hint demo

## 2026-07-23

- [#56](https://github.com/ayaniv/overlap/pull/56) Add Figma design asset
- [#53](https://github.com/ayaniv/overlap/pull/53) Address T2A self-review: checkbox disabled-state type safety + test stub hygiene
- [#48](https://github.com/ayaniv/overlap/pull/48) clock: sync the sweep hand and once-a-second clock state to real wall-clock time
- [#47](https://github.com/ayaniv/overlap/pull/47) Address PR #45 self-review findings + checkbox audit
- [#49](https://github.com/ayaniv/overlap/pull/49) Privacy: add data-protection disclosure for sensitive scope

## 2026-07-21

- [#45](https://github.com/ayaniv/overlap/pull/45) Fix working-hours arc overshoot for spans >12 hours
- [#43](https://github.com/ayaniv/overlap/pull/43) Find Time: sweep-line meeting-time finder with per-city stretch fallback

## 2026-07-20

- [#41](https://github.com/ayaniv/overlap/pull/41) Plan: "Find time to meet" button (design spec + implementation plan)

## 2026-07-19

- [#40](https://github.com/ayaniv/overlap/pull/40) ci: pass --admin flag so release-PR merge actually bypasses branch protection
- [#38](https://github.com/ayaniv/overlap/pull/38) ci: fix release PR creation blocked by Actions PR-creation restriction
- [#27](https://github.com/ayaniv/overlap/pull/27) Add first-time scrub hint
- [#33](https://github.com/ayaniv/overlap/pull/33) Address PR #27 review comments, and animate the scrub hint's return to now
- [#34](https://github.com/ayaniv/overlap/pull/34) Update headline copy and add a GitHub repo link

## 2026-07-18

- [#32](https://github.com/ayaniv/overlap/pull/32) Replace text/role-name test selectors with data-testid across the suite
- [#31](https://github.com/ayaniv/overlap/pull/31) Fix og:image, og:description, and og:site_name warnings
- [#29](https://github.com/ayaniv/overlap/pull/29) Add favicon assets and PNG fallback
- [#28](https://github.com/ayaniv/overlap/pull/28) Add CHANGELOG.md + auto-update workflow

## 2026-07-15

- [#25](https://github.com/ayaniv/overlap/pull/25) Fix privacy-page disclosure labeling and demo-video gaps for Google OAuth verification
- [#26](https://github.com/ayaniv/overlap/pull/26) Stop SEO fallback content from visibly flashing on load

## 2026-07-14

- [#17](https://github.com/ayaniv/overlap/pull/17) feat: integrate PostHog analytics behind a swappable abstraction layer

## 2026-07-13

- [#23](https://github.com/ayaniv/overlap/pull/23) fix: dedupe error logging and encapsulate analytics/logger context
- [#22](https://github.com/ayaniv/overlap/pull/22) SEO + AI-agent discoverability overhaul
- [#21](https://github.com/ayaniv/overlap/pull/21) Point docs at overlapclock.com custom domain
- [#20](https://github.com/ayaniv/overlap/pull/20) Fix Node engines: use 24.x (Vercel deprecated 20.x)
- [#19](https://github.com/ayaniv/overlap/pull/19) Add Google Search Console site-verification file
- [#18](https://github.com/ayaniv/overlap/pull/18) Prep for Google OAuth verification: privacy page + docs

## 2026-07-12

- [#16](https://github.com/ayaniv/overlap/pull/16) docs: add iOS home-screen widget feasibility notes

## 2026-07-09

- [#15](https://github.com/ayaniv/overlap/pull/15) chore: add MIT license
- [#13](https://github.com/ayaniv/overlap/pull/13) Mobile polish: single-line status text + scrub schedule/cancel UX

## 2026-07-08

- [#12](https://github.com/ayaniv/overlap/pull/12) M8: Bug fixes (mobile menu, mobile text, color legend, perf)
- [#11](https://github.com/ayaniv/overlap/pull/11) docs: refresh README screenshot
- [#10](https://github.com/ayaniv/overlap/pull/10) M7: scrub keyboard granularity, ControlCluster collapse, meeting delete, copy
- [#7](https://github.com/ayaniv/overlap/pull/7) M6: Config panel (cogwheel, reorder, set-home)
- [#9](https://github.com/ayaniv/overlap/pull/9) Claude/overlap m5
- [#6](https://github.com/ayaniv/overlap/pull/6) M5: Responsive (portrait/mobile layout)
- [#4](https://github.com/ayaniv/overlap/pull/4) M4: Schedule (ring-scrub preview + Google Calendar)
- [#8](https://github.com/ayaniv/overlap/pull/8) Claude/overlap m3

## 2026-07-07

- [#5](https://github.com/ayaniv/overlap/pull/5) clock: replace NOW strike + capsule with a top triangle marker
- [#3](https://github.com/ayaniv/overlap/pull/3) M3: Share (copy-link + toast)
- [#2](https://github.com/ayaniv/overlap/pull/2) M2: Edit locations (city catalog, add/remove, colors, work hours)

## 2026-07-05

- [#1](https://github.com/ayaniv/overlap/pull/1) overlap: M1 config foundation + app scaffolding
