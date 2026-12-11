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
Clinic roles live on `Clinic Member`; they map to Frappe roles `Nobatgy Clinic Admin` (Owner/Admin),
`Nobatgy Doctor`, `Nobatgy Receptionist` (Receptionist/Nurse/Accountant). `Nobatgy Patient` is the portal role.

## Install

```bash
cd frappe-bench
bench --site <site> install-app nobatgy   # if needed
bench --site <site> migrate
```

Import medicines: create **Medicine Import Run** → Start Import (uses long queue).  
Data file (local only, no online API): `nobatgy/nobatgy/medicine/data/egyptian_medicines.csv`.

## SaaS multi-tenancy (one site, many clinics)

Every clinic is a `Clinic` document (the tenant). All clinic data lives in one site / one database
and carries a `clinic` link. Core: `nobatgy/tenancy.py`.

| Layer | How |
|-------|-----|
| Membership | `Clinic Member` (user ↔ clinic, role: Owner / Admin / Doctor / Receptionist / Nurse / Accountant) |
| Active clinic | user default `nobatgy_clinic`; switch via `nobatgy.api.saas.switch_clinic` |
| Roles | Frappe roles are re-synced to the role held in the **active** clinic (on login / switch / membership change) |
| Reads | `permission_query_conditions` + `has_permission` on every tenant doctype |
| Writes | `before_validate` stamps `clinic`, rejects writes to another clinic and links to other clinics' records |
| Custom APIs | use `tenancy.require_clinic()`, `tenant_filters()`, `get_tenant_doc()` — `frappe.get_all`/`get_doc` bypass permissions |
| Realtime | `tenancy.publish_clinic_event` — only the clinic's members receive queue events |
| Settings | per-clinic fields on `Clinic` (`tenancy.get_clinic_setting`); `Clinic Settings` keeps platform-wide WhatsApp provider credentials only |

Clinic staff are **Website Users** (no Desk access) and use the SPA only. Platform operators
(System Manager) use Desk and bypass the read conditions.

`Medicine` is a shared national catalogue; medicines added by clinic staff are private to that clinic.

**Rule for new code:** any new doctype that holds clinic data must have a `clinic` Link field and be
added to `TENANT_DOCTYPES` in `tenancy.py` and `_TENANT_SCOPED` in `hooks.py`. Any new whitelisted
method must scope every query to `tenancy.require_clinic()`.

### Self-service signup

`/frontend/signup` → `nobatgy.api.saas.signup_clinic` creates the owner user, the clinic (14-day trial),
the owner's doctor profile, and starter services for the specialty. Admins add staff from **Team**.

### Tests

```bash
bench --site nobatgy.localhost execute nobatgy.setup.seed_saas_demo.run     # two isolated demo clinics
bench --site nobatgy.localhost execute nobatgy.saas.smoke_isolation.run     # 70 cross-tenant checks
```

Demo logins (password `nobatgy123`): `owner@nobatgy.local`, `doctor@nobatgy.local`, `reception@nobatgy.local`
(Demo Clinic) · `yasmin@nobatgy.local`, `kids.reception@nobatgy.local` (Dr. Yasmin Kids Clinic).

### Frontend i18n

Arabic (RTL, default) and English. Wrap every user-visible string in `t('English text')` from
`@/lib/i18n` and add the Arabic to `src/locales/ar.ts`. Use logical Tailwind classes
(`ms-`/`me-`/`ps-`/`pe-`/`start-`/`end-`/`text-start`) so layouts mirror in RTL.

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

Vite runs on `http://0.0.0.0:8081` (8080 is used by Frappe Studio in v16) and proxies `/api`, `/app`, etc. to the bench.  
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

