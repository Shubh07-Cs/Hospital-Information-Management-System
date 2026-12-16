# API smoke test of the 8-step workflow + rule checks. Usage: start app on :3100 after a fresh seed, then: bash scripts/e2e-smoke.sh
set -u
B=http://localhost:3100
j(){ curl -s -b /tmp/$1 -c /tmp/$1 -H 'Content-Type: application/json' -X "$2" "$B$3" ${4:+-d "$4"}; }
code(){ curl -s -o /dev/null -w '%{http_code}' -b /tmp/$1 -H 'Content-Type: application/json' -X "$2" "$B$3" ${4:+-d "$4"}; }
login(){ j $1 POST /api/auth/login "{\"email\":\"$2\",\"password\":\"Demo@1234\"}" >/dev/null; }
echo "unauth api: $(curl -s -o /dev/null -w '%{http_code}' $B/api/patients)  unauth page: $(curl -s -o /dev/null -w '%{http_code}' $B/patients)"
echo "bad login: $(curl -s -X POST -H 'Content-Type: application/json' $B/api/auth/login -d '{"email":"admin@hims.demo","password":"x"}')"
login rec reception@hims.demo; login doc doctor@hims.demo; login bil billing@hims.demo; login adm admin@hims.demo; login lab lab@hims.demo; login nur nurse@hims.demo
# 1 register
P=$(j rec POST /api/patients '{"full_name":"Test Patient","age":40,"gender":"Male","phone":"9876543210","address":"1 Demo St","emergency_contact_name":"Kin","emergency_contact_phone":"9876500000"}')
PID=$(echo $P | python3 -c 'import sys,json;d=json.load(sys.stdin)["patient"];print(d["id"]);print(d["uhid"],file=sys.stderr)'); echo "1. patient $PID"
echo "   invalid patient: $(j rec POST /api/patients '{"full_name":"X","gender":"Male","phone":"12","address":"a"}' | head -c 120)"
echo "   doctor cannot create patient: $(code doc POST /api/patients '{}')"
# 2 book appt with doctor 1 tomorrow-ish: find an available day
D=$(python3 -c 'import datetime;d=datetime.date.today()+datetime.timedelta(days=1)
while d.weekday()==6: d+=datetime.timedelta(days=1)
print(d)')
A=$(j rec POST /api/appointments "{\"patient_id\":$PID,\"doctor_id\":1,\"appointment_date\":\"$D\",\"slot_time\":\"10:00\",\"reason\":\"Fever\"}"); AID=$(echo $A | python3 -c 'import sys,json;print(json.load(sys.stdin)["appointment"]["id"])'); echo "2. appt $AID"
echo "   double booking same slot (other patient): $(j rec POST /api/appointments "{\"patient_id\":1,\"doctor_id\":1,\"appointment_date\":\"$D\",\"slot_time\":\"10:00\"}")"
echo "   invalid slot: $(j rec POST /api/appointments "{\"patient_id\":1,\"doctor_id\":1,\"appointment_date\":\"$D\",\"slot_time\":\"10:07\"}")"
echo "   past date: $(j rec POST /api/appointments "{\"patient_id\":1,\"doctor_id\":1,\"appointment_date\":\"2020-01-01\",\"slot_time\":\"10:00\"}")"
echo "   doctor2 (kavya) sees appt? $(j doc GET /api/appointments | grep -c "\"id\":$AID")  other doctor access: $(code adm GET /api/appointments/$AID)"
# 3 consultation
echo "   reception can't consult: $(code rec PUT /api/appointments/$AID/consultation '{"diagnosis":"x","complete":true}')"
echo "   complete w/o diagnosis: $(j doc PUT /api/appointments/$AID/consultation '{"complete":true}')"
C=$(j doc PUT /api/appointments/$AID/consultation '{"symptoms":"fever","diagnosis":"Viral fever","notes":"n","advice":"rest","prescription":[{"medicine":"Paracetamol","dosage":"500mg","frequency":"TDS","duration":"3d"}],"complete":true}'); echo "3. consult: $C"
echo "   status: $(j rec GET /api/appointments/$AID | python3 -c 'import sys,json;print(json.load(sys.stdin)["appointment"]["status"])')"
# 4 admit
BED=$(j rec GET '/api/beds?status=Available' | python3 -c 'import sys,json;print(json.load(sys.stdin)["beds"][0]["id"])')
AD=$(j rec POST /api/admissions "{\"patient_id\":$PID,\"doctor_id\":1,\"bed_id\":$BED,\"reason\":\"High fever observation\"}"); echo "4. admit: $AD"
ADID=$(echo $AD | python3 -c 'import sys,json;print(json.load(sys.stdin)["admission"]["id"])'); BILL=$(echo $AD | python3 -c 'import sys,json;print(json.load(sys.stdin)["billId"])')
# 5 bed occupied
echo "5. bed status: $(j rec GET "/api/beds" | python3 -c "import sys,json;print([b['status'] for b in json.load(sys.stdin)['beds'] if b['id']==$BED])")"
echo "   allocate same bed to other: $(j rec POST /api/admissions "{\"patient_id\":1,\"doctor_id\":1,\"bed_id\":$BED,\"reason\":\"test test\"}")"
echo "   admit same patient again: $(j rec POST /api/admissions "{\"patient_id\":$PID,\"doctor_id\":1,\"bed_id\":1,\"reason\":\"test test\"}")"
echo "   nurse set occupied bed to Available: $(j nur PATCH /api/beds/$BED '{"status":"Available"}')"
# 6 bill
echo "   doctor saves discharge draft: $(j doc PUT /api/admissions/$ADID/discharge-summary '{"diagnosis":"Viral","summary":"Recovered well"}')"
echo "   doctor cannot finalise: $(code doc POST /api/admissions/$ADID/discharge '{"bed_after":"Available"}')"
echo "6. bed charges: $(j bil POST /api/bills/$BILL/bed-charges)"
echo "   lab adds Lab: $(code lab POST /api/bills/$BILL/items '{"category":"Lab","description":"CBC","quantity":1,"unit_price":400}')  lab adds Pharmacy: $(j lab POST /api/bills/$BILL/items '{"category":"Pharmacy","description":"x","quantity":1,"unit_price":1}')"
j bil POST /api/bills/$BILL/items '{"category":"Pharmacy","description":"IV fluids","quantity":2,"unit_price":120}' >/dev/null
echo "   totals: $(j bil GET /api/bills/$BILL | python3 -c 'import sys,json;b=json.load(sys.stdin)["bill"];print({k:b[k] for k in ["subtotal","tax_percent","tax_amount","total","paid","balance","payment_status"]})')"
echo "   overpay: $(j bil POST /api/bills/$BILL/payments '{"amount":999999,"mode":"Cash"}')"
echo "   UPI w/o ref: $(j bil POST /api/bills/$BILL/payments '{"amount":100,"mode":"UPI"}')"
j bil POST /api/bills/$BILL/payments '{"amount":500,"mode":"Cash"}' > /dev/null
# 7 discharge blocked
echo "7. reception discharge with dues: $(j rec POST /api/admissions/$ADID/discharge '{"bed_after":"Available"}')"
echo "   reception clinical fields: $(j rec POST /api/admissions/$ADID/discharge '{"diagnosis":"Viral fever","summary":"Recovered well"}')"
echo "   reception tries override: $(code rec POST /api/admissions/$ADID/discharge '{"override":true,"override_reason":"insurance pending"}')"
echo "   doctor tries finalise with override: $(code doc POST /api/admissions/$ADID/discharge '{"override":true,"override_reason":"insurance pending"}')"
BAL=$(j bil GET /api/bills/$BILL | python3 -c 'import sys,json;print(json.load(sys.stdin)["bill"]["balance"])')
echo "   settle $BAL: $(j bil POST /api/bills/$BILL/payments "{\"amount\":$BAL,\"mode\":\"Card\",\"reference\":\"TXN1\"}" | head -c 300)"
echo "   discharge: $(j rec POST /api/admissions/$ADID/discharge '{"bed_after":"Available"}' | head -c 200)"
# 8 bed released
echo "8. admission: $(j rec GET /api/admissions/$ADID | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["admission"]["status"], d["admission"]["bed_status"])')"
echo "   edit finalised bill: $(j bil POST /api/bills/$BILL/items '{"category":"Other","description":"late","quantity":1,"unit_price":1}')"
echo "   discharge twice: $(j rec POST /api/admissions/$ADID/discharge '{"bed_after":"Available"}')"
# override path on seeded admission (id 1)
echo "OVR: admin override short reason: $(j adm POST /api/admissions/1/discharge '{"diagnosis":"Angina","summary":"Stable now","override":true,"override_reason":"short"}')"
echo "OVR: admin override ok: $(j adm POST /api/admissions/1/discharge '{"diagnosis":"Angina","summary":"Stable now","override":true,"override_reason":"TPA insurance approval pending"}' | head -c 150)"
echo "audit override: $(j adm GET '/api/audit?action=DISCHARGE_OVERRIDE' | head -c 200)"
echo "dashboard: $(j rec GET /api/dashboard | python3 -c 'import sys,json;print(json.load(sys.stdin)["stats"])')"
echo "RBAC: nurse billing $(code nur GET /api/bills) lab appts $(code lab GET /api/appointments) rec users $(code rec GET /api/users) billing admit $(code bil POST /api/admissions '{}')"
echo "RBAC: lab patient portal account $(code lab GET /api/patients/$PID/portal) reception portal account $(code rec GET /api/patients/$PID/portal)"
echo "RBAC: lab bill excludes totals $(j lab GET /api/bills/$BILL | python3 -c 'import sys,json;d=json.load(sys.stdin);ok="total" not in d["bill"] and "payments" not in d and all("amount" not in x for x in d["items"]);print("PASS" if ok else "FAIL")')"
echo "RBAC: lab patient profile omits unavailable sections $(j lab GET /api/patients/$PID | python3 -c 'import sys,json;d=json.load(sys.stdin);ok=set(d)=={"patient","bills"} and "address" not in d["patient"];print("PASS" if ok else "FAIL")')"

# Patient portal smoke checks
echo "portal wrong password: $(curl -s -o /tmp/portal_wrong.json -w '%{http_code}' -c /tmp/patient -b /tmp/patient -H 'Content-Type: application/json' -X POST $B/api/portal/auth/login -d '{"email":"rahul.verma@patient.demo","password":"wrong"}'; cat /tmp/portal_wrong.json)"
echo "portal login: $(j pat POST /api/portal/auth/login '{\"email\":\"rahul.verma@patient.demo\",\"password\":\"Demo@1234\"}' | python3 -c 'import sys,json;print(json.load(sys.stdin))')"
echo "portal me: $(j pat GET /api/portal/me | python3 -c 'import sys,json;print(json.load(sys.stdin)["patient"]["uhid"])')"
echo "patient cookie vs staff endpoint: $(code pat GET /api/patients)"
echo "staff cookie vs patient endpoint: $(code adm GET /api/portal/me)"
