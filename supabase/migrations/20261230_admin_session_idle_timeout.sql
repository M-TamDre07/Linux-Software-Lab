-- Enforce 12-hour absolute and 15-minute idle lifetime for verified admin sessions.
ALTER TABLE public.lsl_admin_otp_verified_sessions
  ADD COLUMN IF NOT EXISTS last_activity_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.touch_lsl_admin_session(
  p_user_id uuid,
  p_session_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.lsl_admin_users a
    WHERE a.user_id = p_user_id AND a.active IS TRUE
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.lsl_admin_otp_verified_sessions
     SET last_activity_at = now()
   WHERE user_id = p_user_id
     AND auth_session_id = p_session_id
     AND expires_at > now()
     AND last_activity_at > now() - interval '15 minutes';

  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.touch_lsl_admin_session(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.touch_lsl_admin_session(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_lsl_admin_otp(
  p_user_id uuid,
  p_session_id uuid,
  p_code_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_challenge public.lsl_admin_otp_challenges%rowtype;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_code_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_session_id::text || ':otp', 0));

  SELECT * INTO v_challenge
    FROM public.lsl_admin_otp_challenges
   WHERE user_id = p_user_id
     AND auth_session_id = p_session_id
     AND consumed_at IS NULL
     AND expires_at > now()
   ORDER BY created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_challenge.attempts >= 5 THEN
    UPDATE public.lsl_admin_otp_challenges SET consumed_at = now() WHERE id = v_challenge.id;
    RETURN false;
  END IF;

  IF v_challenge.code_hash <> p_code_hash THEN
    UPDATE public.lsl_admin_otp_challenges
       SET attempts = attempts + 1,
           consumed_at = CASE WHEN attempts + 1 >= 5 THEN now() ELSE NULL END
     WHERE id = v_challenge.id;
    RETURN false;
  END IF;

  UPDATE public.lsl_admin_otp_challenges SET consumed_at = now() WHERE id = v_challenge.id;

  INSERT INTO public.lsl_admin_otp_verified_sessions
    (user_id, auth_session_id, verified_at, expires_at, last_activity_at)
  VALUES
    (p_user_id, p_session_id, now(), now() + interval '12 hours', now())
  ON CONFLICT (user_id, auth_session_id) DO UPDATE
    SET verified_at = now(),
        expires_at = excluded.expires_at,
        last_activity_at = now();

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_lsl_admin_otp(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_lsl_admin_otp(uuid, uuid, text) TO service_role;

-- Keep the read-only admin catalogue gated by the exact verified Auth session and idle window.
DROP POLICY IF EXISTS software_catalog_admin_read ON public.software_catalog;
CREATE POLICY software_catalog_admin_read ON public.software_catalog
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lsl_admin_users a
      JOIN public.lsl_admin_otp_verified_sessions v ON v.user_id = a.user_id
      WHERE a.user_id = (SELECT auth.uid())
        AND a.active IS TRUE
        AND v.auth_session_id = ((SELECT auth.jwt()) ->> 'session_id')::uuid
        AND v.expires_at > now()
        AND v.last_activity_at > now() - interval '15 minutes'
    )
  );

DROP POLICY IF EXISTS catalog_quality_runs_admin_read ON public.catalog_quality_runs;
CREATE POLICY catalog_quality_runs_admin_read ON public.catalog_quality_runs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lsl_admin_users a
      JOIN public.lsl_admin_otp_verified_sessions v ON v.user_id = a.user_id
      WHERE a.user_id = (SELECT auth.uid())
        AND a.active IS TRUE
        AND v.auth_session_id = ((SELECT auth.jwt()) ->> 'session_id')::uuid
        AND v.expires_at > now()
        AND v.last_activity_at > now() - interval '15 minutes'
    )
  );

DROP POLICY IF EXISTS catalog_quality_findings_admin_read ON public.catalog_quality_findings;
CREATE POLICY catalog_quality_findings_admin_read ON public.catalog_quality_findings
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lsl_admin_users a
      JOIN public.lsl_admin_otp_verified_sessions v ON v.user_id = a.user_id
      WHERE a.user_id = (SELECT auth.uid())
        AND a.active IS TRUE
        AND v.auth_session_id = ((SELECT auth.jwt()) ->> 'session_id')::uuid
        AND v.expires_at > now()
        AND v.last_activity_at > now() - interval '15 minutes'
    )
  );
