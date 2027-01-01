-- هجرات صندوق الكنيسة للمشروع الجديد: 0001 كاملة، ثم إنشاء جدول تقرير الترحيل فقط من 0002، ثم 0003 كاملة.
-- تُنفَّذ مرة واحدة بهذا الترتيب قبل الاستيراد.

-- صندوق الكنيسة للكنائس — جداول الوسيط المحمي fund-gateway (الإصدار ٣)
-- يُلصق في SQL Editor بلوحة Supabase مرة واحدة (انظر DEPLOY-AR.md).
-- لا وصول مباشر لأي جدول: لا anon ولا authenticated. الوصول الوحيد عبر
-- دالة fund-gateway بمفتاح الخادم (service_role) بعد التحقق من رقم
-- التعريف والرمز والجلسة وعزل الكنيسة. المؤسس مرفوض من بيانات الكنائس
-- في منطق الوسيط نفسه، لا في الواجهة فقط.
-- ملاحظة صادقة: مالك مشروع Supabase يقدر تقنيًا الوصول من لوحة التحكم؛
-- هذا القفل يمنع الوصول عبر التطبيقات والمفاتيح العامة واعتماد المؤسس.

begin;

-- 1) الكنائس/الفعاليات: بيانات وصفية يحددها المؤسس وحده (بلد/مدينة/اسم/
--    مستقبِل/رابط خاص). اسم الكنيسة حصريًا من المؤسس.
create table if not exists public.fund_churches (
  id text primary key,
  country text not null default '',
  city text not null default '',
  church_name text not null,
  owner_name text not null,
  owner_account_id text not null,
  link_slug text not null unique check (link_slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])?$'),
  church_code text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) الحسابات: مؤسس/مستقبِل/أعضاء. pin_hash فارغ قبل إعداد لمرة واحدة
--    يختار فيه صاحبه رمزه؛ وبعده صيغة PBKDF2 إجبارية. لا رمز واضح أبدًا.
create table if not exists public.fund_accounts (
  id text primary key,                        -- رقم التعريف
  display_name text not null,
  role text not null check (role in ('founder','owner','treasurer','pastor','assistant')),
  church_id text references public.fund_churches (id) on delete cascade,
  pin_hash text not null default ''
    check (pin_hash = '' or pin_hash ~ '^pbkdf2\$[0-9]+\$[0-9a-f]+\$[0-9a-f]{64}$'),
  is_active boolean not null default true,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  check ((role = 'founder' and church_id is null)
      or (role <> 'founder' and church_id is not null))
);
create index if not exists fund_accounts_church_idx
  on public.fund_accounts (church_id);
-- مستقبِل واحد لكل كنيسة، ومؤسس واحد للتطبيق
create unique index if not exists fund_one_owner_per_church
  on public.fund_accounts (church_id) where role = 'owner';
create unique index if not exists fund_one_founder
  on public.fund_accounts ((role)) where role = 'founder';

-- 3) الجلسات: تجزئة رمز الجلسة فقط. الخروج الصريح يحذف الصف فيُلغى فورًا.
create table if not exists public.fund_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  account_id text not null references public.fund_accounts (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists fund_sessions_account_idx
  on public.fund_sessions (account_id);

-- 4) بيانات صندوق كل كنيسة: صف مستقل معزول، بلا حسابات ولا رموز
--    (الحسابات خادمية في fund_accounts)، ورقم نسخة لمنع الكتابة العمياء.
create table if not exists public.fund_church_data (
  church_id text primary key references public.fund_churches (id) on delete cascade,
  data jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text references public.fund_accounts (id)
);

