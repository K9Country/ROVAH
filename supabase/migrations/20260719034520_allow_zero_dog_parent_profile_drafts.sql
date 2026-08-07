alter table public.guest_profiles
  drop constraint if exists guest_profiles_dog_count_check;

alter table public.guest_profiles
  add constraint guest_profiles_dog_count_check
  check (dog_count >= 0 and dog_count <= 20);;
