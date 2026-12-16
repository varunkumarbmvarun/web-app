-- ============================================================================
-- Integrated College Management & Student Services Portal - SQLite Schema
-- Automatically applied on startup by src/db/database.js
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Users table (Students & Admins)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
  created_at TEXT NOT NULL
);

-- 2. Student Admissions & Profile table
CREATE TABLE IF NOT EXISTS admissions (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  application_no TEXT UNIQUE NOT NULL,
  student_name TEXT NOT NULL,
  dob TEXT NOT NULL,
  gender TEXT NOT NULL,
  email TEXT NOT NULL,
  mobile TEXT NOT NULL,
  address TEXT NOT NULL,
  qualifying_exam TEXT NOT NULL,
  academic_score TEXT NOT NULL,
  dynamic_details TEXT NOT NULL DEFAULT '{}',
  course TEXT NOT NULL,
  study_mode TEXT NOT NULL CHECK (study_mode IN ('Online', 'Offline')),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  admin_remarks TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 3. Fee Accounts table (one per enrolled/applied student)
CREATE TABLE IF NOT EXISTS fee_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course TEXT NOT NULL,
  total_fee REAL NOT NULL,
  amount_paid REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

-- 4. Fee Payments & Receipts table
CREATE TABLE IF NOT EXISTS fee_payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receipt_no TEXT UNIQUE NOT NULL,
  amount REAL NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL,
  remaining_after REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'Success',
  paid_at TEXT NOT NULL
);

-- 5. Leave Applications table
CREATE TABLE IF NOT EXISTS leave_applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_ref TEXT UNIQUE NOT NULL,
  student_name TEXT NOT NULL,
  leave_type TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  admin_remarks TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_admissions_user_id ON admissions(user_id);
CREATE INDEX IF NOT EXISTS idx_fee_payments_user_id ON fee_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_user_id ON leave_applications(user_id);
