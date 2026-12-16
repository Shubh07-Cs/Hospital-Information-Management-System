-- HIMS database schema (PostgreSQL). Idempotent: safe to run multiple times.

CREATE SEQUENCE IF NOT EXISTS uhid_seq START 1001;
CREATE SEQUENCE IF NOT EXISTS admission_seq START 1;
CREATE SEQUENCE IF NOT EXISTS bill_seq START 1;

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('ADMIN','RECEPTION','DOCTOR','NURSE','BILLING','LAB')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS departments (
  id   SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS doctors (
  id               SERIAL PRIMARY KEY,
  user_id          INT UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  name             TEXT NOT NULL,
  department_id    INT NOT NULL REFERENCES departments(id),
  speciality       TEXT NOT NULL,
  phone            TEXT,
  consultation_fee NUMERIC(10,2) NOT NULL DEFAULT 500,
  available_days   TEXT[] NOT NULL DEFAULT ARRAY['Mon','Tue','Wed','Thu','Fri','Sat'],
  slot_start       TIME NOT NULL DEFAULT '09:00',
  slot_end         TIME NOT NULL DEFAULT '13:00',
  slot_minutes     INT  NOT NULL DEFAULT 15 CHECK (slot_minutes BETWEEN 5 AND 120),
  active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (slot_end > slot_start)
);

CREATE TABLE IF NOT EXISTS patients (
  id                      SERIAL PRIMARY KEY,
  uhid                    TEXT NOT NULL UNIQUE DEFAULT ('UHID' || lpad(nextval('uhid_seq')::text, 6, '0')),
  full_name               TEXT NOT NULL,
  dob                     DATE,
  age                     INT CHECK (age IS NULL OR age BETWEEN 0 AND 130),
  gender                  TEXT NOT NULL CHECK (gender IN ('Male','Female','Other')),
  phone                   TEXT NOT NULL,
  email                   TEXT,
  address                 TEXT NOT NULL,
  blood_group             TEXT,
  emergency_contact_name  TEXT NOT NULL,
  emergency_contact_phone TEXT NOT NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_patients_name ON patients (lower(full_name));
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients (phone);

CREATE TABLE IF NOT EXISTS appointments (
  id               SERIAL PRIMARY KEY,
  patient_id       INT NOT NULL REFERENCES patients(id),
  doctor_id        INT NOT NULL REFERENCES doctors(id),
  department_id    INT NOT NULL REFERENCES departments(id),
  appointment_date DATE NOT NULL,
  slot_time        TIME NOT NULL,
  status           TEXT NOT NULL DEFAULT 'Booked'
                   CHECK (status IN ('Booked','Confirmed','Checked-in','Completed','Cancelled')),
  reason           TEXT,
  created_by       INT REFERENCES users(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- No double booking: one active appointment per doctor per slot (DB-level guarantee)
CREATE UNIQUE INDEX IF NOT EXISTS uq_doctor_slot_active
  ON appointments (doctor_id, appointment_date, slot_time) WHERE status <> 'Cancelled';
CREATE INDEX IF NOT EXISTS idx_appt_date ON appointments (appointment_date);

CREATE TABLE IF NOT EXISTS consultations (
  id             SERIAL PRIMARY KEY,
  appointment_id INT NOT NULL UNIQUE REFERENCES appointments(id),
  patient_id     INT NOT NULL REFERENCES patients(id),
  doctor_id      INT NOT NULL REFERENCES doctors(id),
  symptoms       TEXT,
  diagnosis      TEXT,
  notes          TEXT,
  advice         TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prescription_items (
  id              SERIAL PRIMARY KEY,
  consultation_id INT NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
  medicine        TEXT NOT NULL,
  dosage          TEXT,
  frequency       TEXT,
  duration        TEXT,
  instructions    TEXT
);

CREATE TABLE IF NOT EXISTS wards (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  type       TEXT NOT NULL CHECK (type IN ('General','Semi-Private','Private','ICU')),
  floor      TEXT,
  daily_rate NUMERIC(10,2) NOT NULL CHECK (daily_rate >= 0)
);

CREATE TABLE IF NOT EXISTS beds (
  id         SERIAL PRIMARY KEY,
  ward_id    INT NOT NULL REFERENCES wards(id),
  bed_number TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'Available'
             CHECK (status IN ('Available','Occupied','Cleaning','Maintenance')),
  UNIQUE (ward_id, bed_number)
);

CREATE TABLE IF NOT EXISTS admissions (
  id            SERIAL PRIMARY KEY,
  admission_no  TEXT NOT NULL UNIQUE DEFAULT ('IPD' || lpad(nextval('admission_seq')::text, 5, '0')),
  patient_id    INT NOT NULL REFERENCES patients(id),
  doctor_id     INT NOT NULL REFERENCES doctors(id),
  department_id INT NOT NULL REFERENCES departments(id),
  bed_id        INT NOT NULL REFERENCES beds(id),
  reason        TEXT NOT NULL,
  admitted_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  status        TEXT NOT NULL DEFAULT 'Admitted' CHECK (status IN ('Admitted','Discharged')),
  discharged_at TIMESTAMPTZ,
  created_by    INT REFERENCES users(id)
);
-- A bed can hold only one active admission; a patient can have only one active admission.
CREATE UNIQUE INDEX IF NOT EXISTS uq_bed_active ON admissions (bed_id) WHERE status = 'Admitted';
CREATE UNIQUE INDEX IF NOT EXISTS uq_patient_active ON admissions (patient_id) WHERE status = 'Admitted';

CREATE TABLE IF NOT EXISTS bills (
  id               SERIAL PRIMARY KEY,
  bill_no          TEXT NOT NULL UNIQUE DEFAULT ('BILL' || lpad(nextval('bill_seq')::text, 6, '0')),
  patient_id       INT NOT NULL REFERENCES patients(id),
  admission_id     INT UNIQUE REFERENCES admissions(id),
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
  tax_percent      NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (tax_percent BETWEEN 0 AND 100),
  subtotal         NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_amount  NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_amount       NUMERIC(12,2) NOT NULL DEFAULT 0,
  total            NUMERIC(12,2) NOT NULL DEFAULT 0,
  paid             NUMERIC(12,2) NOT NULL DEFAULT 0,
  balance          NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_status   TEXT NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Unpaid','Partially Paid','Paid')),
  created_by       INT REFERENCES users(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bill_items (
  id          SERIAL PRIMARY KEY,
  bill_id     INT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  category    TEXT NOT NULL CHECK (category IN ('Consultation','Room/Bed','Procedure','Lab','Pharmacy','Other')),
  description TEXT NOT NULL,
  quantity    NUMERIC(10,2) NOT NULL CHECK (quantity > 0),
  unit_price  NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
  amount      NUMERIC(12,2) NOT NULL,
  created_by  INT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
  id          SERIAL PRIMARY KEY,
  bill_id     INT NOT NULL REFERENCES bills(id),
  amount      NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  mode        TEXT NOT NULL CHECK (mode IN ('Cash','Card','UPI','Insurance','Bank Transfer')),
  reference   TEXT,
  paid_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_by INT REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS discharges (
  id              SERIAL PRIMARY KEY,
  admission_id    INT NOT NULL UNIQUE REFERENCES admissions(id),
  discharged_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  diagnosis       TEXT NOT NULL,
  summary         TEXT NOT NULL,
  advice          TEXT,
  follow_up_date  DATE,
  follow_up_notes TEXT,
  final_status    TEXT NOT NULL DEFAULT 'Recovered'
                  CHECK (final_status IN ('Recovered','Improved','Referred','LAMA','Deceased')),
  balance_at_discharge NUMERIC(12,2) NOT NULL DEFAULT 0,
  override_used   BOOLEAN NOT NULL DEFAULT FALSE,
  override_reason TEXT,
  discharged_by   INT REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS discharge_drafts (
  admission_id    INT PRIMARY KEY REFERENCES admissions(id),
  diagnosis       TEXT NOT NULL,
  summary         TEXT NOT NULL,
  advice          TEXT,
  follow_up_date  DATE,
  follow_up_notes TEXT,
  final_status    TEXT NOT NULL DEFAULT 'Recovered'
                  CHECK (final_status IN ('Recovered','Improved','Referred','LAMA','Deceased')),
  written_by      INT REFERENCES users(id),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Configurable sample charge rates
CREATE TABLE IF NOT EXISTS charge_rates (
  id       SERIAL PRIMARY KEY,
  code     TEXT NOT NULL UNIQUE,
  name     TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Consultation','Room/Bed','Procedure','Lab','Pharmacy','Other')),
  rate     NUMERIC(10,2) NOT NULL CHECK (rate >= 0)
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         SERIAL PRIMARY KEY,
  user_id    INT REFERENCES users(id),
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  INT,
  details    JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at DESC);

-- ===== Patient portal =====
CREATE TABLE IF NOT EXISTS patient_accounts (
  id                   SERIAL PRIMARY KEY,
  patient_id           INT NOT NULL UNIQUE REFERENCES patients(id) ON DELETE CASCADE,
  email                TEXT NOT NULL,
  password_hash        TEXT NOT NULL,
  active               BOOLEAN NOT NULL DEFAULT TRUE,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  failed_attempts      INT NOT NULL DEFAULT 0,
  locked_until         TIMESTAMPTZ,
  last_login_at        TIMESTAMPTZ,
  token_version        INT NOT NULL DEFAULT 0,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_patient_accounts_email ON patient_accounts (lower(email));

ALTER TABLE appointments ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'STAFF';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_source_check') THEN
    ALTER TABLE appointments ADD CONSTRAINT appointments_source_check CHECK (source IN ('STAFF','PORTAL'));
  END IF;
END $$;

ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS patient_id INT REFERENCES patients(id);
CREATE INDEX IF NOT EXISTS idx_appt_patient ON appointments (patient_id, appointment_date);