-- 5) روابط إعداد لمرة واحدة: تجزئة الرابط فقط، تنتهي بعد أول استعمال/24 ساعة.
create table if not exists public.fund_setup_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  account_id text not null references public.fund_accounts (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists fund_setup_account_idx
  on public.fund_setup_tokens (account_id);

-- 6) النسخة المنشورة: الإصدار المحمي ٣ هو الأحدث والحد الأدنى معًا،
--    فأقدم منه لا يفتح البيانات. القادم ٤ ثم ٥ مع كل تحديث.
create table if not exists public.fund_app_version (
  id text primary key check (id = 'main'),
  version_code integer not null check (version_code > 0),
  version_name text not null,
  notes_ar text not null default '',
  min_version_code integer not null default 3 check (min_version_code > 0),
  apk_path text not null,
  updated_at timestamptz not null default now(),
  check (min_version_code <= version_code)
);
insert into public.fund_app_version
  (id, version_code, version_name, notes_ar, min_version_code, apk_path)
values ('main', 3, '3',
  'الإصدار ٣: نسخة محمية بأعلى حماية. دخول برقم تعريف ورمز يختاره كل واحد بنفسه، وتنزيل محمي بعد الدخول، وبيانات كل كنيسة مغلقة حتى على المؤسس بعد تسليمها.',
  3, 'fund-churches-v3.apk')
on conflict (id) do nothing;

-- 7) قفل RLS: تفعيل بلا أي سياسة سماح + سحب الصلاحيات.
alter table public.fund_churches enable row level security;
alter table public.fund_accounts enable row level security;
alter table public.fund_sessions enable row level security;
alter table public.fund_church_data enable row level security;
alter table public.fund_setup_tokens enable row level security;
alter table public.fund_app_version enable row level security;

revoke all on public.fund_churches from anon, authenticated;
revoke all on public.fund_accounts from anon, authenticated;
revoke all on public.fund_sessions from anon, authenticated;
revoke all on public.fund_church_data from anon, authenticated;
revoke all on public.fund_setup_tokens from anon, authenticated;
revoke all on public.fund_app_version from anon, authenticated;

-- 8) مخزن خاص لملفات APK: لا رابط عام أبدًا، التنزيل برابط موقّع بعد الدخول.
insert into storage.buckets (id, name, public)
values ('fund-apk', 'fund-apk', false)
on conflict (id) do update set public = false;

-- 9) إتمام إعداد لمرة واحدة ذرّيًا: إبطال الرابط وحفظ تجزئة الرمز معًا.
create or replace function public.fund_complete_setup(
  p_token_hash text, p_pin_hash text)
returns table (id text, display_name text, role text, church_id text)
language plpgsql security definer set search_path = public
as $$
declare v_token public.fund_setup_tokens%rowtype;
begin
  if p_pin_hash !~ '^pbkdf2\$[0-9]+\$[0-9a-f]+\$[0-9a-f]{64}$' then return; end if;
  select * into v_token from public.fund_setup_tokens
   where token_hash = p_token_hash for update;
  if not found or v_token.used_at is not null or v_token.expires_at <= now() then
    return;
  end if;
  update public.fund_accounts
     set pin_hash = p_pin_hash, is_active = true,
         failed_attempts = 0, locked_until = null
   where fund_accounts.id = v_token.account_id;
  if not found then return; end if;
  update public.fund_setup_tokens set used_at = now()
   where token_hash = p_token_hash;
  return query
    select a.id, a.display_name, a.role, a.church_id
      from public.fund_accounts a where a.id = v_token.account_id;
end $$;
revoke all on function public.fund_complete_setup(text, text)
  from public, anon, authenticated;
grant execute on function public.fund_complete_setup(text, text) to service_role;

