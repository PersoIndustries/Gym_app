ALTER TABLE public.facilities ADD COLUMN internal boolean NOT NULL DEFAULT false;
ALTER TABLE public.activity_types ADD COLUMN facility_id uuid REFERENCES public.facilities(id) ON DELETE SET NULL;
ALTER TABLE public.classes ADD COLUMN facility_id uuid REFERENCES public.facilities(id) ON DELETE SET NULL;
ALTER TABLE public.class_templates ADD COLUMN facility_id uuid REFERENCES public.facilities(id) ON DELETE SET NULL;
CREATE INDEX classes_facility_idx ON public.classes(facility_id, starts_at);

CREATE OR REPLACE FUNCTION public.validate_room_link() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME IN ('classes','class_templates') AND NEW.facility_id IS NULL AND NEW.activity_type_id IS NOT NULL AND TG_OP = 'INSERT' THEN
    SELECT facility_id INTO NEW.facility_id FROM public.activity_types WHERE id = NEW.activity_type_id AND tenant_id = NEW.tenant_id;
  END IF;
  IF NEW.facility_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.facilities WHERE id = NEW.facility_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'La sala no pertenece a este gimnasio';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER classes_room_link BEFORE INSERT OR UPDATE OF facility_id, activity_type_id ON public.classes FOR EACH ROW EXECUTE FUNCTION public.validate_room_link();
CREATE TRIGGER templates_room_link BEFORE INSERT OR UPDATE OF facility_id, activity_type_id ON public.class_templates FOR EACH ROW EXECUTE FUNCTION public.validate_room_link();
CREATE TRIGGER activities_room_link BEFORE INSERT OR UPDATE OF facility_id ON public.activity_types FOR EACH ROW EXECUTE FUNCTION public.validate_room_link();

CREATE OR REPLACE FUNCTION public.block_internal_facility_booking() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.facilities WHERE id = NEW.facility_id AND internal) THEN
    RAISE EXCEPTION 'Esta sala es de uso interno y no se puede reservar';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reservations_block_internal BEFORE INSERT ON public.facility_reservations FOR EACH ROW EXECUTE FUNCTION public.block_internal_facility_booking();
REVOKE EXECUTE ON FUNCTION public.validate_room_link() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.block_internal_facility_booking() FROM public, anon, authenticated;