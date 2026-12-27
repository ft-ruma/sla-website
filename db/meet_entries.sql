-- Meet entries: athletes and their coaches enter a competition online.
--
-- Apply after member_dashboard.sql and cms.sql, as the database owner:
--   psql "$DATABASE_URL_UNPOOLED" -v ON_ERROR_STOP=1 -f website/db/meet_entries.sql
--
-- Website editors set up entries for a competition in /admin: which age
-- groups and events it offers for men and women, how many events an athlete
-- may enter, and a few extra questions. Entries close at the end of the
-- competition's entry deadline (Sri Lanka time), which is the competition's
-- own field, so there is one closing date.
--
-- Members enter from their account: an athlete for themselves, a coach for
-- their current athletes (an accepted link). Both records must be verified.
-- The database works out each athlete's age group (age on 31 December of
-- the meet's year) and gender, and refuses an event they cannot enter.
--
-- Editors see what an entry needs and nothing more: the athlete's name, SLA
-- ID, gender, club and district, their events and marks and their answers.
-- Never the date of birth, NIC, phone, email or address.
--
-- Same rules as the other website files: web_reader can only call the
-- functions in schema "web", which check the session themselves. Safe to
-- run again.

CREATE SCHEMA IF NOT EXISTS web_entry;
REVOKE ALL ON SCHEMA web_entry FROM PUBLIC;

-- One row per competition that takes entries (web_cms.item kind 'competition').
-- offers: event codes per gender and age group, as "100m-M-U18".
-- questions: [{id, label, kind: text | yesno | choice, options: [..], required}]
CREATE TABLE IF NOT EXISTS web_entry.meet (
  competition_key text PRIMARY KEY CHECK (competition_key ~ '^[a-z0-9][a-z0-9_-]{0,119}$'),
  open        boolean NOT NULL DEFAULT false,
  max_events  int NOT NULL DEFAULT 3 CHECK (max_events BETWEEN 1 AND 10),
  offers      text[] NOT NULL DEFAULT '{}',
  questions   jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(questions) = 'array'),
  note        text CHECK (length(note) <= 2000),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text NOT NULL
);

-- One entry per athlete per meet. events: [{offer, mark}], mark '' when none.
-- answers: {question id: text}. A withdrawn entry stays, and entering again
-- reuses it.
CREATE TABLE IF NOT EXISTS web_entry.entry (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  competition_key text NOT NULL REFERENCES web_entry.meet ON DELETE CASCADE,
  athlete_id      text NOT NULL REFERENCES slaa.member (slaa_id),
  events          jsonb NOT NULL CHECK (jsonb_typeof(events) = 'array'),
  answers         jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(answers) = 'object'),
  status          text NOT NULL DEFAULT 'entered' CHECK (status IN ('entered', 'accepted', 'rejected', 'withdrawn')),
  -- the organisers' reason, shown to the athlete and coach
  note            text CHECK (length(note) <= 500),
  -- SLA ID of whoever last entered or changed it: the athlete or a coach
  entered_by      text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  decided_at      timestamptz,
  decided_by      text,
  UNIQUE (competition_key, athlete_id)
);
CREATE INDEX IF NOT EXISTS entry_athlete_idx ON web_entry.entry (athlete_id);

-- A PDF the organisers want entrants to print (an entry form, an
-- undertaking...), uploaded in /admin like a circular. Athletes and coaches
-- download it from the entry form and their entries.
ALTER TABLE web_entry.meet ADD COLUMN IF NOT EXISTS form_file uuid REFERENCES web_cms.file (id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------
-- Helpers (not callable by web_reader)
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION web_entry.today()
RETURNS date LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'Asia/Colombo')::date $$;

-- The published competition behind a meet.
CREATE OR REPLACE FUNCTION web_entry.competition(p_key text)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT doc FROM web_cms.item WHERE kind = 'competition' AND key = p_key AND published;
$$;