-- 10) إنشاء كنيسة + مستقبِل مدعو + رابط إعداد ذرّيًا (المؤسس وحده عبر الوسيط).
create or replace function public.fund_create_church(
  p_church jsonb, p_owner jsonb, p_token_hash text, p_expires_at timestamptz)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from public.fund_accounts where id = p_owner->>'id')
     or exists (select 1 from public.fund_churches
                 where link_slug = p_church->>'linkSlug') then
    return null;
  end if;
  insert into public.fund_churches
    (id, country, city, church_name, owner_name, owner_account_id,
     link_slug, church_code, is_active)
  values (p_church->>'id', coalesce(p_church->>'country',''),
          coalesce(p_church->>'city',''), p_church->>'churchName',
          p_church->>'ownerName', p_owner->>'id', p_church->>'linkSlug',
          coalesce(p_church->>'churchCode',''), true);
  insert into public.fund_accounts (id, display_name, role, church_id, pin_hash)
  values (p_owner->>'id', p_owner->>'displayName', 'owner', p_church->>'id', '');
  insert into public.fund_setup_tokens (token_hash, account_id, expires_at)
  values (p_token_hash, p_owner->>'id', p_expires_at);
  -- صف بيانات فارغ بشكل الصندوق الصحيح حتى أول دخول للمستقبِل
  insert into public.fund_church_data (church_id, data, revision)
  values (p_church->>'id',
    jsonb_build_object(
      'transactions', '[]'::jsonb, 'debts', '[]'::jsonb,
      'deletedTransactions', '[]'::jsonb, 'deletedDebts', '[]'::jsonb,
      'pushRequests', '[]'::jsonb, 'auditLog', '[]'::jsonb,
      'settings', jsonb_build_object(
        'churchName', p_church->>'churchName', 'treasurerName', '',
        'usdBuy', 0, 'usdSell', 0, 'eurRate', 0,
        'usdRateMode', 'auto', '_u', null)),
    1);
  return p_church->>'id';
end $$;
revoke all on function public.fund_create_church(jsonb, jsonb, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.fund_create_church(jsonb, jsonb, text, timestamptz)
  to service_role;

-- 11) دعوة عضو ذرّيًا + إعادة ضبط إعداد (تميت الروابط القديمة والجلسات).
create or replace function public.fund_create_member_invite(
  p_account jsonb, p_token_hash text, p_expires_at timestamptz)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if (p_account->>'role') not in ('treasurer','pastor','assistant') then
    return null;  -- المستقبِل يدعو أعضاء فقط، خادميًا أيضًا
  end if;
  if exists (select 1 from public.fund_accounts where id = p_account->>'id') then
    return null;
  end if;
  insert into public.fund_accounts (id, display_name, role, church_id, pin_hash)
  values (p_account->>'id', p_account->>'displayName', p_account->>'role',
          p_account->>'churchId', '');
  insert into public.fund_setup_tokens (token_hash, account_id, expires_at)
  values (p_token_hash, p_account->>'id', p_expires_at);
  return p_account->>'id';
end $$;
revoke all on function public.fund_create_member_invite(jsonb, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.fund_create_member_invite(jsonb, text, timestamptz)
  to service_role;

create or replace function public.fund_reset_setup(
  p_account_id text, p_token_hash text, p_expires_at timestamptz)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.fund_accounts where id = p_account_id) then
    return false;
  end if;
  delete from public.fund_setup_tokens
   where account_id = p_account_id and used_at is null;
  delete from public.fund_sessions where account_id = p_account_id;
  update public.fund_accounts
     set pin_hash = '', failed_attempts = 0, locked_until = null, is_active = true
   where id = p_account_id;
  insert into public.fund_setup_tokens (token_hash, account_id, expires_at)
  values (p_token_hash, p_account_id, p_expires_at);
  return true;
