-- ============================================================
-- GORESQ: Responder directory + realtime status
-- Paste in Supabase → SQL Editor → Run
-- ============================================================

CREATE TABLE IF NOT EXISTS public.responders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'Rescue',
  quick_info TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.responders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Responders are viewable by authenticated" ON public.responders;
CREATE POLICY "Responders are viewable by authenticated"
  ON public.responders
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin can insert responders" ON public.responders;
CREATE POLICY "Admin can insert responders"
  ON public.responders
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'staff')
    )
  );

DROP POLICY IF EXISTS "Admin can update responders" ON public.responders;
CREATE POLICY "Admin can update responders"
  ON public.responders
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'staff')
    )
  );

DROP POLICY IF EXISTS "Admin can delete responders" ON public.responders;
CREATE POLICY "Admin can delete responders"
  ON public.responders
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'staff')
    )
  );

ALTER TABLE public.incidents REPLICA IDENTITY FULL;
ALTER TABLE public.responders REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.incidents;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.responders;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
