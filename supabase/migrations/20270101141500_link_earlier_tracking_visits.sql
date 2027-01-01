-- A visit may start signed in or acquire its verified owner on a later
-- batch. Keep All activity and Insights consistent in the same transaction.
create or replace function public.link_earlier_tracking_visits()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  -- Updates issued below also fire the trigger. Never reassign other accounts.
  if pg_trigger_depth() > 1 or (tg_op = 'UPDATE' and old.user_id is not null) then
    return new;
  end if;

  with linked as (
    update public.user_tracking_sessions
       set user_id = new.user_id
     where anonymous_id = new.anonymous_id
       and user_id is null
       and started_at <= new.started_at
    returning id
  )
  update public.user_tracking_events
     set user_id = new.user_id
   where session_id in (select id from linked)
     and user_id is null;
  return new;
end;
$$;

revoke all on function public.link_earlier_tracking_visits() from public,anon,authenticated;
create trigger link_earlier_tracking_visits
  after insert or update of user_id on public.user_tracking_sessions
  for each row when (new.user_id is not null)
  execute function public.link_earlier_tracking_visits();
