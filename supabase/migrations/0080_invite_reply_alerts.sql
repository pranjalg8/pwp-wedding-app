-- Reply alerts: when a household sends its RSVP from the invite site, queue one notification for each person in the
-- planner, saying who replied and how many are coming on each day. It goes through the same outbox as the payment and
-- task reminders, so nothing is emailed until sending is switched on (see 0061); until then the rows only wait.
-- The alert carries the household's name and its counts, never the note or travel details, and it links to the
-- planner where the reply waits for review. Replies sent with the test household's code alert too, like any other.
alter table notification_outbox drop constraint notification_outbox_kind_check;
alter table notification_outbox add constraint notification_outbox_kind_check
  check (kind in ('deck_completed', 'weekly_nudge', 'due_reminder', 'payment_reminder', 'rsvp_reply'));

create or replace function enqueue_rsvp_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_days jsonb;
begin
  select g.name into v_name from guests g where g.id = new.guest_id;
  -- { "2027-02-14": { "answer": "yes", "people": 3 }, ... } -> [{ "date", "answer", "people" }] in date order
  select coalesce(jsonb_agg(jsonb_build_object('date', d.key, 'answer', d.value->>'answer', 'people', coalesce((d.value->>'people')::int, 0)) order by d.key), '[]'::jsonb)
    into v_days
    from jsonb_each(coalesce(new.answers, '{}'::jsonb)) d;
  insert into notification_outbox (kind, recipient_profile_id, dedupe_key, payload)
  select 'rsvp_reply', p.id, 'rsvp_reply:' || p.id || ':' || new.id,
         jsonb_build_object('household', coalesce(v_name, 'A household'), 'responder', new.responder_name, 'days', v_days,
                            'needs_room', new.needs_room)
  from profiles p
  on conflict (dedupe_key) do nothing;
  return new;
end;
$$;

revoke execute on function enqueue_rsvp_reply() from public, anon, authenticated;

create trigger invite_responses_enqueue_alert
  after insert on invite_responses
  for each row execute function enqueue_rsvp_reply();
