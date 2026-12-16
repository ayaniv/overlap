import { isWeekend } from './workingDays';
import { ClockLegend } from './ClockLegend';
import { DisplaySettingsPanel } from './DisplaySettingsPanel';
import type { DisplaySettings } from './types';
import { cityCode } from './cityCode';
import { usesNeoRings, neoRingScale, neoPoint, neoArc, neoTransform, neoLabelLayout, neoOrbitPath, NEO_HOME_SCALE, NEO_LABEL_OFFSET, NEO_ORBIT_SCALE, NEO_STAR_FILL_OPACITY } from './neoRing';
import { getHolidays, holidayLines, festiveAccent, holidayState } from './holidays';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  bezelBaseRadius,
  bezelTicks,
  CENTER,
  directionChevrons,
  handAngle,
  ORBIT_SPAN_DEG,
  orbitArcPath,
  RIPPLE_CORE_RATIO,
  orbitRadius,
  NEO_MARK_OUTLINE,
  NEO_MARK_STAR,
  HOME_DOT_RADIUS,
  WORLD_DOT_RADIUS,
  MEETING_DOT_RADIUS,
  neoMarkTransform,
  neoMarkScale,
  INNER_RING_RADIUS,
  RING_RADIUS_STEP,
  hexToRgba,
  labelArcHalfLength,
  labelArcPath,
  LABEL_RADIUS_OFFSET,
  meetingAngle,
  MS_PER_HOUR,
  parseMeetingInstant,
  pointOnCircle,
  ringRadius,
  sweepHandDotRadius,
  sweepHandInnerRadius,
  sweepHandOuterRadius,
  topMarkerApexY,
  topMarkerPoints,
  workingHoursArcPath,
} from './geometry';
import type { Point } from './geometry';
import { getCityDateKey, getCityDateLabel, getCityTime, isWithinWorkingHours } from './cityTime';
import { useSweepAngle } from './useSweepAngle';
import { ConfigPanel } from './ConfigPanel';
import { ControlCluster } from './ControlCluster';
import type { ScrubActions } from './ControlCluster';
import { STRETCH_HOURS } from './findMeetingTime';
import type { CityFitStatus } from './findMeetingTime';
import { SparkleIcon } from './icons/SparkleIcon';
import { ManageLocationsList } from './ManageLocationsList';
import { MobileConfigView } from './MobileConfigView';
import { RingIncludeCheckbox } from './RingIncludeCheckbox';
// explicit .tsx extension required: on case-insensitive filesystems (macOS
// default), an extension-less './ScrubHint' resolves .ts before .tsx and
// collides with the lowercase ./scrubHint.ts (the persistence helper) —
// silently importing the wrong module. This form is precedented elsewhere
// (see src/main.tsx's `import App from './App.tsx'`) and works because
// tsconfig.app.json sets allowImportingTsExtensions.
import { ScrubHint } from './ScrubHint.tsx';
import { Toast } from './Toast';
import { MEETING_PLANNER_PATH } from './webAppUrl';
import type { RingScrubBind } from './useRingScrub';
import type { Location, Meeting, Mode } from './types';
import type { CSSProperties, ReactNode } from 'react';
import pillButtonStyles from './PillButton.module.css';
import styles from './WorldClock.module.css';
import visuallyHiddenStyles from './visuallyHidden.module.css';
import { CLOCK_THEME, STRETCHED_ARC_DASH } from '../theme';

const STATUS_GOOD_THRESHOLD = 3;
// clarifies what the colored ring segments mean — otherwise nothing on
// screen ties "colored arc" to "that location's local working hours"
const RING_COLOR_LEGEND_TEXT = 'local working hours';
const LABEL_DOT_GAP = 18;
// Neo draw-in on load, from the Hub links' draw-in (operator coreui
// neo-overview.css): the mark first, then the rings from the inside out
const MARK_DRAW_MS = 1600;
const RING_DRAW_MS = 1200;
const RING_DRAW_DELAY_MS = 400;
const RING_DRAW_STAGGER_MS = 120;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
// the dial reads one full rotation as +/-24h from now (DEGREES_PER_HOUR * 24 = 360deg);
// used only as the ARIA slider's advertised range, since the underlying offset itself
// isn't clamped
const SCRUB_RANGE_MS = 24 * MS_PER_HOUR;

