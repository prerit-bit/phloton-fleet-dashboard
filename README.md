# Phloton fleet dashboard

Web dashboard for Phloton's battery-powered vaccine carriers, live at
[app.phloton.com](https://app.phloton.com). Each carrier keeps a flask at
2–8 °C and reports flask and ambient temperature, battery state, location
and faults over 4G. Customers see the live state and history of their own
units, with CSV exports and unit reports; admins see the whole fleet. A
daily job scores each unit's health.

## Stack

- **Next.js 14** (App Router), deployed on Vercel.
- **Supabase** (Postgres and Auth). Row-level security limits each customer
  to the units assigned to them in `device_owners`; admins see every unit.
- **Anedya IoT platform**, the source of the units' telemetry. The Anedya API
  key is server-only (`ANEDYA_API_KEY`). The browser reads history through
  `/api/telemetry`, which checks the user's session and unit ownership first.
- **GitHub Actions sync.** `snapshots.yml` and `sync.yml` copy the latest
  readings from Anedya into Supabase every few minutes; `health.yml` runs the
  daily health scoring in `health/`; `keepalive.yml` and `watchdog.yml` keep
  those schedules running and raise an alert when they stop.

## Layout

- `src/app`: pages (fleet, unit, health, login) and API routes
- `src/lib`: Anedya client (server-only), Supabase access, sync logic
- `scripts`: sync entry points run by the workflows
- `health`: daily device-health job (Python)
- `supabase-*.sql`: schema, row-level security policies, maintenance scripts

## Unit dashboard update (21 December 2026)

The shared unit-detail page at /unit/[id] includes the following changes:

- The full-width, responsive live-readings banner displays flask temperature,
  ambient temperature, battery state of charge and battery voltage.
  The battery icon contains five segments, each representing 20% charge,
  and fills partial segments according to the reported state of charge.
- Flask colour indicates below-range, in-range (2 to 8 degrees C) or
  above-range conditions. The surrounding banner responds continuously to
  ambient temperature.
- The banner uses actual ambient telemetry (the configured ambient
  variable, or PCBTemp, which is the ambient thermistor on Phloton V4).
  The legacy snapshot field still represents heatsink temperature for
  fleet displays and reports. Missing or stale ambient telemetry yields
  an unavailable reading and a neutral banner colour.
- The flask rings breathe in a smooth four-second cycle with a staggered
  expansion and contraction, matching the main Phloton website.
  The animation is enabled only when an online unit reports a fresh
  heatsink fan status (HSFANstatus = 1). Missing, stale or off status
  stops the pulse, and reduced-motion preferences are respected.
  A cooling-active label conveys the state.
- Select the Diagnostic Code badge beside unit status to display the
  meanings of reported codes. The catalogue includes all 91 supplied
  Phloton V4 codes, with a green Normal operation indicator for code zero.
  Multiple reported codes appear in a scrollable list that works on
  mobile and desktop. Select any diagnostic row to read its detailed
  explanation, based on the firmware fault-code reference. On mobile, the panel opens above a full-screen
  backdrop with 50% dimming and an 8 px Gaussian blur. Tapping the
  backdrop or the close button dismisses the panel. The badge can
  display simultaneous codes when they arrive in the snapshot's
  fault_status field.
- History supports 1H, 6H, 12H, 24H, 7D, 30D and All, with Lid Open and
  Battery Charging chart-marker toggles. Selecting Diagnostic Code displays
  a scrollable list of reported codes, expandable explanations, the last
  report time and report counts for the chosen period. Diagnostic history
  uses paginated raw readings to retain categorical and simultaneous codes.
- Choose **Custom range** to set a start and end date and time in IST for
  charts, event markers and diagnostic history. **Download CSV** and
  **PDF Report** prefill the chart range and allow separate export dates.
  The PDF includes the selected period and opens in the browser print dialog.
- Use the zoom icon on a unit graph to enlarge or restore its tile. Multiple
  graphs can stay enlarged. The layout reflows to fit the screen and respects
  the reduced-motion preference.
- Variable selector buttons have uniform dimensions and centred labels.
  Selected variables use the highlighted button style.
- Text contrast, metric spacing and chart layout adapt across mobile,
  desktop and wide-screen displays.

- A light/dark theme toggle in the top ribbon remembers the selected
  theme, and uses the system colour preference until the user chooses.
  The new theme spreads from the toggle in a smooth, 460 ms circular
  reveal on supported browsers, with reduced-motion support.
  Dashboard cards, chart axes and navigation adapt to either theme.
  The ambient-responsive banner and flask rings retain the same
  temperature-driven colours in both themes.
- On mobile and desktop the ambient-responsive gradient extends up to
  the top ribbon behind the unit header. The flask rings are fully visible
  throughout the cooling pulse, and on mobile the ambient, state of
  charge and voltage readings clear the entire outer halo.

The dashboard polls `/api/live-readings` every 30 seconds. The endpoint
checks unit access before reading the node's `phloton_live` ValueStore key
from Anedya with the server API key. Fleet cards and the unit banner show
these captures while historical samples are uploading. The banner shows
capture time and the reported backlog. Readings go stale after two minutes
during backfill or twelve minutes during normal operation. Units without
the key use their existing readings, and charts still query Anedya's
timestamped history. No database schema or new Anedya variable is required.

Run `npx tsx --test tests/live-readings.test.ts` to check the live payload
mapping, freshness rules and handling of delayed responses. The included
Outfit and Unbounded fonts are distributed with their respective OFL
licence files in `public/fonts`.

See [CHANGELOG.md](CHANGELOG.md) for the release summary. Vercel
automatically deploys the main branch to the production dashboard.

## Not open source

The code is public to read, but it is not open source. No licence is granted
to use, copy, modify or distribute it.

© 2026 Enhanced Innovations Pvt Ltd (Phloton). All rights reserved.
