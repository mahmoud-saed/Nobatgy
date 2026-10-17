# Nobatgy

Clinic Management SaaS for Egyptian clinics — built on **Frappe Framework only**.

## Hard constraints

- **No ERPNext dependency** (`required_apps = []`)
- **No Frappe Healthcare dependency** (that app requires ERPNext)
- Lean DocTypes owned by this app, mapped to PRD v1.1 (30 features)

The PRD mentioned reusing Healthcare Patient / Appointment / Encounter. Because Healthcare pulls ERPNext, Nobatgy implements equivalent clinic models directly.

## Phase 1 (this scaffold)

| PRD | Feature | Implementation |
|---|---|---|
| FR-01 | Reception dashboard | Page `reception_dashboard` + `api.queue.get_reception_board` |
| FR-02 | Appointment booking | DocType `Appointment` with price snapshot |
| FR-03 | Reception queue | `queue_status` Booked→Waiting→Inside→Done; doctor never controls queue |
| FR-04 | Patient detection | `api.patient.search_patients` + Egyptian phone normalize |
| FR-06 | Walk-ins | `is_walk_in` on Appointment |
| FR-07 | Doctor dashboard | Page `doctor_dashboard` shows Inside patient via realtime |
| FR-08 | Clinical notes | DocType `Clinical Note` (Draft/Approved independent of queue) |
| FR-30 | Family accounts | `Family Account` + `Family Member` (separate Patient records) |

## DocTypes

- `Clinic`, `Clinic Settings`
- `Doctor`, `Consultation Type`
- `Patient`, `Family Account`, `Family Member`
- `Appointment` (queue + booking)
- `Clinical Note` (medical documentation status ≠ queue status)

## Roles

- `Nobatgy Receptionist`
- `Nobatgy Doctor`
- `Nobatgy Clinic Admin`
- `Nobatgy Patient`

## Install

```bash
cd frappe-bench
bench get-app ./apps/nobatgy   # already present in this bench
bench --site <site> install-app nobatgy
bench --site <site> migrate
```

Recommended: install on a site that has **only Frappe + Nobatgy** (no ERPNext required).

## Later phases (not built yet)

- Phase 2: voice/AI notes, templates, handwriting, timeline PDFs
- Phase 3: Egyptian medicine catalogue (two GitHub JSON sources)
- Phase 4: WhatsApp messaging
- Phase 5: digital queue page, investigation uploads

## License

MIT
