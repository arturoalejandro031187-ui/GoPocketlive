-- Fix for Standalone Live Project Mirroring
-- Auth users are managed centrally; the Live project's 'profiles' table should not
-- have a foreign key to the local 'auth.users' table as it will block mirroring.

DO $$ 
BEGIN
    -- 1. Remove FK constraint from profiles if it exists
    IF EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_name = 'profiles_id_fkey' 
        AND table_name = 'profiles'
    ) THEN
        ALTER TABLE public.profiles DROP CONSTRAINT profiles_id_fkey;
        RAISE NOTICE 'Dropped profiles_id_fkey';
    END IF;

    -- 2. Ensure wallets points to profiles (This is correct, but let's be sure)
    -- This constraint SHOULD stay as it maintains local integrity.
END $$;
