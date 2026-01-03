-- Sync script to populate missing emails in public.profiles from auth.users

DO $$
BEGIN
    UPDATE public.profiles p
    SET email = u.email
    FROM auth.users u
    WHERE p.id = u.id
    AND (p.email IS NULL OR p.email = '');
END $$;
