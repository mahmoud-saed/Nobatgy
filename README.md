# Nobatgy

Clinic Management SaaS for Egyptian clinics — built on **Frappe Framework only**.

## Hard constraints

- **No ERPNext dependency** (`required_apps = []`)
- **No Frappe Healthcare dependency** (that app requires ERPNext)
- Lean DocTypes owned by this app, mapped to PRD v1.1 (30 features)

The PRD mentioned reusing Healthcare Patient / Appointment / Encounter. Because Healthcare pulls ERPNext, Nobatgy implements equivalent clinic models directly.

## Implemented

### Phase 1 — Core operations
Reception dashboard, appointments, walk-ins, reception-controlled queue, doctor dashboard, patient lookup, family accounts.

### Phase 2 — Clinical documentation (voice/AI skipped for now)
- Medical templates / quick phrases → insert into clinical note fields
- Handwriting pad (stylus/touch) saved on the note
- Patient Timeline page
- Medical Opinion print format (draft watermark vs approved)

### Phase 3 — Medicines
- `Medicine` catalogue with source tracking + duplicate flags
- Import both PRD GitHub JSON sources via `Medicine Import Run` (background job, idempotent)
- Search / category filter, doctor favorites, prescription templates
- `Prescription` + Prescription Print format

## Key DocTypes
Clinic, Doctor, Patient, Appointment, Clinical Note, Medical Template, Medicine, Prescription, Prescription Template, Medicine Import Run, Family Account

## Roles
`Nobatgy Receptionist`, `Nobatgy Doctor`, `Nobatgy Clinic Admin`, `Nobatgy Patient`

## Install

```bash
cd frappe-bench
bench --site <site> install-app nobatgy   # if needed
bench --site <site> migrate
```

Import medicines: create **Medicine Import Run** → Start Import (uses long queue).  
Data file (local only, no online API): `nobatgy/nobatgy/medicine/data/egyptian_medicines.csv`.

## React SPA (`/frontend`)

Custom staff UI is a Doppio Vite + React + TypeScript + Tailwind app living in `frontend/`.  
Frappe Desk DocTypes and token `www` pages stay as-is.

**Dev**

```bash
# terminal A — from frappe-bench
bench start

# terminal B
cd apps/nobatgy/frontend
yarn
yarn dev
```

Vite defaults to `http://0.0.0.0:8080` and proxies `/api`, `/app`, etc. to the bench.  
Production URL on the site: `/frontend` (login required).

**Build (after frontend changes)**

```bash
cd apps/nobatgy/frontend
yarn build
bench --site nobatgy.localhost clear-cache
```

`yarn build` writes assets to `nobatgy/public/frontend/` and copies `index.html` → `nobatgy/www/frontend.html`.

**Source layout**

- `frontend/src/pages` — route screens  
- `frontend/src/features/*` — reception, doctor, patients, appointments, clinical, messaging  
- `frontend/src/lib` — `frappe-react-sdk` helpers  
- `frontend/src/components` — layout / shared UI  

Doppio CLI app must be installed on the bench (`bench get-app` + `install-app doppio`) for scaffolding helpers.

### Demo accounts (local)

```bash
bench --site nobatgy.localhost execute nobatgy.setup.seed_demo.run
```

Password for all demo users: `nobatgy123`

| Account | Login | Sees |
|---------|-------|------|
| Reception | `reception@nobatgy.local` | Reception board, patients, appointments, WhatsApp |
| Doctor | `doctor@nobatgy.local` | Doctor board, patients, clinical notes / Rx |
| Patient | `patient@nobatgy.local` | Patient portal (`/frontend/my`) + live queue link |

Then open `/frontend` and sign in with each account.

## Still later
- Phase 2 leftovers: voice-to-text, AI structuring
- Rebuild reception/doctor boards in the React SPA

## License

MIT

