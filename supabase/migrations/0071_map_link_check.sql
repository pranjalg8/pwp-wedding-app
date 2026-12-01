-- 0059 checked map links with '^https://[^[:space:]]{1,500}$'. Postgres regular expressions allow a repeat count of
-- at most 255, so that check raised "invalid repetition count(s)" for every link and no exact map pin could ever be
-- saved on a stay site. Same rule, written so Postgres accepts it: https, no spaces, at most 500 characters.
alter table stay_sites drop constraint if exists stay_sites_maps_url_check;
alter table stay_sites add constraint stay_sites_maps_url_check
  check (maps_url is null or (maps_url ~ '^https://[^[:space:]]+$' and char_length(maps_url) <= 500));
