-- Create Profiles table
create table public.profiles (
  id uuid not null references auth.users(id) on delete cascade primary key,
  email text,
  is_admin boolean default false,
  can_generate boolean default true,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Turn on RLS
alter table public.profiles enable row level security;

-- Policies
-- 1. Public can read their own profile
create policy "Users can read own profile" 
  on profiles for select 
  using ( auth.uid() = id );

-- 2. Admins can read all profiles
create policy "Admins can read all profiles" 
  on profiles for select 
  using ( 
    (select is_admin from public.profiles where id = auth.uid()) = true 
  );

-- 3. Admins can update profiles (to toggle permissions)
create policy "Admins can update profiles" 
  on profiles for update
  using ( 
    (select is_admin from public.profiles where id = auth.uid()) = true 
  );

-- Trigger to create profile on Signup
create function public.handle_new_user() 
returns trigger as $$
begin
  insert into public.profiles (id, email, is_admin, can_generate)
  values (new.id, new.email, false, true); -- Default: Not admin, Can generate
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
