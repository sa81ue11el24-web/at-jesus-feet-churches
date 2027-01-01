// fund-gateway — منطق الوسيط الخادمي لتطبيق «صندوق الكنيسة للكنائس»
// الإصدار المحمي ٣ (الحالي المنشور ٢، والقادم ٤ مع كل تحديث).
// منطق صافٍ: كل الاعتماديات تُحقن من index.ts، فيُختبر بمحاكاة كاملة.
// القواعد:
//  - دخول برقم تعريف + رمز، التحقق مقابل تجزئة PBKDF2 بملح (لا رمز واضح أبدًا).
//  - جلسة عشوائية تُحفظ مجزّأة، والخروج الصريح يلغيها خادميًا فورًا.
//  - المؤسس صموئيل سمعان وحده «مشاركة التطبيق»: يحدد البلد والمدينة واسم
//    الكنيسة/الفعالية واسم المستقبِل ورقم تعريفه ورابطه الخاص. اسم الكنيسة
//    حصريًا منه. المستقبِل يختار رمزه بنفسه برابط إعداد لمرة واحدة.
//  - المستقبِل يدعو أعضاء كنيسته فقط (أمين صندوق/راعٍ/راعٍ مساعد) بروابط
//    إعداد لمرة واحدة يختار فيها كل واحد رمزه؛ لا يدعو مستقبِلًا/راعي كنيسة
//    أخرى ولا يمرّر التطبيق لكنيسة أخرى (رفض خادمي صريح).
//  - عزل كنائس خادمي: جلسة كنيسة لا تقرأ ولا تكتب بيانات غيرها.
//  - المؤسس لا يدخل بيانات أي كنيسة بعد التسليم: pull/push/members مرفوضة
//    له صراحة (403 founder_no_church_data). النسخة الاحتياطية عنده مشفّرة
//    على الخادم بكلمة سره، ولا يصله نص واضح أبدًا؛ الاستعادة مؤكدة صراحة.
//  - التنزيل محمي: رابط موقّع مؤقت (5 دقائق) من مخزن خاص، بعد الدخول فقط.
//  - version: رقم وملاحظات وminVersionCode فقط، بلا بيانات وبلا رابط تنزيل.
//  - أقدم من minVersionCode يُرفض في بيانات الكنيسة (426)؛ الدخول والتنزيل
//    يبقيان متاحين ليحدّث.
//  - كتابة الصندوق للمستقبِل وأمين الصندوق فقط خادميًا؛ الراعي والمساعد اطلاع.

export interface Account {
  id: string;
  displayName: string;
  role: string; // founder | owner | treasurer | pastor | assistant
  churchId: string | null;
  pinHash: string; // pbkdf2$<iterations>$<saltHex>$<hashHex> أو '' قبل الإعداد
  isActive: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
}
export interface Church {
  id: string;
  country: string;
  city: string;
  churchName: string;
  ownerName: string;
  ownerAccountId: string;
  linkSlug: string;
  churchCode: string;
  isActive: boolean;
  createdAt: string;
}
export interface SessionRow { tokenHash: string; accountId: string; expiresAt: string; }
export interface ChurchDataRow {
  churchId: string; data: unknown; revision: number;
  updatedAt: string; updatedBy: string | null;
}
export interface VersionRow {
  versionCode: number; versionName: string; notesAr: string;
  minVersionCode: number; apkPath: string;
}
export interface SetupTokenRow {
  tokenHash: string; accountId: string; displayName: string; role: string;
  churchId: string | null; churchName: string; expiresAt: string;
  usedAt: string | null;
}
export interface BackupPayload {
  app: string; exportedAt: string; stamp: string;
  churches: Church[]; accounts: Account[]; churchData: ChurchDataRow[];
}
export interface GatewayDb {
  getAccount(id: string): Promise<Account | null>;
  // حجز محاولة دخول ذرّيًا قبل التحقق من الرمز: زيادة العدّاد وفحص القفل
  // في عملية واحدة على الخادم، فالمحاولات المتوازية لا تتجاوز الحد أبدًا.
  // allowed=false يعني الحساب مقفل أصلًا فلا يُتحقق من الرمز.
  claimLoginAttempt(id: string, maxAttempts: number, lockMinutes: number):
    Promise<{ allowed: boolean; failedAttempts: number; lockedUntil: string | null }>;
  resetLoginState(id: string): Promise<void>;
  setPinHash(id: string, pinHash: string): Promise<void>;
  createSession(row: SessionRow): Promise<void>;
  getSession(tokenHash: string): Promise<SessionRow | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteAccountSessions(accountId: string, exceptTokenHash?: string): Promise<void>;
  getVersion(): Promise<VersionRow | null>;
  getChurch(id: string): Promise<Church | null>;
  getChurchBySlug(slug: string): Promise<Church | null>;
  listChurches(): Promise<Church[]>;
  // إنشاء كنيسة + حساب مستقبِل مدعو + رابط إعداد، ذرّيًا. null عند تعارض.
  createChurchWithOwner(church: Church, owner: Account,
    setup: { tokenHash: string; expiresAt: string }): Promise<Church | null>;
  updateChurchMeta(id: string, patch: Partial<Church>): Promise<Church | null>;
  setChurchActive(id: string, active: boolean): Promise<boolean>;
  deleteChurch(id: string): Promise<boolean>;
  getChurchData(churchId: string): Promise<ChurchDataRow | null>;
  saveChurchData(churchId: string, data: unknown, expectedRevision: number,
    accountId: string): Promise<ChurchDataRow | null>;
  listChurchAccounts(churchId: string): Promise<Account[]>;
  listPendingSetup(churchId: string): Promise<SetupTokenRow[]>;
  // دعوة عضو ذرّيًا (حساب مدعو + رابط إعداد). null عند تعارض الرقم.
  createMemberInvite(account: Account,
    setup: { tokenHash: string; expiresAt: string }): Promise<string | null>;
  updateMember(id: string, patch: { displayName?: string; role?: string; isActive?: boolean }): Promise<boolean>;
  // رابط إعداد جديد لحساب قائم (نسي رمزه): يميت القديم ويلغي جلساته.
  resetSetup(accountId: string, tokenHash: string, expiresAt: string): Promise<boolean>;
  getSetupToken(tokenHash: string): Promise<SetupTokenRow | null>;
  completeSetup(tokenHash: string, pinHash: string): Promise<Account | null>;
  exportAll(): Promise<BackupPayload>;
  importAll(payload: BackupPayload): Promise<{ churches: number; accounts: number }>;
}
export interface GatewayStorage {
  createSignedUrl(path: string, expiresInSeconds: number): Promise<string | null>;
}
export interface GatewayEnv {
  allowedOrigin?: string;
  oneSignalAppId?: string;
  oneSignalRestApiKey?: string;
  setupBaseUrl?: string; // صفحة رابط صندوق الكنيسة
  founderPhone?: string; // رقم تواصل المؤسس: سر خادمي، يُرسل بعد الدخول فقط
}
export interface GatewayDeps {
  db: GatewayDb; storage: GatewayStorage; env: GatewayEnv;
  fetchFn?: typeof fetch; now?: () => Date;
}

