// fund-gateway deploy 2027-01-01
// fund-gateway — نقطة تشغيل Supabase Edge Function
// تصل منطق handler.ts بقاعدة البيانات بمفتاح الخادم (service_role) الذي
// يبقى داخل الخادم ولا يصل إلى أي جهاز أو صفحة. تُنشر مع إيقاف التحقق
// الافتراضي من JWT (--no-verify-jwt) لأن الدخول هنا برقم تعريف + رمز
// وجلسة خاصة بنا، لا بحسابات Supabase Auth.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  createHandler, type Account, type Church, type GatewayDb, type GatewayStorage,
} from "./handler.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } },
);

// deno-lint-ignore no-explicit-any
function toAccount(r: any): Account {
  return {
    id: r.id, displayName: r.display_name, role: r.role, churchId: r.church_id,
    pinHash: r.pin_hash ?? "", isActive: r.is_active,
    failedAttempts: r.failed_attempts, lockedUntil: r.locked_until,
  };
}
// deno-lint-ignore no-explicit-any
function toChurch(r: any): Church {
  return {
    id: r.id, country: r.country, city: r.city, churchName: r.church_name,
    ownerName: r.owner_name, ownerAccountId: r.owner_account_id,
    linkSlug: r.link_slug, churchCode: r.church_code, isActive: r.is_active,
    createdAt: r.created_at,
  };
}
const ACCOUNT_COLS =
  "id, display_name, role, church_id, pin_hash, is_active, failed_attempts, locked_until";
const CHURCH_COLS =
  "id, country, city, church_name, owner_name, owner_account_id, link_slug, church_code, is_active, created_at";

