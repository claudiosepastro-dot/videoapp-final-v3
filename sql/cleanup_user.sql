-- Force delete the corrupted user from both tables
DO $$
DECLARE
  target_email text := 'superadmin@video.app';
BEGIN
  -- 1. Delete from profiles (if exists)
  DELETE FROM public.profiles WHERE email = target_email;

  -- 2. Delete from auth.users (This is usually protected)
  -- But since you are the Service Role in SQL Editor, you can do this.
  DELETE FROM auth.users WHERE email = target_email;
  
  -- 3. Also clean up any identities linked to it
  DELETE FROM auth.identities WHERE email = target_email;
  
END $$;