export type WorldClockProps = {
  showLegend?: boolean;
  onShowLegendChange?: (show: boolean) => void;
  timeFormat?: DisplaySettings['timeFormat'];
  cityLabels?: DisplaySettings['cityLabels'];
  onDisplaySettingsChange?: (patch: Partial<DisplaySettings>) => void;
  now: Date;
  home: Location;
  rings: Location[];
  meetings: Meeting[];
  mode: Mode;
  onSetMode: (mode: Mode) => void;
  onShare: () => void;
  isMenuExpanded: boolean;
  onMenuExpandedChange: (isExpanded: boolean) => void;
  onRemoveLocation: (id: string) => void;
  onReorder: (orderedIds: string[]) => void;
  onUpdateLocation: (id: string, patch: Partial<Location>) => void;
  onSetHome: (location: Location) => void;
  modePanelContent?: ReactNode;
  toastMessage?: string | null;
  previewOffsetMs?: number;
  scrubBind?: RingScrubBind;
  isScrubbing?: boolean;
  // gates meeting dots: `meetings` is mirrored into the shareable URL hash, so
  // without this a share-link viewer who never signed in themselves would still
  // see the owner's scheduled-meeting dots
  isGoogleCalendarConnected?: boolean;
  // quick-schedule (see isScrubActionBarVisible): swaps ControlCluster's icon
  // menu for "Cancel"/"Schedule" while previewing a scrub, on any platform.
  // Schedule fires immediately (no form) at the previewed time;
  // isQuickScheduling reflects the in-flight Google Calendar request.
  onQuickSchedule?: () => void;
  onBackToNow?: () => void;
  isQuickScheduling?: boolean;
  // when the scrub preview lands on an already-scheduled meeting, ControlCluster
  // shows a third "Remove Meeting" button alongside Cancel/Schedule
  hasMatchedMeeting?: boolean;
  onRemoveMeeting?: () => void;
  isRemovingMeeting?: boolean;
  // Config mode on mobile renders a full-screen MobileConfigView instead of the
  // desktop floating ConfigPanel (see the modePanel block below) — the old panel
  // had no scroll container, so the keyboard could push its Add/Manage-locations
  // content off-screen with no way back to it
  isPortrait?: boolean;
  // ambient "wall display" idle state — now owned by App.tsx (hoisted so both
  // the chrome-fade behavior here and the scrub-hint gating in App.tsx share
  // one idle-timer instance instead of two independent listener sets)
  isIdle?: boolean;
  // `?wall=true` (see wallMode.ts): the header is never rendered, and `data-wall` makes
  // WorldClock.module.css drop the legend band and size the whole clock to 94% of the
  // viewport's shorter side
  isWall?: boolean;
  // first-time scrub-hint overlay (see ScrubHint.tsx); App.tsx computes the
  // full "should this actually be visible right now" gate and passes the
  // result straight through here
  isScrubHintVisible?: boolean;
  onDismissScrubHint?: () => void;
  // hint is on its way out: the tooltip leaves immediately while the hand
  // animates back to now (see useScrubHintReturn)
  isScrubHintDismissing?: boolean;
  // "Find Time" (see ControlCluster.tsx) — undefined hides the button
  // entirely; this component is the one that knows `rings.length`, so it's
  // the one that decides whether to forward the handler at all
  onFindTime?: () => void;
  // true from the moment a Find Time search lands (or a checkbox toggle
  // re-searches) until Cancel/Schedule/Remove-Meeting clears it — gates the
  // per-ring checkboxes and the 3-state arc styling below
  isFindResultActive?: boolean;
  findResultStatusById?: Record<string, CityFitStatus>;
  // ring id -> explanation, present only for a currently-unchecked ring that
  // would still come back 'out' if re-checked (see App's
  // unreachableRingReasonById) — disables that ring's checkbox with a title
  // tooltip instead of letting the user check it just to watch it bounce
  // back a moment later
  unreachableRingReasonById?: Record<string, string>;
  // rings the developer has unchecked out of the current Find Time search —
  // a ring not in this set is "checked" (included)
  excludedRingIds?: Set<string>;
  onToggleRingIncluded?: (id: string) => void;
  // overrides the footer Privacy link's href — the popup's own relative
  // '/privacy' resolves to a 404 under chrome-extension://, so it passes
  // the hosted web-app URL instead
  privacyHref?: string;
  // same chrome-extension:// 404 problem as privacyHref, for the footer link
  // to the static landing page
  meetingPlannerHref?: string;
  // present only in the popup: hands the current config off to the full web
  // app in a new tab. Absent hides the button entirely, same convention as
  // onFindTime.
  onOpenInWebApp?: () => void;
  // a slot rather than a baked-in CTA: the same WorldClock renders inside the
  // extension popup, where promoting the extension itself would be wrong
  headerExtra?: ReactNode;
};

