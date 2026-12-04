-- ============================================================
-- GORESQ: Assign responder, case notes, push token
-- Paste in Supabase → SQL Editor → Run
-- ============================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS push_token TEXT;

ALTER TABLE public.incidents
  ADD COLUMN IF NOT EXISTS assigned_responder_id UUID REFERENCES public.responders(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.case_notes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.case_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Case notes are viewable by authenticated" ON public.case_notes;
CREATE POLICY "Case notes are viewable by authenticated"
  ON public.case_notes
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin can insert case notes" ON public.case_notes;
CREATE POLICY "Admin can insert case notes"
  ON public.case_notes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'staff', 'responder')
    )
  );

ALTER TABLE public.case_notes REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.case_notes;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
