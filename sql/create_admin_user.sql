-- Enable pgcrypto for password hashing
create extension if not exists "pgcrypto";

-- Transaction to create a user and make them admin
DO $$
DECLARE
  new_user_id uuid := gen_random_uuid();
  user_email text := 'superadmin@video.app';
  user_password text := 'admin123';
BEGIN
  -- 1. Insert into auth.users
  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    recovery_token
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    new_user_id,
    'authenticated',
    'authenticated',
    user_email,
    crypt(user_password, gen_salt('bf')),
    now(), -- Confirm email immediately
    '{"provider":"email","providers":["email"]}',
    '{}',
    now(),
    now(),
    '',
    ''
  );

  -- 2. The trigger `on_auth_user_created` (which we created earlier) 
  -- will automatically insert a row into public.profiles for this ID.
  -- users are created with is_admin = false by default.

  -- 3. Elevate to Admin
  UPDATE public.profiles
  SET is_admin = true
  WHERE id = new_user_id;

END $$;