const SESSION_DAYS = 90;
const DOWNLOAD_TTL_SECONDS = 300;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const PBKDF2_ITERATIONS = 210000;
const PIN_MIN_LENGTH = 6;
const PIN_MAX_LENGTH = 64;
const MEMBER_ROLES = new Set(["treasurer", "pastor", "assistant"]);
const FORBIDDEN_DATA_KEYS = new Set([
  "pin", "password", "passwd", "secret", "apikey", "api_key",
  "sessiontoken", "session_token", "pin_hash", "pinhash", "pinsalt",
]);

const MSG = {
  badLogin: "رقم التعريف أو الرمز غير صحيح.",
  locked: "توقّف الدخول مؤقتًا بسبب محاولات خاطئة كثيرة. حاول بعد ربع ساعة.",
  needLogin: "يلزم تسجيل الدخول أولًا.",
  sessionExpired: "انتهت الجلسة. سجّل الدخول من جديد.",
  forcedUpdate: "هذه النسخة قديمة ولم تعد تعمل على البيانات. نزّل أحدث إصدار، فهو يستبدل النسخ قبله تمامًا.",
  conflict: "البيانات تغيّرت من جهاز آخر. حدّث ثم حاول من جديد.",
  plaintextForbidden: "ممنوع حفظ رمز أو كلمة سر بصورة واضحة داخل البيانات.",
  unknownAction: "طلب غير معروف.",
  badRequest: "طلب ناقص أو غير صحيح.",
  noVersion: "لا توجد نسخة منشورة بعد.",
  downloadUnavailable: "ملف التنزيل غير جاهز بعد. تواصل مع الأخ صموئيل سمعان.",
  pushNotConfigured:
    "إشعارات الأجهزة الأخرى غير مضبوطة على الخادم بعد، فلم يُرسل أي إشعار. يلزم قاعدة بيانات وخدمة دفع (OneSignal) مضبوطة في أسرار الخادم أولًا.",
  pushSent: "أُرسل إشعار الاختبار.",
  pushFailed: "تعذّر إرسال الإشعار من خدمة الإشعارات.",
  setupInvalid: "رابط الإعداد غير صالح أو انتهت مهلته أو استُعمل من قبل. اطلب رابطًا جديدًا ممن أرسله لك.",
  setupWeakPin: "اختر رمزًا من 6 خانات على الأقل، ولا تجعله خانة واحدة مكررة ولا تسلسلًا معروفًا مثل 123456.",
  setupDone: "تم إنشاء حسابك وحفظ رمزك الذي اخترته بنفسك. الرابط الذي استعملته لم يعد يعمل.",
  founderOnly: "هذا الخيار للمؤسس صموئيل سمعان وحده.",
  founderNoData: "بيانات الكنائس مغلقة على المؤسس بعد تسليمها، فلا يدخلها أحد حتى المؤسس.",
  ownerOnly: "هذا الخيار لمستقبِل الكنيسة وحده.",
  memberRoleForbidden: "المستقبِل يدعو أعضاء كنيسته فقط، ولا يدعو مستقبِلًا ولا يمرّر التطبيق لكنيسة أخرى.",
  churchInactive: "هذه الكنيسة أو الفعالية موقوفة حاليًا. تواصل مع الأخ صموئيل سمعان.",
  churchNotFound: "هذا الرابط الخاص لا يعود لكنيسة أو فعالية مفعّلة.",
  churchConflict: "رقم التعريف أو الرابط الخاص مستعمل من قبل. اختر غيرهما.",
  readOnly: "صفتك اطلاع فقط، فلا تقدر تسجيل أو تعديل حركات الصندوق.",
  badDataShape: "شكل بيانات الصندوق غير صحيح، فلم يُحفظ شيء.",
  backupWeak: "كلمة سر ملف النسخة قصيرة: 8 خانات على الأقل.",
  backupBadFile: "ملف النسخة غير صالح أو كلمة سره غير صحيحة، فلم يتغيّر شيء.",
  backupNeedConfirm: "الاستعادة تحتاج تأكيدًا صريحًا بعد رؤية الملخص.",
  pinChanged: "تم تغيير رمزك الشخصي.",
  wrongCurrentPin: "الرمز الحالي غير صحيح.",
};

