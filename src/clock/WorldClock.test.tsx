import { useIsIdle, DEFAULT_IDLE_TIMEOUT_MS } from '../hooks/useIsIdle';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsProvider } from '../analytics/AnalyticsProvider';
import { createMockAnalyticsService } from '../analytics/mockAnalyticsService';
import { WorldClock } from './WorldClock';
import { MS_PER_HOUR, meetingAngle, pointOnCircle, ringRadius } from './geometry';
import type { RingScrubBind } from './useRingScrub';
import type { Location, Meeting, Mode } from './types';

// useSweepAngle reads window.matchMedia, which jsdom doesn't implement
beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const HOME: Location = { id: 'tel-aviv', label: 'Tel Aviv', timezoneId: 'Asia/Jerusalem', color: '#38BDF8', workStart: 9, workEnd: 18 };
const SF: Location = { id: 'san-francisco', label: 'San Francisco', timezoneId: 'America/Los_Angeles', color: '#FB7185', workStart: 9, workEnd: 18 };
const NOW = new Date('2026-01-01T12:00:00.000Z');

// a nonzero previewOffsetMs is what puts WorldClock into scrub mode — it's the
// gate on the scrub action bar (`isScrubActionBarVisible` in WorldClock.tsx),
// so tests that need the Cancel/Schedule buttons on screen must pass one. The
// exact size is arbitrary; one hour just reads as an obvious "scrubbed away
// from now" value.
const SCRUBBED_PREVIEW_OFFSET_MS = MS_PER_HOUR;

function renderClock(mode: Mode, rings: Location[] = [SF], meetings: Meeting[] = []) {
  const onRemoveLocation = vi.fn();
  render(
    <AnalyticsProvider service={createMockAnalyticsService()}>
      <WorldClock
        now={NOW}
        home={HOME}
        rings={rings}
        meetings={meetings}
        mode={mode}
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={onRemoveLocation}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
      />
    </AnalyticsProvider>,
  );
  return { onRemoveLocation };
}

const SCRUB_BIND: RingScrubBind = {
  onPointerDown: vi.fn(),
  onPointerMove: vi.fn(),
  onPointerUp: vi.fn(),
  onKeyDown: vi.fn(),
};

// removing a location is now exclusively a ManageLocationsList affordance
// (see ManageLocationsList.test.tsx) — WorldClock no longer renders its own
// on-ring remove control

function renderClockWithPanel(mode: Mode, onReorder = vi.fn(), overrides: Partial<{ isPortrait: boolean; onSetMode: (mode: Mode) => void; onShowLegendChange: (show: boolean) => void; onDisplaySettingsChange: (patch: Partial<import("./types").DisplaySettings>) => void }> = {}) {
  render(
    <AnalyticsProvider service={createMockAnalyticsService()}>
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode={mode}
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={onReorder}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        modePanelContent={<div>Form</div>}
        {...overrides}
      />
    </AnalyticsProvider>,
  );
}

describe('WorldClock manage-locations list', () => {
  it('lists home first, then rings, once the Manage locations accordion section is opened', async () => {
    const user = userEvent.setup();
    renderClockWithPanel('edit');

    await user.click(screen.getByTestId('manage-locations-section-toggle'));

    const rows = screen.queryAllByRole('listitem').filter(row => !row.closest('[aria-label="Clock legend"]'));
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Tel Aviv');
    expect(rows[1].textContent).toContain('San Francisco');
  });

  it('threads onReorder through to the list (reorder mechanics covered by ManageLocationsList.test.tsx)', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    renderClockWithPanel('edit', onReorder);

    await user.click(screen.getByTestId('manage-locations-section-toggle'));

    expect(screen.getByTestId('reorder-handle-san-francisco')).toBeTruthy();
  });

  it('is not rendered outside edit mode, even with a mode panel present', () => {
    renderClockWithPanel('view');
    expect(screen.queryAllByRole('listitem').filter(row => !row.closest('[aria-label="Clock legend"]'))).toHaveLength(0);
  });
});