end $$;
revoke all on function public.fund_reset_setup(text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.fund_reset_setup(text, text, timestamptz)
  to service_role;

-- 12) استعادة نسخة المؤسس المشفّرة ذرّيًا: تستبدل الكنائس والحسابات
--     والبيانات بما في النسخة، وتميت كل الجلسات وروابط الإعداد.
--     الحمولة تصل مفكوكة التشفير داخل الخادم وحده، ولا تُعاد لأي عميل.
create or replace function public.fund_import_all(p_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_churches integer; v_accounts integer;
begin
  if jsonb_typeof(p_payload->'churches') <> 'array'
     or jsonb_typeof(p_payload->'accounts') <> 'array'
     or jsonb_typeof(p_payload->'churchData') <> 'array' then
    raise exception 'bad backup payload';
  end if;
  -- لا رمز واضح في نسخة مستعادة أبدًا
  if exists (
    select 1 from jsonb_array_elements(p_payload->'accounts') a
     where coalesce(a->>'pinHash','') <> ''
       and (a->>'pinHash') !~ '^pbkdf2\$[0-9]+\$[0-9a-f]+\$[0-9a-f]{64}$'
  ) then
    raise exception 'plaintext pin in backup';
  end if;
  delete from public.fund_sessions;
  delete from public.fund_setup_tokens;
  delete from public.fund_church_data;
  delete from public.fund_accounts;
  delete from public.fund_churches;
  insert into public.fund_churches
    (id, country, city, church_name, owner_name, owner_account_id,
     link_slug, church_code, is_active, created_at)
  select c->>'id', coalesce(c->>'country',''), coalesce(c->>'city',''),
         c->>'churchName', c->>'ownerName', c->>'ownerAccountId',
         c->>'linkSlug', coalesce(c->>'churchCode',''),
         coalesce((c->>'isActive')::boolean, true),
         coalesce((c->>'createdAt')::timestamptz, now())
    from jsonb_array_elements(p_payload->'churches') c;
  insert into public.fund_accounts
    (id, display_name, role, church_id, pin_hash, is_active)
  select a->>'id', a->>'displayName', a->>'role',
         nullif(a->>'churchId',''), coalesce(a->>'pinHash',''),
         coalesce((a->>'isActive')::boolean, true)
    from jsonb_array_elements(p_payload->'accounts') a;
  insert into public.fund_church_data (church_id, data, revision, updated_by)
  select d->>'churchId', d->'data',
         greatest(coalesce((d->>'revision')::bigint, 1), 1),
         nullif(d->>'updatedBy','')
    from jsonb_array_elements(p_payload->'churchData') d
   where exists (select 1 from public.fund_churches fc
                  where fc.id = d->>'churchId');
  select count(*) into v_churches from public.fund_churches;
  select count(*) into v_accounts from public.fund_accounts;
  return jsonb_build_object('churches', v_churches, 'accounts', v_accounts);
end $$;
revoke all on function public.fund_import_all(jsonb)
  from public, anon, authenticated;
grant execute on function public.fund_import_all(jsonb) to service_role;

commit;

-- من هجرة 0002: إنشاء جدول fund_migration_report فقط (بقية نقل legacy لا تُنفَّذ هنا).
begin;
create table if not exists public.fund_migration_report (
  old_code text not null,
  new_account_id text not null,
  display_name text not null default '',
  role text not null default '',
  church_name text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (old_code, new_account_id, church_name)
);
alter table public.fund_migration_report enable row level security;
revoke all on public.fund_migration_report from anon, authenticated;
commit;

-- صندوق الكنيسة للكنائس — تشديد حماية: قفل دخول ذرّي وإلغاء شامل عند
-- إعادة ضبط الرمز. يُشغَّل بعد 20261231000001 و20261231000002، وقبل نشر
-- نسخة fund-gateway الجديدة (الوسيط الجديد ينادي fund_claim_login_attempt).
-- آمن لإعادة التشغيل (create or replace).

begin;

-- 1) حجز محاولة دخول ذرّيًا: قفل صف الحساب (for update) ثم عدّ المحاولة
--    وتحديد القفل في العملية نفسها، قبل التحقق البطيء من الرمز في
--    الوسيط. المحاولات المتوازية تتسلسل على الصف فلا تتجاوز الحد أبدًا،
--    والمحاولة التي تبلغ الحد تُقفل الحساب ربع ساعة (تُفحص هي نفسها،
--    وما بعدها يُرفض allowed=false دون فحص رمز).
create or replace function public.fund_claim_login_attempt(
  p_account_id text, p_max_attempts integer, p_lock_minutes integer)