const db: GatewayDb = {
  async getAccount(id) {
    const { data } = await supabase.from("fund_accounts")
      .select(ACCOUNT_COLS).eq("id", id).maybeSingle();
    return data ? toAccount(data) : null;
  },
  async claimLoginAttempt(id, maxAttempts, lockMinutes) {
    // ذرّي في SQL: العدّ والقفل في UPDATE واحد، لا قراءة ثم كتابة
    const { data, error } = await supabase.rpc("fund_claim_login_attempt", {
      p_account_id: id, p_max_attempts: maxAttempts, p_lock_minutes: lockMinutes,
    });
    if (error || !data || !data.length) {
      return { allowed: false, failedAttempts: maxAttempts, lockedUntil: null };
    }
    return {
      allowed: data[0].allowed === true,
      failedAttempts: data[0].failed_attempts,
      lockedUntil: data[0].locked_until,
    };
  },
  async resetLoginState(id) {
    await supabase.from("fund_accounts")
      .update({ failed_attempts: 0, locked_until: null }).eq("id", id);
  },
  async setPinHash(id, pinHash) {
    await supabase.from("fund_accounts").update({ pin_hash: pinHash }).eq("id", id);
  },
  async createSession(row) {
    await supabase.from("fund_sessions").insert({
      token_hash: row.tokenHash, account_id: row.accountId, expires_at: row.expiresAt,
    });
  },
  async getSession(tokenHash) {
    const { data } = await supabase.from("fund_sessions")
      .select("token_hash, account_id, expires_at").eq("token_hash", tokenHash).maybeSingle();
    return data
      ? { tokenHash: data.token_hash, accountId: data.account_id, expiresAt: data.expires_at }
      : null;
  },
  async deleteSession(tokenHash) {
    await supabase.from("fund_sessions").delete().eq("token_hash", tokenHash);
  },
  async deleteAccountSessions(accountId, exceptTokenHash) {
    let q = supabase.from("fund_sessions").delete().eq("account_id", accountId);
    if (exceptTokenHash) q = q.neq("token_hash", exceptTokenHash);
    await q;
  },
  async getVersion() {
    const { data } = await supabase.from("fund_app_version")
      .select("version_code, version_name, notes_ar, min_version_code, apk_path")
      .eq("id", "main").maybeSingle();
    return data ? {
      versionCode: data.version_code, versionName: data.version_name,
      notesAr: data.notes_ar, minVersionCode: data.min_version_code,
      apkPath: data.apk_path,
    } : null;
  },
  async getChurch(id) {
    const { data } = await supabase.from("fund_churches")
      .select(CHURCH_COLS).eq("id", id).maybeSingle();
    return data ? toChurch(data) : null;
  },
  async getChurchBySlug(slug) {
    const { data } = await supabase.from("fund_churches")
      .select(CHURCH_COLS).eq("link_slug", slug).maybeSingle();
    return data ? toChurch(data) : null;
  },
  async listChurches() {
    const { data } = await supabase.from("fund_churches")
      .select(CHURCH_COLS).order("created_at");
    return (data ?? []).map(toChurch);
  },
  async createChurchWithOwner(church, owner, setup) {
    const { data, error } = await supabase.rpc("fund_create_church", {
      p_church: church, p_owner: owner,
      p_token_hash: setup.tokenHash, p_expires_at: setup.expiresAt,
    });
    if (error || !data) return null;
    return await db.getChurch(church.id);
  },
  async updateChurchMeta(id, patch) {
    // deno-lint-ignore no-explicit-any
    const row: Record<string, any> = { updated_at: new Date().toISOString() };
    if (patch.country != null) row.country = patch.country;
    if (patch.city != null) row.city = patch.city;
    if (patch.churchName != null) row.church_name = patch.churchName;
    if (patch.ownerName != null) row.owner_name = patch.ownerName;
    if (patch.linkSlug != null) row.link_slug = patch.linkSlug;
    const { data, error } = await supabase.from("fund_churches")
      .update(row).eq("id", id).select(CHURCH_COLS).maybeSingle();
    if (error || !data) return null;
    // اسم المستقبِل يبقى متسقًا في حسابه أيضًا (بيانات وصفية من المؤسس)
    if (patch.ownerName != null) {
      await supabase.from("fund_accounts")
        .update({ display_name: patch.ownerName })
        .eq("id", data.owner_account_id);
    }
    return toChurch(data);
  },
  async setChurchActive(id, active) {
    const { data } = await supabase.from("fund_churches")
      .update({ is_active: active, updated_at: new Date().toISOString() })
      .eq("id", id).select("id").maybeSingle();
    return !!data;
  },
  async deleteChurch(id) {
    const { data } = await supabase.from("fund_churches")
      .delete().eq("id", id).select("id").maybeSingle();
    return !!data;
  },
  async getChurchData(churchId) {
    const { data } = await supabase.from("fund_church_data")
      .select("church_id, data, revision, updated_at, updated_by")
      .eq("church_id", churchId).maybeSingle();
    return data ? {
      churchId: data.church_id, data: data.data, revision: data.revision,
      updatedAt: data.updated_at, updatedBy: data.updated_by,
    } : null;
  },
  async saveChurchData(churchId, data, expectedRevision, accountId) {
    if (expectedRevision === 0) {
      const { data: inserted, error } = await supabase.from("fund_church_data")
        .insert({ church_id: churchId, data, revision: 1, updated_by: accountId })
        .select("church_id, data, revision, updated_at, updated_by").maybeSingle();
      if (error || !inserted) return null;
      return {
        churchId: inserted.church_id, data: inserted.data,
        revision: inserted.revision, updatedAt: inserted.updated_at,
        updatedBy: inserted.updated_by,
      };
    }
    const { data: updated } = await supabase.from("fund_church_data")
      .update({
        data, revision: expectedRevision + 1,
        updated_at: new Date().toISOString(), updated_by: accountId,
      })
      .eq("church_id", churchId).eq("revision", expectedRevision)
      .select("church_id, data, revision, updated_at, updated_by").maybeSingle();
    return updated ? {
      churchId: updated.church_id, data: updated.data,
      revision: updated.revision, updatedAt: updated.updated_at,
      updatedBy: updated.updated_by,
    } : null;
  },
  async listChurchAccounts(churchId) {
    const { data } = await supabase.from("fund_accounts")
      .select(ACCOUNT_COLS).eq("church_id", churchId).order("created_at");
    return (data ?? []).map(toAccount);
  },
  async listPendingSetup(churchId) {
    const accounts = await db.listChurchAccounts(churchId);
    const ids = accounts.map((a) => a.id);
    if (!ids.length) return [];
    const { data } = await supabase.from("fund_setup_tokens")
      .select("token_hash, account_id, expires_at, used_at")
      .in("account_id", ids).is("used_at", null)
      .gt("expires_at", new Date().toISOString());
    return (data ?? []).map((r) => {
      const a = accounts.find((x) => x.id === r.account_id);
      return {
        tokenHash: r.token_hash, accountId: r.account_id,
        displayName: a?.displayName ?? "", role: a?.role ?? "",
        churchId, churchName: "", expiresAt: r.expires_at, usedAt: r.used_at,
      };
    });
  },
  async createMemberInvite(account, setup) {
    const { data, error } = await supabase.rpc("fund_create_member_invite", {
      p_account: account, p_token_hash: setup.tokenHash,
      p_expires_at: setup.expiresAt,
    });
    if (error || !data) return null;
    return typeof data === "string" ? data : account.id;
  },
  async updateMember(id, patch) {
    // deno-lint-ignore no-explicit-any
    const row: Record<string, any> = {};
    if (patch.displayName != null) row.display_name = patch.displayName;
    if (patch.role != null) row.role = patch.role;
    if (patch.isActive != null) row.is_active = patch.isActive;
    if (!Object.keys(row).length) return false;
    const { data } = await supabase.from("fund_accounts")
      .update(row).eq("id", id).select("id").maybeSingle();
    return !!data;
  },
  async resetSetup(accountId, tokenHash, expiresAt) {
    const { data, error } = await supabase.rpc("fund_reset_setup", {
      p_account_id: accountId, p_token_hash: tokenHash, p_expires_at: expiresAt,
    });
    return !error && data === true;
  },
  async getSetupToken(tokenHash) {
    const { data } = await supabase.from("fund_setup_tokens")
      .select("token_hash, account_id, expires_at, used_at")
      .eq("token_hash", tokenHash).maybeSingle();
    if (!data) return null;
    const account = await db.getAccount(data.account_id);
    const church = account?.churchId ? await db.getChurch(account.churchId) : null;
    return {
      tokenHash: data.token_hash, accountId: data.account_id,
      displayName: account?.displayName ?? "", role: account?.role ?? "",
      churchId: account?.churchId ?? null,
      churchName: church?.churchName ?? "",
      expiresAt: data.expires_at, usedAt: data.used_at,
    };
  },
  async completeSetup(tokenHash, pinHash) {
    const { data, error } = await supabase.rpc("fund_complete_setup", {
      p_token_hash: tokenHash, p_pin_hash: pinHash,
    });
    if (error || !data || !data.length) return null;
    return await db.getAccount(data[0].id);
  },
  async exportAll() {
    const [churches, accounts, churchData] = await Promise.all([
      supabase.from("fund_churches").select(CHURCH_COLS),
      supabase.from("fund_accounts").select(ACCOUNT_COLS),
      supabase.from("fund_church_data")
        .select("church_id, data, revision, updated_at, updated_by"),
    ]);
    return {
      app: "amin-alsunduq-churches",
      exportedAt: new Date().toISOString(),
      stamp: "الإصدار ٣ · نحو خدمة أفضل · فكرة Samuel Samaan",
      churches: (churches.data ?? []).map(toChurch),
      accounts: (accounts.data ?? []).map(toAccount),
      churchData: (churchData.data ?? []).map((r) => ({
        churchId: r.church_id, data: r.data, revision: r.revision,
        updatedAt: r.updated_at, updatedBy: r.updated_by,
      })),
    };
  },
  async importAll(payload) {
    const { data, error } = await supabase.rpc("fund_import_all", {
      p_payload: payload,
    });
    if (error || !data) throw new Error("import failed");
    return { churches: data.churches ?? 0, accounts: data.accounts ?? 0 };
  },
};

const storage: GatewayStorage = {
  async createSignedUrl(path, expiresInSeconds) {
    const { data, error } = await supabase.storage
      .from("fund-apk").createSignedUrl(path, expiresInSeconds);
    if (error || !data) return null;
    return data.signedUrl;
  },
};

const handle = createHandler({
  db, storage,
  env: {
    allowedOrigin: Deno.env.get("ALLOWED_ORIGIN") ?? undefined,
    oneSignalAppId: Deno.env.get("ONESIGNAL_APP_ID") ?? undefined,
    oneSignalRestApiKey: Deno.env.get("ONESIGNAL_REST_API_KEY") ?? undefined,
    setupBaseUrl: Deno.env.get("SETUP_BASE_URL") ?? undefined,
    founderPhone: Deno.env.get("FOUNDER_PHONE") ?? undefined,
  },
});

Deno.serve(handle);