-- Last day of entries: the competition's entry deadline.
CREATE OR REPLACE FUNCTION web_entry.closes_on(p_key text)
RETURNS date LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN (web_entry.competition(p_key) ->> 'entryDeadline') ~ '^\d{4}-\d{2}-\d{2}$'
              THEN (web_entry.competition(p_key) ->> 'entryDeadline')::date END;
$$;

-- Entries are taken: switched on, published, and the deadline not passed.
CREATE OR REPLACE FUNCTION web_entry.is_open(p_key text)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT m.open FROM web_entry.meet m WHERE m.competition_key = p_key), false)
     AND coalesce(web_entry.today() <= web_entry.closes_on(p_key), false);
$$;

-- Does an athlete of this gender and date of birth fit an offer such as
-- "100m-M-U18"? Age is counted on 31 December of the meet's year, as in
-- World Athletics age groups: U18 means 17 or younger on that day.
CREATE OR REPLACE FUNCTION web_entry.fits(p_offer text, p_gender text, p_dob date, p_year int)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT split_part(p_offer, '-', 2) = p_gender AND (
    split_part(p_offer, '-', 3) = 'open'
    OR extract(year FROM age(make_date(p_year, 12, 31), p_dob))::int
       < substr(split_part(p_offer, '-', 3), 2)::int);
$$;

-- The offers this athlete may enter, in the meet's order.
CREATE OR REPLACE FUNCTION web_entry.offers_for(p_key text, p_athlete text)
RETURNS text[] LANGUAGE sql STABLE AS $$
  SELECT coalesce(array_agg(o ORDER BY n), '{}')
  FROM web_entry.meet mt, unnest(mt.offers) WITH ORDINALITY AS u(o, n), slaa.member m
  WHERE mt.competition_key = p_key AND m.slaa_id = p_athlete
    AND web_entry.fits(o, m.gender, m.date_of_birth,
                       extract(year FROM (web_entry.competition(p_key) ->> 'start')::date)::int);
$$;

-- The club an athlete represents, as the public pages name it.
CREATE OR REPLACE FUNCTION web_entry.club_of(p_athlete text)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE a.club_category
           WHEN 'ARMY' THEN 'Sri Lanka Army Sports Club'
           WHEN 'NAVY' THEN 'Sri Lanka Navy Sports Club'
           WHEN 'AIR_FORCE' THEN 'Sri Lanka Air Force Sports Club'
           WHEN 'POLICE' THEN 'Sri Lanka Police Sports Club'
           WHEN 'CIVIL_CLUB' THEN cl.name
           WHEN 'OTHER' THEN a.unlisted_club_name
         END
  FROM slaa.athlete a LEFT JOIN slaa.club cl ON cl.club_id = a.club_id
  WHERE a.slaa_id = p_athlete;
$$;

-- Athletes this member record may enter: itself, if it is a verified
-- athlete, and the verified athletes it coaches now, if it is a verified
-- coach. Only for the signed-in member's own record.
CREATE OR REPLACE FUNCTION web_entry.enterable(p_token_hash text, p_actor text)
RETURNS TABLE (athlete_id text) LANGUAGE sql STABLE AS $$
  SELECT a.slaa_id FROM slaa.athlete a JOIN slaa.member m USING (slaa_id)
  WHERE a.slaa_id = p_actor AND m.status = 'verified' AND web_auth.owns(p_token_hash, p_actor)
  UNION
  SELECT ac.athlete_id FROM slaa.athlete_coach ac
  JOIN slaa.member am ON am.slaa_id = ac.athlete_id
  JOIN slaa.member cm ON cm.slaa_id = ac.coach_id
  JOIN slaa.coach c ON c.slaa_id = ac.coach_id
  WHERE ac.coach_id = p_actor AND ac.relationship_type = 'CURRENT' AND ac.is_approved_by_coach
    AND ac.review_status <> 'rejected' AND am.status = 'verified' AND cm.status = 'verified'
    AND web_auth.owns(p_token_hash, p_actor);
$$;

