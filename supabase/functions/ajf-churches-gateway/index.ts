// ajf-churches-gateway — نقطة تشغيل Supabase Edge Function
// تصل منطق handler.ts بقاعدة البيانات بمفتاح الخادم (service_role) الذي
// يبقى داخل الخادم. تُنشر مع --no-verify-jwt لأن الدخول برقم تعريف + رمز
// وجلسة خاصة بنا، لا بحسابات Supabase Auth.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createHandler, type GatewayDb, type GatewayStorage } from "./handler.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } },
);

const ACC = "id, scope, church_id, code, display_name, role, pin_hash, is_active, failed_attempts, locked_until, pin_is_temporary, temp_expires_at";
const CH = "id, slug, country, city, church_name, pastor_name, pastor_code, church_code, active, created_at, updated_at";
function mapAccount(d: any) {
  return d ? {
    id: d.id, scope: d.scope, churchId: d.church_id, code: d.code,
    displayName: d.display_name, role: d.role, pinHash: d.pin_hash,
    isActive: d.is_active, failedAttempts: d.failed_attempts, lockedUntil: d.locked_until,
    pinIsTemporary: !!d.pin_is_temporary, tempExpiresAt: d.temp_expires_at,
  } : null;
}
function mapChurch(d: any) {
  return d ? {
    id: d.id, slug: d.slug, country: d.country, city: d.city, churchName: d.church_name,
    pastorName: d.pastor_name, pastorCode: d.pastor_code, churchCode: d.church_code,
    active: d.active, createdAt: d.created_at, updatedAt: d.updated_at,
  } : null;
}
function churchRow(c: any) {
  return {
    id: c.id, slug: c.slug, country: c.country, city: c.city, church_name: c.churchName,
    pastor_name: c.pastorName, pastor_code: c.pastorCode, church_code: c.churchCode,
    active: c.active, updated_at: c.updatedAt ?? new Date().toISOString(),
  };
}

