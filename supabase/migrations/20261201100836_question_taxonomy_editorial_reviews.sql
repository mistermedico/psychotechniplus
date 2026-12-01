-- Semantic classification is additive; legacy render types and eligibility stay intact.
alter table public.questions
  add column if not exists taxonomy jsonb,
  add column if not exists content_revision integer not null default 1,
  add column if not exists row_revision bigint not null default 1;

alter table public.questions add constraint questions_content_revision_positive check (content_revision > 0);
alter table public.questions add constraint questions_row_revision_positive check (row_revision > 0);
alter table public.questions add constraint questions_taxonomy_shape check (
  taxonomy is null or coalesce((
    jsonb_typeof(taxonomy) = 'object'
    and taxonomy ?& array['version','domainId','skillId','subskillId','responseFormat','familyId','editorialDifficulty','classificationStatus','confidence']
    and taxonomy->>'version' = '1'
    and taxonomy->>'domainId' = topic_id
    and length(taxonomy->>'skillId') > 0
    and length(taxonomy->>'subskillId') > 0
    and length(taxonomy->>'familyId') > 0
    and taxonomy->>'responseFormat' in ('single_choice','true_false')
    and taxonomy->>'classificationStatus' in ('reviewed','rule_based','needs_review')
    and (taxonomy->>'confidence')::numeric between 0 and 1
    and (taxonomy->>'editorialDifficulty')::integer between 1 and 10
  ), false)
);

comment on column public.questions.taxonomy is 'Versioned semantic domain/skill/subskill/family, distinct from legacy response rendering type. Classification is not content approval.';
comment on column public.questions.content_revision is 'Monotonic version of substantive question content. Taxonomy/visibility edits alone do not attest a new content review.';

create function public.track_question_content_revision()
returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
declare content_changed boolean;
begin
  if tg_op = 'INSERT' then
    new.content_revision := 1;
    new.row_revision := 1;
    if new.taxonomy is not null then
      new.taxonomy := new.taxonomy || jsonb_build_object('contentRevision',1,'editorialDifficulty',new.difficulty);
    end if;
    return new;
  end if;
  content_changed := row(new.target_ids,new.topic_id,new.question_type,new.question_text,new.reading_passage,
    new.media_url,new.media_type,new.options,new.correct_answer,new.explanation,new.difficulty,new.explanation_image_url)
    is distinct from row(old.target_ids,old.topic_id,old.question_type,old.question_text,old.reading_passage,
    old.media_url,old.media_type,old.options,old.correct_answer,old.explanation,old.difficulty,old.explanation_image_url);
  new.content_revision := old.content_revision + case when content_changed then 1 else 0 end;
  new.row_revision := old.row_revision + 1;
  if new.taxonomy is not null then
    if content_changed and new.taxonomy is not distinct from old.taxonomy then
      -- Keep the historical binding; changed content requires classification review.
      new.taxonomy := new.taxonomy || jsonb_build_object('classificationStatus','needs_review',
        'domainId',new.topic_id,'editorialDifficulty',new.difficulty);
    else
      new.taxonomy := new.taxonomy || jsonb_build_object('contentRevision',new.content_revision,
        'editorialDifficulty',new.difficulty);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.track_question_content_revision() from public;
create trigger questions_content_revision before insert or update on public.questions
for each row execute function public.track_question_content_revision();

create table public.question_editorial_reviews (
  question_id text primary key references public.questions(id) on delete cascade,
  content_revision integer not null check (content_revision > 0),
  revision integer not null default 1 check (revision > 0),
  workflow_state text not null check (workflow_state in ('needs_work','ready_for_review','on_hold','reviewed')),
  reason_codes text[] not null default '{}',
  priority text not null check (priority in ('P0','P1','P2','P3')),
  next_action text not null default '',
  note text not null default '',
  reviewed_at timestamptz,
  reviewed_by uuid,
  reviewer_label text,
  review_method text not null check (review_method in ('automated_triage','editorial_review')),
  updated_at timestamptz not null default now(),
  check (reason_codes <@ array['answer_key','duplicate_options','wording','explanation','difficulty','missing_visual',
    'visual_review','classification','editorial_hold','content_review','target_assignment','practice_assignment',
    'access_policy','source_review','technical_format','possible_duplicate','other']::text[]),
  check (workflow_state not in ('needs_work','on_hold') or (cardinality(reason_codes)>0 and length(btrim(next_action))>0)),
  check (not ('other'=any(reason_codes)) or length(btrim(note))>0),
  check (review_method <> 'automated_triage' or (reviewed_at is null and reviewed_by is null and workflow_state <> 'reviewed'))
);
alter table public.question_editorial_reviews enable row level security;
revoke all on public.question_editorial_reviews from anon, authenticated;
grant select, insert, update on public.question_editorial_reviews to authenticated;
grant all on public.question_editorial_reviews to service_role;
create policy admin_read_question_editorial_reviews on public.question_editorial_reviews for select to authenticated using ((select public.is_app_admin()));
create policy admin_insert_question_editorial_reviews on public.question_editorial_reviews for insert to authenticated with check ((select public.is_app_admin()));
create policy admin_update_question_editorial_reviews on public.question_editorial_reviews for update to authenticated using ((select public.is_app_admin())) with check ((select public.is_app_admin()));
create index question_editorial_reviews_queue_idx on public.question_editorial_reviews(priority,workflow_state,question_id);