// mobile Config view: the desktop floating ConfigPanel (position: absolute, no
// scroll container) could get its Add/Manage-locations content pushed off-screen
// by the on-screen keyboard with no way back — MobileConfigView replaces it
// wholesale on portrait with a real scrollable page showing both sections at once
describe('WorldClock mobile Config view (isPortrait)', () => {
  it('renders MobileConfigView instead of the floating ConfigPanel when isPortrait and in edit mode', () => {
    renderClockWithPanel('edit', vi.fn(), { isPortrait: true });

    expect(screen.getByTestId('mobile-config-title').textContent).toBe('Manage clock');
    expect(screen.getByTestId('mobile-config-done')).toBeTruthy();
  });

  it('shows both sections at once, with no accordion toggle needed to reach Manage locations', () => {
    renderClockWithPanel('edit', vi.fn(), { isPortrait: true });

    expect(screen.getByTestId('mobile-add-location-body').textContent).toBe('Form'); // the addLocationContent passed in
    expect(screen.queryAllByRole('listitem').filter(row => !row.closest('[aria-label="Clock legend"]'))).toHaveLength(2); // Manage locations rows, visible without any click
    expect(screen.queryByTestId('manage-locations-section-toggle')).toBeNull(); // no accordion header here
  });

  it('calls onSetMode("view") when Done is tapped', async () => {
    const user = userEvent.setup();
    const onSetMode = vi.fn();
    renderClockWithPanel('edit', vi.fn(), { isPortrait: true, onSetMode });

    await user.click(screen.getByTestId('mobile-config-done'));

    expect(onSetMode).toHaveBeenCalledWith('view');
  });

  // the header's own "Done" is the only exit affordance here — ManageLocationsList's
  // own Close button (still shown on desktop, see below) would be a redundant second
  it('omits ManageLocationsList\'s own Close button, since the header Done already covers it', () => {
    renderClockWithPanel('edit', vi.fn(), { isPortrait: true });

    expect(screen.queryByTestId('manage-locations-close')).toBeNull();
  });

  it('still uses the desktop accordion ConfigPanel when isPortrait is false (default)', () => {
    renderClockWithPanel('edit');

    expect(screen.queryByTestId('mobile-config-title')).toBeNull();
    expect(screen.getByTestId('manage-locations-section-toggle')).toBeTruthy();
    expect(screen.queryAllByRole('listitem').filter(row => !row.closest('[aria-label="Clock legend"]'))).toHaveLength(0); // collapsed by default, behind the accordion
  });

});

// WorldClock trusts its `isPortrait` prop directly — the caller (App.tsx) is
// responsible for freezing it for the duration of an edit session so a live
// orientation flip (Chrome/WebKit-for-iOS's keyboard shrinking the layout
// viewport) can't swap MobileConfigView out for the desktop ConfigPanel mid-edit
// and unmount the focused AddLocationForm input. See App.test.tsx's "isPortrait
// is frozen for the duration of an edit session" for that regression coverage.

describe('WorldClock scrub slider', () => {
  it('has no slider role when scrubBind is not provided', () => {
    renderClock('view');
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('exposes a complete ARIA slider when scrubBind is provided', () => {
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        previewOffsetMs={2 * MS_PER_HOUR}
        scrubBind={SCRUB_BIND}
      />,
    );

    const slider = screen.getByRole('slider');
    expect(slider.getAttribute('aria-valuenow')).toBe(String(2 * MS_PER_HOUR));
    expect(slider.getAttribute('aria-valuemin')).toBe(String(-24 * MS_PER_HOUR));
    expect(slider.getAttribute('aria-valuemax')).toBe(String(24 * MS_PER_HOUR));
    expect(slider.getAttribute('aria-valuetext')).toBeTruthy();
  });

  it('clamps aria-valuenow to aria-valuemin/aria-valuemax, since the raw offset itself is never clamped', () => {
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        previewOffsetMs={100 * MS_PER_HOUR}
        scrubBind={SCRUB_BIND}
      />,
    );

    const slider = screen.getByRole('slider');
    expect(slider.getAttribute('aria-valuenow')).toBe(String(24 * MS_PER_HOUR));
  });

  it('clamps a large negative offset to aria-valuemin', () => {
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        previewOffsetMs={-100 * MS_PER_HOUR}
        scrubBind={SCRUB_BIND}
      />,
    );

    const slider = screen.getByRole('slider');
    expect(slider.getAttribute('aria-valuenow')).toBe(String(-24 * MS_PER_HOUR));
  });
});

