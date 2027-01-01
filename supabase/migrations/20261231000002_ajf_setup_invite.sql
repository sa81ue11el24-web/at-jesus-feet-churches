-- عند قدمي يسوع للكنائس — روابط إعداد/دعوات لمرة واحدة
-- الراعي يختار رمزه بنفسه برابط من المؤسس، والعضو يختار رمزه برابط من
-- راعيه؛ يُجزّأ الرمز على الخادم ولا يمر واضحًا بالمحادثة ولا يصل إلى
-- مرسِل الرابط. يُحفظ تجزئة الرابط فقط، ويموت بعد أول استعمال أو مهلته.

create table if not exists public.ajf_setup_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  account_id text not null,
  scope text not null check (scope in ('founder', 'church')),
  church_id text references public.ajf_churches (id) on delete cascade,
  code text not null,
  display_name text not null,
  role text not null check (role in ('founder', 'pastor', 'member')),
  member_id text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.ajf_setup_tokens enable row level security;
revoke all on public.ajf_setup_tokens from anon, authenticated;

-- إتمام ذرّي: إبطال الرابط وإنشاء الحساب أو استبدال رمزه (دعوة برمز جديد
-- من الراعي) في عملية واحدة، مع إلغاء جلسات الحساب القديمة عند الاستبدال.
create or replace function public.ajf_complete_setup(p_token_hash text, p_pin_hash text)
returns table (id text, scope text, church_id text, code text, display_name text, role text)
language plpgsql security definer set search_path = public as $$
declare
  v_token public.ajf_setup_tokens%rowtype;
begin
  if p_pin_hash !~ '^pbkdf2\$[0-9]+\$[0-9a-f]+\$[0-9a-f]{64}$' then
    return;
  end if;
  select * into v_token from public.ajf_setup_tokens
   where token_hash = p_token_hash for update;
  if not found or v_token.used_at is not null or v_token.expires_at <= now() then
    return;
  end if;
  insert into public.ajf_accounts
    (id, scope, church_id, code, display_name, role, pin_hash)
  values (v_token.account_id, v_token.scope, v_token.church_id, v_token.code,
          v_token.display_name, v_token.role, p_pin_hash)
  on conflict on constraint ajf_accounts_pkey do update
    set pin_hash = excluded.pin_hash,
        display_name = excluded.display_name,
        failed_attempts = 0, locked_until = null, is_active = true;
  delete from public.ajf_sessions s where s.account_id = v_token.account_id;
  update public.ajf_setup_tokens set used_at = now() where token_hash = p_token_hash;
  return query select v_token.account_id, v_token.scope, v_token.church_id,
                      v_token.code, v_token.display_name, v_token.role;
end $$;
revoke all on function public.ajf_complete_setup(text, text) from public, anon, authenticated;
grant execute on function public.ajf_complete_setup(text, text) to service_role;

-- إنشاء رابط إعداد ذرّيًا مع إلغاء الروابط القديمة غير المستعملة لنفس
-- الحساب: إعادة الإصدار تُبطل كل رابط سابق، فلا يبقى رابطان صالحان معًا
-- ولا ينجح رابط قديم تسرّب بعد إصدار بديله.
create or replace function public.ajf_create_setup_token(
  p_token_hash text, p_account_id text, p_scope text, p_church_id text,
  p_code text, p_display_name text, p_role text, p_member_id text,
  p_expires_at timestamptz)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from public.ajf_setup_tokens
   where account_id = p_account_id and used_at is null;
  insert into public.ajf_setup_tokens
    (token_hash, account_id, scope, church_id, code, display_name, role,
     member_id, expires_at)
  values (p_token_hash, p_account_id, p_scope, p_church_id, p_code,
          p_display_name, p_role, p_member_id, p_expires_at);
  return true;
exception when unique_violation then
  return false;
end $$;
revoke all on function public.ajf_create_setup_token(
  text, text, text, text, text, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.ajf_create_setup_token(
  text, text, text, text, text, text, text, text, timestamptz)
  to service_role;
