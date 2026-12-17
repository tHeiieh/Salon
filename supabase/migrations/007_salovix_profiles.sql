CREATE TABLE IF NOT EXISTS public.salovix_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('customer', 'manager')),
  name TEXT,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.salovix_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "salovix_users_read_own_profile" ON public.salovix_profiles;
CREATE POLICY "salovix_users_read_own_profile" ON public.salovix_profiles
  FOR SELECT USING (user_id = auth.uid());

INSERT INTO public.salovix_profiles (user_id, tenant_id, role, name, phone)
SELECT DISTINCT ON (c.user_id) c.user_id, c.tenant_id, 'customer', c.name, c.phone
FROM public.customers c
JOIN public.tenants t ON t.id = c.tenant_id
WHERE t.slug = 'luxe'
  AND c.user_id IS NOT NULL
ORDER BY c.user_id, c.created_at ASC
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_salovix_tenant_id UUID;
BEGIN
  INSERT INTO public.user_profiles (id, role, name_ar, name_en, phone)
  VALUES (
    NEW.id,
    'customer',
    COALESCE(NEW.raw_user_meta_data ->> 'name_ar', NEW.raw_user_meta_data ->> 'name'),
    COALESCE(NEW.raw_user_meta_data ->> 'name_en', NEW.raw_user_meta_data ->> 'name'),
    NEW.raw_user_meta_data ->> 'phone'
  )
  ON CONFLICT (id) DO NOTHING;

  IF NEW.raw_user_meta_data ->> 'account_scope' = 'salovix' THEN
    SELECT id INTO v_salovix_tenant_id
    FROM public.tenants
    WHERE slug = 'luxe'
    LIMIT 1;

    IF v_salovix_tenant_id IS NULL THEN
      RAISE EXCEPTION 'SALOVIX tenant is not configured';
    END IF;

    INSERT INTO public.salovix_profiles (user_id, tenant_id, role, name, phone)
    VALUES (
      NEW.id,
      v_salovix_tenant_id,
      'customer',
      COALESCE(NEW.raw_user_meta_data ->> 'name', NEW.raw_user_meta_data ->> 'name_ar'),
      NEW.raw_user_meta_data ->> 'phone'
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
