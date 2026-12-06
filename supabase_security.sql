-- ============================================
-- KORHAVEN — Políticas RLS & Blindagem Supabase
-- Execute no SQL Editor do Supabase para garantir
-- isolamento total por usuário autenticado.
-- ============================================

-- 1. Ativar e forçar Row Level Security (RLS)
ALTER TABLE public.korhaven_user_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.korhaven_user_data FORCE ROW LEVEL SECURITY;

-- 2. Remover permissões de usuários anônimos (sem login)
REVOKE ALL ON TABLE public.korhaven_user_data FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.korhaven_user_data TO authenticated;

-- 3. Recriar políticas estritas por operação (apenas o dono via auth.uid())
DROP POLICY IF EXISTS "Users can view own data" ON public.korhaven_user_data;
DROP POLICY IF EXISTS "Users can insert own data" ON public.korhaven_user_data;
DROP POLICY IF EXISTS "Users can update own data" ON public.korhaven_user_data;
DROP POLICY IF EXISTS "Users can delete own data" ON public.korhaven_user_data;
DROP POLICY IF EXISTS "korhaven_owner_all" ON public.korhaven_user_data;

CREATE POLICY "Users can view own data"
  ON public.korhaven_user_data
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own data"
  ON public.korhaven_user_data
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own data"
  ON public.korhaven_user_data
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own data"
  ON public.korhaven_user_data
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