create table public.question_editorial_review_history (
  id bigint generated always as identity primary key,
  question_id text not null,
  review_revision integer not null,
  content_revision integer not null,
  record jsonb not null,
  recorded_at timestamptz not null default now(),
  unique(question_id,review_revision)
);
alter table public.question_editorial_review_history enable row level security;
revoke all on public.question_editorial_review_history from anon, authenticated;
grant select, insert on public.question_editorial_review_history to authenticated;
grant usage on sequence public.question_editorial_review_history_id_seq to authenticated;
grant all on public.question_editorial_review_history to service_role;
grant usage,select on sequence public.question_editorial_review_history_id_seq to service_role;
create policy admin_read_question_editorial_history on public.question_editorial_review_history for select to authenticated using ((select public.is_app_admin()));
create policy admin_append_question_editorial_history on public.question_editorial_review_history for insert to authenticated with check ((select public.is_app_admin()));

create function public.record_question_editorial_history()
returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  insert into public.question_editorial_review_history(question_id,review_revision,content_revision,record)
  values(new.question_id,new.revision,new.content_revision,to_jsonb(new));
  return new;
end;
$$;
revoke all on function public.record_question_editorial_history() from public;
create trigger question_editorial_history after insert or update on public.question_editorial_reviews
for each row execute function public.record_question_editorial_history();

