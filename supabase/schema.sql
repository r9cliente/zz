-- =============================================================================
-- ZapSaaSPro — Schema PostgreSQL / Supabase Multi-Tenant com RLS (Row Level Security)
-- Execute este script no SQL Editor do seu projeto Supabase:
-- https://supabase.com/dashboard -> SQL Editor -> New query -> Run
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. Perfis de Usuários & Controle de Papel (RBAC)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  role text not null default 'tenant_owner' check (role in ('super_admin', 'tenant_owner')),
  tenant_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Parceiros / Afiliados Comerciais
create table if not exists public.partners (
  id text primary key,
  name text not null,
  email text not null,
  referral_code text not null unique,
  commission_rate_percent numeric(5,2) not null check (commission_rate_percent >= 1 and commission_rate_percent <= 60),
  pix_key text not null,
  status text not null default 'ativo' check (status in ('ativo', 'pausado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Tenants Multi-Nicho & Licenciamento
create table if not exists public.tenants (
  id text primary key,
  slug text not null unique,
  company_name text not null,
  owner_uid uuid references auth.users(id) on delete set null,
  owner_name text not null,
  owner_email text not null,
  owner_phone text not null,
  niche_id text not null default 'consorcio',
  plan_id text not null default 'trial' check (plan_id in ('trial', 'starter', 'pro', 'enterprise')),
  license_key text not null unique,
  license_status text not null default 'trial' check (license_status in ('ativa', 'trial', 'carencia', 'suspensa', 'expirada')),
  grace_hours integer not null default 72 check (grace_hours >= 0 and grace_hours <= 720),
  partner_code text references public.partners(referral_code) on delete set null,
  billing_gateway text check (billing_gateway in ('stripe', 'mercadopago', 'manual_pix')),
  expires_at timestamptz not null,
  telemetry jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Leads do CRM (Isolados por tenant_id)
create table if not exists public.leads (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  name text not null,
  phone text not null,
  jid text,
  category text not null,
  credit_amount numeric(14,2) not null default 0,
  term_months integer not null default 12,
  stage text not null default 'novo' check (stage in ('novo', 'qualificado', 'simulacao', 'proposta', 'fechado')),
  ai_paused boolean not null default false,
  notes text not null default '',
  last_interaction text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leads_tenant_stage on public.leads(tenant_id, stage);

-- 5. Mensagens de Conversa (Texto, Áudio PTT, Imagem)
create table if not exists public.lead_messages (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  lead_id text not null references public.leads(id) on delete cascade,
  sender text not null check (sender in ('cliente', 'ia', 'corretor')),
  text_content text not null default '',
  media_type text not null default 'text' check (media_type in ('text', 'image', 'audio')),
  media_url text,
  media_mime_type text,
  transcript text,
  whatsapp_delivered boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_lead_messages_lead on public.lead_messages(tenant_id, lead_id, created_at);

-- 6. Faturas PIX / Boleto dos Clientes do Tenant
create table if not exists public.tenant_invoices (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  lead_id text references public.leads(id) on delete set null,
  customer_name text not null,
  description text not null,
  amount numeric(14,2) not null,
  due_date date not null,
  status text not null default 'pendente' check (status in ('pendente', 'pago', 'vencido')),
  pix_code text not null default '',
  boleto_line text not null default '',
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

-- 7. Faturamento Recorrente SaaS (MRR — Stripe / Mercado Pago / PIX)
create table if not exists public.billing_transactions (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  company_name text not null,
  plan_id text not null check (plan_id in ('trial', 'starter', 'pro', 'enterprise')),
  gateway text not null check (gateway in ('stripe', 'mercadopago', 'manual_pix')),
  status text not null check (status in ('pago', 'pendente', 'falhou', 'estornado')),
  gross_amount_brl numeric(12,2) not null,
  gateway_fee_brl numeric(12,2) not null default 0,
  commission_amount_brl numeric(12,2) not null default 0,
  net_amount_brl numeric(12,2) not null,
  partner_id text references public.partners(id) on delete set null,
  external_ref text not null,
  billing_cycle_days integer not null default 30,
  occurred_at timestamptz not null default now()
);

create index if not exists idx_billing_tx_tenant on public.billing_transactions(tenant_id, occurred_at desc);

-- 8. Comissões Recorrentes de Parceiros
create table if not exists public.commissions (
  id text primary key,
  partner_id text not null references public.partners(id) on delete cascade,
  transaction_id text not null references public.billing_transactions(id) on delete cascade,
  tenant_id text not null references public.tenants(id) on delete cascade,
  base_amount_brl numeric(12,2) not null,
  rate_percent numeric(5,2) not null,
  commission_amount_brl numeric(12,2) not null,
  status text not null default 'pendente' check (status in ('pendente', 'aprovada', 'paga', 'cancelada')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

-- 9. Webhooks CRM/ERP por Tenant
create table if not exists public.tenant_webhooks (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  name text not null,
  target_system text not null,
  url text not null,
  events text[] not null default '{}',
  enabled boolean not null default true,
  success_count integer not null default 0,
  failure_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- 10. Telemetria & Heartbeats de Agentes Locais
create table if not exists public.telemetry_events (
  id text primary key,
  tenant_id text not null references public.tenants(id) on delete cascade,
  event_type text not null,
  summary text not null,
  occurred_at timestamptz not null default now()
);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) — Isolamento estrito Multi-Tenant + Super Admin
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.partners enable row level security;
alter table public.tenants enable row level security;
alter table public.leads enable row level security;
alter table public.lead_messages enable row level security;
alter table public.tenant_invoices enable row level security;
alter table public.billing_transactions enable row level security;
alter table public.commissions enable row level security;
alter table public.tenant_webhooks enable row level security;
alter table public.telemetry_events enable row level security;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin'
  );
$$;

-- Perfis: cada usuário lê o próprio perfil; Super Admin lê todos
drop policy if exists "profiles_self_read" on public.profiles;
create policy "profiles_self_read" on public.profiles
  for select using (id = auth.uid() or public.is_super_admin());

-- Tenants: dono lê apenas seu tenant; Super Admin gerencia todos
drop policy if exists "tenants_owner_or_admin_read" on public.tenants;
create policy "tenants_owner_or_admin_read" on public.tenants
  for select using (owner_uid = auth.uid() or public.is_super_admin());

drop policy if exists "tenants_admin_write" on public.tenants;
create policy "tenants_admin_write" on public.tenants
  for all using (public.is_super_admin()) with check (public.is_super_admin());

-- Leads / Mensagens / Faturas / Webhooks: isolados pelo dono do tenant
drop policy if exists "leads_tenant_isolation" on public.leads;
create policy "leads_tenant_isolation" on public.leads
  for all using (
    public.is_super_admin() or exists (
      select 1 from public.tenants t where t.id = leads.tenant_id and t.owner_uid = auth.uid()
    )
  );

drop policy if exists "messages_tenant_isolation" on public.lead_messages;
create policy "messages_tenant_isolation" on public.lead_messages
  for all using (
    public.is_super_admin() or exists (
      select 1 from public.tenants t where t.id = lead_messages.tenant_id and t.owner_uid = auth.uid()
    )
  );

drop policy if exists "invoices_tenant_isolation" on public.tenant_invoices;
create policy "invoices_tenant_isolation" on public.tenant_invoices
  for all using (
    public.is_super_admin() or exists (
      select 1 from public.tenants t where t.id = tenant_invoices.tenant_id and t.owner_uid = auth.uid()
    )
  );

drop policy if exists "webhooks_tenant_isolation" on public.tenant_webhooks;
create policy "webhooks_tenant_isolation" on public.tenant_webhooks
  for all using (
    public.is_super_admin() or exists (
      select 1 from public.tenants t where t.id = tenant_webhooks.tenant_id and t.owner_uid = auth.uid()
    )
  );

-- Financeiro SaaS, Parceiros e Comissões: acesso exclusivo ao Super Admin
drop policy if exists "partners_admin_only" on public.partners;
create policy "partners_admin_only" on public.partners
  for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists "commissions_admin_only" on public.commissions;
create policy "commissions_admin_only" on public.commissions
  for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists "billing_tx_owner_read" on public.billing_transactions;
create policy "billing_tx_owner_read" on public.billing_transactions
  for select using (
    public.is_super_admin() or exists (
      select 1 from public.tenants t where t.id = billing_transactions.tenant_id and t.owner_uid = auth.uid()
    )
  );

drop policy if exists "billing_tx_admin_write" on public.billing_transactions;
create policy "billing_tx_admin_write" on public.billing_transactions
  for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists "telemetry_admin_read" on public.telemetry_events;
create policy "telemetry_admin_read" on public.telemetry_events
  for select using (
    public.is_super_admin() or exists (
      select 1 from public.tenants t where t.id = telemetry_events.tenant_id and t.owner_uid = auth.uid()
    )
  );
