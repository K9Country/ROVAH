alter table public.booking_reviews
  add column if not exists property_matches_listing text
    check (property_matches_listing in ('yes', 'no')),
  add column if not exists would_book_again text
    check (would_book_again in ('yes', 'no'));;