describe('WorldClock copy', () => {
  it('shows the current top-of-page branding and an accurate status line, without a global working-hours legend', () => {
    renderClock('view');

    expect(screen.getByTestId('clock-headline').textContent).toBe('World Clock at a Glance');
    expect(screen.getByTestId('clock-eyebrow').textContent).toBe('Overlap Clock');
    // per-location working hours are per-ring, so no single "Home working hours" line
    expect(document.body.textContent).not.toMatch(/Home working hours/);
  });

  it('links to the source repo at the bottom of the page', () => {
    renderClock('view');

    const link = screen.getByTestId('github-link');
    expect(link.getAttribute('href')).toBe('https://github.com/ayaniv/overlap');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  // the web app itself can safely link to the clean form directly, unlike the
  // popup's override (see PopupApp.test.tsx), which points at WEB_APP_PRIVACY_URL
  // instead because a relative path 404s under chrome-extension://
  it('links the footer Privacy link at the clean /privacy path by default', () => {
    renderClock('view');

    const link = screen.getByTestId('privacy-link');
    expect(link.getAttribute('href')).toBe('/privacy');
  });

  // the rendered app is otherwise a full-viewport SVG with no crawlable links, so
  // this footer link is the only path a rendering crawler finds to the landing page
  it('links the footer to the time-zone meeting planner page in a new tab by default', () => {
    renderClock('view');

    const link = screen.getByTestId('meeting-planner-link');
    expect(link.getAttribute('href')).toBe('/time-zone-meeting-planner');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer');
  });

  it('phrases the status line as a single "N/M teams available • local working hours" line, using the real computed count', () => {
    renderClock('view', [SF]); // SF is out of its working hours at NOW (12:00 UTC -> 04:00 PT); home (Tel Aviv) is in hours
    expect(screen.getByTestId('clock-status-text').textContent).toBe('1/2 teams available • local working hours');
  });

  it('recomputes the count from the actual ring list instead of a hardcoded total', () => {
    const SYDNEY: Location = { id: 'sydney', label: 'Sydney', timezoneId: 'Australia/Sydney', color: '#A78BFA', workStart: 9, workEnd: 18 };
    renderClock('view', [SF, SYDNEY]); // SF and Sydney are both out of hours at NOW; only home is in hours
    expect(screen.getByTestId('clock-status-text').textContent).toBe('1/3 teams available • local working hours');
  });
});

// mobile quick-schedule (ControlCluster's scrubActions swap): the only surfaced
// schedule/cancel affordance while portrait scrubbing keeps mode at 'view' (see
// App.tsx's markScrubbed) — desktop never sees this (mode leaves 'view' immediately
// there), so these tests exercise the underlying render/wiring logic directly,
// independent of viewport. ControlCluster's own tests cover the swapped markup in
// isolation; these cover WorldClock actually passing scrubActions through at the
// right moment.
describe('WorldClock mobile quick-schedule (ControlCluster swap)', () => {
  function renderScrubbedClock(onQuickSchedule = vi.fn(), onBackToNow = vi.fn(), previewOffsetMs = MS_PER_HOUR, isQuickScheduling = false) {
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        previewOffsetMs={previewOffsetMs}
        scrubBind={SCRUB_BIND}
        onQuickSchedule={onQuickSchedule}
        onBackToNow={onBackToNow}
        isQuickScheduling={isQuickScheduling}
      />,
    );
    return { onQuickSchedule, onBackToNow };
  }

  it('is absent before any scrub (previewOffsetMs is 0) — the normal icon menu shows instead', () => {
    renderScrubbedClock(vi.fn(), vi.fn(), 0);
    expect(screen.queryByTestId('control-scrub-cancel-button')).toBeNull();
    expect(screen.getByTestId('control-config-button')).toBeTruthy();
  });

  it('swaps in Cancel/Schedule once scrubbed, in view mode, replacing the icon menu', () => {
    renderScrubbedClock();
    expect(screen.getByTestId('control-scrub-cancel-button').textContent).toBe('Cancel');
    expect(screen.getByTestId('control-scrub-schedule-button').textContent).toBe('Schedule');
    expect(screen.queryByTestId('control-config-button')).toBeNull();
    expect(screen.queryByTestId('control-share-button')).toBeNull();
  });

  it('calls onQuickSchedule when Schedule is tapped', async () => {
    const user = userEvent.setup();
    const { onQuickSchedule } = renderScrubbedClock();

    await user.click(screen.getByTestId('control-scrub-schedule-button'));

    expect(onQuickSchedule).toHaveBeenCalledTimes(1);
  });

  it('calls onBackToNow when Cancel is tapped', async () => {
    const user = userEvent.setup();
    const { onBackToNow } = renderScrubbedClock();

    await user.click(screen.getByTestId('control-scrub-cancel-button'));

    expect(onBackToNow).toHaveBeenCalledTimes(1);
  });

  it('reflects an in-flight quick-schedule as a disabled "Scheduling…" state', () => {
    renderScrubbedClock(vi.fn(), vi.fn(), MS_PER_HOUR, true);

    const scheduleButton = screen.getByTestId('control-scrub-schedule-button') as HTMLButtonElement;
    expect(scheduleButton.textContent).toBe('Scheduling…');
    expect(scheduleButton.disabled).toBe(true);
    expect((screen.getByTestId('control-scrub-cancel-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('is hidden while in edit mode, even with a nonzero preview offset', () => {
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="edit"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        previewOffsetMs={MS_PER_HOUR}
        scrubBind={SCRUB_BIND}
        onQuickSchedule={vi.fn()}
        onBackToNow={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('control-scrub-cancel-button')).toBeNull();
    expect(screen.getByTestId('control-config-button')).toBeTruthy();
  });
});

const MEETING: Meeting = { id: 'meeting-1', title: 'Sync', startISO: '2026-01-01T13:00:00.000Z' };

describe('WorldClock meeting dot', () => {
  it('sits at meetingAngle(instant, now) on the home ring when there is no scrub preview', () => {
    const { container } = render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[MEETING]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        isGoogleCalendarConnected
      />,
    );

    const dot = container.querySelector('circle[r="6"]');
    expect(dot).toBeTruthy();
    const homeRadius = ringRadius(1, 2); // [SF, home] -> home is the last of 2 rings
    const expected = pointOnCircle(homeRadius, meetingAngle(new Date(MEETING.startISO), NOW));
    expect(Number(dot?.getAttribute('cx'))).toBeCloseTo(expected.x, 1);
    expect(Number(dot?.getAttribute('cy'))).toBeCloseTo(expected.y, 1);
  });

  it('moves with the scrub preview, staying attached to the ring instead of a fixed screen position', () => {
    const previewOffsetMs = 2 * MS_PER_HOUR;
    const { container } = render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[MEETING]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        previewOffsetMs={previewOffsetMs}
        scrubBind={SCRUB_BIND}
        isGoogleCalendarConnected
      />,
    );

    const dot = container.querySelector('circle[r="6"]');
    const homeRadius = ringRadius(1, 2);
    const effectiveNow = new Date(NOW.getTime() + previewOffsetMs);
    const expected = pointOnCircle(homeRadius, meetingAngle(new Date(MEETING.startISO), effectiveNow));
    expect(Number(dot?.getAttribute('cx'))).toBeCloseTo(expected.x, 1);
    expect(Number(dot?.getAttribute('cy'))).toBeCloseTo(expected.y, 1);

    // sanity: the preview really did move it from the unscrubbed position
    const unscrubbed = pointOnCircle(homeRadius, meetingAngle(new Date(MEETING.startISO), NOW));
    expect(expected.x).not.toBeCloseTo(unscrubbed.x, 1);
  });

  const MEETING_TOMORROW: Meeting = { id: 'meeting-2', title: 'Later', startISO: '2026-01-02T13:00:00.000Z' };

  it('hides the dot when the meeting falls on a different date (home timezone) than the one being viewed', () => {
    const { container } = render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[MEETING_TOMORROW]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        isGoogleCalendarConnected
      />,
    );

    expect(container.querySelector('circle[r="6"]')).toBeNull();
  });

  it('shows the dot once scrubbed forward onto the meeting\'s date', () => {
    const { container } = render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[MEETING_TOMORROW]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        previewOffsetMs={24 * MS_PER_HOUR}
        scrubBind={SCRUB_BIND}
        isGoogleCalendarConnected
      />,
    );

    expect(container.querySelector('circle[r="6"]')).toBeTruthy();
  });

  it('hides every meeting dot when not connected to Google Calendar, even on the right date', () => {
    const { container } = render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[MEETING]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        isGoogleCalendarConnected={false}
      />,
    );

    expect(container.querySelector('circle[r="6"]')).toBeNull();
  });

  it('defaults to hidden when isGoogleCalendarConnected is not passed at all', () => {
    const { container } = render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[MEETING]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
      />,
    );

    expect(container.querySelector('circle[r="6"]')).toBeNull();
  });
});

