insert into public.admin_users (user_id)
select user_id
from public.host_profiles
where lower(email) = 'k9country2026@gmail.com'
on conflict (user_id) do nothing;;
