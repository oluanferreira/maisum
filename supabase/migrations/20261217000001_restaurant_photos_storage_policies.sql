-- Edição total de imagens (admin + cadastro do parceiro):
-- garante policies de INSERT/UPDATE/DELETE no bucket restaurant-photos
-- para super_admin e restaurant_admin. O UPDATE faltava (upsert de
-- logotipo/capa falhava) e INSERT/DELETE são recriadas de forma
-- idempotente para projetos onde a migration original não foi aplicada.
INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-photos', 'restaurant-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Super admin upload restaurant photos" ON storage.objects;
CREATE POLICY "Super admin upload restaurant photos" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'restaurant-photos' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('super_admin', 'restaurant_admin'));

DROP POLICY IF EXISTS "Admin update restaurant photos" ON storage.objects;
CREATE POLICY "Admin update restaurant photos" ON storage.objects FOR UPDATE
  USING (bucket_id = 'restaurant-photos' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('super_admin', 'restaurant_admin'))
  WITH CHECK (bucket_id = 'restaurant-photos' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('super_admin', 'restaurant_admin'));

DROP POLICY IF EXISTS "Super admin delete restaurant photos" ON storage.objects;
CREATE POLICY "Super admin delete restaurant photos" ON storage.objects FOR DELETE
  USING (bucket_id = 'restaurant-photos' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('super_admin', 'restaurant_admin'));
