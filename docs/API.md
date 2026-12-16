# HIMS API reference

Base URL: `/api`. All endpoints except `POST /auth/login` and `GET /health` need the session cookie set by login.
Bodies are JSON. Errors look like `{ "error": "message", "details": [{ "field", "message" }] }`.

Status codes: `200/201` ok · `400` bad request · `401` not logged in · `403` role not allowed · `404` not found · `409` conflict (double booking, occupied bed, already discharged) · `422` validation / business rule · `500` unexpected.

| Method | Endpoint | Roles | Description |
|---|---|---|---|
| POST | /auth/login | public | `{email, password}` → sets httpOnly cookie |
| POST | /auth/logout | any | Clears session |
| GET | /auth/me | any | Current user |
| GET | /health | public | DB health check |
| GET | /dashboard | all | Summary counts, today's appointments, ward occupancy, top dues |
| GET | /patients?q= | all | Search by name / UHID / phone |
| POST | /patients | Admin, Reception | Register (UHID auto-generated) |
| GET | /patients/:id | all | Profile + appointment, consultation, admission, bill, discharge history |
| PATCH | /patients/:id | Admin, Reception | Update |
| GET | /departments | any | Departments |
| GET | /doctors?departmentId=&active=true | all | Doctors |
| POST / PATCH | /doctors, /doctors/:id | Admin | Create / update profile & availability |
| GET | /doctors/:id/slots?date=YYYY-MM-DD | all | Slot grid with booked flags |
| GET | /appointments?q=&status=&date=&doctorId= | Admin, Reception, Doctor (own), Nurse | List / filter |
| POST | /appointments | Admin, Reception | `{patient_id, doctor_id, appointment_date, slot_time, reason}` |
| GET | /appointments/:id | as above | Detail |
| PATCH | /appointments/:id | Admin, Reception (Doctor: check-in) | `{status}`; transitions validated |
| GET | /appointments/:id/consultation | as above | Consultation + prescription |
| PUT | /appointments/:id/consultation | Admin, Doctor (own) | `{symptoms, diagnosis, notes, advice, prescription[], complete}`; complete → Completed + OPD bill |
| GET / POST | /wards | view: clinical+billing · create: Admin | Wards with counts |
| GET | /beds?status=&wardId= | view roles | Beds with current patient |
| POST | /beds | Admin | Add bed |
| PATCH | /beds/:id | Admin, Nurse | `{status: Available|Cleaning|Maintenance}` (not if Occupied) |
| GET | /admissions?status=&q= | Admin, Reception, Doctor (own), Nurse, Billing | Inpatients / history |
| POST | /admissions | Admin, Reception | `{patient_id, doctor_id, bed_id, reason, admitted_at?}`; locks bed, sets Occupied, creates bill |
| GET | /admissions/:id | as above | Detail + bill + discharge |
| POST | /admissions/:id/discharge | Admin, Reception, Doctor (own) | `{diagnosis, summary, advice, follow_up_date, final_status, bed_after, override, override_reason}`; blocked if balance > 0 unless Admin override |
| GET | /bills?status=&q= | Admin, Reception, Billing, Lab | List |
| POST | /bills | Admin, Billing | `{patient_id}`; standalone bill |
| GET | /bills/:id | as list | Bill, items, payments |
| PATCH | /bills/:id | Admin, Billing | `{discount_percent, tax_percent}` |
| POST | /bills/:id/items | Admin, Billing, Lab (Lab category only) | `{category, description, quantity, unit_price}` |
| DELETE | /bills/:id/items/:itemId | Admin, Billing | Remove line |
| POST | /bills/:id/bed-charges | Admin, Billing | (Re)calculate days × ward rate |
| POST | /bills/:id/payments | Admin, Billing | `{amount, mode, reference}`; cannot exceed balance |
| GET / POST | /rates | read: any · write: Admin | Configurable charge rate card (upsert by code) |
| DELETE | /rates/:id | Admin | |
| GET / PUT | /settings | read: any · write: Admin | `tax_percent`, `hospital_name` |
| GET / POST | /users | Admin | Users |
| PATCH | /users/:id | Admin | `{name, role, active, password}` |
| GET | /audit?action= | Admin | Audit log |
| POST | /portal/auth/login | public | Patient login |
| POST | /portal/auth/register | public | Create patient and portal account |
| POST | /portal/auth/link | public | Link an existing patient record |
| POST | /portal/auth/change-password | patient | Change password; required for forced resets |
| POST | /portal/auth/logout | patient | Clear patient cookie |
| GET / PATCH | /portal/me | patient | Read or update editable patient profile fields |
| GET | /portal/home | patient | Portal dashboard summary |
| GET | /portal/departments | patient | Public department list |
| GET | /portal/doctors?departmentId= | patient | Active doctors |
| GET | /portal/doctors/:id/slots?date= | patient | Bookable slot grid |
| GET / POST | /portal/appointments | patient | List or book own appointments |
| GET | /portal/appointments/:id | patient | Own appointment and safe consultation summary |
| POST | /portal/appointments/:id/cancel | patient | Cancel an eligible own appointment |
| GET | /portal/prescriptions | patient | Prescriptions grouped by completed visit |
| GET | /portal/bills | patient | Own bill summaries |
| GET | /portal/bills/:id | patient | Own itemised bill and masked payment references |
| GET | /portal/admissions | patient | Own admission history and safe discharge summaries |
| GET | /patients/:id/portal | Admin, Reception | Portal account status |
| PATCH | /patients/:id/portal | Admin, Reception | Disable, enable, unlock or reset a portal account |

### Example

```bash
curl -c c.txt -H 'Content-Type: application/json' -d '{"email":"reception@hims.demo","password":"Demo@1234"}' $BASE/api/auth/login
curl -b c.txt -H 'Content-Type: application/json' -d '{"full_name":"Demo Person","age":30,"gender":"Female","phone":"9000000000","address":"Demo","emergency_contact_name":"Kin","emergency_contact_phone":"9000000001"}' $BASE/api/patients
```
