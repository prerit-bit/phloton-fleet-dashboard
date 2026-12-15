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

## Not open source

The code is public to read, but it is not open source. No licence is granted
to use, copy, modify or distribute it.

© 2026 Enhanced Innovations Pvt Ltd (Phloton). All rights reserved.
