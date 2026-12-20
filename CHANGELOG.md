# Changelog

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
