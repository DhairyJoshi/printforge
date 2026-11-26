CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_org_member(target_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members
    WHERE org_id = target_org_id
      AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_org_id uuid;
  user_email text;
  user_name text;
BEGIN
  user_email := COALESCE(NEW.email, '');
  user_name := COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(user_email, '@', 1));

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (NEW.id, user_email, user_name, 'customer')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.organizations (name, billing_email)
  VALUES (user_name || ' Workspace', user_email)
  RETURNING id INTO new_org_id;

  INSERT INTO public.organization_members (org_id, user_id, org_role)
  VALUES (new_org_id, NEW.id, 'owner')
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.divisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_designs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.print_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read active divisions"
  ON public.divisions FOR SELECT
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Public read active products"
  ON public.products FOR SELECT
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Public read active templates"
  ON public.product_templates FOR SELECT
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Public read published gallery"
  ON public.gallery_items FOR SELECT
  USING (is_published = true OR public.is_admin());

CREATE POLICY "Admin manage divisions"
  ON public.divisions FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admin manage products"
  ON public.products FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admin manage templates"
  ON public.product_templates FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admin manage gallery"
  ON public.gallery_items FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own profile or admin"
  ON public.profiles FOR SELECT
  USING (id = auth.uid() OR public.is_admin());

CREATE POLICY "Users update own profile (non-role fields via API) or admin"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

CREATE POLICY "Members read own organizations or admin"
  ON public.organizations FOR SELECT
  USING (public.is_org_member(id) OR public.is_admin());

CREATE POLICY "Members read own org memberships or admin"
  ON public.organization_members FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Org members manage own saved designs"
  ON public.saved_designs FOR ALL
  USING (public.is_org_member(org_id) OR public.is_admin())
  WITH CHECK (public.is_org_member(org_id) OR public.is_admin());

CREATE POLICY "Org members read own orders or admin"
  ON public.orders FOR SELECT
  USING (public.is_org_member(org_id) OR public.is_admin());

CREATE POLICY "Admin manage all orders"
  ON public.orders FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Org members read own order items or admin"
  ON public.order_items FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND public.is_org_member(o.org_id)
    )
  );

CREATE POLICY "Admin manage all order items"
  ON public.order_items FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Org members read own proofs or admin"
  ON public.proofs FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      WHERE oi.id = proofs.order_item_id
        AND public.is_org_member(o.org_id)
    )
  );

CREATE POLICY "Admin manage all proofs"
  ON public.proofs FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Org members read own order events or admin"
  ON public.order_events FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_events.order_id
        AND public.is_org_member(o.org_id)
    )
  );

CREATE POLICY "Admin only access print jobs"
  ON public.print_jobs FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('public-assets', 'public-assets', true),
  ('customer-uploads', 'customer-uploads', false),
  ('proof-previews', 'proof-previews', false),
  ('production-outputs', 'production-outputs', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read public-assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'public-assets');

CREATE POLICY "Admin write public-assets"
  ON storage.objects FOR ALL
  USING (bucket_id = 'public-assets' AND public.is_admin())
  WITH CHECK (bucket_id = 'public-assets' AND public.is_admin());

CREATE POLICY "Authenticated users manage own folder in customer-uploads"
  ON storage.objects FOR ALL
  USING (
    bucket_id = 'customer-uploads'
    AND (public.is_admin() OR (storage.foldername(name))[1] = auth.uid()::text)
  )
  WITH CHECK (
    bucket_id = 'customer-uploads'
    AND (public.is_admin() OR (storage.foldername(name))[1] = auth.uid()::text)
  );

CREATE POLICY "Admin only access production-outputs"
  ON storage.objects FOR ALL
  USING (bucket_id = 'production-outputs' AND public.is_admin())
  WITH CHECK (bucket_id = 'production-outputs' AND public.is_admin());