const db: GatewayDb = {
  async getAccount(id) {
    const { data } = await supabase.from("ajf_accounts").select(ACC).eq("id", id).maybeSingle();
    return mapAccount(data);
  },
  async findFounder() {
    const { data } = await supabase.from("ajf_accounts").select(ACC)
      .eq("scope", "founder").limit(1).maybeSingle();
    return mapAccount(data);
  },
  async findChurchAccount(churchId, code) {
    const { data } = await supabase.from("ajf_accounts").select(ACC)
      .eq("church_id", churchId).eq("code", code).maybeSingle();
    return mapAccount(data);
  },
  async createAccount(a) {
    const { error } = await supabase.from("ajf_accounts").insert({
      id: a.id, scope: a.scope, church_id: a.churchId, code: a.code,
      display_name: a.displayName, role: a.role, pin_hash: a.pinHash, is_active: a.isActive,
      pin_is_temporary: !!a.pinIsTemporary, temp_expires_at: a.tempExpiresAt ?? null,
    });
    return !error;
  },
  async updateAccountPin(id, pinHash) {
    await supabase.from("ajf_accounts").update({ pin_hash: pinHash }).eq("id", id);
  },
  async recordLoginFailure(id, maxAttempts, lockUntil) {
    // ذرّي في القاعدة: زيادة العداد والقفل عند الحدّ بعملية واحدة
    const { data, error } = await supabase.rpc("ajf_record_login_failure", {
      p_account_id: id, p_max_attempts: maxAttempts, p_lock_until: lockUntil,
    });
    if (error || !data || !data.length) return null;
    return { failedAttempts: data[0].failed_attempts, lockedUntil: data[0].locked_until };
  },
  async recordLoginSuccess(id) {
    const { data, error } = await supabase.rpc("ajf_record_login_success", {
      p_account_id: id,
    });
    return !error && data === true;
  },
  async createSession(row) {
    await supabase.from("ajf_sessions").insert({
      token_hash: row.tokenHash, account_id: row.accountId, expires_at: row.expiresAt,
    });
  },
  async getSession(tokenHash) {
    const { data } = await supabase.from("ajf_sessions")
      .select("token_hash, account_id, expires_at").eq("token_hash", tokenHash).maybeSingle();
    return data ? { tokenHash: data.token_hash, accountId: data.account_id, expiresAt: data.expires_at } : null;
  },
  async deleteSession(tokenHash) {
    await supabase.from("ajf_sessions").delete().eq("token_hash", tokenHash);
  },
  async deleteAccountSessions(accountId) {
    await supabase.from("ajf_sessions").delete().eq("account_id", accountId);
  },
  async deleteOtherSessions(accountId, exceptTokenHash) {
    await supabase.from("ajf_sessions").delete()
      .eq("account_id", accountId).neq("token_hash", exceptTokenHash);
  },
  async listChurches() {
    const { data } = await supabase.from("ajf_churches").select(CH).order("created_at");
    return (data ?? []).map(mapChurch);
  },
  async getChurch(id) {
    const { data } = await supabase.from("ajf_churches").select(CH).eq("id", id).maybeSingle();
    return mapChurch(data);
  },
  async getChurchBySlug(slug) {
    const { data } = await supabase.from("ajf_churches").select(CH).eq("slug", slug).maybeSingle();
    return mapChurch(data);
  },
  async getChurchByCode(churchCode) {
    const { data } = await supabase.from("ajf_churches").select(CH)
      .eq("church_code", churchCode).maybeSingle();
    return mapChurch(data);
  },
  async getChurchByPastorCode(code) {
    const { data } = await supabase.from("ajf_churches").select(CH)
      .eq("pastor_code", code).maybeSingle();
    return mapChurch(data);
  },
  async createChurch(c, seedData) {
    const { error } = await supabase.from("ajf_churches").insert(churchRow(c));
    if (error) return false;
    const { error: dataError } = await supabase.from("ajf_church_data")
      .insert({ church_id: c.id, data: seedData, revision: 1 });
    if (dataError) {
      await supabase.from("ajf_churches").delete().eq("id", c.id);
      return false;
    }
    return true;
  },
  async updateChurchMeta(c) {
    const { error } = await supabase.from("ajf_churches").update(churchRow(c)).eq("id", c.id);
    return !error;
  },
  async deleteChurch(id) {
    // الحذف من السجل يحذف بيانات الكنيسة وحساباتها وجلساتها (cascade)
    await supabase.from("ajf_churches").delete().eq("id", id);
  },
  async getChurchData(churchId) {
    const { data } = await supabase.from("ajf_church_data")
      .select("church_id, data, revision, updated_at, updated_by")
      .eq("church_id", churchId).maybeSingle();
    return data ? {
      churchId: data.church_id, data: data.data, revision: data.revision,
      updatedAt: data.updated_at, updatedBy: data.updated_by,
    } : null;
  },
  async saveChurchData(churchId, data, accountId) {
    const { data: saved, error } = await supabase.rpc("ajf_save_church_data", {
      p_church_id: churchId, p_data: data, p_account_id: accountId,
    });
    if (error || !saved || !saved.length) return null;
    const row = saved[0];
    return {
      churchId, data, revision: row.revision,
      updatedAt: row.updated_at, updatedBy: accountId,
    };
  },
  async getVersion() {
    const { data } = await supabase.from("ajf_app_version")
      .select("version_code, version_name, notes_ar, min_version_code, apk_path")
      .eq("id", "main").maybeSingle();
    return data ? {
      versionCode: data.version_code, versionName: data.version_name,
      notesAr: data.notes_ar, minVersionCode: data.min_version_code, apkPath: data.apk_path,
    } : null;
  },
  async issueTempCode(a, tempExpiresAt) {
    // ذرّي في القاعدة: استبدال أي رمز سابق وإلغاء كل جلسات الحساب
    const { data, error } = await supabase.rpc("ajf_issue_temp_code", {
      p_account_id: a.id, p_church_id: a.churchId, p_code: a.code,
      p_display_name: a.displayName, p_role: a.role, p_pin_hash: a.pinHash,
      p_temp_expires_at: tempExpiresAt,
    });
    return !error && data === true;
  },
  async completeTempPin(accountId, expectedPinHash, newPinHash) {
    const { data, error } = await supabase.rpc("ajf_complete_temp_pin", {
      p_account_id: accountId, p_expected_pin_hash: expectedPinHash,
      p_new_pin_hash: newPinHash,
    });
    return !error && data === true;
  },
};

const storage: GatewayStorage = {
  async createSignedUrl(path, expiresInSeconds) {
    const { data, error } = await supabase.storage
      .from("ajf-churches-apk").createSignedUrl(path, expiresInSeconds);
    return error || !data ? null : data.signedUrl;
  },
};

const handle = createHandler({
  db, storage,
  env: {
    allowedOrigin: Deno.env.get("ALLOWED_ORIGIN") ?? undefined,
    oneSignalAppId: Deno.env.get("ONESIGNAL_APP_ID") ?? undefined,
    oneSignalRestApiKey: Deno.env.get("ONESIGNAL_REST_API_KEY") ?? undefined,
    founderContactPhone: Deno.env.get("FOUNDER_CONTACT_PHONE") ?? undefined,
  },
});

Deno.serve(handle);