-- The meet's printable PDF as {id, name}, or null.
CREATE OR REPLACE FUNCTION web_entry.form_file(p_key text)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('id', f.id, 'name', f.name)
  FROM web_entry.meet m JOIN web_cms.file f ON f.id = m.form_file
  WHERE m.competition_key = p_key;
$$;

CREATE OR REPLACE FUNCTION web_entry.entry_json(e web_entry.entry)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'id', e.id, 'events', e.events, 'answers', e.answers, 'status', e.status, 'note', e.note,
    'entered_by', e.entered_by, 'entered_by_name', web_auth.display_name(e.entered_by),
    'by_coach', e.entered_by <> e.athlete_id, 'updated_at', e.updated_at);
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA web_entry FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 1. Public: which competitions take entries now (for "Enter now").
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION web.entry_open_meets()
RETURNS TABLE (competition_key text, closes_on date) LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = web_entry, pg_temp AS $$
  SELECT m.competition_key, closes_on(m.competition_key) FROM meet m WHERE is_open(m.competition_key);
$$;

-- ---------------------------------------------------------------------
-- 2. Members
-- ---------------------------------------------------------------------

-- Open meets and the entries of every athlete this record may enter, for the
-- account's "Meet entries" page. NULL when the record is not the member's.
CREATE OR REPLACE FUNCTION web.entry_overview(p_token_hash text, p_actor text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = web_entry, slaa, pg_temp AS $$
BEGIN
  IF NOT web_auth.owns(p_token_hash, p_actor) THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    -- false: the record is pending, or a coach with no current athletes
    'can_enter', EXISTS (SELECT 1 FROM enterable(p_token_hash, p_actor)),
    'open', coalesce((
      SELECT jsonb_agg(jsonb_build_object('key', m.competition_key, 'closes_on', closes_on(m.competition_key),
               'name', competition(m.competition_key) -> 'name', 'start', competition(m.competition_key) ->> 'start',
               'end', competition(m.competition_key) ->> 'end', 'venue', competition(m.competition_key) ->> 'venue',
               'form_file', form_file(m.competition_key))
             ORDER BY competition(m.competition_key) ->> 'start')
      FROM meet m WHERE is_open(m.competition_key)), '[]'::jsonb),
    'entries', coalesce((
      SELECT jsonb_agg(entry_json(e) || jsonb_build_object(
               'key', e.competition_key, 'athlete_id', e.athlete_id, 'athlete_name', web_auth.display_name(e.athlete_id),
               'name', competition(e.competition_key) -> 'name', 'start', competition(e.competition_key) ->> 'start',
               'open', is_open(e.competition_key), 'form_file', form_file(e.competition_key))
             ORDER BY competition(e.competition_key) ->> 'start' DESC, web_auth.display_name(e.athlete_id))
      FROM entry e
      WHERE e.athlete_id IN (SELECT athlete_id FROM enterable(p_token_hash, p_actor))
        AND competition(e.competition_key) IS NOT NULL), '[]'::jsonb));
END $$;

-- One meet's entry form for this record: the meet, and for each athlete it
-- may enter, the events they fit, their personal bests and their entry.
CREATE OR REPLACE FUNCTION web.entry_form(p_token_hash text, p_actor text, p_key text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = web_entry, slaa, pg_temp AS $$
DECLARE
  mt meet;
BEGIN
  IF NOT web_auth.owns(p_token_hash, p_actor) THEN
    RETURN NULL;
  END IF;
  SELECT * INTO mt FROM meet WHERE competition_key = p_key AND competition(p_key) IS NOT NULL;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'key', p_key, 'open', is_open(p_key), 'closes_on', closes_on(p_key),
    'name', competition(p_key) -> 'name', 'start', competition(p_key) ->> 'start',
    'end', competition(p_key) ->> 'end', 'venue', competition(p_key) ->> 'venue',
    'max_events', mt.max_events, 'questions', mt.questions, 'note', mt.note, 'form_file', form_file(p_key),
    'athletes', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
          'athlete_id', m.slaa_id, 'name', web_auth.display_name(m.slaa_id), 'gender', m.gender,
          'self', m.slaa_id = p_actor,
          'offers', to_jsonb(offers_for(p_key, m.slaa_id)),
          'pbs', coalesce((SELECT jsonb_object_agg(ae.event_code, ae.personal_best) FROM athlete_event ae
                           WHERE ae.athlete_id = m.slaa_id AND ae.personal_best IS NOT NULL), '{}'::jsonb),
          'entry', (SELECT entry_json(e) FROM entry e WHERE e.competition_key = p_key AND e.athlete_id = m.slaa_id))
        ORDER BY m.slaa_id <> p_actor, web_auth.display_name(m.slaa_id))
      FROM member m WHERE m.slaa_id IN (SELECT athlete_id FROM enterable(p_token_hash, p_actor))), '[]'::jsonb));
