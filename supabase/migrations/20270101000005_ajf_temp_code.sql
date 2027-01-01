-- عند قدمي يسوع للكنائس — الرمز المؤقت الحرفي من المؤسس وحده
-- يُلصق بعد الترحيلات 0001–0004 وقبل نشر الوسيط الجديد (انظر DEPLOY-AR.md).
-- المؤسس صموئيل وحده يصدر رمزًا مؤقتًا حرفيًا للراعي (وللعضو عند الحاجة):
-- يظهر مرة واحدة عند الإصدار، يُحفظ مجزّأ PBKDF2 فقط في pin_hash مع علم
-- pin_is_temporary وانتهاء واضح (72 ساعة)، وإصدار جديد يستبدله ويلغي كل
-- جلسات الحساب. الدخول به يعطي جلسة مقيدة لا تفتح بيانات ولا تنزيلًا حتى
-- يعيّن صاحبه رمزه الشخصي بنفسه، وبعدها يموت المؤقت ولا يعمل ثانية.
-- روابط الإعداد القديمة ملغاة: تُحذف كلها وتُسحب صلاحيات دوالها.

alter table public.ajf_accounts
  add column if not exists pin_is_temporary boolean not null default false,
  add column if not exists temp_expires_at timestamptz;

-- المؤقت له انتهاء دائمًا، والشخصي لا انتهاء له؛ والمؤسس لا رمز مؤقت له
alter table public.ajf_accounts
  drop constraint if exists ajf_accounts_temp_code_check;
alter table public.ajf_accounts
  add constraint ajf_accounts_temp_code_check check (
    (pin_is_temporary and temp_expires_at is not null and scope = 'church')
    or (not pin_is_temporary and temp_expires_at is null)
  );

-- إلغاء روابط الإعداد القديمة نهائيًا
delete from public.ajf_setup_tokens;
revoke all on function public.ajf_create_setup_token(
  text, text, text, text, text, text, text, text, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.ajf_complete_setup(text, text)
  from public, anon, authenticated, service_role;

-- إصدار رمز مؤقت ذرّي: إنشاء الحساب أو استبدال رمزه الحالي بالمؤقت،
-- تصفير المحاولات والقفل، وإلغاء كل جلساته — فلا يبقى مؤقت قديم ولا
-- جلسة سابقة تعمل بعد الإصدار.
create or replace function public.ajf_issue_temp_code(
  p_account_id text, p_church_id text, p_code text, p_display_name text,
  p_role text, p_pin_hash text, p_temp_expires_at timestamptz)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_pin_hash !~ '^pbkdf2\$[0-9]+\$[0-9a-f]+\$[0-9a-f]{64}$' then
    return false;
  end if;
  if p_role not in ('pastor', 'member') then
    return false;
  end if;
  if p_account_id <> 'church:' || p_church_id || ':' || p_code then
    return false;
  end if;
  if not exists (select 1 from public.ajf_churches where id = p_church_id) then
    return false;
  end if;
  insert into public.ajf_accounts
    (id, scope, church_id, code, display_name, role, pin_hash,
     pin_is_temporary, temp_expires_at)
  values (p_account_id, 'church', p_church_id, p_code, p_display_name,
          p_role, p_pin_hash, true, p_temp_expires_at)
  on conflict on constraint ajf_accounts_pkey do update
    set display_name = excluded.display_name,
        role = excluded.role,
        pin_hash = excluded.pin_hash,
        pin_is_temporary = true,
        temp_expires_at = excluded.temp_expires_at,
        is_active = true,
        failed_attempts = 0,
        locked_until = null
    where public.ajf_accounts.church_id = excluded.church_id
      and public.ajf_accounts.code = excluded.code;
  if not found then
    return false;
  end if;
  delete from public.ajf_sessions s where s.account_id = p_account_id;
  return true;
exception when unique_violation then
  return false;
end $$;
revoke all on function public.ajf_issue_temp_code(
  text, text, text, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.ajf_issue_temp_code(
  text, text, text, text, text, text, timestamptz)
  to service_role;

-- تعيين الرمز الشخصي ذرّي: لا ينجح إلا إن بقي الحساب على نفس تجزئة
-- المؤقت ولم تنتهِ مهلته، فيموت المؤقت في نفس العملية. محاولة ثانية
-- بنفس المؤقت لا تجد علمًا مؤقتًا فتُرفض.
create or replace function public.ajf_complete_temp_pin(
  p_account_id text, p_expected_pin_hash text, p_new_pin_hash text)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_new_pin_hash !~ '^pbkdf2\$[0-9]+\$[0-9a-f]+\$[0-9a-f]{64}$' then
    return false;
  end if;
  update public.ajf_accounts
     set pin_hash = p_new_pin_hash,
         pin_is_temporary = false,
         temp_expires_at = null,
         failed_attempts = 0,
         locked_until = null
   where id = p_account_id
     and pin_is_temporary
     and temp_expires_at > now()
     and pin_hash = p_expected_pin_hash;
  return found;
end $$;
revoke all on function public.ajf_complete_temp_pin(text, text, text)
  from public, anon, authenticated;
grant execute on function public.ajf_complete_temp_pin(text, text, text)
  to service_role;