describe('WorldClock ambient idle mode', () => {
  it('marks the stage data-chrome-hidden when isIdle is true, in view mode', () => {
    const { container, rerender } = render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        isIdle={false}
      />,
    );
    const stage = container.querySelector('section');
    expect(stage?.hasAttribute('data-chrome-hidden')).toBe(false);

    rerender(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        isIdle={true}
      />,
    );

    expect(stage?.hasAttribute('data-chrome-hidden')).toBe(true);
  });

  it('does not mark data-chrome-hidden when isIdle is true but a panel is open (mode !== view)', () => {
    const { container } = render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="edit"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        isIdle={true}
      />,
    );

    const stage = container.querySelector('section');
    expect(stage?.hasAttribute('data-chrome-hidden')).toBe(false);
  });
});

// data-wall is the hook WorldClock.module.css uses to drop the legend band and size the whole
// clock to 94% of the viewport's shorter side (see WorldClock.wallLayout.test.ts)
describe('WorldClock wall screen', () => {
  function renderStage(isWall?: boolean) {
    const headerExtra = <span data-testid="header-extra" />;
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        isWall={isWall}
        headerExtra={headerExtra}
      />,
    );
    return screen.getByTestId('clock-stage');
  }

  it('marks the stage data-wall when isWall is true', () => {
    expect(renderStage(true).hasAttribute('data-wall')).toBe(true);
  });

  it.each([false, undefined])('does not mark the stage data-wall when isWall is %s', (isWall) => {
    expect(renderStage(isWall).hasAttribute('data-wall')).toBe(false);
  });

  it('leaves out the header (eyebrow, headline and headerExtra) when isWall is true', () => {
    renderStage(true);
    expect(screen.queryByTestId('clock-eyebrow')).toBeNull();
    expect(screen.queryByTestId('clock-headline')).toBeNull();
    expect(screen.queryByTestId('header-extra')).toBeNull();
  });

  it('renders the header when isWall is false', () => {
    renderStage(false);
    expect(screen.getByTestId('clock-eyebrow')).toBeTruthy();
    expect(screen.getByTestId('header-extra')).toBeTruthy();
  });
});

