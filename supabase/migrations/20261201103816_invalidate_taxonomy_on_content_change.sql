-- A substantive content edit always requires a fresh classification decision.
-- In particular, an editor updating editorialDifficulty alongside difficulty
-- must not carry a prior classification attestation onto the new revision.
create or replace function public.track_question_content_revision()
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
    if content_changed then
      new.taxonomy := new.taxonomy || jsonb_build_object('classificationStatus','needs_review',
        'domainId',new.topic_id,'editorialDifficulty',new.difficulty,'contentRevision',old.content_revision);
    else
      new.taxonomy := new.taxonomy || jsonb_build_object('contentRevision',new.content_revision,
        'editorialDifficulty',new.difficulty);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.track_question_content_revision() from public;
notify pgrst, 'reload schema';