-- Atomic compare-and-save. It changes editorial metadata only, never publication flags.
create function public.admin_save_question_editorial_review(
  p_question_id text, p_expected_content_revision integer, p_expected_review_revision integer, p_review jsonb
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare q public.questions%rowtype; prior public.question_editorial_reviews%rowtype;
  saved public.question_editorial_reviews%rowtype; reasons text[];
begin
  if auth.uid() is null or not coalesce(public.is_app_admin(),false) then
    raise exception 'נדרשת הרשאת מנהל.' using errcode='42501';
  end if;
  select * into q from public.questions where id=p_question_id for update;
  if not found then raise exception 'השאלה לא נמצאה.' using errcode='P0002'; end if;
  if p_expected_content_revision is null or q.content_revision<>p_expected_content_revision then
    raise exception 'תוכן השאלה השתנה. רענן ובדוק את הגרסה הנוכחית.' using errcode='40001';
  end if;
  select * into prior from public.question_editorial_reviews where question_id=p_question_id for update;
  if p_expected_review_revision is null or coalesce(prior.revision,0)<>p_expected_review_revision then
    raise exception 'תיעוד הבקרה עודכן במקביל. רענן לפני שמירה.' using errcode='40001';
  end if;
  if jsonb_typeof(p_review)<>'object' or jsonb_typeof(p_review->'reasonCodes')<>'array' then
    raise exception 'מבנה תיעוד הבקרה אינו תקין.' using errcode='22023';
  end if;
  select coalesce(array_agg(distinct code),'{}') into reasons from jsonb_array_elements_text(p_review->'reasonCodes') code;
  insert into public.question_editorial_reviews(question_id,content_revision,revision,workflow_state,reason_codes,priority,
    next_action,note,reviewed_at,reviewed_by,reviewer_label,review_method,updated_at)
  values(p_question_id,q.content_revision,coalesce(prior.revision,0)+1,p_review->>'workflowState',reasons,p_review->>'priority',
    coalesce(p_review->>'nextAction',''),coalesce(p_review->>'note',''),now(),auth.uid(),
    coalesce(nullif(auth.jwt()->>'email',''),'מנהל מחובר'),'editorial_review',now())
  on conflict(question_id) do update set content_revision=excluded.content_revision,revision=excluded.revision,
    workflow_state=excluded.workflow_state,reason_codes=excluded.reason_codes,priority=excluded.priority,
    next_action=excluded.next_action,note=excluded.note,reviewed_at=excluded.reviewed_at,reviewed_by=excluded.reviewed_by,
    reviewer_label=excluded.reviewer_label,review_method=excluded.review_method,updated_at=excluded.updated_at
  returning * into saved;
  return to_jsonb(saved);
end;
$$;
revoke all on function public.admin_save_question_editorial_review(text,integer,integer,jsonb) from public,anon;
grant execute on function public.admin_save_question_editorial_review(text,integer,integer,jsonb) to authenticated;

-- A batch is one transaction: one stale question rejects the complete save.
create function public.admin_save_question_batch(p_entries jsonb)
returns table(id text,content_revision integer,row_revision bigint,taxonomy jsonb,subtopic_id text)
language plpgsql security invoker set search_path = public, pg_temp as $$
declare entry jsonb; payload jsonb; prior public.questions%rowtype; proposed public.questions%rowtype;
  saved public.questions%rowtype; exists_already boolean; expected bigint;
begin
  if auth.uid() is null or not coalesce(public.is_app_admin(),false) then
    raise exception 'נדרשת הרשאת מנהל.' using errcode='42501';
  end if;
  if jsonb_typeof(p_entries)<>'array' or jsonb_array_length(p_entries)>5000 then
    raise exception 'בקשת השמירה אינה תקינה.' using errcode='22023';
  end if;
  if (select count(*)<>count(distinct value->'question'->>'id') from jsonb_array_elements(p_entries)) then
    raise exception 'בקשת השמירה כוללת מזהים חסרים או כפולים.' using errcode='22023';
  end if;
  -- Stable lock ordering prevents two bulk editors from deadlocking.
  for entry in select value from jsonb_array_elements(p_entries) order by value->'question'->>'id' loop
    payload := entry->'question'; expected := (entry->>'expectedRowRevision')::bigint;
    if jsonb_typeof(payload)<>'object' or nullif(payload->>'id','') is null or expected is null then
      raise exception 'שאלה חסרה או גרסה חסרה בבקשת השמירה.' using errcode='22023';
    end if;
    select q.* into prior from public.questions q where q.id=payload->>'id' for update;
    exists_already := found;
    if exists_already and prior.row_revision<>expected or not exists_already and expected<>0 then
      raise exception 'השאלה % השתנתה במקביל. רענן לפני שמירה.',payload->>'id' using errcode='40001';
    end if;
    proposed := jsonb_populate_record(prior,payload);
    if exists_already then
      update public.questions q set target_ids=proposed.target_ids,topic_id=proposed.topic_id,subtopic_id=proposed.subtopic_id,
        question_type=proposed.question_type,question_text=proposed.question_text,reading_passage=proposed.reading_passage,
        media_url=proposed.media_url,media_type=proposed.media_type,options=proposed.options,correct_answer=proposed.correct_answer,
        explanation=proposed.explanation,difficulty=proposed.difficulty,psychometric_stats=proposed.psychometric_stats,
        access_level=proposed.access_level,validation_status=proposed.validation_status,smart_practice_eligible=proposed.smart_practice_eligible,
        general_practice_eligible=proposed.general_practice_eligible,explanation_image_url=proposed.explanation_image_url,taxonomy=proposed.taxonomy
        where q.id=proposed.id returning q.* into saved;
    else
      insert into public.questions(id,target_ids,topic_id,subtopic_id,question_type,question_text,reading_passage,media_url,media_type,
        options,correct_answer,explanation,difficulty,psychometric_stats,access_level,validation_status,smart_practice_eligible,
        general_practice_eligible,explanation_image_url,taxonomy)
      values(proposed.id,proposed.target_ids,proposed.topic_id,proposed.subtopic_id,proposed.question_type,proposed.question_text,
        proposed.reading_passage,proposed.media_url,proposed.media_type,proposed.options,proposed.correct_answer,proposed.explanation,
        proposed.difficulty,proposed.psychometric_stats,proposed.access_level,proposed.validation_status,proposed.smart_practice_eligible,
        proposed.general_practice_eligible,proposed.explanation_image_url,proposed.taxonomy) returning * into saved;
    end if;
    return query select saved.id,saved.content_revision,saved.row_revision,saved.taxonomy,saved.subtopic_id;
  end loop;
end;
$$;
revoke all on function public.admin_save_question_batch(jsonb) from public,anon;
grant execute on function public.admin_save_question_batch(jsonb) to authenticated;

notify pgrst, 'reload schema';