describe('WorldClock scrub hint', () => {
  it('renders the scrub hint overlay when isScrubHintVisible is true', () => {
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        isScrubHintVisible={true}
        onDismissScrubHint={vi.fn()}
      />,
    );

    expect(screen.getByTestId('scrub-hint-dismiss-button')).toBeTruthy();
  });

  it('does not render the scrub hint overlay by default', () => {
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('scrub-hint-dismiss-button')).toBeNull();
  });

  it('calls onDismissScrubHint when Got it is clicked', async () => {
    const user = userEvent.setup();
    const onDismissScrubHint = vi.fn();
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        isScrubHintVisible={true}
        onDismissScrubHint={onDismissScrubHint}
      />,
    );

    await user.click(screen.getByTestId('scrub-hint-dismiss-button'));

    expect(onDismissScrubHint).toHaveBeenCalledTimes(1);
  });

  it('shows the scrub action bar (not disabled) alongside a full-stage click blocker while the hint is showing', () => {
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        previewOffsetMs={SCRUBBED_PREVIEW_OFFSET_MS}
        isScrubHintVisible={true}
        onDismissScrubHint={vi.fn()}
      />,
    );

    // the buttons themselves stay enabled — a transparent full-stage blocker
    // (rendered above them, below the tooltip) is what actually prevents
    // interaction, so any button ControlCluster adds in the future is
    // covered automatically rather than needing its own disabled wiring
    expect((screen.getByTestId('control-scrub-schedule-button') as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId('control-scrub-cancel-button') as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId('scrub-hint-blocker')).toBeTruthy();
  });

  it('does not render the click blocker when the hint is not visible', () => {
    render(
      <WorldClock
        now={NOW}
        home={HOME}
        rings={[SF]}
        meetings={[]}
        mode="view"
        onSetMode={vi.fn()}
        isMenuExpanded={false}
        onMenuExpandedChange={vi.fn()}
        onShare={vi.fn()}
        onRemoveLocation={vi.fn()}
        onReorder={vi.fn()}
        onUpdateLocation={vi.fn()}
        onSetHome={vi.fn()}
        previewOffsetMs={SCRUBBED_PREVIEW_OFFSET_MS}
        onDismissScrubHint={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('scrub-hint-blocker')).toBeNull();
  });
});

