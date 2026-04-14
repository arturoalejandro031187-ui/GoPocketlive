-- Canales de notificación: toggles globales, suscripciones Web Push y cola de email.
-- FK a profiles(id) alineado con el resto del esquema Live.

create table if not exists public.notification_channel_settings (
  user_id uuid not null primary key references public.profiles(id) on delete cascade,
  push_enabled boolean not null default true,
  email_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  device_label text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_unique unique (endpoint)
);

create index if not exists idx_push_subscriptions_user_id on public.push_subscriptions(user_id);

create table if not exists public.notification_email_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  notification_id uuid,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  attempts int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint notification_email_outbox_status_check check (status in ('pending', 'sent', 'failed'))
);

create index if not exists idx_notification_email_outbox_pending
  on public.notification_email_outbox (created_at)
  where (status = 'pending');

alter table public.notification_channel_settings enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_email_outbox enable row level security;

notify pgrst, 'reload schema';
