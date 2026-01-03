-- 1. Add credits column to profiles
alter table public.profiles 
add column if not exists credits integer default 20;

-- 2. Admin: Add Credits Function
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

    update public.profiles
    set credits = coalesce(credits, 0) + amount
    where id = target_user_id;
end;
$$;

-- 3. User: Deduct Credits Function
create or replace function public.deduct_credits(
    amount integer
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

    return true; -- Success
end;
$$;