describe('WorldClock Find Time integration', () => {
  it('renders the Find Time button when onFindTime is provided and there is at least one ring', () => {
    const onFindTime = vi.fn();
    render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          onFindTime={onFindTime}
        />
      </AnalyticsProvider>,
    );

    expect(screen.getByTestId('control-find-time-button')).toBeTruthy();
  });

  it('hides the Find Time button when onFindTime is not provided', () => {
    renderClock('view', [SF], []);

    expect(screen.queryByTestId('control-find-time-button')).toBeNull();
  });

  it('hides the Find Time button when there are no rings, even if onFindTime is provided', () => {
    render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          onFindTime={vi.fn()}
        />
      </AnalyticsProvider>,
    );

    expect(screen.queryByTestId('control-find-time-button')).toBeNull();
  });

  it('renders a checkbox per ring (not home) only while isFindResultActive', () => {
    render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          previewOffsetMs={MS_PER_HOUR}
          isFindResultActive={true}
          excludedRingIds={new Set()}
          onToggleRingIncluded={vi.fn()}
        />
      </AnalyticsProvider>,
    );

    expect(screen.getByTestId('ring-include-checkbox-san-francisco')).toBeTruthy();
    expect(screen.queryByTestId('ring-include-checkbox-tel-aviv')).toBeNull();
  });

  it('does not render any ring checkboxes when isFindResultActive is false', () => {
    render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
        />
      </AnalyticsProvider>,
    );

    expect(screen.queryByTestId('ring-include-checkbox-san-francisco')).toBeNull();
  });

  it('calls onToggleRingIncluded with the ring id when its checkbox is clicked', async () => {
    const user = userEvent.setup();
    const onToggleRingIncluded = vi.fn();
    render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          previewOffsetMs={MS_PER_HOUR}
          isFindResultActive={true}
          excludedRingIds={new Set()}
          onToggleRingIncluded={onToggleRingIncluded}
        />
      </AnalyticsProvider>,
    );

    await user.click(screen.getByTestId('ring-include-checkbox-san-francisco'));

    expect(onToggleRingIncluded).toHaveBeenCalledWith('san-francisco');
  });

  // regression: the last remaining checked ring's checkbox used to be
  // `disabled` to prevent reaching zero included rings — from the user's
  // side that reads as a broken control (fully interactive-looking, but
  // clicks do nothing). WorldClock itself no longer special-cases this;
  // App's handleToggleRingIncluded is what treats unchecking the last one
  // as Back-to-now instead (see App.test.tsx)
  it('keeps every ring checkbox enabled regardless of how many are currently checked', () => {
    const SF2: Location = { id: 'seattle', label: 'Seattle', timezoneId: 'America/Los_Angeles', color: '#34D399', workStart: 9, workEnd: 18 };
    render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF, SF2]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          previewOffsetMs={MS_PER_HOUR}
          isFindResultActive={true}
          excludedRingIds={new Set(['seattle'])}
          onToggleRingIncluded={vi.fn()}
        />
      </AnalyticsProvider>,
    );

    expect((screen.getByTestId('ring-include-checkbox-san-francisco') as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByTestId('ring-include-checkbox-seattle') as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId('ring-include-checkbox-seattle') as HTMLInputElement).disabled).toBe(false);
  });

  it('disables a ring checkbox and shows a title tooltip when unreachableRingReasonById marks it unreachable', () => {
    render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          previewOffsetMs={MS_PER_HOUR}
          isFindResultActive={true}
          excludedRingIds={new Set(['san-francisco'])}
          unreachableRingReasonById={{ 'san-francisco': "San Francisco can't fit a meeting time with the cities currently selected" }}
          onToggleRingIncluded={vi.fn()}
        />
      </AnalyticsProvider>,
    );

    const checkbox = screen.getByTestId('ring-include-checkbox-san-francisco') as HTMLInputElement;
    expect(checkbox.disabled).toBe(true);
    expect(checkbox.closest('label')?.getAttribute('title')).toBe("San Francisco can't fit a meeting time with the cities currently selected");
  });

  it('does not disable a ring checkbox absent from unreachableRingReasonById', () => {
    render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          previewOffsetMs={MS_PER_HOUR}
          isFindResultActive={true}
          excludedRingIds={new Set(['san-francisco'])}
          unreachableRingReasonById={{}}
          onToggleRingIncluded={vi.fn()}
        />
      </AnalyticsProvider>,
    );

    const checkbox = screen.getByTestId('ring-include-checkbox-san-francisco') as HTMLInputElement;
    expect(checkbox.disabled).toBe(false);
    expect(checkbox.closest('label')?.getAttribute('title')).toBeNull();
  });

  it('renders a stretched ring with a dashed arc, from findResultStatusById', () => {
    const { container } = render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={new Date('2026-01-02T12:00:00Z')}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          previewOffsetMs={MS_PER_HOUR}
          isFindResultActive={true}
          findResultStatusById={{ 'tel-aviv': 'in-hours', 'san-francisco': 'stretched' }}
          excludedRingIds={new Set()}
          onToggleRingIncluded={vi.fn()}
        />
      </AnalyticsProvider>,
    );

    const stretchedArc = container.querySelector('path[data-fit-status="stretched"]');
    expect(stretchedArc?.getAttribute('stroke-dasharray')).toBe('22 13');
  });

  it('marks the Find Time button as pressed while a result is active, unpressed otherwise', () => {
    const { rerender } = render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          onFindTime={vi.fn()}
          isFindResultActive={false}
        />
      </AnalyticsProvider>,
    );
    expect(screen.getByTestId('control-find-time-button').getAttribute('aria-pressed')).toBe('false');

    rerender(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          onFindTime={vi.fn()}
          isFindResultActive={true}
        />
      </AnalyticsProvider>,
    );
    expect(screen.getByTestId('control-find-time-button').getAttribute('aria-pressed')).toBe('true');
  });

  it('clicking Find Time while a result is active calls onBackToNow instead of onFindTime, clearing the result', async () => {
    const user = userEvent.setup();
    const onFindTime = vi.fn();
    const onBackToNow = vi.fn();
    render(
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={NOW}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
          onFindTime={onFindTime}
          onBackToNow={onBackToNow}
          isFindResultActive={true}
        />
      </AnalyticsProvider>,
    );

    await user.click(screen.getByTestId('control-find-time-button'));

    expect(onBackToNow).toHaveBeenCalledTimes(1);
    expect(onFindTime).not.toHaveBeenCalled();
  });
});

