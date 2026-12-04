-- ============================================================
-- GORESQ: System settings (North Cotabato coverage radius)
-- Paste in Supabase → SQL Editor → Run
-- ============================================================

CREATE TABLE IF NOT EXISTS public.system_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  coverage_name TEXT NOT NULL DEFAULT 'North Cotabato',
  hq_name TEXT NOT NULL DEFAULT 'MDRRMO M''lang',
  center_lat DOUBLE PRECISION NOT NULL DEFAULT 6.9480,
  center_lng DOUBLE PRECISION NOT NULL DEFAULT 124.8819,
  radius_km NUMERIC NOT NULL DEFAULT 70,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public.system_settings (id, coverage_name, hq_name, center_lat, center_lng, radius_km)
VALUES ('default', 'North Cotabato', 'MDRRMO M''lang', 6.9480, 124.8819, 70)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Settings are viewable by authenticated" ON public.system_settings;
CREATE POLICY "Settings are viewable by authenticated"
  ON public.system_settings
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin can update settings" ON public.system_settings;
CREATE POLICY "Admin can update settings"
  ON public.system_settings
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('admin', 'staff')
    )
  );

ALTER TABLE public.system_settings REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.system_settings;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
