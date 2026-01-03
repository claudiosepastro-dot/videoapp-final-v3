-- Deep Clean & Sync Profiles
-- This script forcibly syncs public.profiles with auth.users
-- It preserves existing is_admin and can_generate flags where possible

DO $$
DECLARE
    user_record RECORD;
BEGIN
    FOR user_record IN SELECT * FROM auth.users LOOP
        -- 1. Try to update existing profile first
        UPDATE public.profiles
        SET email = user_record.email
        WHERE id = user_record.id;
        
        -- 2. If no profile exists (or if we want to ensure it exist), insert it
        -- We use ON CONFLICT to catch cases where it exists (redundant with update but safe)
        INSERT INTO public.profiles (id, email, is_admin, can_generate)
        VALUES (user_record.id, user_record.email, false, true)
        ON CONFLICT (id) DO UPDATE
        SET email = EXCLUDED.email; -- Ensure email is synced
    END LOOP;
END $$;
