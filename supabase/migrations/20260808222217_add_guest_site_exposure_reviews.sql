-- These answers are supplied by guests after a completed visit, rather than
-- guessed by hosts. Existing reviews safely receive the neutral default.
alter table public.booking_reviews
  add column if not exists other_dogs_exposure text not null default 'not_listed'
    check (other_dogs_exposure in ('not_listed', 'rarely', 'sometimes', 'often')),
  add column if not exists other_people_exposure text not null default 'not_listed'
    check (other_people_exposure in ('not_listed', 'rarely', 'sometimes', 'often')),
  add column if not exists other_animals_exposure text not null default 'not_listed'
    check (other_animals_exposure in ('not_listed', 'rarely', 'sometimes', 'often'));
