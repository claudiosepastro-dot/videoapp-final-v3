-- Enable pgcrypto if not already enabled (should be, but good practice)
create extension if not exists pgcrypto;

-- 1. Secure Delete User Function
create or replace function public.delete_user_by_admin(target_user_id uuid)
returns void
language plpgsql
security definer
as $$
declare
    caller_is_admin boolean;
    target_is_admin boolean;
begin
    -- Check if caller is admin
    select exists (
        select 1 from public.profiles
        where id = auth.uid()
        and is_admin = true
    ) into caller_is_admin;

    if not caller_is_admin then
        raise exception 'Access Denied: Only admins can delete users.';
    end if;

    -- Check if target is admin (Safety Mechanism)
    select exists (
        select 1 from public.profiles
        where id = target_user_id
        and is_admin = true
    ) into target_is_admin;

    if target_is_admin then
        raise exception 'Operation Failed: You cannot delete an Admin user securely via this dashboard. Please use the Supabase Dashboard if this is absolutely necessary.';
    end if;

    -- Delete the user (Cascade will handle profiles and other data if set up, 
    -- but usually auth.users delete cascades to public.profiles via FK if configured.
    -- If not, we might need to delete profile manually first, but standard Supabase setup cascades.)
    delete from auth.users where id = target_user_id;
end;
$$;

-- 2. Secure Reset Password Function
create or replace function public.reset_password_by_admin(
    target_user_id uuid,
    new_password text
)
returns void
language plpgsql
security definer
as $$
declare
    caller_is_admin boolean;
begin
    -- Check if caller is admin
    select exists (
        select 1 from public.profiles
        where id = auth.uid()
        and is_admin = true
    ) into caller_is_admin;

    if not caller_is_admin then
        raise exception 'Access Denied: Only admins can reset passwords.';
    end if;

    -- Update the password
    update auth.users
    set encrypted_password = crypt(new_password, gen_salt('bf')),
        updated_at = now()
    where id = target_user_id;
end;
$$;