// ---------- تشفير (WebCrypto: Deno وNode الحديث) ----------
function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return bytesToHex(new Uint8Array(d));
}
async function pbkdf2Hex(pin: string, saltHex: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: hexToBytes(saltHex), iterations }, key, 256);
  return bytesToHex(new Uint8Array(bits));
}
function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const parts = String(stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 10000) return false;
  return timingSafeEqualHex(await pbkdf2Hex(pin, parts[2], iterations), parts[3]);
}
export async function hashPin(pin: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const saltHex = bytesToHex(salt);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${saltHex}$${await pbkdf2Hex(pin, saltHex, PBKDF2_ITERATIONS)}`;
}
export function isAcceptablePin(pin: string): boolean {
  if (pin.length < PIN_MIN_LENGTH || pin.length > PIN_MAX_LENGTH) return false;
  if (/^(.)\1+$/.test(pin)) return false;
  const weak = new Set(["123456", "12345678", "87654321", "123456789", "password", "qwertyui"]);
  return !weak.has(pin.toLowerCase());
}
const DUMMY_HASH = "pbkdf2$210000$00000000000000000000000000000000$" +
  "0000000000000000000000000000000000000000000000000000000000000000";

function containsForbiddenKey(value: unknown, depth: number): boolean {
  if (depth > 14 || value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((v) => containsForbiddenKey(v, depth + 1));
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_DATA_KEYS.has(k.toLowerCase()) && v !== "" && v != null) return true;
    if (containsForbiddenKey(v, depth + 1)) return true;
  }
  return false;
}
// شكل بيانات صندوق كنيسة واحدة (بلا حسابات ولا رموز: الحسابات خادمية)
export function validFundData(d: unknown): boolean {
  if (!d || typeof d !== "object" || Array.isArray(d)) return false;
  const o = d as Record<string, unknown>;
  for (const k of ["transactions", "debts", "deletedTransactions", "deletedDebts",
    "pushRequests", "auditLog"]) {
    if (!Array.isArray(o[k])) return false;
  }
  if (!o.settings || typeof o.settings !== "object" || Array.isArray(o.settings)) return false;
  if ("accounts" in o || "owner" in o || "session" in o) return false;
  return true;
}
function normalizeSlug(v: unknown): string {
  return String(v || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
}
function validSlug(v: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/.test(v || "");
}
// توحيد الأرقام العربية (٠١٢٣) والفارسية (۰۱۲۳) إلى إنجليزية قبل أي مقارنة،
// حتى لا يفشل دخول صحيح بسبب لوحة مفاتيح عربية.
export function normalizeDigits(v: unknown): string {
  return String(v ?? "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
}
function cleanText(v: unknown, max: number): string {
  return String(v || "").trim().slice(0, max);
}

// نسخة احتياطية مشفّرة على الخادم: AES-GCM بمفتاح PBKDF2 من كلمة سر المؤسس.
// النص الواضح لا يغادر الخادم أبدًا، لا عند التصدير ولا عند الاستعادة.
async function backupKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function encryptBackup(payload: BackupPayload, password: string) {
  const salt = new Uint8Array(16); crypto.getRandomValues(salt);
  const iv = new Uint8Array(12); crypto.getRandomValues(iv);
  const key = await backupKey(password, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key,
    new TextEncoder().encode(JSON.stringify(payload)));
  return {
    app: "amin-alsunduq-churches", kind: "fund-secure-backup", version: 3,
    exportedAt: payload.exportedAt, stamp: payload.stamp,
    kdf: "PBKDF2-SHA256", iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64Url(salt), iv: bytesToBase64Url(iv),
    data: bytesToBase64Url(new Uint8Array(cipher)),
  };
}
export async function decryptBackup(file: unknown, password: string): Promise<BackupPayload | null> {
  try {
    const f = file as Record<string, unknown>;
    if (!f || f.kind !== "fund-secure-backup" || typeof f.data !== "string") return null;
    const key = await backupKey(password, base64UrlToBytes(String(f.salt || "")));
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64UrlToBytes(String(f.iv || "")) }, key,
      base64UrlToBytes(f.data));
    const payload = JSON.parse(new TextDecoder().decode(plain)) as BackupPayload;
    if (!payload || !Array.isArray(payload.churches) ||
      !Array.isArray(payload.accounts) || !Array.isArray(payload.churchData)) return null;
    // لا رموز واضحة في أي نسخة مستعادة أبدًا
    for (const a of payload.accounts) {
      if (a.pinHash && !String(a.pinHash).startsWith("pbkdf2$")) return null;
    }
    return payload;
  } catch { return null; }
}

export function createHandler(deps: GatewayDeps) {
  const now = deps.now ?? (() => new Date());
  const fetchFn = deps.fetchFn ?? fetch;
  const allowedOrigin = deps.env.allowedOrigin ?? "https://sa81ue11el24-web.github.io";
  const setupBase = deps.env.setupBaseUrl ??
    "https://sa81ue11el24-web.github.io/amin-alsunduq-churches/";

  // التطبيق المثبّت (WebView من file://) يرسل Origin: null، وصفحة التنزيل ترسل نطاق GitHub.
  // الجلسة في جسم الطلب لا كوكيز، فالسماح بهذين لا يفتح البيانات، والغريب يُرفض.
  function corsHeaders(req: Request): Record<string, string> {
    const origin = req.headers.get("Origin") ?? "";
    return {
      "Access-Control-Allow-Origin": new Set([allowedOrigin, "null", "file://", "https://localhost", "capacitor://localhost"]).has(origin) ? origin : allowedOrigin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    };
  }
  function json(req: Request, status: number, body: Record<string, unknown>): Response {
    return new Response(JSON.stringify(body), {
      status, headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(req) },
    });
  }
  function fail(req: Request, status: number, code: string, messageAr: string): Response {
    return json(req, status, { ok: false, error: code, messageAr });
  }
  // رقم التواصل لا يعيش في الكود العام أبدًا: من أسرار الخادم، ويصل
  // العميل بعد الدخول فقط (دخول/إتمام إعداد/pull/قائمة المؤسس).
  function contactInfo() {
    const phone = String(deps.env.founderPhone ?? "").trim();
    return /^\+[0-9]{7,15}$/.test(phone)
      ? { name: "صموئيل سمعان", phone } : null;
  }
  function publicAccount(a: Account) {
    return { id: a.id, displayName: a.displayName, role: a.role, churchId: a.churchId };
  }
  function publicChurch(c: Church) {
    return {
      id: c.id, country: c.country, city: c.city, churchName: c.churchName,
      ownerName: c.ownerName, ownerAccountId: c.ownerAccountId,
      linkSlug: c.linkSlug, churchCode: c.churchCode, active: c.isActive,
      createdAt: c.createdAt,
    };
  }
  async function requireSession(req: Request, body: Record<string, unknown>):
    Promise<{ account: Account; tokenHash: string } | Response> {
    const token = typeof body.sessionToken === "string" ? body.sessionToken : "";
    if (!token) return fail(req, 401, "need_login", MSG.needLogin);
    const tokenHash = await sha256Hex(token);
    const session = await deps.db.getSession(tokenHash);
    if (!session) return fail(req, 401, "need_login", MSG.needLogin);
    if (new Date(session.expiresAt).getTime() <= now().getTime()) {
      await deps.db.deleteSession(tokenHash);
      return fail(req, 401, "session_expired", MSG.sessionExpired);
    }
    const account = await deps.db.getAccount(session.accountId);
    if (!account || !account.isActive || !account.pinHash) {
      return fail(req, 401, "need_login", MSG.needLogin);
    }
    return { account, tokenHash };
  }
  async function checkClientVersion(req: Request, body: Record<string, unknown>):
    Promise<Response | null> {
    const version = await deps.db.getVersion();
    const min = version?.minVersionCode ?? 3;
    const client = typeof body.clientVersionCode === "number" ? body.clientVersionCode : 0;
    if (client < min) {
      return json(req, 426, {
        ok: false, error: "forced_update", messageAr: MSG.forcedUpdate,
        minVersionCode: min, latestVersionCode: version?.versionCode ?? null,
      });
    }
    return null;
  }
  async function createSessionFor(account: Account) {
    const tokenBytes = new Uint8Array(32);
    crypto.getRandomValues(tokenBytes);
    const sessionToken = bytesToBase64Url(tokenBytes);
    const expiresAt = new Date(now().getTime() + SESSION_DAYS * 86400000).toISOString();
    await deps.db.createSession({
      tokenHash: await sha256Hex(sessionToken), accountId: account.id, expiresAt,
    });
    const church = account.churchId ? await deps.db.getChurch(account.churchId) : null;
    return {
      sessionToken, expiresAt, account: publicAccount(account),
      church: church ? publicChurch(church) : null,
      contact: contactInfo(),
    };
  }
  async function newSetupToken() {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const setupToken = bytesToBase64Url(bytes);
    return {
      setupToken, tokenHash: await sha256Hex(setupToken),
      expiresAt: new Date(now().getTime() + 24 * 3600000).toISOString(),
      setupLink: `${setupBase}#setup=${setupToken}`,
    };
  }
  async function validSetupToken(token: string): Promise<SetupTokenRow | null> {
    if (!token || token.length < 32 || token.length > 128) return null;
    const row = await deps.db.getSetupToken(await sha256Hex(token));
    if (!row || row.usedAt) return null;
    if (new Date(row.expiresAt).getTime() <= now().getTime()) return null;
    return row;
  }
  // بوابة بيانات كنيسة: المؤسس مرفوض صراحة، وغير أعضاء الكنيسة مرفوضون
  async function requireChurchMember(req: Request, body: Record<string, unknown>):
    Promise<{ account: Account; church: Church; tokenHash: string } | Response> {
    const auth = await requireSession(req, body);
    if (auth instanceof Response) return auth;
    if (auth.account.role === "founder" || !auth.account.churchId) {
      return fail(req, 403, "founder_no_church_data", MSG.founderNoData);
    }
    const church = await deps.db.getChurch(auth.account.churchId);
    if (!church) return fail(req, 404, "church_not_found", MSG.churchNotFound);
    if (!church.isActive) return fail(req, 403, "church_inactive", MSG.churchInactive);
    return { account: auth.account, church, tokenHash: auth.tokenHash };
  }

  async function handleLogin(req: Request, body: Record<string, unknown>): Promise<Response> {
    const accountId = cleanText(normalizeDigits(body.accountId), 64);
    const pin = typeof body.pin === "string" ? normalizeDigits(body.pin) : "";
    const churchSlug = normalizeSlug(body.churchSlug);
    if (!accountId || !pin) return fail(req, 400, "bad_request", MSG.badRequest);
    const account = await deps.db.getAccount(accountId);
    if (account?.lockedUntil && new Date(account.lockedUntil).getTime() > now().getTime()) {
      return fail(req, 429, "locked", MSG.locked);
    }
    // قفل ذرّي: تُحجز المحاولة وتُعدّ على الخادم قبل التحقق البطيء من
    // الرمز، فلا تستطيع محاولات متوازية تجاوز حدّ القفل بقراءة قديمة.
    if (account && account.isActive && account.pinHash) {
      const claim = await deps.db.claimLoginAttempt(
        account.id, MAX_FAILED_ATTEMPTS, LOCK_MINUTES);
      if (!claim.allowed) return fail(req, 429, "locked", MSG.locked);
    }
    const pinOk = await verifyPin(pin, account?.pinHash || DUMMY_HASH);
    if (!account || !account.isActive || !account.pinHash || !pinOk) {
      return fail(req, 401, "bad_login", MSG.badLogin);
    }
    // رابط كنيسة خاص: حساب كنيسة أخرى لا يعمل عليه أبدًا، أما المؤسس
    // فلا كنيسة له أصلًا، فلا يُرفض دخوله الصحيح بسبب رابط كنيسة فتحه.
    if (churchSlug && account.role !== "founder") {
      const church = account.churchId ? await deps.db.getChurch(account.churchId) : null;
      if (!church || church.linkSlug !== churchSlug) {
        return fail(req, 401, "bad_login", MSG.badLogin);
      }
      if (!church.isActive) return fail(req, 403, "church_inactive", MSG.churchInactive);
    } else if (account.churchId) {
      const church = await deps.db.getChurch(account.churchId);
      if (church && !church.isActive) {
        return fail(req, 403, "church_inactive", MSG.churchInactive);
      }
    }
    await deps.db.resetLoginState(account.id);
    return json(req, 200, { ok: true, ...(await createSessionFor(account)) });
  }

  async function handle(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(req) });
    }
    if (req.method !== "POST") return fail(req, 405, "method_not_allowed", MSG.badRequest);
    let body: Record<string, unknown>;
    try { body = (await req.json()) as Record<string, unknown>; }
    catch { return fail(req, 400, "bad_request", MSG.badRequest); }
    const action = typeof body.action === "string" ? body.action : "";

    try {
      switch (action) {
        case "login":
          return await handleLogin(req, body);

        case "version": {
          const v = await deps.db.getVersion();
          if (!v) return fail(req, 404, "no_version", MSG.noVersion);
          return json(req, 200, {
            ok: true, versionCode: v.versionCode, versionName: v.versionName,
            notesAr: v.notesAr, minVersionCode: v.minVersionCode,
          });
        }

        case "usd-rate": {
          // سعر دولار الليرة اليوم (sp-today.com، سوريا - عام) خادميًا:
          // شراء/مبيع بالليرة القديمة، والجديدة = القديمة ÷ 100.
          try {
            const res = await fetchFn("https://sp-today.com/currencies", {
              headers: { "User-Agent": "Mozilla/5.0" },
            });
            if (!res.ok) throw new Error("http " + res.status);
            const html = await res.text();
            const text = html.replace(/<script[\s\S]*?<\/script>/gi, " ")
              .replace(/<style[\s\S]*?<\/style>/gi, " ")
              .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")
              .replace(/(\d+\.\d{2})(\d{1,3},\d{3})/g, "$1 $2")
              .replace(/\s+/g, " ");
            const i = text.search(/\bUSD\b/);
            if (i < 0) throw new Error("no usd");
            const nums = (text.slice(i, i + 500)
              .match(/[0-9][0-9,]*(?:\.[0-9]+)?/g) || [])
              .map((x) => Number(x.replace(/,/g, ""))).filter((x) => x > 0);
            const old = nums.filter((x) => x >= 1000 && x <= 60000);
            let buy = 0, sell = 0;
            if (old.length >= 2) { buy = old[0]; sell = old[1]; }
            else {
              const nw = nums.filter((x) => x >= 50 && x <= 600);
              if (nw.length < 2) throw new Error("no rate");
              buy = Math.round(nw[0] * 100); sell = Math.round(nw[1] * 100);
            }
            if (!(buy >= 5000 && sell >= buy && sell - buy <= 2000)) {
              throw new Error("bad rate");
            }
            return json(req, 200, {
              ok: true, buy, sell, buyNew: buy / 100, sellNew: sell / 100,
              source: "sp-today.com",
            });
          } catch {
            return fail(req, 502, "usd_rate_unavailable",
              "تعذّر جلب سعر الدولار من موقع الليرة اليوم الآن؛ يُستعمل السعر اليدوي.");
          }
        }

        case "link-meta": {
          // وصفية الرابط الخاص قبل الدخول فقط: اسم الكنيسة وحالتها، لا بيانات
          const slug = normalizeSlug(body.slug);
          const church = slug ? await deps.db.getChurchBySlug(slug) : null;
          if (!church) return fail(req, 404, "church_not_found", MSG.churchNotFound);
          return json(req, 200, {
            ok: true,
            meta: {
              churchName: church.churchName, linkSlug: church.linkSlug,
              country: church.country, city: church.city, active: church.isActive,
            },
          });
        }

        case "setup-info": {
          const row = await validSetupToken(
            typeof body.setupToken === "string" ? body.setupToken : "");
          if (!row) return fail(req, 410, "setup_invalid", MSG.setupInvalid);
          return json(req, 200, {
            ok: true, accountId: row.accountId, displayName: row.displayName,
            role: row.role, churchName: row.churchName, expiresAt: row.expiresAt,
          });
        }

        case "setup-complete": {
          const token = typeof body.setupToken === "string" ? body.setupToken : "";
          const pin = typeof body.pin === "string" ? normalizeDigits(body.pin) : "";
          const row = await validSetupToken(token);
          if (!row) return fail(req, 410, "setup_invalid", MSG.setupInvalid);
          if (!isAcceptablePin(pin)) return fail(req, 400, "setup_weak_pin", MSG.setupWeakPin);
          const account = await deps.db.completeSetup(row.tokenHash, await hashPin(pin));
          if (!account) return fail(req, 410, "setup_invalid", MSG.setupInvalid);
          return json(req, 200, {
            ok: true, messageAr: MSG.setupDone, ...(await createSessionFor(account)),
          });
        }

        case "logout": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          await deps.db.deleteSession(auth.tokenHash);
          return json(req, 200, { ok: true });
        }

        case "change-pin": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          const currentPin = typeof body.currentPin === "string" ? normalizeDigits(body.currentPin) : "";
          const newPin = typeof body.newPin === "string" ? normalizeDigits(body.newPin) : "";
          if (!(await verifyPin(currentPin, auth.account.pinHash))) {
            return fail(req, 401, "wrong_current_pin", MSG.wrongCurrentPin);
          }
          if (!isAcceptablePin(newPin)) return fail(req, 400, "setup_weak_pin", MSG.setupWeakPin);
          await deps.db.setPinHash(auth.account.id, await hashPin(newPin));
          await deps.db.deleteAccountSessions(auth.account.id, auth.tokenHash);
          return json(req, 200, { ok: true, messageAr: MSG.pinChanged });
        }

        // ---------- المؤسس وحده: مشاركة التطبيق ----------
        case "churches": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder_only", MSG.founderOnly);
          const churches = await deps.db.listChurches();
          return json(req, 200, {
            ok: true, churches: churches.map(publicChurch), contact: contactInfo(),
          });
        }

        case "church-create": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder_only", MSG.founderOnly);
          const country = cleanText(body.country, 60);
          const city = cleanText(body.city, 60);
          const churchName = cleanText(body.churchName, 80);
          const ownerName = cleanText(body.ownerName, 60);
          const ownerAccountId = cleanText(body.ownerAccountId, 64);
          const linkSlug = normalizeSlug(body.linkSlug);
          if (!country || !city || !churchName || !ownerName || !ownerAccountId ||
            !validSlug(linkSlug)) {
            return fail(req, 400, "bad_request",
              "املأ البلد والمدينة واسم الكنيسة أو الفعالية واسم المستقبِل ورقم تعريفه ورابطه الخاص (حروف إنجليزية وأرقام وشرطة).");
          }
          const setup = await newSetupToken();
          const idBytes = new Uint8Array(9); crypto.getRandomValues(idBytes);
          const church: Church = {
            id: "ch-" + bytesToBase64Url(idBytes).toLowerCase().replace(/[^a-z0-9]/g, ""),
            country, city, churchName, ownerName, ownerAccountId, linkSlug,
            churchCode: "CH-" + linkSlug.toUpperCase().slice(0, 12),
            isActive: true, createdAt: now().toISOString(),
          };
          const owner: Account = {
            id: ownerAccountId, displayName: ownerName, role: "owner",
            churchId: church.id, pinHash: "", isActive: true,
            failedAttempts: 0, lockedUntil: null,
          };
          const created = await deps.db.createChurchWithOwner(church, owner,
            { tokenHash: setup.tokenHash, expiresAt: setup.expiresAt });
          if (!created) return fail(req, 409, "church_conflict", MSG.churchConflict);
          return json(req, 200, {
            ok: true, church: publicChurch(created),
            invite: {
              accountId: ownerAccountId, displayName: ownerName,
              setupToken: setup.setupToken, setupLink: setup.setupLink,
              expiresAt: setup.expiresAt,
            },
            messageAr: "أُنشئت الكنيسة. أرسل رابط الإعداد للمستقبِل وحده، فيختار رمزه بنفسه؛ الرابط يعمل مرة واحدة وينتهي بعد 24 ساعة.",
          });
        }

        case "church-update-meta": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder_only", MSG.founderOnly);
          const id = cleanText(body.churchId, 64);
          const patch: Partial<Church> = {};
          if (body.country != null) patch.country = cleanText(body.country, 60);
          if (body.city != null) patch.city = cleanText(body.city, 60);
          if (body.churchName != null) patch.churchName = cleanText(body.churchName, 80);
          if (body.ownerName != null) patch.ownerName = cleanText(body.ownerName, 60);
          if (body.linkSlug != null) {
            patch.linkSlug = normalizeSlug(body.linkSlug);
            if (!validSlug(patch.linkSlug)) return fail(req, 400, "bad_request", MSG.badRequest);
          }
          if (!id || !patch.churchName || !patch.ownerName) {
            return fail(req, 400, "bad_request", MSG.badRequest);
          }
          const updated = await deps.db.updateChurchMeta(id, patch);
          if (!updated) return fail(req, 409, "church_conflict", MSG.churchConflict);
          return json(req, 200, { ok: true, church: publicChurch(updated) });
        }

        case "church-toggle": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder_only", MSG.founderOnly);
          const done = await deps.db.setChurchActive(
            cleanText(body.churchId, 64), body.active === true);
          if (!done) return fail(req, 404, "church_not_found", MSG.churchNotFound);
          return json(req, 200, { ok: true });
        }

        case "church-delete": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder_only", MSG.founderOnly);
          if (body.confirm !== true) return fail(req, 400, "need_confirm", MSG.backupNeedConfirm);
          const done = await deps.db.deleteChurch(cleanText(body.churchId, 64));
          if (!done) return fail(req, 404, "church_not_found", MSG.churchNotFound);
          return json(req, 200, { ok: true });
        }

        case "church-owner-reset-setup": {
          // المؤسس يصدر رابط إعداد جديدًا لمستقبِل كنيسة (بعد النقل أو نسيان
          // الرمز) دون أن يرى رمزه أو يدخل بيانات كنيسته أبدًا.
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder_only", MSG.founderOnly);
          const church = await deps.db.getChurch(cleanText(body.churchId, 64));
          if (!church) return fail(req, 404, "church_not_found", MSG.churchNotFound);
          const setup = await newSetupToken();
          const done = await deps.db.resetSetup(church.ownerAccountId, setup.tokenHash, setup.expiresAt);
          if (!done) return fail(req, 400, "bad_request", MSG.badRequest);
          return json(req, 200, {
            ok: true,
            invite: {
              accountId: church.ownerAccountId, displayName: church.ownerName,
              setupToken: setup.setupToken, setupLink: setup.setupLink,
              expiresAt: setup.expiresAt,
            },
            messageAr: "أُنشئ رابط إعداد جديد للمستقبِل وأُلغي رمزه القديم. أرسله له وحده، فيختار رمزه بنفسه.",
          });
        }

        // نسخة المؤسس الاحتياطية: مشفّرة على الخادم، لا نص واضح للمؤسس أبدًا
        case "backup-export": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder_only", MSG.founderOnly);
          const password = typeof body.password === "string" ? body.password : "";
          if (password.length < 8) return fail(req, 400, "backup_weak", MSG.backupWeak);
          const payload = await deps.db.exportAll();
          payload.exportedAt = now().toISOString();
          const file = await encryptBackup(payload, password);
          return json(req, 200, { ok: true, file });
        }

        case "backup-inspect": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder_only", MSG.founderOnly);
          const payload = await decryptBackup(body.file,
            typeof body.password === "string" ? body.password : "");
          if (!payload) return fail(req, 400, "backup_bad_file", MSG.backupBadFile);
          return json(req, 200, {
            ok: true,
            summary: {
              exportedAt: payload.exportedAt, stamp: payload.stamp,
              churches: payload.churches.map((c) => c.churchName),
              accounts: payload.accounts.length,
            },
          });
        }

        case "backup-restore": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder_only", MSG.founderOnly);
          if (body.confirm !== true) return fail(req, 400, "need_confirm", MSG.backupNeedConfirm);
          const payload = await decryptBackup(body.file,
            typeof body.password === "string" ? body.password : "");
          if (!payload) return fail(req, 400, "backup_bad_file", MSG.backupBadFile);
          const report = await deps.db.importAll(payload);
          return json(req, 200, { ok: true, report });
        }

        // ---------- بيانات صندوق كنيسة واحدة ----------
        case "pull": {
          const auth = await requireChurchMember(req, body);
          if (auth instanceof Response) return auth;
          const outdated = await checkClientVersion(req, body);
          if (outdated) return outdated;
          const row = await deps.db.getChurchData(auth.church.id);
          const accounts = await deps.db.listChurchAccounts(auth.church.id);
          return json(req, 200, {
            ok: true, data: row?.data ?? null, revision: row?.revision ?? 0,
            updatedAt: row?.updatedAt ?? null, church: publicChurch(auth.church),
            members: accounts.map((a) => ({
              ...publicAccount(a), isActive: a.isActive, hasPin: !!a.pinHash,
            })),
            contact: contactInfo(),
          });
        }

        case "push": {
          const auth = await requireChurchMember(req, body);
          if (auth instanceof Response) return auth;
          const outdated = await checkClientVersion(req, body);
          if (outdated) return outdated;
          if (auth.account.role !== "owner" && auth.account.role !== "treasurer") {
            return fail(req, 403, "read_only", MSG.readOnly);
          }
          if (typeof body.baseRevision !== "number" || !validFundData(body.data)) {
            return fail(req, 400, "bad_data_shape", MSG.badDataShape);
          }
          if (containsForbiddenKey(body.data, 0)) {
            return fail(req, 400, "plaintext_forbidden", MSG.plaintextForbidden);
          }
          const saved = await deps.db.saveChurchData(
            auth.church.id, body.data, body.baseRevision, auth.account.id);
          if (!saved) return fail(req, 409, "conflict", MSG.conflict);
          return json(req, 200, { ok: true, revision: saved.revision, updatedAt: saved.updatedAt });
        }

        // ---------- أعضاء الكنيسة: المستقبِل وحده يدعو أعضاء فقط ----------
        case "members": {
          const auth = await requireChurchMember(req, body);
          if (auth instanceof Response) return auth;
          const accounts = await deps.db.listChurchAccounts(auth.church.id);
          const pending = await deps.db.listPendingSetup(auth.church.id);
          return json(req, 200, {
            ok: true,
            members: accounts.map((a) => ({
              ...publicAccount(a), isActive: a.isActive, hasPin: !!a.pinHash,
              status: a.pinHash ? (a.isActive ? "active" : "revoked") : "invited",
            })),
            pendingInvites: pending.map((p) => ({
              accountId: p.accountId, expiresAt: p.expiresAt,
            })),
          });
        }

        case "member-invite": {
          const auth = await requireChurchMember(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "owner") return fail(req, 403, "owner_only", MSG.ownerOnly);
          const displayName = cleanText(body.displayName, 60);
          const accountId = cleanText(body.accountId, 64);
          const role = typeof body.role === "string" ? body.role : "";
          if (!MEMBER_ROLES.has(role)) {
            return fail(req, 403, "member_role_forbidden", MSG.memberRoleForbidden);
          }
          if (!displayName || !accountId) return fail(req, 400, "bad_request", MSG.badRequest);
          const setup = await newSetupToken();
          const created = await deps.db.createMemberInvite({
            id: accountId, displayName, role, churchId: auth.church.id,
            pinHash: "", isActive: true, failedAttempts: 0, lockedUntil: null,
          }, { tokenHash: setup.tokenHash, expiresAt: setup.expiresAt });
          if (!created) return fail(req, 409, "church_conflict",
            "رقم التعريف مستعمل من قبل. اختر غيره.");
          return json(req, 200, {
            ok: true,
            invite: {
              accountId, displayName, role, setupToken: setup.setupToken,
              setupLink: setup.setupLink, expiresAt: setup.expiresAt,
            },
            messageAr: "أُنشئ رابط إعداد العضو. أرسله له وحده، فيختار رمزه بنفسه؛ يعمل مرة واحدة وينتهي بعد 24 ساعة.",
          });
        }

        case "member-update": {
          const auth = await requireChurchMember(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "owner") return fail(req, 403, "owner_only", MSG.ownerOnly);
          const targetId = cleanText(body.accountId, 64);
          const target = targetId ? await deps.db.getAccount(targetId) : null;
          if (!target || target.churchId !== auth.church.id ||
            !MEMBER_ROLES.has(target.role)) {
            return fail(req, 403, "member_role_forbidden", MSG.memberRoleForbidden);
          }
          const patch: { displayName?: string; role?: string; isActive?: boolean } = {};
          if (body.displayName != null) patch.displayName = cleanText(body.displayName, 60);
          if (body.role != null) {
            if (!MEMBER_ROLES.has(String(body.role))) {
              return fail(req, 403, "member_role_forbidden", MSG.memberRoleForbidden);
            }
            patch.role = String(body.role);
          }
          if (body.isActive != null) patch.isActive = body.isActive === true;
          if (patch.displayName === "") return fail(req, 400, "bad_request", MSG.badRequest);
          const done = await deps.db.updateMember(targetId, patch);
          if (!done) return fail(req, 400, "bad_request", MSG.badRequest);
          if (patch.isActive === false) await deps.db.deleteAccountSessions(targetId);
          return json(req, 200, { ok: true });
        }

        case "member-reset-setup": {
          const auth = await requireChurchMember(req, body);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "owner") return fail(req, 403, "owner_only", MSG.ownerOnly);
          const targetId = cleanText(body.accountId, 64);
          const target = targetId ? await deps.db.getAccount(targetId) : null;
          if (!target || target.churchId !== auth.church.id ||
            !MEMBER_ROLES.has(target.role)) {
            return fail(req, 403, "member_role_forbidden", MSG.memberRoleForbidden);
          }
          const setup = await newSetupToken();
          const done = await deps.db.resetSetup(targetId, setup.tokenHash, setup.expiresAt);
          if (!done) return fail(req, 400, "bad_request", MSG.badRequest);
          return json(req, 200, {
            ok: true,
            invite: {
              accountId: targetId, displayName: target.displayName, role: target.role,
              setupToken: setup.setupToken, setupLink: setup.setupLink,
              expiresAt: setup.expiresAt,
            },
            messageAr: "أُنشئ رابط إعداد جديد وأُلغي الرمز القديم والجلسات. أرسله لصاحبه وحده.",
          });
        }

        case "download-url": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          const v = await deps.db.getVersion();
          if (!v || !v.apkPath) return fail(req, 404, "download_unavailable", MSG.downloadUnavailable);
          const url = await deps.storage.createSignedUrl(v.apkPath, DOWNLOAD_TTL_SECONDS);
          if (!url) return fail(req, 404, "download_unavailable", MSG.downloadUnavailable);
          return json(req, 200, {
            ok: true, url, expiresInSeconds: DOWNLOAD_TTL_SECONDS,
            versionCode: v.versionCode, versionName: v.versionName,
          });
        }

        case "push-test":
        case "push-send": {
          const auth = await requireSession(req, body);
          if (auth instanceof Response) return auth;
          const appId = deps.env.oneSignalAppId;
          const apiKey = deps.env.oneSignalRestApiKey;
          if (!appId || !apiKey) {
            return json(req, 503, {
              ok: false, configured: false, error: "push_not_configured",
              messageAr: MSG.pushNotConfigured,
            });
          }
          let externalIds = [auth.account.id];
          let text = "هذا إشعار اختبار من صندوق الكنيسة: الإشعارات تعمل على هذا الجهاز.";
          if (action === "push-send") {
            if (auth.account.role === "founder" || !auth.account.churchId) {
              return fail(req, 403, "founder_no_church_data", MSG.founderNoData);
            }
            const accounts = await deps.db.listChurchAccounts(auth.account.churchId);
            externalIds = accounts
              .filter((a) => a.isActive && a.pinHash && a.id !== auth.account.id)
              .map((a) => `fund:${auth.account.churchId}:${a.id}`);
            text = cleanText(body.text, 300) || "حركة جديدة في صندوق الكنيسة.";
            if (!externalIds.length) {
              return json(req, 200, {
                ok: true, configured: true, recipients: 0,
                messageAr: "لا عضو آخر مفعّل بعد ليصله الإشعار.",
              });
            }
          } else if (auth.account.churchId) {
            externalIds = [`fund:${auth.account.churchId}:${auth.account.id}`];
          }
          const res = await fetchFn("https://onesignal.com/api/v1/notifications", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Basic ${apiKey}` },
            body: JSON.stringify({
              app_id: appId,
              include_aliases: { external_id: externalIds },
              target_channel: "push",
              headings: { ar: "صندوق الكنيسة", en: "Church Fund" },
              contents: { ar: text, en: text },
            }),
          });
          if (!res.ok) return fail(req, 502, "push_failed", MSG.pushFailed);
          return json(req, 200, {
            ok: true, configured: true, recipients: externalIds.length,
            messageAr: action === "push-test" ? MSG.pushSent : "أُرسل الإشعار لأعضاء الكنيسة.",
          });
        }

        default:
          return fail(req, 400, "unknown_action", MSG.unknownAction);
      }
    } catch (_err) {
      return fail(req, 500, "server_error", "حدث خطأ في الخادم. حاول من جديد.");
    }
  }
  return handle;
}
