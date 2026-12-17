-- ============================================================================
-- Integrated College Management & Student Services Portal - MySQL Schema
-- Automatically applied on startup by php/db.php (or import via phpMyAdmin)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `college_portal`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `college_portal`;

-- 1. Users table (Students & Admins)
CREATE TABLE IF NOT EXISTS `users` (
  `id` CHAR(36) PRIMARY KEY,
  `email` VARCHAR(160) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(120) NOT NULL,
  `role` ENUM('student', 'admin') NOT NULL,
  `created_at` VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Student Admissions & Profile table
CREATE TABLE IF NOT EXISTS `admissions` (
  `id` CHAR(36) PRIMARY KEY,
  `user_id` CHAR(36) NULL,
  `application_no` VARCHAR(40) NOT NULL UNIQUE,
  `student_name` VARCHAR(120) NOT NULL,
  `dob` VARCHAR(20) NOT NULL,
  `gender` VARCHAR(20) NOT NULL,
  `email` VARCHAR(160) NOT NULL,
  `mobile` VARCHAR(20) NOT NULL,
  `address` VARCHAR(400) NOT NULL,
  `qualifying_exam` VARCHAR(80) NOT NULL,
  `academic_score` VARCHAR(40) NOT NULL,
  `dynamic_details` TEXT NOT NULL,
  `course` VARCHAR(120) NOT NULL,
  `study_mode` ENUM('Online', 'Offline') NOT NULL,
  `status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  `admin_remarks` VARCHAR(300) NOT NULL DEFAULT '',
  `created_at` VARCHAR(40) NOT NULL,
  `updated_at` VARCHAR(40) NOT NULL,
  INDEX `idx_admissions_user_id` (`user_id`),
  CONSTRAINT `fk_admissions_user`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Fee Accounts table (one per enrolled/applied student)
CREATE TABLE IF NOT EXISTS `fee_accounts` (
  `id` CHAR(36) PRIMARY KEY,
  `user_id` CHAR(36) NOT NULL UNIQUE,
  `course` VARCHAR(120) NOT NULL,
  `total_fee` DECIMAL(12, 2) NOT NULL,
  `amount_paid` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `updated_at` VARCHAR(40) NOT NULL,
  CONSTRAINT `fk_fee_accounts_user`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Fee Payments & Receipts table
CREATE TABLE IF NOT EXISTS `fee_payments` (
  `id` CHAR(36) PRIMARY KEY,
  `user_id` CHAR(36) NOT NULL,
  `receipt_no` VARCHAR(40) NOT NULL UNIQUE,
  `amount` DECIMAL(12, 2) NOT NULL,
  `payment_method` VARCHAR(40) NOT NULL,
  `remaining_after` DECIMAL(12, 2) NOT NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'Success',
  `paid_at` VARCHAR(40) NOT NULL,
  INDEX `idx_fee_payments_user_id` (`user_id`),
  CONSTRAINT `fk_fee_payments_user`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Leave Applications table
CREATE TABLE IF NOT EXISTS `leave_applications` (
  `id` CHAR(36) PRIMARY KEY,
  `user_id` CHAR(36) NOT NULL,
  `leave_ref` VARCHAR(40) NOT NULL UNIQUE,
  `student_name` VARCHAR(120) NOT NULL,
  `leave_type` VARCHAR(60) NOT NULL,
  `start_date` VARCHAR(20) NOT NULL,
  `end_date` VARCHAR(20) NOT NULL,
  `reason` VARCHAR(500) NOT NULL,
  `status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  `admin_remarks` VARCHAR(300) NOT NULL DEFAULT '',
  `created_at` VARCHAR(40) NOT NULL,
  `updated_at` VARCHAR(40) NOT NULL,
  INDEX `idx_leave_user_id` (`user_id`),
  CONSTRAINT `fk_leave_user`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
