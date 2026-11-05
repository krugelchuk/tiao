CREATE TABLE IF NOT EXISTS businesses (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS masters (id TEXT PRIMARY KEY, businessId TEXT NOT NULL REFERENCES businesses(id), data TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS services (id TEXT PRIMARY KEY, businessId TEXT NOT NULL REFERENCES businesses(id), data TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
 password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('client','business','master')),
 businessId TEXT REFERENCES businesses(id), masterId TEXT UNIQUE REFERENCES masters(id),
 phone TEXT NOT NULL DEFAULT '', district TEXT NOT NULL DEFAULT 'Все районы', category TEXT NOT NULL DEFAULT 'Все категории',
 balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0), createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS bookings (
 id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id), businessId TEXT NOT NULL REFERENCES businesses(id),
 masterId TEXT NOT NULL REFERENCES masters(id), serviceId TEXT NOT NULL REFERENCES services(id),
 date TEXT NOT NULL, time TEXT NOT NULL, startMin INTEGER NOT NULL, durationMin INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('confirmed','completed','cancelled','no_show')),
 price INTEGER NOT NULL, prepaymentPaid INTEGER NOT NULL, tokensUsed INTEGER NOT NULL DEFAULT 0,
 serviceName TEXT NOT NULL, clientName TEXT NOT NULL, comment TEXT NOT NULL DEFAULT '', createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS booking_schedule ON bookings(masterId,date,status);
CREATE INDEX IF NOT EXISTS booking_business ON bookings(businessId,date);
CREATE INDEX IF NOT EXISTS booking_client ON bookings(userId,date);
CREATE TRIGGER IF NOT EXISTS no_overlap BEFORE INSERT ON bookings
WHEN NEW.status IN ('confirmed','completed') AND EXISTS (
 SELECT 1 FROM bookings WHERE masterId=NEW.masterId AND date=NEW.date AND status IN ('confirmed','completed')
 AND startMin < NEW.startMin+NEW.durationMin AND startMin+durationMin > NEW.startMin
) BEGIN SELECT RAISE(ABORT, 'SLOT_CONFLICT'); END;
CREATE TABLE IF NOT EXISTS ledger (
 id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id), date TEXT NOT NULL, title TEXT NOT NULL,
 amount INTEGER NOT NULL, bookingId TEXT REFERENCES bookings(id), eventKey TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS invites (
 hash TEXT PRIMARY KEY, businessId TEXT NOT NULL REFERENCES businesses(id), masterId TEXT NOT NULL REFERENCES masters(id),
 email TEXT NOT NULL COLLATE NOCASE, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS settings (businessId TEXT PRIMARY KEY REFERENCES businesses(id), data TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'free');
CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