END $$;

-- Enter an athlete, or change their entry, until the deadline.
-- p_events: [{offer, mark}]. p_answers: {question id: text}.
-- Returns ok | closed | not_allowed | invalid | too_many | answers.
CREATE OR REPLACE FUNCTION web.entry_save(p_token_hash text, p_actor text, p_key text, p_athlete text,
                                          p_events jsonb, p_answers jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = web_entry, slaa, pg_temp AS $$
DECLARE
  mt meet;
  allowed text[];
  ev jsonb;
  q jsonb;
  answer text;
  clean_events jsonb := '[]'::jsonb;
  clean_answers jsonb := '{}'::jsonb;
  codes text[] := '{}';
  v_id bigint;
BEGIN
  IF p_athlete IS NULL OR p_athlete NOT IN (SELECT athlete_id FROM enterable(p_token_hash, p_actor)) THEN
    RETURN 'not_allowed';
  END IF;
  SELECT * INTO mt FROM meet WHERE competition_key = p_key;
  IF NOT FOUND OR NOT is_open(p_key) THEN
    RETURN 'closed';
  END IF;
  IF jsonb_typeof(p_events) IS DISTINCT FROM 'array' OR jsonb_typeof(coalesce(p_answers, '{}')) <> 'object' THEN
    RETURN 'invalid';
  END IF;
  IF jsonb_array_length(p_events) = 0 THEN
    RETURN 'invalid';
  END IF;
  IF jsonb_array_length(p_events) > mt.max_events THEN
    RETURN 'too_many';
  END IF;
  allowed := offers_for(p_key, p_athlete);
  FOR ev IN SELECT * FROM jsonb_array_elements(p_events) LOOP
    -- one offer per event: not both U20 and open 100m
    IF jsonb_typeof(ev) <> 'object' OR NOT coalesce((ev ->> 'offer') = ANY (allowed), false)
       OR coalesce(split_part(ev ->> 'offer', '-', 1) = ANY (codes), true)
       OR coalesce(ev ->> 'mark', '') !~ '^[0-9:.]{0,12}$' THEN
      RETURN 'invalid';
    END IF;
    codes := codes || split_part(ev ->> 'offer', '-', 1);
    clean_events := clean_events || jsonb_build_object('offer', ev ->> 'offer', 'mark', coalesce(ev ->> 'mark', ''));
  END LOOP;
  FOR q IN SELECT * FROM jsonb_array_elements(mt.questions) LOOP
    answer := left(trim(coalesce(p_answers ->> (q ->> 'id'), '')), 500);
    IF answer = '' THEN
      IF (q ->> 'required')::boolean THEN RETURN 'answers'; END IF;
      CONTINUE;
    END IF;
    IF (q ->> 'kind') = 'yesno' AND answer NOT IN ('yes', 'no') THEN RETURN 'answers'; END IF;
    IF (q ->> 'kind') = 'choice' AND NOT (q -> 'options') ? answer THEN RETURN 'answers'; END IF;
    clean_answers := clean_answers || jsonb_build_object(q ->> 'id', answer);
  END LOOP;

  -- a change goes back to the organisers to look at again
  INSERT INTO entry AS e (competition_key, athlete_id, events, answers, entered_by)
  VALUES (p_key, p_athlete, clean_events, clean_answers, p_actor)
  ON CONFLICT (competition_key, athlete_id) DO UPDATE
    SET events = excluded.events, answers = excluded.answers, entered_by = excluded.entered_by,
        status = 'entered', note = NULL, decided_at = NULL, decided_by = NULL, updated_at = now()
  RETURNING e.id INTO v_id;
  INSERT INTO audit_log (actor, action, slaa_id, details)
  VALUES ('member', 'meet_entry_saved', p_athlete,
          jsonb_build_object('meet', p_key, 'entry', v_id, 'by', p_actor, 'events', codes));
  RETURN 'ok';
END $$;

-- Withdraw an entry before the deadline.
CREATE OR REPLACE FUNCTION web.entry_withdraw(p_token_hash text, p_actor text, p_key text, p_athlete text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = web_entry, slaa, pg_temp AS $$
BEGIN
  IF p_athlete IS NULL OR p_athlete NOT IN (SELECT athlete_id FROM enterable(p_token_hash, p_actor))
     OR NOT is_open(p_key) THEN
    RETURN false;
  END IF;
  UPDATE entry SET status = 'withdrawn', entered_by = p_actor, updated_at = now()
  WHERE competition_key = p_key AND athlete_id = p_athlete AND status <> 'withdrawn';
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  INSERT INTO audit_log (actor, action, slaa_id, details)
  VALUES ('member', 'meet_entry_withdrawn', p_athlete, jsonb_build_object('meet', p_key, 'by', p_actor));
  RETURN true;
END $$;

-- ---------------------------------------------------------------------
-- 3. Editors (/admin)
-- ---------------------------------------------------------------------

-- The entry set-up of a competition, with counts; NULL when not set up.
CREATE OR REPLACE FUNCTION web.cms_entry_setup(p_token_hash text, p_key text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = web_entry, pg_temp AS $$
  SELECT jsonb_build_object(
    'open', m.open, 'max_events', m.max_events, 'offers', to_jsonb(m.offers), 'questions', m.questions,
    'note', m.note, 'form_file', form_file(m.competition_key), 'updated_at', m.updated_at, 'updated_by', m.updated_by,
    'is_open', is_open(m.competition_key), 'closes_on', closes_on(m.competition_key),
    -- offers somebody has entered, which cannot be taken away
    'used', coalesce((SELECT jsonb_agg(DISTINCT ev ->> 'offer') FROM entry e, jsonb_array_elements(e.events) ev
                      WHERE e.competition_key = m.competition_key AND e.status <> 'withdrawn'), '[]'::jsonb),
    'counts', (SELECT jsonb_build_object(
                 'entered', count(*) FILTER (WHERE status = 'entered'), 'accepted', count(*) FILTER (WHERE status = 'accepted'),
                 'rejected', count(*) FILTER (WHERE status = 'rejected'), 'withdrawn', count(*) FILTER (WHERE status = 'withdrawn'))
               FROM entry e WHERE e.competition_key = m.competition_key))
  FROM meet m
  WHERE m.competition_key = p_key AND (SELECT id FROM web_cms.editor_of(p_token_hash)) IS NOT NULL;
$$;

-- Save the set-up. Returns ok | denied | no_competition | no_deadline | invalid | in_use.
CREATE OR REPLACE FUNCTION web.cms_entry_setup_save(p_token_hash text, p_key text, p_open boolean, p_max_events int,
                                                    p_offers text[], p_questions jsonb, p_note text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = web_entry, pg_temp AS $$
DECLARE
  me web_cms.editor;
  o text;
  q jsonb;
  ids text[] := '{}';
BEGIN
  SELECT * INTO me FROM web_cms.editor_of(p_token_hash);
  IF me.id IS NULL THEN
    RETURN 'denied';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM web_cms.item WHERE kind = 'competition' AND key = p_key) THEN
    RETURN 'no_competition';
  END IF;
  -- entries close at the competition's deadline, so there must be one
  IF p_open AND (SELECT doc ->> 'entryDeadline' FROM web_cms.item WHERE kind = 'competition' AND key = p_key) IS NULL THEN
    RETURN 'no_deadline';
  END IF;
  IF p_max_events NOT BETWEEN 1 AND 10 OR coalesce(cardinality(p_offers), 0) > 400
     OR jsonb_typeof(p_questions) IS DISTINCT FROM 'array' OR jsonb_array_length(p_questions) > 10
     OR length(coalesce(p_note, '')) > 2000 THEN
    RETURN 'invalid';
  END IF;
  FOREACH o IN ARRAY coalesce(p_offers, '{}') LOOP
    IF o !~ '^[A-Za-z0-9]+-[MF]-(open|U14|U16|U18|U20|U23)$'
       OR NOT EXISTS (SELECT 1 FROM slaa.event WHERE code = split_part(o, '-', 1)) THEN
      RETURN 'invalid';
    END IF;
  END LOOP;
  FOR q IN SELECT * FROM jsonb_array_elements(p_questions) LOOP
    IF jsonb_typeof(q) <> 'object' OR coalesce(q ->> 'id', '') !~ '^q[0-9]{1,2}$' OR (q ->> 'id') = ANY (ids)
       OR length(trim(coalesce(q ->> 'label', ''))) NOT BETWEEN 1 AND 300
       OR coalesce(q ->> 'kind', '') NOT IN ('text', 'yesno', 'choice')
       OR jsonb_typeof(q -> 'required') IS DISTINCT FROM 'boolean'
       OR ((q ->> 'kind') = 'choice' AND (jsonb_typeof(q -> 'options') IS DISTINCT FROM 'array'
             OR jsonb_array_length(q -> 'options') NOT BETWEEN 2 AND 20)) THEN
      RETURN 'invalid';
    END IF;
    ids := ids || (q ->> 'id');
  END LOOP;
  -- an event somebody has entered stays offered
  IF EXISTS (SELECT 1 FROM entry e, jsonb_array_elements(e.events) ev
             WHERE e.competition_key = p_key AND e.status <> 'withdrawn'
               AND NOT (ev ->> 'offer') = ANY (coalesce(p_offers, '{}'))) THEN
    RETURN 'in_use';
  END IF;
  INSERT INTO meet (competition_key, open, max_events, offers, questions, note, updated_at, updated_by)
  VALUES (p_key, p_open, p_max_events, coalesce(p_offers, '{}'), p_questions, nullif(trim(p_note), ''), now(), me.email)
  ON CONFLICT (competition_key) DO UPDATE
    SET open = excluded.open, max_events = excluded.max_events, offers = excluded.offers,
        questions = excluded.questions, note = excluded.note, updated_at = now(), updated_by = excluded.updated_by;
  PERFORM web_cms.log(me.email, 'entry_setup', p_key,
    jsonb_build_object('open', p_open, 'events', cardinality(p_offers), 'questions', jsonb_array_length(p_questions)));
  RETURN 'ok';
END $$;

-- Set or clear the meet's printable PDF (an uploaded web_cms.file), after the
-- set-up is saved. Returns false when the editor, meet or file is not right.
CREATE OR REPLACE FUNCTION web.cms_entry_form_file(p_token_hash text, p_key text, p_file uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = web_entry, pg_temp AS $$
DECLARE
  me web_cms.editor;
BEGIN
  SELECT * INTO me FROM web_cms.editor_of(p_token_hash);
  IF me.id IS NULL THEN
    RETURN false;
  END IF;
  IF p_file IS NOT NULL AND NOT EXISTS (SELECT 1 FROM web_cms.file WHERE id = p_file AND content_type = 'application/pdf') THEN
    RETURN false;
  END IF;
  IF (SELECT form_file FROM meet WHERE competition_key = p_key) IS NOT DISTINCT FROM p_file THEN
    RETURN EXISTS (SELECT 1 FROM meet WHERE competition_key = p_key);
  END IF;
  UPDATE meet SET form_file = p_file, updated_at = now(), updated_by = me.email WHERE competition_key = p_key;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  PERFORM web_cms.log(me.email, 'entry_form_file', p_key, jsonb_build_object('file', p_file));
  RETURN true;
END $$;

-- Every entry of a meet, for the organisers' list and spreadsheet.
CREATE OR REPLACE FUNCTION web.cms_entries(p_token_hash text, p_key text)
RETURNS TABLE (id bigint, athlete_id text, name text, gender text, club text, district text,
               events jsonb, answers jsonb, status text, note text,
               entered_by text, entered_by_name text, by_coach boolean, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = web_entry, slaa, pg_temp AS $$
  SELECT e.id, e.athlete_id, web_auth.display_name(e.athlete_id), m.gender::text, club_of(e.athlete_id), m.district,
         e.events, e.answers, e.status, e.note,
         e.entered_by, web_auth.display_name(e.entered_by), e.entered_by <> e.athlete_id, e.updated_at
  FROM entry e JOIN member m ON m.slaa_id = e.athlete_id
  WHERE e.competition_key = p_key AND (SELECT id FROM web_cms.editor_of(p_token_hash)) IS NOT NULL
  ORDER BY e.status = 'withdrawn', m.gender, web_auth.display_name(e.athlete_id);
$$;

-- Accept or reject an entry, or set it back to waiting. Not a withdrawn one.
CREATE OR REPLACE FUNCTION web.cms_entry_decide(p_token_hash text, p_id bigint, p_status text, p_note text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = web_entry, pg_temp AS $$
DECLARE
  me web_cms.editor;
  v_key text;
BEGIN
  SELECT * INTO me FROM web_cms.editor_of(p_token_hash);
  IF me.id IS NULL OR p_status NOT IN ('entered', 'accepted', 'rejected') OR length(coalesce(p_note, '')) > 500 THEN
    RETURN false;
  END IF;
  UPDATE entry SET status = p_status, note = nullif(trim(p_note), ''),
                   decided_at = CASE WHEN p_status = 'entered' THEN NULL ELSE now() END,
                   decided_by = CASE WHEN p_status = 'entered' THEN NULL ELSE me.email END
  WHERE id = p_id AND status <> 'withdrawn'
  RETURNING competition_key INTO v_key;
  IF v_key IS NULL THEN
    RETURN false;
  END IF;
  PERFORM web_cms.log(me.email, 'entry_' || p_status, v_key, jsonb_build_object('entry', p_id));
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION
  web.entry_open_meets(), web.entry_overview(text, text), web.entry_form(text, text, text),
  web.entry_save(text, text, text, text, jsonb, jsonb), web.entry_withdraw(text, text, text, text),
  web.cms_entry_setup(text, text), web.cms_entry_setup_save(text, text, boolean, int, text[], jsonb, text),
  web.cms_entry_form_file(text, text, uuid), web.cms_entries(text, text), web.cms_entry_decide(text, bigint, text, text)
FROM PUBLIC;

GRANT USAGE ON SCHEMA web TO web_reader;
GRANT EXECUTE ON FUNCTION
  web.entry_open_meets(), web.entry_overview(text, text), web.entry_form(text, text, text),
  web.entry_save(text, text, text, text, jsonb, jsonb), web.entry_withdraw(text, text, text, text),
  web.cms_entry_setup(text, text), web.cms_entry_setup_save(text, text, boolean, int, text[], jsonb, text),
  web.cms_entry_form_file(text, text, uuid), web.cms_entries(text, text), web.cms_entry_decide(text, bigint, text, text)
TO web_reader;
REVOKE ALL ON SCHEMA web_entry FROM web_reader;
