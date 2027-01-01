-- Insights uses browser ids for visitor counts. Account details are joined at
-- read time only. Session/event hashes never leave these functions.
alter table public.user_tracking_sessions
  add column if not exists country text,
  add column if not exists city text,
  add column if not exists network_org text,
  add column if not exists browser text,
  add column if not exists os text,
  add column if not exists device_model text,
  add column if not exists viewport text,
  add column if not exists timezone text;

create index if not exists idx_tracking_events_live on public.user_tracking_events (occurred_at desc, session_id);
create index if not exists idx_tracking_visits_browser on public.user_tracking_sessions (anonymous_id, started_at desc);

-- Internal helpers have no API grants. Every entry point also checks the
-- current account, including when called directly through PostgREST.
create or replace function public.insights_require_admin()
returns void language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() is not true then
    raise exception using errcode = '42501', message = 'ADMIN_REQUIRED';
  end if;
end;
$$;

-- A group, a person and an expense each have their own address. Count them as
-- one kind of page, which is what "top pages" means to a reader.
create or replace function public.insights_page(p_path text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(split_part(p_path,'?',1), '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}', ':id', 'gi');
$$;

-- p_since: visits before it count as visits, but say nothing about length or
-- bounce, because the app did not send every event yet.
-- Previous period ends at the same local wall-clock time N days ago.
-- Keep calendar arithmetic in the requested zone, even across DST.
create or replace function public.insights_visits(
  p_days int, p_until timestamptz, p_tz text, p_source text, p_campaign text, p_medium text, p_since timestamptz
) returns table (
  prior boolean, day_index int, visitor text, signed_in boolean, source text, campaign text,
  medium text, device text, language text, country text, city text, events bigint, seconds numeric,
  bounced boolean, pages text[]
) language sql stable set search_path = '' as $$
  with bounds as (
    select (p_until at time zone p_tz)::date - p_days + 1 as start_day,
           ((p_until at time zone p_tz) - make_interval(days => p_days)) at time zone p_tz as prior_end
  ), visits as (
    select s.*, b.start_day, s.started_at < (b.start_day::timestamp at time zone p_tz) as prior,
           b.prior_end
    from public.user_tracking_sessions s cross join bounds b
    where p_days in (7,30,90)
      and s.started_at >= ((b.start_day - p_days)::timestamp at time zone p_tz)
      and s.started_at <= p_until
      and (s.started_at <= b.prior_end or s.started_at >= (b.start_day::timestamp at time zone p_tz))
      and (p_source is null or s.landing_source = p_source)
      and (p_campaign is null or coalesce(s.utm_campaign,'') = p_campaign)
      and (p_medium is null or coalesce(s.utm_medium,'') = p_medium)
  )
  select v.prior, (v.started_at at time zone p_tz)::date - v.start_day + case when v.prior then p_days else 0 end,
    v.anonymous_id, v.user_id is not null, v.landing_source, coalesce(v.utm_campaign,''),
    coalesce(v.utm_medium,''), v.device_type, v.locale, v.country, v.city, a.events,
    case when p_since is null or v.started_at >= p_since then coalesce(a.seconds,0) end,
    case when p_since is null or v.started_at >= p_since then coalesce(cardinality(a.pages),0) <= 1 end, a.pages
  from visits v
  cross join lateral (
    select count(*) events, extract(epoch from max(e.occurred_at) - min(e.occurred_at)) seconds,
      array_agg(public.insights_page(e.page_path)) filter (where e.event_name = 'page_view') pages
    from public.user_tracking_events e where e.session_id = v.id
      and e.occurred_at <= case when v.prior then v.prior_end else p_until end
  ) a;
$$;

create or replace function public.insights_metrics(
  visits bigint, visitors bigint, seconds numeric, bounces bigint, measured bigint, events numeric, signed_in bigint
) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'sessions', visits, 'visitors', visitors, 'duration', seconds,
    'bounce', 100.0 * bounces / nullif(measured, 0),
    'events', coalesce(events,0), 'signed_in', signed_in
  );
