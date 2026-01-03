-- Create a secure function to check admin status
-- This function bypasses RLS (security definer) to prevent recursion
create or replace function public.is_admin()
returns boolean as $$
begin
  return exists (
    select 1
    from public.profiles
    where id = auth.uid()
    and is_admin = true
  );
end;
$$ language plpgsql security definer;

-- Drop the recursive policies
drop policy if exists "Admins can read all profiles" on public.profiles;
drop policy if exists "Admins can update profiles" on public.profiles;

-- Re-create policies using the safe function
create policy "Admins can read all profiles" 
  on profiles for select 
  using ( is_admin() );

create policy "Admins can update profiles" 
  on profiles for update
  using ( is_admin() );
