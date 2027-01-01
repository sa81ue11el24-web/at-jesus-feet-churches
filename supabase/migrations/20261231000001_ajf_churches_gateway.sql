-- عند قدمي يسوع للكنائس — جداول الوسيط المحمي ومخزن APK الخاص
-- يُلصق مرة واحدة في SQL Editor بلوحة Supabase (انظر DEPLOY-AR.md).
-- لا وصول مباشر لأي جدول: لا anon ولا authenticated؛ الوصول الوحيد عبر
-- دالة ajf-churches-gateway بمفتاح الخادم بعد التحقق من الرقم والرمز والجلسة.

-- 1) الكنائس: بيانات وصفية يحددها المؤسس وحده (بلد/مدينة/اسم كنيسة/راعٍ/
--    رقم تعريفه/رابطها الخاص). لا رمز راعٍ ولا تجزئته هنا أبدًا.
create table if not exists public.ajf_churches (
  id text primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])?$'),
  country text not null,
  city text not null,
  church_name text not null,
  pastor_name text not null,
  pastor_code text not null unique,
  church_code text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) الحسابات: مؤسس واحد، وراعٍ وأعضاء لكل كنيسة. التجزئة PBKDF2 بملح،
--    أو sha256salt منقولة من النسخة القديمة تُرقّى عند أول دخول ناجح.
--    الشرط يمنع كتابة رمز واضح في هذا العمود بالخطأ.
create table if not exists public.ajf_accounts (
  id text primary key,  -- founder:<code> | church:<churchId>:<code>
  scope text not null check (scope in ('founder', 'church')),
  church_id text references public.ajf_churches (id) on delete cascade,
  code text not null,
  display_name text not null,
  role text not null check (role in ('founder', 'pastor', 'member')),
  pin_hash text not null check (
    pin_hash ~ '^pbkdf2\$[0-9]+\$[0-9a-f]+\$[0-9a-f]{64}$'
    or pin_hash ~ '^sha256salt\$[0-9a-f]+\$[0-9a-f]{64}$'
  ),
  is_active boolean not null default true,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  check ((scope = 'founder' and church_id is null and role = 'founder')
      or (scope = 'church' and church_id is not null and role in ('pastor', 'member'))),
  unique (church_id, code)
);
-- مؤسس واحد فقط على مستوى القاعدة
create unique index if not exists ajf_one_founder_idx
  on public.ajf_accounts (scope) where scope = 'founder';
-- راعٍ واحد لكل كنيسة
create unique index if not exists ajf_one_pastor_idx
  on public.ajf_accounts (church_id) where role = 'pastor';

-- 3) الجلسات: تجزئة رمز الجلسة فقط؛ الخروج الصريح يحذف الصف فيُلغى فورًا.
create table if not exists public.ajf_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  account_id text not null references public.ajf_accounts (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists ajf_sessions_account_idx on public.ajf_sessions (account_id);

-- 4) بيانات كل كنيسة: صف مستقل لكل كنيسة (عزل كامل)، بلا أي رمز أو تجزئة
--    داخله — الاعتماد في ajf_accounts وحده.
create table if not exists public.ajf_church_data (
  church_id text primary key references public.ajf_churches (id) on delete cascade,
  data jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- حفظ ذرّي يرفع رقم النسخة
create or replace function public.ajf_save_church_data(
  p_church_id text, p_data jsonb, p_account_id text)
returns table (revision bigint, updated_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  return query
  insert into public.ajf_church_data (church_id, data, revision, updated_at, updated_by)
  values (p_church_id, p_data, 1, now(), p_account_id)
  on conflict (church_id) do update
    set data = excluded.data,
        revision = public.ajf_church_data.revision + 1,
        updated_at = now(),
        updated_by = excluded.updated_by
  returning public.ajf_church_data.revision, public.ajf_church_data.updated_at;
end $$;
revoke all on function public.ajf_save_church_data(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.ajf_save_church_data(text, jsonb, text) to service_role;

-- 5) النسخة المنشورة: الإصدار ١ ثابت حتى يخبر جابر بتغييره.
--    رفع min_version_code يجعل الأقدم يتوقف عن قراءة البيانات وكتابتها.
create table if not exists public.ajf_app_version (
  id text primary key check (id = 'main'),
  version_code integer not null check (version_code > 0),
  version_name text not null,
  notes_ar text not null default '',
  min_version_code integer not null default 1 check (min_version_code > 0),
  apk_path text not null,
  updated_at timestamptz not null default now(),
  check (min_version_code <= version_code)
);

-- 6) قفل RLS تقييدي بلا أي سياسة سماح، وسحب الصلاحيات.
alter table public.ajf_churches enable row level security;
alter table public.ajf_accounts enable row level security;
alter table public.ajf_sessions enable row level security;
alter table public.ajf_church_data enable row level security;
alter table public.ajf_app_version enable row level security;
revoke all on public.ajf_churches from anon, authenticated;
revoke all on public.ajf_accounts from anon, authenticated;
revoke all on public.ajf_sessions from anon, authenticated;
revoke all on public.ajf_church_data from anon, authenticated;
revoke all on public.ajf_app_version from anon, authenticated;

-- 7) مخزن خاص لملفات APK: لا رابط عام أبدًا، والتنزيل برابط موقّع مؤقت
--    بعد تسجيل الدخول فقط عبر الوسيط.
insert into storage.buckets (id, name, public)
values ('ajf-churches-apk', 'ajf-churches-apk', false)
on conflict (id) do update set public = false;

-- 8) قفل الدخول الذرّي: زيادة عدّاد المحاولات الخاطئة والقفل عند الحدّ
--    في عملية واحدة مقفلة الصف، فالمحاولات المتوازية تُعدّ كلها ولا
--    تتجاوز الحدّ بقراءة قيمة قديمة. قفل قائم لا يُمدَّد ولا يُزاد عدّاده.
create or replace function public.ajf_record_login_failure(
  p_account_id text, p_max_attempts integer, p_lock_until timestamptz)
returns table (failed_attempts integer, locked_until timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  return query
  update public.ajf_accounts a
     set failed_attempts = case
           when a.locked_until is not null and a.locked_until > now()
             then a.failed_attempts
           else a.failed_attempts + 1 end,
         locked_until = case
           when a.locked_until is not null and a.locked_until > now()
             then a.locked_until
           when a.failed_attempts + 1 >= p_max_attempts
             then p_lock_until
           else null end
   where a.id = p_account_id
  returning a.failed_attempts, a.locked_until;
end $$;
revoke all on function public.ajf_record_login_failure(text, integer, timestamptz)
  from public, anon, authenticated;
grant execute on function public.ajf_record_login_failure(text, integer, timestamptz)
  to service_role;

-- تصفير العدّاد عند دخول ناجح، ويُرفض (false) إن قُفل الحساب أثناء
-- التحقق من الرمز بمحاولات متوازية، فلا تُفتح جلسة لحساب مقفل.
create or replace function public.ajf_record_login_success(p_account_id text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_locked timestamptz;
begin
  select locked_until into v_locked from public.ajf_accounts
   where id = p_account_id for update;
  if not found then
    return false;
  end if;
  if v_locked is not null and v_locked > now() then
    return false;
  end if;
  update public.ajf_accounts
     set failed_attempts = 0, locked_until = null
   where id = p_account_id;
  return true;
end $$;
revoke all on function public.ajf_record_login_success(text)
  from public, anon, authenticated;
grant execute on function public.ajf_record_login_success(text) to service_role;
