begin;

create table public.facilitator_training_progress (
  facilitator_id uuid primary key references public.facilitator_profiles(user_id) on delete restrict,
  course_state jsonb not null default '{}'::jsonb check(jsonb_typeof(course_state)='object'),
  revision integer not null default 0 check(revision>=0),
  last_command uuid,
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);
create table public.facilitator_training_reviews (
  facilitator_id uuid primary key references public.facilitator_profiles(user_id) on delete restrict,
  video_path text not null unique,
  submitted_at timestamptz not null default now(),
  status text not null default 'awaiting_review' check(status in ('awaiting_review','rerecord','approved')),
  feedback text not null default '' check(length(feedback)<=4000),
  reviewer_id uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz
);
alter table public.facilitator_training_progress enable row level security;
alter table public.facilitator_training_reviews enable row level security;
revoke all on public.facilitator_training_progress,public.facilitator_training_reviews from public,anon,authenticated;
grant select,insert,update on public.facilitator_training_progress to service_role;
grant select on public.facilitator_training_reviews to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('facilitator-practice','facilitator-practice',false,52428800,array['video/mp4','video/quicktime','video/webm']);

-- Even an unrelated permissive storage policy cannot expose this bucket.
create policy facilitator_practice_server_only on storage.objects as restrictive
for all to anon, authenticated
using (bucket_id <> 'facilitator-practice')
with check (bucket_id <> 'facilitator-practice');

create function public.submit_facilitator_video(p_user uuid,p_path text)
returns void language plpgsql security definer set search_path='' as $$
declare existing public.facilitator_training_reviews%rowtype;
begin
  perform 1 from public.facilitator_profiles where user_id=p_user and active for update;
  if not found then raise exception 'Facilitator access required'; end if;
  if p_path is null or p_path !~ ('^'||p_user::text||'/[0-9a-f-]{36}[.](mp4|mov|webm)$') then
    raise exception 'Invalid video path';
  end if;
  if not exists(select 1 from public.facilitator_training_progress where facilitator_id=p_user and completed_at is not null)
    then raise exception 'Finish training first'; end if;
  if not exists (select 1 from storage.objects where bucket_id='facilitator-practice' and name=p_path)
    then raise exception 'Recording upload is missing'; end if;
  select * into existing from public.facilitator_training_reviews where facilitator_id=p_user for update;
  if found then
    if existing.video_path=p_path and existing.status='awaiting_review' then return; end if;
    if existing.status<>'rerecord' or existing.video_path=p_path then raise exception 'A new submission is not available'; end if;
  end if;
  insert into public.facilitator_training_reviews(facilitator_id,video_path)
  values(p_user,p_path)
  on conflict(facilitator_id) do update set video_path=excluded.video_path,submitted_at=now(),
    status='awaiting_review',feedback='',reviewer_id=null,reviewed_at=null;
end;
$$;

create function public.review_facilitator_training(
  p_reviewer uuid,p_user uuid,p_path text,p_action text,p_feedback text,p_signoff boolean
) returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.admin_users where user_id=p_reviewer) then raise exception 'Admin required'; end if;
  perform 1 from public.facilitator_profiles where user_id=p_user and active for update;
  if not found then raise exception 'Active facilitator required'; end if;
  if p_feedback is null or length(p_feedback)>4000 or p_action not in ('feedback','rerecord','approved')
    or (p_action in ('feedback','rerecord') and length(trim(p_feedback))=0)
    or (p_action='approved' and p_signoff is distinct from true) then raise exception 'Review is incomplete'; end if;
  update public.facilitator_training_reviews set
    status=case when p_action='feedback' then 'awaiting_review' else p_action end,
    feedback=p_feedback, reviewer_id=p_reviewer, reviewed_at=now()
  where facilitator_id=p_user and video_path=p_path and status='awaiting_review';
  if not found then raise exception 'Submission has changed'; end if;
  if p_action='approved' then
    update public.facilitator_profiles set cleared_to_deliver=true where user_id=p_user;
  end if;
end;
$$;
revoke all on function public.submit_facilitator_video(uuid,text),
  public.review_facilitator_training(uuid,uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.submit_facilitator_video(uuid,text),
  public.review_facilitator_training(uuid,uuid,text,text,text,boolean) to service_role;

-- Upload and playback use short-lived storage grants issued by authenticated server routes.
commit;
