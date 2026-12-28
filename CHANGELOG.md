# Changelog

## 2026-12-28 - Unit firmware identity

- Show the firmware version and last report time on the unit page, with an expandable release counter and copyable SHA‑256 fingerprint.
- Read the optional identity from the authorized live snapshot. Accept a newer capture after a rollback and keep readings available for older firmware.

## 2026-12-28 - Expandable unit charts

- Add independent zoom controls to unit graphs so several charts can remain
  enlarged together.
- Reflow the surrounding tiles with a 200 ms animation and respect
  reduced-motion preferences.
- Verified the production build, desktop and mobile layouts, and zoom
  without additional telemetry requests.

## 2026-12-28 - Custom telemetry and export periods

- Added IST start and end date-time selectors for unit charts, event markers
  and diagnostic history.
- Added independent range selection to CSV and PDF exports, prefilled from
  the chart range. CSV filenames and PDF reports identify the chosen period.
- Verified the production build and checked date validation, mobile layout,
  CSV output and PDF printing with sample telemetry.

## 2026-12-28 - Live readings during backfill

- Read each authorized node's `phloton_live` snapshot for fleet cards and
  the unit banner, with U35's flask temperature sourced from PC4.
- Show the capture time and sample backlog. Clear unavailable sensor
  values and mark expired readings stale.
- Keep the most recent capture across delayed responses and show history
  using each sample's original timestamp.

## 2026-12-21 - Diagnostic history and explanations

- Replace the Diagnostic Code graph with a scrollable history list for the
  selected time range, identifying each code, its last reported time and
  number of reports.
- Read paginated raw diagnostic reports through the authorised telemetry
  proxy, preserving simultaneous codes and categorical values.
- Add expandable explanations for all 91 diagnostic codes in both the
  current diagnostic panel and the historical list.
- Remove the variable selector dots and give all 19 boxes uniform
  dimensions with centred labels across desktop and mobile layouts.
- Verified the production build, raw history pagination and authorisation,
  selected time ranges, empty and unknown-code states, and expandable
  rows on desktop and mobile.

## 2026-12-21 - Breathing rings and battery charge segments

- Match the main website's four-second breathing rhythm with four
  individually staggered flask rings during active cooling.
- Display five battery icon segments, with proportional partial fills
  corresponding to the live state of charge.
- Remove the ambient-to-flask temperature difference badge.
- Verified production build, maximum ring clearance on desktop and
  mobile, idle and reduced-motion states, and charge values from
  0% to 100%.

## 2026-12-20 - Mobile diagnostic backdrop

- Dim the entire mobile dashboard by 50% and apply an 8 px Gaussian
  blur while the diagnostic panel is open.
- Keep diagnostic descriptions sharp, prevent background scrolling,
  support tapping the backdrop to dismiss, and restore keyboard focus.
- Fade in the backdrop over 180 ms, respecting reduced-motion settings.

## 2026-12-20 - Diagnostic descriptions and theme transition

### Added
- An expandable diagnostic badge on each unit page, with the complete
  catalogue of 91 diagnostic codes and descriptions.
- Support for multiple codes reported together, a green Normal operation
  indicator for code zero, and an accessible, scrollable mobile panel.
- A smooth circular theme reveal originating at the theme toggle,
  with a 460 ms duration and reduced-motion support.

### Changed
- Preserve the original ambient-responsive banner and flask-ring colours
  in both light and dark themes.

### Verification
- Production build passed.
- Checked desktop and mobile diagnostic panels, including multiple codes,
  normal operation, unavailable data, unknown codes and scrolling.

## 2026-12-20 - Mobile banner refinement

- Extended the ambient gradient behind the mobile unit header to the
  top ribbon, matching the desktop layout in both colour themes.

## 2026-12-20 - Dark mode and banner refinement

### Added
- Persistent light/dark theme selection, using the system preference
  until a user chooses a theme.

### Changed
- Theme-aware dashboard cards, navigation, charts, status indicators
  and ambient gradients.
- Extended the desktop ambient gradient behind the unit header to the
  top ribbon, and increased the banner height to show every complete
  flask ring, including at maximum cooling-pulse expansion.
- Placed the mobile ambient, battery SoC and voltage readings below the
  entire flask halo, and removed the redundant visible Live Readings
  heading while preserving its accessible label.

### Verification
- Production build and local browser checks passed.
- Verified theme persistence, desktop gradient coverage and full-ring
  clearance from 320px to 2560px.

## 2026-12-20 - Unit dashboard redesign

### Added
- Full-width live-readings banner with actual ambient temperature,
  flask temperature, battery state of charge and battery voltage.
- Temperature-responsive ambient background, flask range-status
  colours and ambient-to-flask temperature difference.
- A gentle, non-linear cooling pulse and active-cooling label driven by
  fresh heatsink fan status (HSFANstatus), with reduced-motion support.
- Persistent Diagnostic Code indicator and a 12-hour history selection.
- Authenticated live-readings endpoint for ambient and cooling state.

### Changed
- Darkened muted text and improved alignment and responsive spacing.
- Chart and variable layouts redistribute across available viewport
  width, and Lid Open and Battery Charging marker controls remain
  directly below the history selectors.
- Correctly source ambient readings from the configured ambient variable
  or PCBTemp, preserving the existing heatsink-temperature correction
  for legacy snapshot data.
- Use the client-safe Anedya configuration module for browser-side code.

### Verification
- Production build passed.
- Responsive layouts checked from 320px to 2560px.
- Checked 12-hour telemetry requests, marker toggles, ambient gradient
  values and active, idle, offline and reduced-motion cooling states.
