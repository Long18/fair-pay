-- Local, seeded FairPay database. Run with psql -v ON_ERROR_STOP=1.
-- Fixtures, role changes and both deletion checks roll back together.
begin;
do $$
declare
  admin_id uuid := (select user_id from public.user_roles where role='admin' limit 1);
  member uuid := (select user_id from public.user_roles where role='user' limit 1);
  earlier_visit uuid := gen_random_uuid();
  anon_visit uuid := gen_random_uuid();
  signed_visit uuid := gen_random_uuid();
  other_visit uuid := gen_random_uuid();
  guest text := gen_random_uuid()::text;
  other text := gen_random_uuid()::text;
  horizon timestamptz := '2021-03-15 10:30:00-04';
  zone text := 'America/New_York';
  start_date timestamptz := '2021-03-09 00:00:00-05';
  result jsonb;
  count_before int;
  call text;
  test_role text;
begin
  assert admin_id is not null and member is not null, 'Requires the local admin and user seed';
  foreach test_role in array array['user','moderator'] loop
    update public.user_roles set role = test_role where user_id = member;
    perform set_config('request.jwt.claim.sub',member::text,true);
    foreach call in array array[
      'admin_insights_traffic(30,now(),''UTC'')','admin_insights_daily(30,now(),''UTC'')',
      'admin_insights_visitors()', 'admin_insights_visitor(array[''x''])',
      'admin_insights_funnel(30,now(),''UTC'')','admin_insights_retention(30,now(),''UTC'')',
      'admin_get_tracking_health()', 'admin_insights_delete(array[''x''])'
    ] loop
      begin
        execute 'select public.' || call;
        raise exception '% must not call %',test_role,call;
      exception when insufficient_privilege then null;
      end;
    end loop;
  end loop;
  assert not has_function_privilege('anon','public.admin_insights_visitors(boolean,text,text)','execute');
  assert not has_function_privilege('authenticated','public.insights_identity(text)','execute');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);

  insert into public.user_tracking_sessions(id,anonymous_id,started_at,landing_path,entry_link)
    values(earlier_visit,guest,start_date,'/first','/first');
  insert into public.user_tracking_events(session_id,anonymous_id,event_name,event_category,page_path,occurred_at)
    values(earlier_visit,guest,'nav_click','navigation','/first',start_date);

  insert into public.user_tracking_sessions(id,anonymous_id,user_id,started_at,landing_path,entry_link,landing_source,country,city)
  values (anon_visit,guest,null,start_date,'/first','/first',guest,'France',null),
    (signed_visit,guest,member,horizon - interval '1 hour','/last','/last',guest,'France','Paris'),
    (other_visit,other,null,horizon - interval '30 minutes','/other','/other',guest,'Japan',null),
    (gen_random_uuid(),other,null,'2021-03-08 10:30:01-05','/after','/after',guest,null,null),
    (gen_random_uuid(),other,null,'2021-03-08 10:30:00-05','/prior','/prior',guest,null,null);
  insert into public.user_tracking_events(session_id,anonymous_id,event_name,event_category,page_path,occurred_at)
  values (anon_visit,guest,'session_started','session','/first',start_date),
    (anon_visit,guest,'page_view','navigation','/first?ref=abc',start_date),
    (anon_visit,guest,'page_view','navigation','/second',start_date+interval '1 minute'),
    (signed_visit,guest,'auth_login_success','auth','/last',horizon-interval '1 hour'),
    (signed_visit,guest,'expense_create_success','expense','/last',horizon-interval '59 minutes'),
    (signed_visit,guest,'debt_settle_success','debt','/last',horizon-interval '58 minutes'),
    (other_visit,other,'session_started','session','/other',horizon-interval '30 minutes'),
    (other_visit,other,'auth_login_success','auth','/other',horizon-interval '29 minutes'),
    (other_visit,other,'page_view','navigation','/other',horizon-interval '28 minutes');
  assert (select user_id from public.user_tracking_sessions where id=earlier_visit) = member;
  assert (select user_id from public.user_tracking_events where session_id=earlier_visit) = member;
  assert (select user_id from public.user_tracking_sessions where id=other_visit) is null;
  insert into public.user_attributions(anonymous_id,session_id)
    values (guest,signed_visit),(other,other_visit);
  insert into public.user_tracking_ignored_users(user_id,created_by) values(member,admin_id) on conflict do nothing;

  result := public.admin_insights_traffic(7,horizon,zone,guest);
  assert result #>> '{current,sessions}' = '3';
  assert result #>> '{current,visitors}' = '2';
  assert result #>> '{previous,sessions}' = '1', 'previous period ends at the same local time across DST';
  assert (result #>> '{current,duration}')::numeric = 100;
  assert (result #>> '{current,bounce}')::numeric between 66.66 and 66.67;
  assert result #>> '{pages,total}' = '3';
  result := public.admin_insights_traffic(7,horizon,zone,guest,null,null,horizon-interval '45 minutes');
  assert result #>> '{current,sessions}' = '3', 'visits before the cutoff still count';
  assert (result #>> '{current,duration}')::numeric = 120 and (result #>> '{current,bounce}')::numeric = 100;
  assert result #> '{previous,duration}' = 'null'::jsonb and result #> '{previous,bounce}' = 'null'::jsonb;
  assert public.insights_page('/groups/show/'||gen_random_uuid()||'?tab=a') = '/groups/show/:id';
  result := public.insights_rank(array(select n::text from generate_series(1,20) n));
  assert jsonb_array_length(result->'rows') = 10 and result->>'total' = '20';
  result := public.admin_insights_daily(7,horizon,zone,guest);
  assert result #>> '{country,total}' = '3' and result #>> '{city,total}' = '1';
  assert jsonb_array_length(result->'days') = 3;
  result := public.admin_insights_traffic(30,horizon,zone,gen_random_uuid()::text);
  assert result #>> '{current,sessions}' = '0' and result #> '{pages,rows}' = '[]'::jsonb;
  result := public.admin_insights_funnel(7,horizon,zone);
  assert result #>> '{1,visitors}' = '2' and result #>> '{2,visitors}' = '1' and result #>> '{4,visitors}' = '1';
  -- Without a login event, a known account still counts. An unknown one does not.
  update public.user_tracking_events set event_name='settlement_completed' where session_id=signed_visit and event_name='debt_settle_success';
  delete from public.user_tracking_events where session_id=signed_visit and event_name='auth_login_success';
  result := public.admin_insights_funnel(7,horizon,zone);
  assert result #>> '{2,visitors}' = '1' and result #>> '{4,visitors}' = '1';
  result := public.admin_insights_funnel(7,horizon,zone,horizon-interval '45 minutes');
  assert result #>> '{0,visitors}' = '1' and result #>> '{2,visitors}' = '0', 'steps before the cutoff are left out';
  assert public.admin_insights_retention(7,horizon,zone,horizon-interval '45 minutes') = '[]'::jsonb;
  result := public.admin_insights_retention(7,horizon,zone);
  assert jsonb_array_length(result) = 1 and result #> '{0,weeks}' = '[1,1]'::jsonb;
  assert result #>> '{0,mature}' = 'false';
  result := public.admin_insights_retention(30,horizon+interval '8 days',zone);
  assert result #>> '{0,mature}' = 'true';
  result := public.admin_insights_visitors(false,null,'/first');
  assert exists(select from jsonb_array_elements(result) row where row->>'visitor'=guest and row->>'visits'='3');
  result := public.admin_insights_visitor(array[guest]);
  assert result #>> '{profile,user_id}' = member::text and result #>> '{profile,ignored}' = 'true';
  assert exists(select from jsonb_array_elements(result->'sessions') item where item #>> '{events,0,event}'='session_started');
  assert jsonb_array_length(public.admin_get_tracking_health()->'hourly')=24;

  select count(*) into count_before from public.audit_logs where table_name='user_tracking_sessions';
  result := public.admin_insights_delete(array[guest]);
  assert result @> '{"visitors":1,"sessions":3,"sources":1,"events":6,"revertible":false}'::jsonb;
  assert not exists(select from public.user_tracking_events where anonymous_id=guest);
  assert not exists(select from public.user_attributions where anonymous_id=guest);
  assert exists(select from public.user_attributions where anonymous_id=other);
  assert exists(select from public.user_tracking_events where anonymous_id=other);
  assert exists(select from public.profiles where id=member);
  assert exists(select from public.user_tracking_ignored_users where user_id=member);
  assert (select count(*) from public.audit_logs where table_name='user_tracking_sessions') = count_before+1;
  assert exists(select from public.audit_logs where table_name='user_tracking_sessions' and operation='BULK_DELETE'
    and new_data=result and old_data is null and user_id=admin_id);
  perform public.admin_insights_delete(array[other]);
  assert (select count(*) from public.audit_logs where table_name='user_tracking_sessions') = count_before+2;
  begin
    perform public.admin_insights_delete('{}');
    raise exception 'Must not accept an empty browser selection';
  exception when raise_exception then
    assert sqlerrm = 'NO_VISITORS_SELECTED';
  end;
end $$;
rollback;
