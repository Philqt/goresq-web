-- Allow MDRRMO admin/staff to change incident status
-- Paste in Supabase → SQL Editor → Run

CREATE OR REPLACE FUNCTION public.is_command_staff()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'staff', 'responder')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_command_staff() TO authenticated;

DROP POLICY IF EXISTS "Admin can update all incidents" ON public.incidents;
CREATE POLICY "Admin can update all incidents"
  ON public.incidents
  FOR UPDATE
  TO authenticated
  USING (public.is_command_staff())
  WITH CHECK (public.is_command_staff());

ALTER TABLE public.incidents
  ADD COLUMN IF NOT EXISTS assigned_responder_id UUID REFERENCES public.responders(id) ON DELETE SET NULL;