// regression: the sweep hand's <g transform> used to be bound to `handAngle(now)`, a value
// derived from the once-a-second `now` prop. Every time that prop changed, React's own
// re-render clobbered whatever frame-accurate angle useSweepAngle's rAF loop had just written
// directly to the DOM, producing a once-a-second stutter — most visible right at the 12
// o'clock mark, the only point on the dial with a fixed reference (the triangle marker) to
// expose the misalignment against. See useSweepAngle.ts.
describe('WorldClock sweep hand', () => {
  const renderClockAt = (now: Date) =>
    (
      <AnalyticsProvider service={createMockAnalyticsService()}>
        <WorldClock
          now={now}
          home={HOME}
          rings={[SF]}
          meetings={[]}
          mode="view"
          onSetMode={vi.fn()}
          onShare={vi.fn()}
          isMenuExpanded={false}
          onMenuExpandedChange={vi.fn()}
          onRemoveLocation={vi.fn()}
          onReorder={vi.fn()}
          onUpdateLocation={vi.fn()}
          onSetHome={vi.fn()}
        />
      </AnalyticsProvider>
    );

  // the acceptance bar for this fix, stated plainly: the hand must always represent the
  // current second in real time (not a stale or animation-only value), and a full sweep
  // must land exactly on the topmost (12 o'clock) point.
  it('represents the current real-time second immediately on mount, before any animation frame has run', () => {
    vi.useFakeTimers({ toFake: ['Date'] }); // requestAnimationFrame stays real and unflushed here on purpose
    const midMinute = new Date('2026-01-01T12:00:37.500Z'); // 37.5s in -> 225deg
    vi.setSystemTime(midMinute);

    render(renderClockAt(midMinute));

    // this is the very first paint, computed once at mount from the real clock — no rAF
    // frame has had a chance to run yet, so this proves the *initial* render already shows
    // the true current-second position rather than defaulting to 0/top and animating in
    expect(screen.getByTestId('sweep-hand').getAttribute('transform')).toBe('rotate(225.00 500 500)');
  });

  it('lands exactly on the topmost point at a real minute boundary', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const topOfMinute = new Date('2026-01-01T12:01:00.000Z');
    vi.setSystemTime(topOfMinute);

    render(renderClockAt(topOfMinute));

    expect(screen.getByTestId('sweep-hand').getAttribute('transform')).toBe('rotate(0.00 500 500)');
  });

  it('is not reset by a React re-render (the once-a-second `now` tick) between animation frames', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'Date'] });
    vi.setSystemTime(NOW);

    const { rerender } = render(renderClockAt(NOW));

    vi.advanceTimersByTime(16); // let the sweep hand's rAF loop take over the DOM
    const handBefore = screen.getByTestId('sweep-hand').getAttribute('transform');

    // simulate the app's once-a-second `now` update re-rendering WorldClock, without letting
    // another animation frame run in between
    rerender(renderClockAt(new Date(NOW.getTime() + 1000)));

    expect(screen.getByTestId('sweep-hand').getAttribute('transform')).toBe(handBefore);
  });
});

