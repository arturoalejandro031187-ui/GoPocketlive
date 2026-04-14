-- Migration: Add missing columns to profiles table
-- Run this in Supabase SQL Editor

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS store_name TEXT;

-- For redundancy, ensure the banking columns exist (they should, based on my check)
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS clabe TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bank_holder_name TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS rfc TEXT;
