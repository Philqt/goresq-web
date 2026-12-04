-- ============================================================
-- GORESQ: Multi-agency responders (BFP / PNP / MDRRMO)
--         + Decision Support System fields
-- Paste in Supabase → SQL Editor → Run  (safe to run more than once)
-- ============================================================

-- 1. Agency on accounts and on the responder directory -------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS agency TEXT;

ALTER TABLE public.responders
  ADD COLUMN IF NOT EXISTS agency TEXT NOT NULL DEFAULT 'MDRRMO';

ALTER TABLE public.responders
  ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Existing directory rows: guess the agency from the old "unit" label
UPDATE public.responders SET agency = 'BFP'
  WHERE agency = 'MDRRMO' AND unit ILIKE '%fire%';
UPDATE public.responders SET agency = 'PNP'
  WHERE agency = 'MDRRMO' AND (unit ILIKE '%police%' OR unit ILIKE '%pnp%');

-- 2. Dispatch + response tracking on incidents ---------------------------
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS assigned_agency TEXT;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS responder_status TEXT;  -- dispatched | accepted | en_route | on_scene
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS priority_level TEXT;    -- Critical | High | Moderate | Low
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS barangay TEXT;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS en_route_at TIMESTAMPTZ;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS on_scene_at TIMESTAMPTZ;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'app';

-- Hotline calls already know their barangay: copy it onto the incident
UPDATE public.incidents i
  SET barangay = c.incident_barangay
  FROM public.call_logs c
  WHERE c.incident_id = i.id
    AND i.barangay IS NULL
    AND c.incident_barangay IS NOT NULL;

-- Old resolved cases: use updated_at as the resolved time for analytics
UPDATE public.incidents
  SET resolved_at = updated_at
  WHERE status = 'resolved' AND resolved_at IS NULL;

-- 3. Timestamps are stamped by the database, so analytics stay accurate ---
CREATE OR REPLACE FUNCTION public.stamp_incident_timeline()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.assigned_agency IS NOT NULL
     AND NEW.assigned_agency IS DISTINCT FROM OLD.assigned_agency THEN
    NEW.dispatched_at := NOW();
    NEW.accepted_at := NULL;
    NEW.en_route_at := NULL;
    NEW.on_scene_at := NULL;
  END IF;

  IF NEW.responder_status IS DISTINCT FROM OLD.responder_status THEN
    IF NEW.responder_status = 'accepted' AND NEW.accepted_at IS NULL THEN
      NEW.accepted_at := NOW();
    ELSIF NEW.responder_status = 'en_route' AND NEW.en_route_at IS NULL THEN
      NEW.en_route_at := NOW();
      NEW.accepted_at := COALESCE(NEW.accepted_at, NOW());
    ELSIF NEW.responder_status = 'on_scene' AND NEW.on_scene_at IS NULL THEN
      NEW.on_scene_at := NOW();
      NEW.en_route_at := COALESCE(NEW.en_route_at, NOW());
      NEW.accepted_at := COALESCE(NEW.accepted_at, NOW());
    END IF;
  END IF;

  IF NEW.status = 'resolved' AND OLD.status IS DISTINCT FROM 'resolved' THEN
    NEW.resolved_at := NOW();
  ELSIF NEW.status <> 'resolved' THEN
    NEW.resolved_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS incidents_timeline ON public.incidents;
CREATE TRIGGER incidents_timeline
  BEFORE UPDATE ON public.incidents
  FOR EACH ROW EXECUTE FUNCTION public.stamp_incident_timeline();

-- 4. Who is a responder, and for which agency ----------------------------
CREATE OR REPLACE FUNCTION public.my_responder_agency()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT agency FROM public.profiles
  WHERE id = auth.uid() AND role = 'responder';
$$;

GRANT EXECUTE ON FUNCTION public.my_responder_agency() TO authenticated;

-- Responders may update incidents dispatched to their own agency
DROP POLICY IF EXISTS "Responders update own agency incidents" ON public.incidents;
CREATE POLICY "Responders update own agency incidents"
  ON public.incidents
  FOR UPDATE
  TO authenticated
  USING (
    assigned_agency IS NOT NULL
    AND assigned_agency = public.my_responder_agency()
  )
  WITH CHECK (
    assigned_agency = public.my_responder_agency()
  );

-- Responders may post case notes (field updates)
DROP POLICY IF EXISTS "Responders can insert case notes" ON public.case_notes;
CREATE POLICY "Responders can insert case notes"
  ON public.case_notes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND public.my_responder_agency() IS NOT NULL
  );

-- Admin/staff may change any profile (e.g. turn an account into a responder)
CREATE OR REPLACE FUNCTION public.is_admin_or_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'staff')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin_or_staff() TO authenticated;

DROP POLICY IF EXISTS "Admin can set responder agency" ON public.profiles;
CREATE POLICY "Admin can set responder agency"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_staff())
  WITH CHECK (public.is_admin_or_staff());

-- 5. Helpful indexes for the analytics page ------------------------------
CREATE INDEX IF NOT EXISTS incidents_created_at_idx ON public.incidents (created_at DESC);
CREATE INDEX IF NOT EXISTS incidents_agency_idx ON public.incidents (assigned_agency);
CREATE INDEX IF NOT EXISTS call_logs_created_at_idx ON public.call_logs (created_at DESC);

-- Make sure realtime keeps sending full rows
ALTER TABLE public.incidents REPLICA IDENTITY FULL;
ALTER TABLE public.responders REPLICA IDENTITY FULL;
