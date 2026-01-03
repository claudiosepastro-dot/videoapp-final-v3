-- Enable pgcrypto for password hashing if not already enabled
create extension if not exists pgcrypto;

-- Create the RPC function to create users securely
create or replace function public.create_user_by_admin(
    new_email text,
    new_password text
)
returns text
language plpgsql
security definer -- Run as the database owner to access auth.users
as $$
declare
    new_user_id uuid;
    caller_is_admin boolean;
begin
    -- 1. Check if the caller is an admin
    -- We assume the is_admin() function from previous fixes exists, 
    -- or we check manually to be safe.
    select exists (
        select 1 from public.profiles
        where id = auth.uid()
        and is_admin = true
    ) into caller_is_admin;

    if not caller_is_admin then
        raise exception 'Access Denied: Only admins can create users.';
    end if;

    -- 2. Check if user already exists
    if exists (select 1 from auth.users where email = new_email) then
        raise exception 'User already exists with this email.';
    end if;

    -- 3. Create the user in auth.users
    insert into auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        recovery_sent_at,
        last_sign_in_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at,
        confirmation_token,
        email_change,
        email_change_token_new,
        recovery_token
    ) values (
        '00000000-0000-0000-0000-000000000000', -- Default instance_id
        gen_random_uuid(),
        'authenticated',
        'authenticated',
        new_email,
        crypt(new_password, gen_salt('bf')), -- Hash password
        now(), -- Auto confirm
        null,
        null,
        '{"provider":"email","providers":["email"]}',
        '{}',
        now(),
        now(),
        '',
        '',
        '',
        ''
    ) returning id into new_user_id;

    -- 4. Create identity (linked to auth.users)
    insert into auth.identities (
        id,
        user_id,
        identity_data,
        provider,
        provider_id,
        last_sign_in_at,
        created_at,
        updated_at
    ) values (
        gen_random_uuid(), -- Generic Identity ID
        new_user_id,
        format('{"sub":"%s","email":"%s"}', new_user_id::text, new_email)::jsonb,
        'email',
        new_user_id::text, -- use user_id as provider_id for email provider
        null,
        now(),
        now()
    );

    -- 5. Explicitly create/update profile to ensure Email is captured
    -- The trigger might run, but we want to guarantee the email is set.
    -- We use ON CONFLICT do update in case the trigger already ran.
    insert into public.profiles (id, email, is_admin, can_generate)
    values (new_user_id, new_email, false, true)
    on conflict (id) do update
    set email = excluded.email;

    return new_user_id::text;
end;
$$;