it.each([false, true])('provides the legend setting in config (portrait=%s)', async isPortrait => {
  const onShowLegendChange = vi.fn();
  const onDisplaySettingsChange = vi.fn();
  renderClockWithPanel('edit', vi.fn(), { isPortrait, onShowLegendChange, onDisplaySettingsChange });
  const group = screen.getByRole('group', { name: 'Clock display' });
  expect(group.contains(screen.getByLabelText('Time format'))).toBe(true);
  expect(group.contains(screen.getByLabelText('City labels'))).toBe(true);
  const toggle = screen.getByRole('checkbox', { name: 'Show legend' });
  expect(group.contains(toggle)).toBe(true);
  expect((toggle as HTMLInputElement).checked).toBe(true);
  await userEvent.click(toggle);
  expect(onShowLegendChange).toHaveBeenCalledWith(false);
});

it.each([true, false])('keeps the legend in the shared idle cycle (setting=%s)', showLegend => {
  vi.useFakeTimers();
  function IdleClock() {
    const isIdle = useIsIdle();
    return <WorldClock now={NOW} home={HOME} rings={[SF]} meetings={[]} mode="view"
      onSetMode={vi.fn()} isMenuExpanded={false} onMenuExpandedChange={vi.fn()} onShare={vi.fn()}
      onRemoveLocation={vi.fn()} onReorder={vi.fn()} onUpdateLocation={vi.fn()} onSetHome={vi.fn()}
      isIdle={isIdle} showLegend={showLegend} />;
  }
  const { container } = render(<IdleClock />);
  const stage = container.querySelector('section');
  const legend = screen.queryByTestId('legend-chrome');
  expect(Boolean(legend)).toBe(showLegend);
  expect(stage?.hasAttribute('data-chrome-hidden')).toBe(false);
  act(() => vi.advanceTimersByTime(DEFAULT_IDLE_TIMEOUT_MS));
  expect(stage?.hasAttribute('data-chrome-hidden')).toBe(true);
  expect(screen.queryByTestId('legend-chrome')).toBe(legend);
  act(() => window.dispatchEvent(new Event('pointermove')));
  expect(stage?.hasAttribute('data-chrome-hidden')).toBe(false);
  expect(screen.queryByTestId('legend-chrome')).toBe(legend);
  cleanup();
  vi.useRealTimers();
});