export function WorldClock({
  showLegend = true,
  onShowLegendChange,
  timeFormat = CLOCK_THEME.displayDefaults.timeFormat,
  cityLabels = CLOCK_THEME.displayDefaults.cityLabels,
  onDisplaySettingsChange,
  now,
  home,
  rings,
  meetings,
  mode,
  onSetMode,
  onShare,
  isMenuExpanded,
  onMenuExpandedChange,
  onRemoveLocation,
  onReorder,
  onUpdateLocation,
  onSetHome,
  modePanelContent,
  toastMessage = null,
  previewOffsetMs = 0,
  scrubBind,
  isScrubbing = false,
  isGoogleCalendarConnected = false,
  onQuickSchedule,
  onBackToNow,
  isQuickScheduling = false,
  hasMatchedMeeting = false,
  onRemoveMeeting,
  isRemovingMeeting = false,
  isPortrait = false,
  isIdle = false,
  isWall = false,
  isScrubHintVisible = false,
  onDismissScrubHint,
  isScrubHintDismissing = false,
  onFindTime,
  isFindResultActive = false,
  findResultStatusById,
  unreachableRingReasonById,
  excludedRingIds,
  onToggleRingIncluded,
  privacyHref = '/privacy',
  meetingPlannerHref = MEETING_PLANNER_PATH,
  onOpenInWebApp,
  headerExtra,
}: WorldClockProps) {
  const idPrefix = useId();
  // the caller (App.tsx) only passes scrubBind when dragging the rings is currently
  // allowed (not in edit mode) — WorldClock just reflects that, it doesn't re-derive
  // its own mode rule
  const isScrubbable = Boolean(scrubBind);

  // `isPortrait` is already frozen for the duration of an edit session by the
  // caller (App.tsx) — see its own comment for why: a live orientation flip
  // (Chrome/WebKit-for-iOS's keyboard shrinking the layout viewport) would
  // otherwise swap the Config-panel variant out from under an open panel and
  // remount the focused AddLocationForm input mid-edit, closing the keyboard.

  // ambient "wall display" mode: fades the header copy, footer status line, and
  // ControlCluster after a stretch of no touch/keystroke/pointer activity, so a
  // clock left running on a wall reads as a clean ambient display rather than an
  // app waiting for input. Only while `mode === 'view'` — fading the chrome out
  // from under an open Config/Schedule panel would strand it with no visible way
  // to close. `isIdle` itself now comes from App.tsx (see WorldClockProps).
  const isChromeHidden = isIdle && mode === 'view';

  // dragging the clock face (useRingScrub) previews a different instant; every
  // ring/arc/dot below reads `effectiveNow` so the whole face reflects the preview.
  // Memoized on purpose, despite `now` already ticking every second: `ringViews` and
  // `meetingDots` below both depend on `effectiveNow` in their own useMemo — without
  // this, effectiveNow would be a fresh object on every render whenever
  // previewOffsetMs is nonzero, defeating those two memos on every incidental
  // re-render (mode/toast/config changes) that leaves `now`/previewOffsetMs
  // unchanged. Confirmed by re-introducing the exact react-hooks/exhaustive-deps
  // warning oxlint raises on both when this is removed.
  const effectiveNow = useMemo(
    () => (previewOffsetMs ? new Date(now.getTime() + previewOffsetMs) : now),
    [now, previewOffsetMs],
  );

  const orderedLocations: Array<Location & { isHome: boolean }> = useMemo(
    () => [...rings.map((location) => ({ ...location, isHome: false })), { ...home, isHome: true }],
    [rings, home],
  );
  const totalRings = orderedLocations.length;
  const shortLabels = cityLabels === 'short';
  const neo = usesNeoRings(CLOCK_THEME.ringShape, totalRings);
  // manage-locations list reads inside->outside (home first), the reverse of
  // orderedLocations (which renders outside->inside for the SVG rings)
  const manageListLocations = useMemo(() => [...orderedLocations].reverse(), [orderedLocations]);
  // shared between the desktop ConfigPanel accordion and the mobile
  // MobileConfigView's stacked sections — same list, same handlers either way
  const legendSetting = onShowLegendChange && (
    <label className={styles.legendSetting}>
      <input type="checkbox" checked={showLegend} onChange={event => onShowLegendChange(event.target.checked)} />
      Show legend
    </label>
  );
  const manageLocationsElement = (
    <ManageLocationsList
      locations={manageListLocations}
      onReorder={onReorder}
      onRemove={onRemoveLocation}
      onClose={() => onSetMode('view')}
      hideCloseButton={isPortrait}
      onUpdateLocation={onUpdateLocation}
      onSetHome={onSetHome}
    />
  );

  const settingsContent = onDisplaySettingsChange
    ? <DisplaySettingsPanel timeFormat={timeFormat} cityLabels={cityLabels} onChange={onDisplaySettingsChange}>{legendSetting}</DisplaySettingsPanel>
    : legendSetting;

  const ringViews = useMemo(
    () =>
      orderedLocations.map((location, index) => {
        const radius = neo ? neoRingScale(index, totalRings) : ringRadius(index, totalRings);
        const labelRadius = radius + (neo ? NEO_LABEL_OFFSET : LABEL_RADIUS_OFFSET);
        const time = getCityTime(effectiveNow, location.timezoneId, timeFormat);
        const holidays = getHolidays(effectiveNow, location);
        const closed = isWeekend(effectiveNow, location) || holidays.some(h => h.closed);
        const inHours = !closed && isWithinWorkingHours(time.frac, location.workStart, location.workEnd);
        const dotPosition = neo ? neoPoint(labelRadius, 0) : pointOnCircle(labelRadius, 0);
        const fitStatus = closed ? 'out' : isFindResultActive ? findResultStatusById?.[location.id] : undefined;
        // a 'stretched' city's found time falls outside its strict hours by
        // definition, so drawing the arc with strict bounds would leave a
        // visible gap between the dashed arc and the found-time marker —
        // widen the arc itself into the same +/-STRETCH_HOURS buffer that
        // made it count as a fit, so the dash actually reaches the found time
        const arcWorkStart = fitStatus === 'stretched' ? Math.max(0, location.workStart - STRETCH_HOURS) : location.workStart;
        const arcWorkEnd = fitStatus === 'stretched' ? location.workEnd + STRETCH_HOURS : location.workEnd;
        return {
          location,
          holidays,
          closed,
          state: holidayState(closed, fitStatus === 'stretched', inHours),
          radius,
          labelRadius,
          time,
          inHours,
          fitStatus,
          arcPath: neo ? neoArc(radius, (time.frac - arcWorkStart) * 15, (time.frac - arcWorkEnd) * 15) : workingHoursArcPath(radius, time.frac, arcWorkStart, arcWorkEnd),
          topArcPath: neo ? neoArc(labelRadius, -80, 0) : labelArcPath(labelRadius),
          dotPosition,
          textPathId: `${idPrefix}-tp-${index}`,
        };
      }),
    [orderedLocations, totalRings, effectiveNow, idPrefix, isFindResultActive, findResultStatusById, neo, timeFormat],
  );

  // true only while the Neo draw-in runs; the arcs then go back to their
  // normal dash (a 'stretched' arc needs its own)
  const [drawingIn, setDrawingIn] = useState(
    () => CLOCK_THEME.drawIn && typeof window.matchMedia === 'function' && !window.matchMedia(REDUCED_MOTION_QUERY).matches,
  );
  const [drawInEndMs] = useState(() => Math.max(MARK_DRAW_MS, RING_DRAW_DELAY_MS + (totalRings - 1) * RING_DRAW_STAGGER_MS + RING_DRAW_MS));
  useEffect(() => {
    if (!drawingIn) return;
    const id = setTimeout(() => setDrawingIn(false), drawInEndMs);
    return () => clearTimeout(id);
  }, [drawingIn, drawInEndMs]);
  const glowingRings = ringViews.filter(ring => !ring.closed && (!CLOCK_THEME.ringGlowOnlyInHours || ring.inHours));
  const centerHolidays = holidayLines([...ringViews].reverse().flatMap(ring => ring.holidays));
  const hanukkahNight = Math.max(0, ...ringViews.flatMap(ring => ring.holidays.map(h => h.night ?? 0)));
  const hanukkiah = CLOCK_THEME.ringShape === 'neo' && hanukkahNight > 0 && (
    <g key={hanukkahNight} data-testid="hanukkiah" data-night={hanukkahNight}>
      {Array.from({ length: 9 }, (_, index) => {
        const lit = index === 0 || index > 8 - hanukkahNight;
        return <circle key={index} data-lit={lit} cx={index === 0 ? 425.5 : 455.5 + (index - 1) * 17}
          cy={598} r={lit ? 6 : 2.6} opacity={lit ? 1 : 0.35} className={lit ? styles.holidayLight : undefined}
          style={{ animationDelay: `${index === 0 ? 0 : (9 - index) * 120}ms` }} />;
      })}
    </g>
  );
  const markScale = neoMarkScale(totalRings);
  const clockExtent = neo ? 1 : Math.max(
    1,
    (sweepHandDotRadius(totalRings) + 30) / CENTER,
    CLOCK_THEME.backgroundMark ? (markScale * 11 + 5) / CENTER : 1,
  );
  // inner ring first, then outward, each RING_DRAW_STAGGER_MS after the one inside it
  const drawInProps = (radius: number, fitStatus: CityFitStatus | undefined) =>
    drawingIn && fitStatus !== 'stretched'
      ? {
          pathLength: 1,
          className: styles.drawIn,
          style: {
            '--draw-delay': `${RING_DRAW_DELAY_MS + Math.round(neo ? (radius - 18) / ((NEO_ORBIT_SCALE - 18) / totalRings) : (radius - INNER_RING_RADIUS) / RING_RADIUS_STEP) * RING_DRAW_STAGGER_MS}ms`,
            '--draw-duration': `${RING_DRAW_MS}ms`,
          } as CSSProperties,
        }
      : {};

  const homeRadius = ringRadius(totalRings - 1, totalRings);
  const rippleCoreRadius = homeRadius * RIPPLE_CORE_RATIO;
  // driven by `effectiveNow`, matching every other angle on the ring (working-hours
  // arcs, the NOW axis itself): the dot is anchored to the ring's own rotating
  // reference frame, not a fixed screen position, so scrubbing sweeps it around
  // exactly like the rest of the dial — it represents the meeting's fixed instant
  // relative to whatever moment the dial is currently previewing
  // only shows a meeting's dot on the calendar day it actually falls on (home
  // timezone) — the angle alone repeats every 24h, so without this a meeting a day
  // (or more) away would otherwise draw right on top of one happening today
  const meetingDots = useMemo(() => {
    const visibleMeetingDots: Array<{ meeting: Meeting; position: Point }> = [];
    // `meetings` rides along in the shareable config (URL hash/localStorage), so a
    // viewer who hasn't signed in on this device shouldn't see the owner's dots
    if (!isGoogleCalendarConnected) return visibleMeetingDots;
    const viewedDateKey = getCityDateKey(effectiveNow, home.timezoneId);
    for (const meeting of meetings) {
      const instant = parseMeetingInstant(meeting.startISO);
      if (!instant) {
        console.error('overlap: skipping meeting with an invalid startISO', meeting.id, meeting.startISO);
      } else {
        const isOnViewedDate = getCityDateKey(instant, home.timezoneId) === viewedDateKey;
        if (isOnViewedDate) {
          visibleMeetingDots.push({ meeting, position: neo ? neoPoint(18, meetingAngle(instant, effectiveNow)) : pointOnCircle(homeRadius, meetingAngle(instant, effectiveNow)) });
        }
      }
    }
    return visibleMeetingDots;
  }, [meetings, homeRadius, effectiveNow, home.timezoneId, isGoogleCalendarConnected, neo]);

  const bezelRadius = bezelBaseRadius(totalRings);
  const ticks = useMemo(() => (CLOCK_THEME.bezelTicks ? bezelTicks(bezelRadius) : []), [bezelRadius]);
  // ring radii depend only on index/totalRings (not `now`), so this only needs
  // to recompute when the ring count changes, not every tick like ringViews does
  const chevrons = useMemo(
    () => directionChevrons(Array.from({ length: totalRings }, (_, index) => neo ? CENTER - neoPoint(neoRingScale(index, totalRings), 270).x : ringRadius(index, totalRings))),
    [totalRings, neo],
  );
  // computed once at mount (not from the reactive `now` prop) so this only ever supplies the
  // very first paint, before useSweepAngle's effect takes over the DOM directly — if this were
  // recomputed from `now` on every render instead, that once-a-second re-render would clobber
  // useSweepAngle's frame-accurate writes (see useSweepAngle.ts)
  const [initialHandAngle] = useState(() => handAngle(new Date()));
  const handRef = useRef<SVGGElement>(null);
  useSweepAngle(handRef, neo);
  const glowFilterId = `${idPrefix}-glow`;
  const fadeLineId = `${idPrefix}-fade-line`;
  const markerBaseY = neoPoint(NEO_ORBIT_SCALE, 0).y - 29;
  const fadeLineTopY = neo ? markerBaseY + 12 * Math.sqrt(3) : topMarkerApexY(totalRings);
  const guideEndY = neo ? neoPoint(18 + NEO_LABEL_OFFSET, 0).y - 10 : CENTER;

  const homeTime = getCityTime(effectiveNow, home.timezoneId, timeFormat);
  const [homeClock, homePeriod] = homeTime.label.split(' ');
  const homeDateLabel = getCityDateLabel(effectiveNow, home.timezoneId);
  // previewOffsetMs itself is never clamped (a long drag or a burst of arrow-key
  // presses can carry it past a single day), but the ARIA slider's advertised range
  // is +/-24h — aria-valuenow must stay within aria-valuemin/aria-valuemax or it's an
  // invalid slider for assistive tech
  const clampedScrubValueMs = Math.min(SCRUB_RANGE_MS, Math.max(-SCRUB_RANGE_MS, previewOffsetMs));

  // true on any platform for as long as a scrub preview is live — scheduling
  // has no separate mode/form to switch into anymore, so `mode` just stays
  // 'view' throughout. Swaps ControlCluster's icon menu for Cancel/Schedule
  // (and, if the preview lands on an existing meeting, Remove Meeting too).
  // also visible during the scrub hint — the demo drives a real
  // previewOffsetMs, so the real Schedule action pops visible to show what
  // the gesture leads to (see .scrubHintBlocker below, which keeps it
  // visible-but-unclickable during the demo specifically).
  // a legitimately "found" result can land at offset 0 (now is already
  // optimal), so the bar must stay visible on isFindResultActive alone, not
  // just a nonzero preview offset
  const isScrubActionBarVisible = mode === 'view' && (previewOffsetMs !== 0 || isFindResultActive);

  // ControlCluster is memo()'d specifically so it doesn't re-render on WorldClock's
  // once-a-second `now` tick — a fresh scrubActions object/callbacks every render would
  // defeat that for the whole duration of a scrub, so this is memoized on the values
  // that actually determine its shape rather than rebuilt inline in the JSX below
  const scrubActions = useMemo<ScrubActions | undefined>(() => {
    if (!isScrubActionBarVisible) return undefined;
    return {
      onSchedule: () => onQuickSchedule?.(),
      onCancel: () => onBackToNow?.(),
      isScheduling: isQuickScheduling,
      matchedMeeting: hasMatchedMeeting ? { onRemove: () => onRemoveMeeting?.(), isRemoving: isRemovingMeeting } : undefined,
    };
  }, [isScrubActionBarVisible, onQuickSchedule, onBackToNow, isQuickScheduling, hasMatchedMeeting, onRemoveMeeting, isRemovingMeeting]);

  // while a Find Time result is active, the count reflects what the search
  // actually achieved (in-hours + stretched) rather than only strict
  // in-hours — otherwise this line could contradict the checkboxes/arcs
  // right next to it (e.g. reading "1/5" while 3 cities visibly fit)
  const statusAvailableCount = isFindResultActive
    ? ringViews.filter((ring) => ring.fitStatus && ring.fitStatus !== 'out').length
    : ringViews.filter((ring) => ring.inHours).length;
  const totalCount = ringViews.length;
  // single short line (was two stacked lines): the colored dot still carries the
  // available/none signal on its own, so the count + legend can share one line
  // instead of needing a whole sentence to spell out "none available"
  const statusText = `${statusAvailableCount}/${totalCount} teams available • ${RING_COLOR_LEGEND_TEXT}`;
  const statusColor = statusAvailableCount === 0 ? CLOCK_THEME.statusNone : statusAvailableCount >= STATUS_GOOD_THRESHOLD ? CLOCK_THEME.statusGood : CLOCK_THEME.statusPartial;
  const statusGlow = statusAvailableCount === 0 ? 'transparent' : hexToRgba(statusColor, 0.7);

  const summary = ringViews.map((ring) => `${ring.location.label} ${ring.time.label}${ring.holidays.length ? (ring.holidays.some(h => h.closed) ? ', closed for ' : ', ') : ''}${ring.holidays.map(h => `${h.name}${h.detail ? `, ${h.detail}` : ''}`).join('; ')}${ring.inHours ? ', in working hours' : ring.closed ? ', off hours' : ''}`).join('. ');

  return (
    <section
      className={styles.stage}
      data-testid="clock-stage"
      aria-label="World clock — shared working hours across timezones"
      data-legend={showLegend || undefined}
      data-chrome-hidden={isChromeHidden || undefined}
      data-wall={isWall || undefined}
    >
      {/* a wall screen never shows the header, not even while a touch brings the
          controls back (those fade with data-chrome-hidden instead) */}
      {!isWall && (
        <>
          <div className={styles.context} aria-hidden="true">
            <div className={styles.eyebrow} data-testid="clock-eyebrow">
              Overlap&nbsp;Clock
            </div>
            <div className={styles.headline} data-testid="clock-headline">
              World Clock at a Glance
            </div>
          </div>

          {headerExtra && <div className={styles.headerExtra}>{headerExtra}</div>}
        </>
      )}

      <div className={styles.controlClusterWrap}>
        <ControlCluster
          mode={mode}
          onSetMode={onSetMode}
          onShare={onShare}
          isExpanded={isMenuExpanded}
          onExpandedChange={onMenuExpandedChange}
          scrubActions={scrubActions}
          isScrubHintActive={isScrubHintVisible}
        />
      </div>
      {isScrubHintVisible && <div className={styles.scrubHintBlocker} data-testid="scrub-hint-blocker" />}
      {mode === 'edit' &&
        modePanelContent &&
        (isPortrait ? (
          <MobileConfigView
            settingsContent={settingsContent}
            addLocationContent={modePanelContent}
            manageLocationsContent={manageLocationsElement}
            onClose={() => onSetMode('view')}
          />
        ) : (
          <div className={styles.modePanel}>
            <ConfigPanel settingsContent={settingsContent} addLocationContent={modePanelContent} manageLocationsContent={manageLocationsElement} />
          </div>
        ))}
      <Toast message={toastMessage} />

      <div
        className={styles.clockContainer}
        style={{ '--clock-extent': clockExtent } as CSSProperties}
        data-scrubbable={isScrubbable || undefined}
        data-scrubbing={isScrubbing || undefined}
        tabIndex={isScrubbable ? 0 : undefined}
        role={isScrubbable ? 'slider' : undefined}
        aria-label={
          isScrubbable
            ? 'Drag, or use Up/Down (Shift for hours) to preview a different meeting time'
            : undefined
        }
        aria-valuenow={isScrubbable ? clampedScrubValueMs : undefined}
        aria-valuemin={isScrubbable ? -SCRUB_RANGE_MS : undefined}
        aria-valuemax={isScrubbable ? SCRUB_RANGE_MS : undefined}
        aria-valuetext={isScrubbable ? `${home.label} time ${homeTime.label}` : undefined}
        {...(isScrubbable ? scrubBind : undefined)}
      >
        {/* glass disc sits behind the SVG so the strike line draws on top of it, un-dimmed */}
        {!neo && <div className={styles.glassDisc} aria-hidden="true" />}

        <svg viewBox="0 0 1000 1000" className={styles.svg} aria-hidden="true">
          <defs>
            <filter id={glowFilterId} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation={CLOCK_THEME.ringGlowBlur} />
            </filter>
            <linearGradient id={fadeLineId} gradientUnits="userSpaceOnUse" x1={CENTER} y1={fadeLineTopY} x2={CENTER} y2={guideEndY}>
              <stop offset="0%" stopColor={CLOCK_THEME.guideLine} stopOpacity={CLOCK_THEME.guideLineOpacity} />
              <stop offset="100%" stopColor={CLOCK_THEME.guideLine} stopOpacity={0} />
            </linearGradient>
            {ringViews.map((ring) => (
              <path key={ring.textPathId} id={ring.textPathId} d={ring.topArcPath} fill="none" />
            ))}
          </defs>

          {CLOCK_THEME.backgroundMark && !neo && (
            <g transform={neoMarkTransform(totalRings)} data-testid="neo-mark">
              <path
                d={NEO_MARK_OUTLINE}
                pathLength={1}
                fill="none"
                stroke={CLOCK_THEME.hand}
                strokeOpacity={0.35}
                // the stroke is in the mark's 22-unit space, so divide by the scale;
                // vector-effect="non-scaling-stroke" would break the pathLength draw-in
                strokeWidth={1.5 / markScale}
                strokeLinejoin="round"
                className={drawingIn ? styles.drawIn : undefined}
                style={drawingIn ? ({ '--draw-delay': '0ms', '--draw-duration': `${MARK_DRAW_MS}ms` } as CSSProperties) : undefined}
              />
            </g>
          )}
          {ringViews.map((ring) => (
            neo ? <g key={`base-${ring.location.id}`} data-testid={ring.location.isHome ? 'neo-mark' : undefined}>
              <path d={NEO_MARK_OUTLINE} transform={neoTransform(ring.radius)} fill="none"
                stroke={CLOCK_THEME.ringTrack}
                strokeWidth={CLOCK_THEME.ringTrackWidth / ring.radius} />
            </g> : <circle key={`base-${ring.location.id}`} cx={500} cy={500} r={ring.radius} fill="none" stroke={CLOCK_THEME.ringTrack} strokeWidth={CLOCK_THEME.ringTrackWidth} />
          ))}

          <g filter={`url(#${glowFilterId})`} opacity={CLOCK_THEME.ringGlowOpacity}>
            {glowingRings.map((ring) => (
              <path
                key={`glow-${ring.location.id}`}
                {...drawInProps(ring.radius, ring.fitStatus)}
                d={ring.arcPath}
                fill="none"
                stroke={CLOCK_THEME.ringColor ?? ring.location.color}
                strokeWidth={CLOCK_THEME.ringGlowWidth}
                strokeLinecap="round"
                strokeDasharray={ring.fitStatus === 'stretched' ? STRETCHED_ARC_DASH : undefined}
              />
            ))}
          </g>
          {ringViews.filter(ring => !ring.closed).map((ring) => (
            <path
              key={`crisp-${ring.location.id}`}
              {...drawInProps(ring.radius, ring.fitStatus)}
              d={ring.arcPath}
              fill="none"
              stroke={CLOCK_THEME.ringColor ?? ring.location.color}
              strokeWidth={CLOCK_THEME.ringWidth}
              strokeOpacity={ring.inHours ? 1 : CLOCK_THEME.outOfHoursRingOpacity}
              strokeLinecap="round"
              strokeDasharray={ring.fitStatus === 'stretched' ? STRETCHED_ARC_DASH : undefined}
              data-fit-status={ring.fitStatus}
              data-holiday-state={ring.state}
            />
          ))}

          {CLOCK_THEME.ringShape === 'neo' && ringViews.filter(ring => ring.holidays.some(festiveAccent)).slice(0, 5).map((ring, i) => {
            const p = neo ? neoPoint(ring.radius + 0.5, 100 + 28 * i) : pointOnCircle(ring.radius, 100 + 28 * i);
            const size = 5;
            return <path key={`star-${ring.location.id}`} className={styles.holidayStar} style={{ animationDelay: `${i * 1.7}s` }} d={`M${p.x},${p.y-size} Q${p.x+1},${p.y-1} ${p.x+size},${p.y} Q${p.x+1},${p.y+1} ${p.x},${p.y+size} Q${p.x-1},${p.y+1} ${p.x-size},${p.y} Q${p.x-1},${p.y-1} ${p.x},${p.y-size}`} fill={CLOCK_THEME.ringColor ?? ring.location.color} />;
          })}

          {ringViews.map((ring) => {
            const textColor = ring.inHours ? CLOCK_THEME.inHoursLabel : CLOCK_THEME.outOfHoursLabel;
            const layout = neoLabelLayout(ring.radius, !shortLabels);
            const halfLength = labelArcHalfLength(ring.labelRadius);
            if (neo) return (
              <g key={`label-${ring.location.id}`} data-testid={`ring-label-${ring.location.id}`}
                transform={`translate(${layout.x} ${layout.y}) rotate(-45)`} fill={textColor}>
                <text x={layout.code.x} y={layout.code.y + layout.code.height / 2} fontFamily="Space Grotesk" fontSize={shortLabels ? 16 : 10} dominantBaseline="central"
                  textLength={shortLabels ? layout.code.width : Math.min(layout.code.width, ring.location.label.length * 6)} lengthAdjust="spacingAndGlyphs" xmlSpace="preserve">
                  {(shortLabels ? cityCode(ring.location.label) : ring.location.label).padStart(shortLabels ? 3 : 0, '\u2007')}
                </text>
                <text x={layout.time.x} y={layout.time.y + layout.time.height / 2} fontFamily={CLOCK_THEME.timeFont} fontSize={shortLabels ? 16 : 10} fontWeight={CLOCK_THEME.timeFontWeight}
                  dominantBaseline="central" className={styles.tabularTime} textLength={shortLabels ? layout.time.width : undefined} lengthAdjust="spacingAndGlyphs" xmlSpace="preserve">
                  {ring.time.label.padStart(8, '\u2007')}
                </text>
              </g>
            );
            return (
              <g key={`label-${ring.location.id}`} data-testid={`ring-label-${ring.location.id}`}>
                <text fill={textColor} fontFamily="Space Grotesk" fontSize={23} fontWeight={400} letterSpacing={shortLabels ? undefined : "0.4"} dominantBaseline="central">
                  <textPath href={`#${ring.textPathId}`} startOffset={halfLength - LABEL_DOT_GAP}
                    textAnchor="end" textLength={shortLabels ? 40 : undefined} lengthAdjust={shortLabels ? "spacingAndGlyphs" : undefined} xmlSpace={shortLabels ? "preserve" : undefined}>
                    {(shortLabels ? cityCode(ring.location.label) : ring.location.label).padStart(shortLabels ? 3 : 0, '\u2007')}
                  </textPath>
                </text>
                <text fill={textColor} fontFamily={CLOCK_THEME.timeFont} fontSize={22} fontWeight={CLOCK_THEME.timeFontWeight}
                  dominantBaseline="central" letterSpacing={timeFormat === "24h" ? "0.5" : undefined} className={timeFormat === "12h" ? styles.tabularTime : undefined}>
                  <textPath href={`#${ring.textPathId}`} startOffset={halfLength + LABEL_DOT_GAP}
                    textAnchor="start" textLength={timeFormat === "12h" ? 100 : undefined} lengthAdjust={timeFormat === "12h" ? "spacingAndGlyphs" : undefined} xmlSpace={timeFormat === "12h" ? "preserve" : undefined}>
                    {timeFormat === '12h' ? ring.time.label.padStart(8, '\u2007') : ring.time.label}
                  </textPath>
                </text>
              </g>
            );
          })}

          {/* subtle guide from the triangle down to the center readout, behind all the dots */}
          <line x1={CENTER} y1={fadeLineTopY} x2={CENTER} y2={guideEndY} stroke={`url(#${fadeLineId})`} strokeWidth={1.5} />

          {ringViews.map((ring) => (
            <circle
              key={`dot-${ring.location.id}`}
              cx={ring.dotPosition.x.toFixed(2)}
              cy={ring.dotPosition.y.toFixed(2)}
              r={ring.location.isHome ? HOME_DOT_RADIUS : WORLD_DOT_RADIUS}
              fill={ring.closed ? 'var(--color-bg)' : ring.inHours ? CLOCK_THEME.inHoursDot : CLOCK_THEME.outOfHoursDot}
              stroke={ring.closed ? CLOCK_THEME.outOfHoursDot : undefined}
              strokeWidth={ring.closed ? 1 : undefined}
              data-holiday-state={ring.state}
              style={{ filter: `drop-shadow(0 0 4px ${ring.inHours ? CLOCK_THEME.inHoursDotGlow : 'transparent'})` }}
            />
          ))}

          {meetingDots.map(({ meeting, position }) => (
            <circle
              key={`meeting-${meeting.id}`}
              cx={position.x.toFixed(2)}
              cy={position.y.toFixed(2)}
              r={MEETING_DOT_RADIUS}
              fill={CLOCK_THEME.meetingDot}
              style={{ filter: `drop-shadow(0 0 5px ${hexToRgba(CLOCK_THEME.meetingDot, 0.7)})` }}
            />
          ))}

          {chevrons.map((chevron, index) => (
            <g key={index} transform={`rotate(${chevron.angle} 500 500)`}>
              <polyline
                points={chevron.points}
                fill="none"
                stroke={CLOCK_THEME.chevron}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={chevron.opacity}
              />
            </g>
          ))}

          {ticks.map((tick, index) =>
            index === 0 ? null : (
              <line
                key={index}
                x1={tick.x1.toFixed(2)}
                y1={tick.y1.toFixed(2)}
                x2={tick.x2.toFixed(2)}
                y2={tick.y2.toFixed(2)}
                stroke={tick.stroke}
                strokeWidth={tick.width}
                strokeLinecap="round"
              />
            ),
          )}

          {/* sole "now" marker: a triangle fixed at 12 o'clock, apex pointing into the dial */}
          <polygon
            points={neo ? `488,${markerBaseY} 512,${markerBaseY} 500,${fadeLineTopY}` : topMarkerPoints(totalRings)}
            fill={CLOCK_THEME.hand}
            style={{ filter: `drop-shadow(0 0 4px ${CLOCK_THEME.handGlow})` }}
          />

          {neo && <g transform="translate(500 500) scale(0.62) translate(-500 -500)">
            <g transform={neoTransform(18)}>
              <path data-testid="center-ripple" d={NEO_MARK_OUTLINE} fill="none" stroke={CLOCK_THEME.hand} strokeWidth={1 / 18} className={styles.ripple} style={{ '--ripple-scale': NEO_ORBIT_SCALE / (18 * 0.62) } as CSSProperties} />
            </g>
          </g>}
          {CLOCK_THEME.secondsMotion === 'orbit' && !neo && (
            <circle
              data-testid="center-ripple"
              cx={CENTER}
              cy={CENTER}
              r={rippleCoreRadius.toFixed(2)}
              fill="none"
              stroke={CLOCK_THEME.hand}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              className={styles.ripple}
              style={{ '--ripple-scale': (orbitRadius(totalRings) / rippleCoreRadius).toFixed(3) } as CSSProperties}
            />
          )}

          <g ref={handRef} data-testid="sweep-hand" transform={neo ? undefined : `rotate(${initialHandAngle.toFixed(2)} 500 500)`}>
            {CLOCK_THEME.secondsMotion === 'orbit' ? (
              <path
                d={neo ? neoOrbitPath(initialHandAngle / 6) : orbitArcPath(orbitRadius(totalRings), ORBIT_SPAN_DEG)}
                fill="none"
                stroke={CLOCK_THEME.hand}
                strokeWidth={2.5}
                strokeLinecap="round"
                className={styles.orbitGlow}
              />
            ) : (
              <>
              <line
                x1={500}
                y1={(CENTER - sweepHandOuterRadius(totalRings)).toFixed(2)}
                x2={500}
                y2={(CENTER - sweepHandInnerRadius(totalRings)).toFixed(2)}
                stroke={CLOCK_THEME.hand}
                strokeWidth={2}
                strokeLinecap="round"
                style={{ filter: `drop-shadow(0 0 4px ${CLOCK_THEME.handGlow})` }}
              />
              <circle
                cx={500}
                cy={(CENTER - sweepHandDotRadius(totalRings)).toFixed(2)}
                r={2.6}
                fill={CLOCK_THEME.hand}
                style={{ filter: `drop-shadow(0 0 5px ${CLOCK_THEME.handDotGlow})` }}
              />
              </>
            )}
          </g>
          {/* the star cut out of the logo, where the logo has it; fill only, so no edge cuts through the text */}
          {neo && <path data-testid="neo-star" d={NEO_MARK_STAR} transform={neoTransform(NEO_HOME_SCALE)} fill={CLOCK_THEME.hand} fillOpacity={NEO_STAR_FILL_OPACITY} />}
          {neo && <g textAnchor="middle" fill={CLOCK_THEME.hand}>
            <text x="500" y="452" fontSize="15" letterSpacing="4.3" opacity="0.6" data-testid="center-local-label">{(shortLabels ? cityCode(home.label) : home.label.toUpperCase())}</text>
            <text x="500" y="512" fontSize="70" fontFamily={CLOCK_THEME.timeFont} fontWeight="700" className={styles.tabularTime}>{homeClock}{homePeriod && <tspan fontSize="28"> {homePeriod}</tspan>}</text>
            <text x="500" y="546" fontSize="22" letterSpacing="2.9" opacity="0.6">{homeDateLabel}</text>
          </g>}
          <g textAnchor="middle" fill={CLOCK_THEME.ringColor ?? CLOCK_THEME.inHoursLabel}>
            {neo && centerHolidays.map((line, index) => <text key={line} x="500" y={572 + index * 19} fontSize="14" textLength={line.length > 22 ? 220 : undefined} lengthAdjust="spacingAndGlyphs" letterSpacing={neo ? '2.6' : '1'}>{line}</text>)}
            {neo && <g transform={`translate(0 ${(centerHolidays.length - 1) * 19})`}>{hanukkiah}</g>}
          </g>
        </svg>

        {!neo && <div className={styles.centerOverlay} aria-hidden="true">
          <div className={styles.centerLocalLabel} data-testid="center-local-label">
            {(shortLabels ? cityCode(home.label) : home.label.toUpperCase())}
          </div>
          <div className={`${styles.centerTime} ${timeFormat === "12h" ? styles.tabularTime : ""}`}>{homeClock}{homePeriod && <span className={styles.dayPeriod}> {homePeriod}</span>}</div>
          <div className={styles.centerDate}>{homeDateLabel}</div>
          {centerHolidays.map(line => <div key={line} className={styles.plainHoliday}>{line}</div>)}
          {hanukkiah && <svg width="150" height="24" viewBox="410 585 180 26" fill={CLOCK_THEME.hand}>{hanukkiah}</svg>}
        </div>}

        {isScrubHintVisible && (
          <ScrubHint
            offsetMs={previewOffsetMs}
            totalRings={totalRings}
            onDismiss={() => onDismissScrubHint?.()}
            isDismissing={isScrubHintDismissing}
          />
        )}

        {isFindResultActive &&
          ringViews
            .filter((ring) => !ring.location.isHome)
            .map((ring) => {
              const unreachableReason = unreachableRingReasonById?.[ring.location.id];
              // RingIncludeCheckboxProps models disabled/disabledReason as a
              // discriminated union, so the pairing is built once here rather
              // than as two independently-typed props that could drift apart
              const disabledProps: { disabled: false } | { disabled: true; disabledReason: string } = unreachableReason
                ? { disabled: true, disabledReason: unreachableReason }
                : { disabled: false };
              return (
                <RingIncludeCheckbox
                  key={`include-${ring.location.id}`}
                  location={ring.location}
                  dotPosition={ring.dotPosition}
                  // unchecking every ring, including the very last one, is
                  // allowed — it just leaves the search running over home
                  // alone instead of forcing the clock back to "now"
                  checked={!excludedRingIds?.has(ring.location.id)}
                  {...disabledProps}
                  onToggle={() => onToggleRingIncluded?.(ring.location.id)}
                />
              );
            })}
      </div>

      <div className={styles.statusRow}>
        <span className={styles.statusInfo}>
          <span
            aria-hidden="true"
            className={styles.statusDot}
            style={{ background: statusColor, boxShadow: statusAvailableCount === 0 ? 'none' : `0 0 9px ${statusGlow}` }}
          />
          <span aria-hidden="true" className={styles.statusText} data-testid="clock-status-text">
            {statusText}
          </span>
        </span>
        {onFindTime && rings.length > 0 && (
          <button
            type="button"
            data-testid="control-find-time-button"
            className={isFindResultActive ? styles.findTimeButtonActive : pillButtonStyles.pillButton}
            aria-pressed={isFindResultActive}
            onClick={() => (isFindResultActive ? onBackToNow?.() : onFindTime?.())}
          >
            <SparkleIcon />
            Find overlap
          </button>
        )}
      </div>

      {/* part of the idle-fade chrome group, like the header and ControlCluster:
          in ambient "wall display" mode only the clock face stays lit. Any
          interaction brings these back before they can be clicked. */}
      <div className={styles.bottomLinks} data-testid="bottom-links">
        <a
          className={styles.githubLink}
          data-testid="github-link"
          href="https://github.com/ayaniv/overlap"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
        <span className={styles.bottomLinkSeparator} aria-hidden="true">
          •
        </span>
        <a
          className={styles.privacyLink}
          data-testid="meeting-planner-link"
          href={meetingPlannerHref}
          target="_blank"
          rel="noreferrer"
        >
          How it works
        </a>
        <span className={styles.bottomLinkSeparator} aria-hidden="true">
          •
        </span>
        <a className={styles.privacyLink} data-testid="privacy-link" href={privacyHref} target="_blank" rel="noreferrer">
          Privacy
        </a>
        {onOpenInWebApp && (
          <>
            <span className={styles.bottomLinkSeparator} aria-hidden="true">
              •
            </span>
            <button
              type="button"
              className={`${styles.privacyLink} ${styles.linkButtonReset}`}
              data-testid="open-in-web-app"
              onClick={onOpenInWebApp}
            >
              Open in Overlap ↗
            </button>
          </>
        )}
      </div>

      {showLegend && <div className={styles.legendChrome} data-testid="legend-chrome"><ClockLegend color={home.color} /></div>}

      <p className={visuallyHiddenStyles.srOnly} role="status">
        {home.label} local time {homeTime.label}, {homeDateLabel}. {statusText}. {summary}.
      </p>
    </section>
  );
}
