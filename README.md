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

## Still later
- Phase 2 leftovers: voice-to-text, AI structuring
- Phase 4: WhatsApp
- Phase 5: digital queue page, investigation uploads

## License

MIT

