-- 1. Create Credit Transactions Table
create table if not exists public.credit_transactions (
    id uuid default gen_random_uuid() primary key,
    user_id uuid references public.profiles(id) on delete cascade not null,
    amount integer not null, -- Positive for add, Negative for spend
    description text,
    created_at timestamp with time zone default now()
);

-- 2. RLS for Transactions
alter table public.credit_transactions enable row level security;

-- Admins can view all
drop policy if exists "Admins can view all transactions" on public.credit_transactions;
create policy "Admins can view all transactions"
    on public.credit_transactions
    for select
    using ( public.is_admin() );

-- Users can view their own
drop policy if exists "Users can view own transactions" on public.credit_transactions;
create policy "Users can view own transactions"
    on public.credit_transactions
    for select
    using ( auth.uid() = user_id );

-- 3. Update Add Credits Log
create or replace function public.add_credits_by_admin(
    target_user_id uuid,
    amount integer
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
        raise exception 'Access Denied: Only admins can add credits.';
    end if;

    -- Update Balance
    update public.profiles
    set credits = coalesce(credits, 0) + amount
    where id = target_user_id;

    -- Log Transaction
    insert into public.credit_transactions (user_id, amount, description)
    values (target_user_id, amount, 'Added by Admin');
end;
$$;

-- 4. Update Deduct Credits Log
-- First, drop the old function to avoid ambiguity
drop function if exists public.deduct_credits(integer);

-- Then create the new one
create or replace function public.deduct_credits(
    amount integer,
    description text default 'Video Generation'
)
returns boolean
language plpgsql
security definer
as $$
declare
    current_credits integer;
begin
    -- Get current credits
    select credits into current_credits
    from public.profiles
    where id = auth.uid();

    if current_credits is null then
        current_credits := 0; 
    end if;

    if current_credits < amount then
        return false; -- Insufficient funds
    end if;

    -- Deduct
    update public.profiles
    set credits = current_credits - amount
    where id = auth.uid();

    -- Log Transaction
    insert into public.credit_transactions (user_id, amount, description)
    values (auth.uid(), -amount, description);

    return true; -- Success
end;
$$;
