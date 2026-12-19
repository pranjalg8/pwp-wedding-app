-- Add departure and venue timing details to the existing, audited transport record.
alter table guest_pickups
  add column venue_checkin_at time,
  add column venue_checkout_at time,
  add column departure_at time,
  add column dropoff boolean not null default false,
  add column dropoff_place text check (char_length(dropoff_place) <= 80),
  add column dropoff_driver text check (char_length(dropoff_driver) <= 60),
  add column dropoff_vehicle text check (char_length(dropoff_vehicle) <= 60);
