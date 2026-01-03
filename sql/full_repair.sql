-- Full Repair Script
-- 1. Explicitly update empty strings or NULLs
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id
AND (p.email IS NULL OR p.email = '' OR p.email = ' ');

-- 2. Verify and log the fix (optional, just for confirmation)
-- The UPDATE returns the count of fixed rows.