$$;

-- Keep the denominator and filter options independent of the top-ten limit.
create or replace function public.insights_rank(items text[], base bigint default null)
returns jsonb language sql immutable set search_path = '' as $$
  with counts as (
    select item as label, count(*) as n from unnest(items) item where item is not null group by item
  ), ranked as (
    select *, row_number() over (order by n desc, label) as pos from counts
  )
  select jsonb_build_object(
    'total', coalesce(base, sum(n), 0),
    'rows', coalesce(jsonb_agg(jsonb_build_object('label',label,'count',n) order by pos) filter (where pos <= 10), '[]')
  ) from ranked;
$$;

create or replace function public.admin_insights_traffic(
  p_days int, p_until timestamptz, p_tz text, p_source text default null,
  p_campaign text default null, p_medium text default null, p_since timestamptz default null
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.insights_require_admin();
  return (
    with v as materialized (select * from public.insights_visits(p_days,p_until,p_tz,p_source,p_campaign,p_medium,p_since)),
    metrics as (
      select period.prior, public.insights_metrics(count(v.visitor),count(distinct v.visitor),avg(seconds),
        count(*) filter(where bounced),count(bounced),sum(events),count(distinct visitor) filter(where signed_in)) as result
      from (values (true),(false)) period(prior) left join v using (prior) group by period.prior
    ), current_visits as (select * from v where not prior),
    choices as (
      select jsonb_build_object(
        'source', coalesce(array_agg(distinct landing_source),'{}'),
        'campaign', coalesce(array_agg(distinct coalesce(utm_campaign,'')),'{}'),
        'medium', coalesce(array_agg(distinct coalesce(utm_medium,'')),'{}')
      ) as result from public.user_tracking_sessions
      where started_at >= (((p_until at time zone p_tz)::date - p_days + 1)::timestamp at time zone p_tz)
        and started_at <= p_until
    )
    select jsonb_build_object(
      'current', (select result from metrics where not prior),
      'previous', (select result from metrics where prior),
      'options', (select result from choices),
      'source', public.insights_rank(array_agg(source),count(*)),
      'campaign', public.insights_rank(array_agg(campaign),count(*)),
      'medium', public.insights_rank(array_agg(medium),count(*)),
      'device', public.insights_rank(array_agg(device),count(*)),
      'language', public.insights_rank(array_agg(language),count(*)),
      'pages', public.insights_rank(array(select unnest(pages) from current_visits))
    ) from current_visits
  );
end;
$$;

create or replace function public.admin_insights_daily(
  p_days int, p_until timestamptz, p_tz text, p_source text default null,
  p_campaign text default null, p_medium text default null, p_since timestamptz default null
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.insights_require_admin();
  return (
    with v as materialized (select * from public.insights_visits(p_days,p_until,p_tz,p_source,p_campaign,p_medium,p_since)),
    daily as (
      select day_index, prior, public.insights_metrics(count(*), count(distinct visitor), avg(seconds),
        count(*) filter(where bounced), count(bounced), sum(events), count(distinct visitor) filter(where signed_in)) as result
      from v group by day_index,prior
    )
    select jsonb_build_object(
      'days', (select coalesce(jsonb_agg(to_jsonb(daily)), '[]') from daily),
      'country', public.insights_rank(array_agg(country),count(*)),
      'city', public.insights_rank(array_agg(city))
    ) from v where not prior
  );
end;
$$;

-- Use the latest identified session of the browser to resolve its earlier
-- anonymous visits, even when the visible event window predates sign-in.
create or replace function public.insights_identity(p_visitor text)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('user_id', p.id, 'full_name', p.full_name, 'avatar_url', p.avatar_url,
    'email', p.email, 'ignored', i.user_id is not null)
  from public.user_tracking_sessions s
  join public.profiles p on p.id = s.user_id
  left join public.user_tracking_ignored_users i on i.user_id = p.id
  where s.anonymous_id = p_visitor and s.user_id is not null
  order by s.started_at desc, s.id desc limit 1;
$$;

create or replace function public.admin_insights_visitors(
  p_live boolean default false, p_event text default null, p_page text default null
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_since timestamptz := now() - interval '24 hours';
begin
  perform public.insights_require_admin();
  return (
    with sessions as (
      select s.id, s.anonymous_id as visitor, s.started_at, s.landing_source, s.device_type, s.country,
        count(e.id) as events, coalesce(max(e.occurred_at),s.last_seen_at) as last_seen,
        (array_agg(e.event_name order by e.occurred_at desc,e.id desc))[1] as last_event,
        (array_agg(e.page_path order by e.occurred_at desc,e.id desc))[1] as last_page,
        bool_or(e.event_name = 'page_view' and public.insights_page(e.page_path) = p_page) as matches
      from public.user_tracking_sessions s left join public.user_tracking_events e on s.id = e.session_id
        and (not p_live or (e.occurred_at between v_since and now() and (p_event is null or e.event_name = p_event)))
      where not p_live or e.id is not null
      group by s.id
    ), grouped as (
      select visitor, count(*) as visits, sum(events) as events, max(last_seen) as last_seen,
        (array_agg(last_event order by last_seen desc,id desc))[1] as last_event,
        (array_agg(last_page order by last_seen desc,id desc))[1] as last_page,
        (array_agg(landing_source order by last_seen desc,id desc))[1] as source,
        (array_agg(device_type order by last_seen desc,id desc))[1] as device,
        (array_agg(country order by last_seen desc,id desc))[1] as country,
        array_agg(distinct landing_source) as sources, array_remove(array_agg(distinct device_type),null) as devices,
        array_remove(array_agg(distinct country),null) as countries,
        coalesce(jsonb_agg(jsonb_build_object('id',id,'at',started_at,'events',events) order by started_at,id)
          filter(where p_live or started_at >= now() - interval '30 days'),'[]') as strip
      from sessions group by visitor having p_page is null or bool_or(matches)
    )
    select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('profile',public.insights_identity(visitor))
      order by last_seen desc,visitor),'[]') from grouped g
  );
end;
$$;

-- One account may use several browsers, so this reads them together.
create or replace function public.admin_insights_visitor(
  p_visitors text[], p_live boolean default false, p_event text default null
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.insights_require_admin();
  return (
    with visits as (
      select s.id, s.started_at, coalesce(a.last_event,s.last_seen_at) as last_seen,
        s.landing_path,s.landing_referrer,s.landing_source as source,s.utm_source,s.utm_medium,s.utm_campaign,
        s.utm_content,s.utm_term,s.locale,s.device_type,s.country,s.city,s.network_org,s.browser,s.os,
        s.device_model,s.viewport,s.timezone,coalesce(a.events,'[]') as events
      from public.user_tracking_sessions s
      cross join lateral (
        select max(e.occurred_at) as last_event, jsonb_agg(jsonb_build_object(
          'id',e.id,'at',e.occurred_at,'event',e.event_name,'path',e.page_path,'target',e.target_key,
          'category',e.event_category,'flow',e.flow_name,'step',e.step_name,'properties',e.properties
        ) order by e.occurred_at, case e.event_name when 'session_started' then 0 when 'page_view' then 1 else 2 end, e.id) events
        from public.user_tracking_events e where e.session_id = s.id
          and (not p_live or (e.occurred_at between now() - interval '24 hours' and now()
            and (p_event is null or e.event_name = p_event)))
      ) a
      where s.anonymous_id = any(p_visitors) and (not p_live or a.events is not null)
    )
    select jsonb_build_object('visitor',p_visitors[1], 'profile',public.insights_identity(p_visitors[1]),
      'sessions',coalesce(jsonb_agg(to_jsonb(v) order by started_at desc,id desc),'[]'))
    from visits v
  );
end;
$$;

-- Both actions supply an explicit snapshot of the shown browser ids. There
-- is deliberately no wildcard or empty-list shortcut for deleting everything.
create or replace function public.admin_insights_delete(p_visitors text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sessions uuid[];
  v_sources int;
  v_result jsonb;
begin
  perform public.insights_require_admin();
  select array_agg(id) into v_sessions from public.user_tracking_sessions where anonymous_id = any(p_visitors);
  if v_sessions is null then raise exception 'NO_VISITORS_SELECTED'; end if;

  delete from public.user_attributions
  where anonymous_id = any(p_visitors) or (anonymous_id is null and session_id = any(v_sessions));
  get diagnostics v_sources = row_count;
  select jsonb_build_object('visitors', count(distinct anonymous_id), 'sessions', count(*),
    'sources',v_sources,'events',(select count(*) from public.user_tracking_events where session_id = any(v_sessions)),
    'revertible',false)
  into v_result from public.user_tracking_sessions where id = any(v_sessions);
  -- Events cascade with their sessions. Do not retain browser ids in the audit log.
  delete from public.user_tracking_sessions where id = any(v_sessions);
  insert into public.audit_logs(table_name, record_id, operation, new_data, user_id)
    values ('user_tracking_sessions',gen_random_uuid(),'BULK_DELETE',v_result,auth.uid());
  return v_result;
end;
$$;

create or replace function public.admin_get_tracking_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.insights_require_admin();
  return (
    with buckets as (
      select event_name, greatest(0,ceil(extract(epoch from now() - occurred_at) / 3600)::int - 1) as age,
        count(*) as n from public.user_tracking_events
      where occurred_at between now() - interval '48 hours' and now() group by 1,2
    ), names as (
      select event_name, sum(n) as count from buckets where age < 24 group by event_name
    ), hourly as (
      select now() - (h + 1) * interval '1 hour' as hour,
             coalesce(sum(n) filter(where age=h),0) as current,
             coalesce(sum(n) filter(where age=h+24),0) as previous
      from generate_series(0,23) h left join buckets on age=h or age=h+24 group by h
    )
    select jsonb_build_object('window_hours',24,'total_events',coalesce(sum(count),0),
      'distinct_events',count(*),'events',coalesce(jsonb_agg(to_jsonb(names) order by count desc,event_name),'[]'),
      'hourly',(select jsonb_agg(to_jsonb(hourly) order by hour) from hourly))
    from names
  );
end;
$$;
comment on function public.admin_get_tracking_health() is 'Admin-only, rolling 24 hours and corresponding prior hourly counts.';

create or replace function public.admin_insights_funnel(
  p_days int, p_until timestamptz, p_tz text, p_since timestamptz default null
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_steps text[] := array['session_started','page_view','auth_login_success','expense_create_success','debt_settle_success'];
  v_since timestamptz := greatest(p_since, ((p_until at time zone p_tz)::date - p_days + 1)::timestamp at time zone p_tz);
begin
  perform public.insights_require_admin();
  -- Earliest qualifying event per step, across visits. A client may batch
  -- session_started and page_view in the very same millisecond.
  -- Google sign-in and a remembered session send no login event, so a browser
  -- with a known account also counts as signed in. The app reports a settled
  -- debt as debt_paid_reported (payer) or settlement_completed (receiver).
  return (
    with recursive reached(visitor,step,at_time) as (
      select e.anonymous_id,1,min(e.occurred_at) from public.user_tracking_events e
      where e.event_name = v_steps[1] and e.occurred_at between v_since and p_until group by e.anonymous_id
      union all
      select r.visitor,r.step+1,e.occurred_at from reached r cross join lateral (
        select occurred_at from public.user_tracking_events
        where anonymous_id = r.visitor and (event_name = v_steps[r.step+1]
            or (r.step+1 = 3 and user_id is not null)
            or (r.step+1 = 5 and event_name in ('debt_paid_reported','settlement_completed')))
          and occurred_at between r.at_time and p_until
        order by occurred_at limit 1
      ) e where r.step < cardinality(v_steps)
    ), counts as (
      select n, v_steps[n] as name,count(visitor) as visitors from generate_subscripts(v_steps,1) n
      left join reached on step=n group by n
    )
    select jsonb_agg(to_jsonb(counts) order by n) from counts
  );
end;
$$;

create index if not exists idx_tracking_events_visitor_step
  on public.user_tracking_events (anonymous_id, event_name, occurred_at);

create or replace function public.admin_insights_retention(
  p_days int, p_until timestamptz, p_tz text, p_since timestamptz default null
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_end date := (p_until at time zone p_tz)::date;
  v_since timestamptz := greatest(p_since, (v_end - p_days + 1)::timestamp at time zone p_tz);
begin
  perform public.insights_require_admin();
  return (
    with first_visits as (
      select anonymous_id, date_trunc('week',min(started_at) at time zone p_tz)::date as cohort
      from public.user_tracking_sessions where started_at <= p_until
      group by anonymous_id having min(started_at) >= v_since
    ), active as (
      select f.cohort, ((s.started_at at time zone p_tz)::date - f.cohort) / 7 as week,
        count(distinct s.anonymous_id) as visitors
      from first_visits f join public.user_tracking_sessions s using(anonymous_id)
      where s.started_at between v_since and p_until group by 1,2
    ), cohorts as (
      select c.cohort, c.cohort + 14 <= v_end as mature,
        array_agg(coalesce(a.visitors,0) order by n) as weeks
      from (select distinct cohort from first_visits) c
      cross join lateral generate_series(0,(v_end - c.cohort) / 7) n
      left join active a on a.cohort=c.cohort and a.week=n group by c.cohort
    )
    select coalesce(jsonb_agg(to_jsonb(cohorts) order by cohort),'[]') from cohorts
  );
end;
$$;

revoke all on function public.insights_require_admin() from public, anon, authenticated, service_role;
revoke all on function public.insights_page(text) from public, anon, authenticated, service_role;
revoke all on function public.insights_visits(int,timestamptz,text,text,text,text,timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.insights_metrics(bigint,bigint,numeric,bigint,bigint,numeric,bigint) from public, anon, authenticated, service_role;
revoke all on function public.insights_rank(text[],bigint) from public, anon, authenticated, service_role;
revoke all on function public.admin_insights_traffic(int,timestamptz,text,text,text,text,timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.admin_insights_traffic(int,timestamptz,text,text,text,text,timestamptz) to authenticated;
revoke all on function public.admin_insights_daily(int,timestamptz,text,text,text,text,timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.admin_insights_daily(int,timestamptz,text,text,text,text,timestamptz) to authenticated;
revoke all on function public.insights_identity(text) from public, anon, authenticated, service_role;
revoke all on function public.admin_insights_visitors(boolean,text,text) from public, anon, authenticated, service_role;
grant execute on function public.admin_insights_visitors(boolean,text,text) to authenticated;
revoke all on function public.admin_insights_visitor(text[],boolean,text) from public, anon, authenticated, service_role;
grant execute on function public.admin_insights_visitor(text[],boolean,text) to authenticated;
revoke all on function public.admin_insights_delete(text[]) from public, anon, authenticated, service_role;
grant execute on function public.admin_insights_delete(text[]) to authenticated;
revoke all on function public.admin_get_tracking_health() from public, anon, authenticated, service_role;
grant execute on function public.admin_get_tracking_health() to authenticated;
revoke all on function public.admin_insights_funnel(int,timestamptz,text,timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.admin_insights_funnel(int,timestamptz,text,timestamptz) to authenticated;
revoke all on function public.admin_insights_retention(int,timestamptz,text,timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.admin_insights_retention(int,timestamptz,text,timestamptz) to authenticated;

notify pgrst, 'reload schema';