returns table (allowed boolean, failed_attempts integer, locked_until timestamptz)
language plpgsql security definer set search_path = public
as $$
declare
  v public.fund_accounts%rowtype;
  v_attempts integer;
  v_locked timestamptz;
begin
  select * into v from public.fund_accounts
   where id = p_account_id for update;
  if not found or not v.is_active or v.pin_hash = '' then
    return query select false, coalesce(v.failed_attempts, 0), v.locked_until;
    return;
  end if;
  if v.locked_until is not null and v.locked_until > now() then
    return query select false, v.failed_attempts, v.locked_until;
    return;
  end if;
  -- قفل منتهٍ: العدّ يبدأ من جديد بهذه المحاولة
  v_attempts := case when v.locked_until is not null then 1
                     else v.failed_attempts + 1 end;
  v_locked := case when v_attempts >= greatest(p_max_attempts, 1)
                   then now() + make_interval(mins => greatest(p_lock_minutes, 1))
                   else null end;
  update public.fund_accounts
     set failed_attempts = v_attempts, locked_until = v_locked
   where id = p_account_id;
  return query select true, v_attempts, v_locked;
end $$;
revoke all on function public.fund_claim_login_attempt(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.fund_claim_login_attempt(text, integer, integer)
  to service_role;

-- 2) إتمام الإعداد يقتل كل ما سبقه: أي رابط إعداد آخر غير مستعمل لنفس
--    الحساب يموت، وكل جلسات الحساب السابقة تُلغى، فلا يبقى إلا الرمز
--    الجديد الذي اختاره صاحبه الآن والجلسة التي تُنشأ بعده.
create or replace function public.fund_complete_setup(
  p_token_hash text, p_pin_hash text)
returns table (id text, display_name text, role text, church_id text)
language plpgsql security definer set search_path = public
as $$
declare v_token public.fund_setup_tokens%rowtype;
begin
  if p_pin_hash !~ '^pbkdf2\$[0-9]+\$[0-9a-f]+\$[0-9a-f]{64}$' then return; end if;
  select * into v_token from public.fund_setup_tokens
   where token_hash = p_token_hash for update;
  if not found or v_token.used_at is not null or v_token.expires_at <= now() then
    return;
  end if;
  update public.fund_accounts
     set pin_hash = p_pin_hash, is_active = true,
         failed_attempts = 0, locked_until = null
   where fund_accounts.id = v_token.account_id;
  if not found then return; end if;
  update public.fund_setup_tokens set used_at = now()
   where token_hash = p_token_hash;
  delete from public.fund_setup_tokens
   where account_id = v_token.account_id and used_at is null;
  delete from public.fund_sessions where account_id = v_token.account_id;
  return query
    select a.id, a.display_name, a.role, a.church_id
      from public.fund_accounts a where a.id = v_token.account_id;
end $$;
revoke all on function public.fund_complete_setup(text, text)
  from public, anon, authenticated;
grant execute on function public.fund_complete_setup(text, text) to service_role;

-- 3) إعادة ضبط الإعداد (رابط جديد) كما في 0001 مع تأكيد صريح: الروابط
--    القديمة غير المستعملة والجلسات والرمز القديم تموت كلها ذرّيًا قبل
--    زرع الرابط الجديد وحده.
create or replace function public.fund_reset_setup(
  p_account_id text, p_token_hash text, p_expires_at timestamptz)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  perform 1 from public.fund_accounts where id = p_account_id for update;
  if not found then return false; end if;
  delete from public.fund_setup_tokens
   where account_id = p_account_id and used_at is null;
  delete from public.fund_sessions where account_id = p_account_id;
  update public.fund_accounts
     set pin_hash = '', failed_attempts = 0, locked_until = null, is_active = true
   where id = p_account_id;
  insert into public.fund_setup_tokens (token_hash, account_id, expires_at)
  values (p_token_hash, p_account_id, p_expires_at);
  return true;
end $$;
revoke all on function public.fund_reset_setup(text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.fund_reset_setup(text, text, timestamptz)
  to service_role;

commit;
