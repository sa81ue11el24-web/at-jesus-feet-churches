// ajf-churches-gateway — منطق الوسيط الخادمي لتطبيق «عند قدمي يسوع للكنائس»
// منطق صافٍ بلا اتصال مباشر بقاعدة البيانات؛ الاعتماديات تُحقن من index.ts
// فيُختبر بمحاكاة كاملة. القواعد:
//  - المؤسس صموئيل سمعان وحده ينشئ الكنائس («مشاركة التطبيق»): بلد ومدينة
//    واسم كنيسة واسم راعٍ ورقم تعريفه ورابط كنيسته الخاص. اسم الكنيسة منه
//    حصرًا، وهو وحده يصدر رمزًا مؤقتًا حرفيًا للراعي (وللعضو عند الحاجة):
//    يظهر مرة واحدة عند الإصدار، يُحفظ مجزّأ PBKDF2 فقط، ينتهي بعد 72 ساعة،
//    وإصدار جديد يلغي القديم وكل جلسات الحساب. الدخول بالمؤقت يعطي جلسة
//    مقيدة لا تفتح بيانات ولا تنزيلًا؛ يُجبر صاحبها فورًا على تعيين رمزه
//    الشخصي بنفسه، وبعدها يموت المؤقت ولا يعمل ثانية. الراعي يشارك كنيسته
//    فقط: لا يصدر رمزًا لأحد ولا يمرّر التطبيق لكنيسة ثانية؛ الكنيسة الثانية
//    تأخذ التطبيق باسمها من المؤسس فقط، ولا يدخل أحد إلا برمز من المؤسس
//    ثم رمزه الشخصي الذي عيّنه بنفسه. روابط الإعداد القديمة ملغاة.
//  - لا يدخل أحد، حتى المؤسس، بيانات كنيسة بعد تسليمها: جلسة المؤسس مرفوضة
//    خادميًا من قراءة/كتابة بيانات أي كنيسة (403 founder-isolated)، ولا
//    استثناء إلا النسخة الاحتياطية المشفرة عند المؤسس واستعادتها المؤكدة.
//  - عزل الكنائس: جلسة راعٍ/عضو لا تقرأ ولا تكتب إلا بيانات كنيستها؛
//    الكنيسة الموقوفة تمنع الدخول والكتابة.
//  - الرموز PBKDF2 بملح على الخادم؛ رمز قديم مجزّأ SHA-256 بملح (من النقل)
//    يُتحقق منه مرة ويُرقّى إلى PBKDF2 عند أول دخول ناجح. لا رمز واضح أبدًا،
//    وأي كتابة بيانات تحمل pin/pinHash/pinSalt تُرفض.
//  - جلسة عشوائية تُحفظ مجزّأة، تبقى حتى تسجيل الخروج الصريح الذي يلغيها
//    خادميًا فورًا (سقف 90 يومًا). إصدار رمز مؤقت جديد يلغي كل
//    الجلسات، وتغيير الرمز بالحالي يلغي جلسات الأجهزة الأخرى.
//  - قفل الدخول ذرّي في القاعدة (زيادة وقفل بعملية واحدة)، فالمحاولات
//    المتوازية لا تتجاوز الحدّ.
//  - العضو يستلم بيانات مصفّاة خادميًا (شركاء خدماته وإشعاراته وردوده
//    ومناسباته الظاهرة فقط)، وكتابته تُدمج خادميًا في البيانات الكاملة
//    فلا تُفقد بيانات لا يراها ولا يغيّر ما ليس له.
//  - رقم تواصل المؤسس سرّ خادمي (FOUNDER_CONTACT_PHONE) يُعاد بجلسة راعٍ
//    أو مؤسس فقط، ولا يوجد في أي كود عام.
//  - التنزيل محمي بعد الدخول برابط موقّع 5 دقائق من مخزن خاص؛ version عام
//    بلا بيانات وبلا رابط. أحدث إصدار يحل محل ما قبله: أقدم من
//    minVersionCode يُرفض 426 في قراءة/كتابة البيانات.
//  - الإشعارات صادقة: بلا ضبط خدمة الدفع على الخادم يُرد 503 صريح. نص
//    الإشعار الفوري عام دائمًا بلا محتوى حساس؛ المستلمون يُحسبون خادميًا:
//    خدمة (من قسم الإشعارات، للراعي) أو عضو محدد (من قسم الأعضاء، للراعي)
//    أو ردّ عضو إلى الراعي فقط.

export interface Account {
  id: string; // 'founder:<code>' | 'church:<churchId>:<code>'
  scope: string; // 'founder' | 'church'
  churchId: string | null;
  code: string;
  displayName: string;
  role: string; // 'founder' | 'pastor' | 'member'
  pinHash: string; // pbkdf2$... أو sha256salt$<salt>$<hash> (قديم منقول)
  isActive: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  pinIsTemporary?: boolean; // true: pinHash تجزئة رمز مؤقت من المؤسس
  tempExpiresAt?: string | null;
}
export interface SessionRow { tokenHash: string; accountId: string; expiresAt: string }
export interface ChurchRow {
  id: string; slug: string; country: string; city: string; churchName: string;
  pastorName: string; pastorCode: string; churchCode: string; active: boolean;
  createdAt: string | null; updatedAt: string | null;
}
export interface ChurchDataRow { churchId: string; data: any; revision: number; updatedAt: string; updatedBy: string | null }
export interface VersionRow { versionCode: number; versionName: string; notesAr: string; minVersionCode: number; apkPath: string }
export interface GatewayDb {
  getAccount(id: string): Promise<Account | null>;
  findFounder(): Promise<Account | null>;
  findChurchAccount(churchId: string, code: string): Promise<Account | null>;
  createAccount(a: Account): Promise<boolean>;
  updateAccountPin(id: string, pinHash: string): Promise<void>;
  // قفل دخول ذرّي في القاعدة: زيادة العداد والقفل في عملية واحدة،
  // فلا تتجاوز محاولات متوازية الحدّ بقراءة قيمة قديمة وكتابتها.
  recordLoginFailure(id: string, maxAttempts: number, lockUntil: string):
    Promise<{ failedAttempts: number; lockedUntil: string | null } | null>;
  // تصفير العداد عند نجاح، ويُرفض إن قُفل الحساب أثناء التحقق.
  recordLoginSuccess(id: string): Promise<boolean>;
  createSession(row: SessionRow): Promise<void>;
  getSession(tokenHash: string): Promise<SessionRow | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteAccountSessions(accountId: string): Promise<void>;
  deleteOtherSessions(accountId: string, exceptTokenHash: string): Promise<void>;
  listChurches(): Promise<ChurchRow[]>;
  getChurch(id: string): Promise<ChurchRow | null>;
  getChurchBySlug(slug: string): Promise<ChurchRow | null>;
  getChurchByCode(churchCode: string): Promise<ChurchRow | null>;
  getChurchByPastorCode(code: string): Promise<ChurchRow | null>;
  createChurch(c: ChurchRow, seedData: any): Promise<boolean>;
  updateChurchMeta(c: ChurchRow): Promise<boolean>;
  deleteChurch(id: string): Promise<void>;
  getChurchData(churchId: string): Promise<ChurchDataRow | null>;
  saveChurchData(churchId: string, data: any, accountId: string): Promise<ChurchDataRow | null>;
  getVersion(): Promise<VersionRow | null>;
  // إصدار رمز مؤقت ذرّي: إنشاء الحساب أو استبدال رمزه بالمؤقت، تصفير
  // المحاولات والقفل، وإلغاء كل جلساته — فلا يبقى مؤقتان ولا جلسة قديمة.
  issueTempCode(account: Account, tempExpiresAt: string): Promise<boolean>;
  // تعيين الرمز الشخصي ذرّي: لا ينجح إلا إن بقي الحساب على نفس تجزئة
  // المؤقت ولم ينتهِ، فيموت المؤقت في نفس العملية التي تولد الشخصي.
  completeTempPin(accountId: string, expectedPinHash: string, newPinHash: string): Promise<boolean>;
}
export interface GatewayStorage { createSignedUrl(path: string, expiresInSeconds: number): Promise<string | null> }
export interface GatewayEnv { allowedOrigin?: string; oneSignalAppId?: string; oneSignalRestApiKey?: string; founderContactPhone?: string }
export interface GatewayDeps { db: GatewayDb; storage: GatewayStorage; env: GatewayEnv; fetchFn?: typeof fetch; now?: () => Date }

const SESSION_DAYS = 90;
const DOWNLOAD_TTL_SECONDS = 300;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const PBKDF2_ITERATIONS = 210000;
const PIN_MIN_LENGTH = 8;
const PIN_MAX_LENGTH = 64;
const TEMP_CODE_HOURS = 72;
const FORBIDDEN_DATA_KEYS = new Set(["pin", "pinhash", "pinsalt", "password", "passwd", "secret", "apikey", "api_key", "sessiontoken", "session_token", "pin_hash"]);

const MSG = {
  badLogin: "رقم التعريف أو الرمز غير صحيح.",
  locked: "توقّف الدخول مؤقتًا بسبب محاولات خاطئة كثيرة. حاول بعد ربع ساعة.",
  needLogin: "يلزم تسجيل الدخول أولًا.",
  sessionExpired: "انتهت الجلسة. سجّل الدخول من جديد.",
  forcedUpdate: "هذه النسخة قديمة ولم تعد تعمل. نزّل أحدث إصدار، فهو يستبدل النسخ قبله تمامًا.",
  plaintextForbidden: "ممنوع حفظ رمز أو كلمة سر داخل البيانات.",
  unknownAction: "طلب غير معروف.",
  badRequest: "طلب ناقص أو غير صحيح.",
  noVersion: "لا توجد نسخة منشورة بعد.",
  downloadUnavailable: "ملف التنزيل غير جاهز بعد. تواصل مع الأخ صموئيل سمعان.",
  pushNotConfigured: "الإشعارات الفورية غير مضبوطة على الخادم بعد، فلم يُرسل أي إشعار. يلزم ضبط خدمة الإشعارات (OneSignal) في أسرار الخادم أولًا.",
  pushSent: "أُرسل الإشعار الفوري.",
  pushFailed: "تعذّر إرسال الإشعار من خدمة الإشعارات.",
  pushNoRecipients: "لا يوجد جهاز مشترك مطابق للمستلمين بعد، فلم يصل الإشعار الفوري لأحد. يلزم تفعيل الإشعارات من داخل التطبيق على جهاز المستلم.",
  setupWeakPin: "اختر رمزًا من 8 خانات على الأقل، ولا تجعله خانة واحدة مكررة ولا تسلسلًا معروفًا مثل 12345678.",
  tempExpired: "انتهت مهلة الرمز المؤقت. اطلب رمزًا مؤقتًا جديدًا من المؤسس صموئيل سمعان.",
  mustSetPin: "دخلت برمز مؤقت من المؤسس. عيّن رمزك الشخصي بنفسك أولًا، وبعدها تُفتح بياناتك ويموت الرمز المؤقت.",
  setupLinkDisabled: "روابط الإعداد لم تعد تعمل. الدخول برقم تعريفك والرمز المؤقت الحرفي من المؤسس صموئيل سمعان فقط، ثم تعيّن رمزك الشخصي بنفسك.",
  founderOnly: "هذا الإجراء للمؤسس صموئيل سمعان فقط.",
  founderIsolated: "بيانات كل كنيسة مغلقة على المؤسس بعد تسليمها لراعيها، فلا تُقرأ ولا تُكتب من حساب المؤسس.",
  pastorOnly: "هذا الإجراء لراعي الكنيسة فقط.",
  churchInactive: "هذه الكنيسة موقوفة حاليًا.",
  churchNotFound: "الكنيسة غير موجودة.",
  slugTaken: "رابط الكنيسة مستعمل لكنيسة أخرى. اختر رابطًا آخر.",
  pastorCodeTaken: "رقم تعريف الراعي مستعمل لكنيسة أخرى. اختر رقمًا آخر.",
  founderExists: "يوجد حساب مؤسس من قبل، ادخل برقمك ورمزك.",
  memberNotFound: "هذا العضو غير موجود في بيانات الكنيسة. أضفه أولًا ثم أرسل دعوته.",
  founderOnlyCode: "إصدار الرموز للمؤسس صموئيل سمعان وحده؛ الراعي يشارك كنيسته فقط ولا يصدر رمزًا ولا يمرّر التطبيق لكنيسة أخرى.",
  wrongCurrentPin: "الرمز الحالي غير صحيح.",
  restoreConfirm: "الاستعادة تحتاج تأكيدًا صريحًا.",
};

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
async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return bytesToHex(new Uint8Array(digest));
}
async function pbkdf2Hex(pin: string, saltHex: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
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
// true/false، و"legacy" إن طابق تجزئة SHA-256 بملح منقولة (تُرقّى بعد الدخول)
export async function verifyPin(pin: string, stored: string): Promise<boolean | "legacy"> {
  const parts = String(stored || "").split("$");
  if (parts.length === 4 && parts[0] === "pbkdf2") {
    const iterations = parseInt(parts[1], 10);
    if (!Number.isFinite(iterations) || iterations < 10000) return false;
    return timingSafeEqualHex(await pbkdf2Hex(pin, parts[2], iterations), parts[3]);
  }
  if (parts.length === 3 && parts[0] === "sha256salt") {
    const ok = timingSafeEqualHex(await sha256Hex(parts[1] + ":" + pin), parts[2]);
    return ok ? "legacy" : false;
  }
  return false;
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
  return !new Set(["12345678", "87654321", "123456789", "password", "qwertyui"]).has(pin.toLowerCase());
}
const DUMMY_HASH = "pbkdf2$210000$00000000000000000000000000000000$" +
  "0000000000000000000000000000000000000000000000000000000000000000";

function containsForbiddenKey(value: unknown, depth: number): boolean {
  if (depth > 14 || value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((v) => containsForbiddenKey(v, depth + 1));
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_DATA_KEYS.has(k.toLowerCase()) && v !== null && v !== undefined && String(v) !== "") return true;
    if (containsForbiddenKey(v, depth + 1)) return true;
  }
  return false;
}
function clone(v: any): any { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
function str(v: unknown): string { return typeof v === "string" ? v.trim() : ""; }
// توحيد الأرقام العربية (٠-٩ و۰-۹) إلى إنجليزية في رقم التعريف والرمز،
// حتى لا يفشل الدخول لمجرد اختلاف لوحة المفاتيح بين الإعداد والدخول.
function normalizeDigits(v: string): string {
  return String(v || "").replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) =>
    String(d.charCodeAt(0) % 16));
}
function normCode(v: unknown): string { return normalizeDigits(str(v)); }
function normPin(v: unknown): string {
  return typeof v === "string" ? normalizeDigits(v) : "";
}
function normalizeSlug(v: string): string {
  return String(v || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
}
function validSlug(v: string): boolean { return /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/.test(v || ""); }
function churchMeta(c: ChurchRow) {
  return {
    id: c.id, country: c.country, city: c.city, churchName: c.churchName,
    pastorName: c.pastorName, code: c.pastorCode, churchCode: c.churchCode,
    linkSlug: c.slug, active: c.active, createdAt: c.createdAt, _u: c.updatedAt,
  };
}
const DEFAULT_SERVICES = ["الرياضة الروحية", "الوعظ", "الترنيم", "العزف", "الميديا", "الاستقبال",
  "الشبيبة الناشئة", "الشبيبة الثانوية", "الشبيبة الجامعية", "خدمة الأولاد", "التصوير"];
function churchSeed(c: ChurchRow, nowIso: string) {
  return {
    pastor: { name: c.pastorName, code: c.pastorCode, joinedAt: null, lastLogin: null, lastSeen: null, presenceAt: null, notifSeenAt: null, _u: nowIso },
    members: [],
    services: DEFAULT_SERVICES.map((name, i) => ({ id: "svc-" + i, name, _u: null })),
    deletedServices: [],
    settings: { churchName: c.churchName, country: c.country, city: c.city, churchCode: c.churchCode, churchId: c.id, roleServices: {}, _u: nowIso },
    schedule: { month: nowIso.slice(0, 7), months: {}, _u: null },
    notifications: [], gallery: [], deletedGallery: [], deletedMembers: [],
    deletedNotifs: [], deletedReplies: [], pushRequests: [], deletedPushRequests: [], _rev: 0,
  };
}
// ---------- تصفية العضو ودمج كتابته على الخادم ----------
// العضو لا يستلم إلا شركاء خدماته وإشعاراته وردوده هو (وردود الراعي)
// ومناسباته الظاهرة له وصور المعرض (يراها الكل). أرقام تعريف الشركاء
// لا تخرج إليه، وصفّه وحده كامل لأنه صاحبه.
const ROLE_SERVICE: Record<string, string> = { "الأولاد": "خدمة الأولاد" };
function roleServiceName(data: any, role: string): string {
  const map = (data?.settings && data.settings.roleServices) || {};
  return map[role] || ROLE_SERVICE[role] || role;
}
function memberRowOf(data: any, account: Account): any | null {
  return (Array.isArray(data?.members) ? data.members : [])
    .find((m: any) => String(m?.code ?? "") === String(account.code)) ?? null;
}
function notifVisibleTo(n: any, me: any, myServices: Set<string>): boolean {
  if (!me) return false;
  return n?.targetPersonId
    ? String(n.targetPersonId) === String(me.id)
    : (n?.target === "الكل" || myServices.has(String(n?.target || "")));
}
export function filterChurchDataForMember(data: any, account: Account): any {
  const out = clone(data && typeof data === "object" ? data : {});
  const members = Array.isArray(out.members) ? out.members : [];
  const me = members.find((m: any) => String(m?.code ?? "") === String(account.code)) ?? null;
  const myServices = new Set<string>(Array.isArray(me?.services) ? me.services : []);
  out.pastor = out.pastor ? { name: out.pastor.name || "", role: "pastor" } : null;
  out.members = members
    .filter((m: any) => m === me || (Array.isArray(m?.services) && m.services.some((x: string) => myServices.has(x))))
    .map((m: any) => m === me ? m : {
      id: m.id, name: m.name, role: "member",
      services: Array.isArray(m.services) ? m.services : [], joinedAt: m.joinedAt ?? null,
    });
  out.notifications = (Array.isArray(out.notifications) ? out.notifications : [])
    .filter((n: any) => notifVisibleTo(n, me, myServices))
    .map((n: any) => ({
      ...n,
      replies: (Array.isArray(n.replies) ? n.replies : [])
        .filter((r: any) => me && (String(r?.memberId) === String(me.id) || r?.memberId === "pastor")),
    }));
  const months = (out.schedule && out.schedule.months) || {};
  for (const mk of Object.keys(months)) {
    months[mk] = (Array.isArray(months[mk]) ? months[mk] : []).map((row: any) => {
      const assignments: Record<string, string> = {};
      const responses: Record<string, unknown> = {};
      for (const [role, pid] of Object.entries(row?.assignments || {})) {
        const mine = !!me && String(pid) === String(me.id);
        const visible = mine || myServices.has(roleServiceName(out, role));
        assignments[role] = visible ? String(pid || "") : "";
        const resp = row?.responses?.[role];
        if (mine && resp) responses[role] = resp;
      }
      return { ...row, assignments, responses };
    });
  }
  if (out.schedule) out.schedule = { ...out.schedule, months };
  // شواهد الحذف وطلبات الدفع لا تخرج للعضو (معرّفات من لا يراهم)
  out.deletedServices = []; out.deletedMembers = []; out.deletedNotifs = [];
  out.deletedReplies = []; out.deletedGallery = [];
  out.pushRequests = []; out.deletedPushRequests = [];
  delete out.session;
  return out;
}
// كتابة العضو تُدمج في البيانات الكاملة المخزّنة: حضوره وردوده هو على
// إشعارات يراها وردود مناسباته المعيّن فيها فقط. أي محاولة لتغيير هوية
// الكنيسة أو خدماته أو صفته تُرفض صراحة، وما عداها مما لا يراه يُتجاهل
// فلا يُفقد شيء من بيانات غيره. يعيد null عند الرفض.
export function mergeMemberWrite(stored: any, submitted: any, account: Account): any | null {
  if (!stored || !submitted || typeof submitted !== "object" || Array.isArray(submitted)) return null;
  const me = memberRowOf(stored, account);
  if (!me) return null;
  const os = stored.settings || {}, ns = submitted.settings || {};
  for (const k of ["churchName", "country", "city", "churchCode", "churchId"]) {
    if (ns[k] !== undefined && String(os[k] || "") !== String(ns[k] || "")) return null;
  }
  if (submitted.pastor?.code !== undefined &&
      String(stored.pastor?.code || "") !== String(submitted.pastor.code || "")) return null;
  const subMe = (Array.isArray(submitted.members) ? submitted.members : [])
    .find((m: any) => String(m?.id) === String(me.id));
  if (subMe) {
    const svc = (v: unknown) => (Array.isArray(v) ? v.slice().sort().join(",") : "");
    if (svc(subMe.services) !== svc(me.services)) return null;
    if (subMe.code !== undefined && String(subMe.code) !== String(me.code)) return null;
    if (subMe.name !== undefined && String(subMe.name) !== String(me.name)) return null;
  }
  const out = clone(stored);
  const outMe = memberRowOf(out, account);
  if (subMe && outMe) {
    for (const k of ["presenceAt", "lastSeen", "lastLogin", "joinedAt", "notifSeenAt"]) {
      const v = subMe[k];
      if (v === null || (typeof v === "string" && v.length <= 40)) outMe[k] = v;
    }
  }
  const myServices = new Set<string>(Array.isArray(me.services) ? me.services : []);
  const subNotifs = new Map<string, any>(
    (Array.isArray(submitted.notifications) ? submitted.notifications : [])
      .filter((n: any) => n && n.id !== undefined).map((n: any) => [String(n.id), n]));
  const tombstoned = new Set<string>(
    (Array.isArray(submitted.deletedReplies) ? submitted.deletedReplies : [])
      .map((t: any) => String(t?.id || "")));
  for (const n of Array.isArray(out.notifications) ? out.notifications : []) {
    if (!notifVisibleTo(n, me, myServices)) continue;
    const sub = subNotifs.get(String(n.id));
    if (!sub) continue;
    const others = (Array.isArray(n.replies) ? n.replies : [])
      .filter((r: any) => String(r?.memberId) !== String(me.id));
    const mine = (Array.isArray(sub.replies) ? sub.replies : [])
      .filter((r: any) => r && String(r.memberId) === String(me.id) &&
        typeof r.text === "string" && r.text.trim() && !tombstoned.has(String(r.id)))
      .map((r: any) => ({
        id: String(r.id || "").slice(0, 80), memberId: me.id,
        name: String(me.name || ""), text: r.text.trim().slice(0, 300),
        at: typeof r.at === "string" ? r.at.slice(0, 40) : null,
        _u: typeof r._u === "string" ? r._u.slice(0, 40) : null,
      }))
      .filter((r: any) => r.id);
    n.replies = others.concat(mine)
      .sort((a: any, b: any) => String(a.at || "").localeCompare(String(b.at || "")));
  }
  const subMonths = (submitted.schedule && submitted.schedule.months) || {};
  const outMonths = (out.schedule && out.schedule.months) || {};
  for (const mk of Object.keys(outMonths)) {
    const subRows = new Map<string, any>(
      (Array.isArray(subMonths[mk]) ? subMonths[mk] : []).map((r: any) => [String(r?.date), r]));
    for (const row of Array.isArray(outMonths[mk]) ? outMonths[mk] : []) {
      const sub = subRows.get(String(row?.date));
      if (!sub) continue;
      for (const [role, pid] of Object.entries(row?.assignments || {})) {
        if (String(pid) !== String(me.id)) continue;
        const resp = sub.responses?.[role];
        if (!resp || String(resp.memberId) !== String(me.id)) continue;
        if (resp.status !== "confirmed" && resp.status !== "apologized") continue;
        row.responses = row.responses || {};
        row.responses[role] = {
          memberId: me.id, status: resp.status,
          reason: resp.status === "apologized" ? String(resp.reason || "").slice(0, 200) : "",
          at: typeof resp.at === "string" ? resp.at.slice(0, 40) : null,
        };
      }
    }
  }
  delete out.session;
  return out;
}

export function createHandler(deps: GatewayDeps) {
  const now = deps.now ?? (() => new Date());
  const fetchFn = deps.fetchFn ?? fetch;
  const allowedOrigin = deps.env.allowedOrigin ?? "https://sa81ue11el24-web.github.io";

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
    // reason/detail مرادفان لعميل التطبيق، وerror/messageAr للعقد الموحّد
    return json(req, status, { ok: false, error: code, reason: code, messageAr, detail: messageAr });
  }
  async function requireSession(req: Request, body: Record<string, unknown>, action = ""):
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
    if (!account || !account.isActive) return fail(req, 401, "need_login", MSG.needLogin);
    // جلسة الرمز المؤقت مقيدة خادميًا: لا بيانات ولا تنزيل ولا أي إجراء
    // قبل تعيين الرمز الشخصي، مهما فعلت الواجهة.
    if (account.pinIsTemporary &&
        !["set-personal-pin", "logout", "me"].includes(action)) {
      return fail(req, 403, "must_set_pin", MSG.mustSetPin);
    }
    return { account, tokenHash };
  }
  async function checkClientVersion(req: Request, body: Record<string, unknown>): Promise<Response | null> {
    const version = await deps.db.getVersion();
    const min = version?.minVersionCode ?? 1;
    const client = typeof body.clientVersionCode === "number" ? body.clientVersionCode : 0;
    if (client < min) {
      return json(req, 426, {
        ok: false, error: "forced_update", reason: "forced_update", messageAr: MSG.forcedUpdate,
        detail: MSG.forcedUpdate, minVersionCode: min, latestVersionCode: version?.versionCode ?? null,
      });
    }
    return null;
  }
  async function newSession(account: Account) {
    const tokenBytes = new Uint8Array(32);
    crypto.getRandomValues(tokenBytes);
    const sessionToken = bytesToBase64Url(tokenBytes);
    const expiresAt = new Date(now().getTime() + SESSION_DAYS * 86400000).toISOString();
    await deps.db.createSession({ tokenHash: await sha256Hex(sessionToken), accountId: account.id, expiresAt });
    return { sessionToken, expiresAt };
  }
  function publicAccount(a: Account) {
    return {
      id: a.id, code: a.code, displayName: a.displayName, role: a.role,
      churchId: a.churchId, mustSetPin: !!a.pinIsTemporary,
    };
  }
  // رمز مؤقت حرفي من 12 رقمًا يُعرض مرة واحدة مجمّعًا، ويُحفظ مجزّأ
  // PBKDF2 فقط على الحساب مع علم الإلزام والانتهاء. إصدار جديد يستبدله
  // ويلغي جلسات الحساب ذرّيًا في القاعدة.
  async function issueTempCodeFor(church: ChurchRow, code: string,
      displayName: string, role: string) {
    let digits = "";
    while (digits.length < 12) {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      for (const x of b) if (x < 250 && digits.length < 12) digits += String(x % 10);
    }
    if (/^(.)\1+$/.test(digits) || digits === "123456789012") digits = "9" + digits.slice(1);
    const tempExpiresAt = new Date(now().getTime() + TEMP_CODE_HOURS * 3600000).toISOString();
    const account: Account = {
      id: `church:${church.id}:${code}`, scope: "church", churchId: church.id,
      code, displayName, role, pinHash: await hashPin(digits),
      isActive: true, failedAttempts: 0, lockedUntil: null,
      pinIsTemporary: true, tempExpiresAt,
    };
    if (!await deps.db.issueTempCode(account, tempExpiresAt)) return null;
    return {
      tempCode: digits.replace(/(\d{4})(?=\d)/g, "$1-"),
      tempCodeExpiresAt: tempExpiresAt, tempCodeHours: TEMP_CODE_HOURS,
      account: publicAccount(account),
    };
  }

  async function handleLogin(req: Request, body: Record<string, unknown>): Promise<Response> {
    const code = normCode(body.code ?? body.accountId);
    const pin = normPin(body.pin);
    const scope = str(body.scope);
    if (!code || !pin) return fail(req, 400, "bad_request", MSG.badRequest);
    let account: Account | null = null;
    let church: ChurchRow | null = null;
    // دخول موحّد برقم التعريف والرمز فقط: الخادم يعرف دور الحساب،
    // فلا اختيار نوع دخول ولا اسم ولا رمز كنيسة يرفض المؤسس أو غيره.
    // scope القديم (founder/church) يبقى مقبولًا للنسخ السابقة، وإن
    // دخل المؤسس من واجهة قديمة بصفة كنيسة يُنقَذ حسابه بدل رفضه.
    const founder = await deps.db.findFounder();
    const founderMatch = founder && normalizeDigits(founder.code) === code
      ? founder : null;
    if (scope === "founder" || (scope !== "church" && founderMatch)) {
      account = founderMatch;
    } else {
      const slug = normalizeSlug(str(body.slug ?? body.churchSlug));
      const churchId = str(body.churchId);
      const churchCode = normalizeDigits(str(body.churchCode)).toUpperCase();
      if (churchId) church = await deps.db.getChurch(churchId);
      else if (slug) church = await deps.db.getChurchBySlug(slug);
      else if (churchCode) church = await deps.db.getChurchByCode(churchCode);
      else church = await deps.db.getChurchByPastorCode(code);
      if (church) account = await deps.db.findChurchAccount(church.id, code);
      if (!account && founderMatch) { account = founderMatch; church = null; }
    }
    if (account?.lockedUntil && new Date(account.lockedUntil).getTime() > now().getTime()) {
      return fail(req, 429, "locked", MSG.locked);
    }
    // الرمز المؤقت يُدخل مجمّعًا بشرطات أو بلا شرطات، وبأرقام عربية أو إنجليزية
    const pinCandidate = account?.pinIsTemporary ? pin.replace(/[\s-]/g, "") : pin;
    const pinResult = await verifyPin(pinCandidate, account?.pinHash ?? DUMMY_HASH);
    if (!account || !account.isActive || !pinResult) {
      if (account) {
        // زيادة ذرّية في القاعدة: المحاولات المتوازية تُعدّ كلها ويُقفل
        // الحساب عند الحدّ، ولا تُمدَّد مدة قفل قائم بمحاولات جديدة.
        await deps.db.recordLoginFailure(account.id, MAX_FAILED_ATTEMPTS,
          new Date(now().getTime() + LOCK_MINUTES * 60000).toISOString());
      }
      return fail(req, 401, "bad-credentials", MSG.badLogin);
    }
    if (church && !church.active) return fail(req, 403, "church-inactive", MSG.churchInactive);
    if (!await deps.db.recordLoginSuccess(account.id)) {
      return fail(req, 429, "locked", MSG.locked);
    }
    if (account.pinIsTemporary &&
        (!account.tempExpiresAt || new Date(account.tempExpiresAt).getTime() <= now().getTime())) {
      return fail(req, 410, "temp_code_expired", MSG.tempExpired);
    }
    if (pinResult === "legacy") await deps.db.updateAccountPin(account.id, await hashPin(pin));
    const session = await newSession(account);
    return json(req, 200, {
      ok: true, ...session, account: publicAccount(account),
      mustSetPin: !!account.pinIsTemporary,
      tempCodeExpiresAt: account.pinIsTemporary ? account.tempExpiresAt : null,
      messageAr: account.pinIsTemporary ? MSG.mustSetPin : undefined,
      church: church ? churchMeta(church) : null,
    });
  }

  async function handle(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
    if (req.method !== "POST") return fail(req, 405, "method_not_allowed", MSG.badRequest);
    let body: Record<string, unknown>;
    try { body = (await req.json()) as Record<string, unknown>; }
    catch { return fail(req, 400, "bad_request", MSG.badRequest); }
    const action = typeof body.action === "string" ? body.action : "";

    try {
      switch (action) {
        case "version": {
          const v = await deps.db.getVersion();
          if (!v) return fail(req, 404, "no_version", MSG.noVersion);
          return json(req, 200, {
            ok: true, versionCode: v.versionCode, versionName: v.versionName,
            notesAr: v.notesAr, minVersionCode: v.minVersionCode,
          });
        }
        case "meta": {
          // وصفية غير حساسة قبل الدخول فقط: وجود المؤسس واسم الكنيسة برابطها
          const founder = await deps.db.findFounder();
          let church: ChurchRow | null = null;
          const slug = normalizeSlug(str(body.slug));
          const churchCode = normalizeDigits(str(body.churchCode)).toUpperCase();
          const pastorCode = normCode(body.pastorCode);
          if (slug) church = await deps.db.getChurchBySlug(slug);
          else if (churchCode) church = await deps.db.getChurchByCode(churchCode);
          else if (pastorCode) church = await deps.db.getChurchByPastorCode(pastorCode);
          return json(req, 200, {
            ok: true, founderExists: !!founder,
            meta: church ? churchMeta(church) : null,
          });
        }
        case "founder-create": {
          // إنشاء المؤسس أول مرة فقط، يختار رقمه ورمزه بنفسه فيُجزّأ خادميًا
          if (await deps.db.findFounder()) return fail(req, 409, "founder-exists", MSG.founderExists);
          const code = normCode(body.code);
          const pin = normPin(body.pin);
          if (!code || code.length > 20) return fail(req, 400, "bad_request", MSG.badRequest);
          if (!isAcceptablePin(pin)) return fail(req, 400, "setup_weak_pin", MSG.setupWeakPin);
          const account: Account = {
            id: "founder:" + code, scope: "founder", churchId: null, code,
            displayName: "صموئيل سمعان", role: "founder", pinHash: await hashPin(pin),
            isActive: true, failedAttempts: 0, lockedUntil: null,
            pinIsTemporary: false, tempExpiresAt: null,
          };
          if (!await deps.db.createAccount(account)) {
            return fail(req, 409, "founder-exists", MSG.founderExists);
          }
          const session = await newSession(account);
          return json(req, 200, { ok: true, ...session, account: publicAccount(account) });
        }
        case "login":
          return await handleLogin(req, body);
        case "setup-status":
        case "setup-complete":
          // روابط الإعداد ملغاة نهائيًا: لا دخول إلا برمز مؤقت حرفي من المؤسس
          return fail(req, 410, "setup_link_disabled", MSG.setupLinkDisabled);
        case "set-personal-pin": {
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          if (!auth.account.pinIsTemporary) {
            return fail(req, 400, "bad_request", "رمزك شخصي من قبل؛ غيّره من «تغيير الرمز الشخصي».");
          }
          if (!auth.account.tempExpiresAt ||
              new Date(auth.account.tempExpiresAt).getTime() <= now().getTime()) {
            return fail(req, 410, "temp_code_expired", MSG.tempExpired);
          }
          const newPin = normPin(body.newPin ?? body.pin);
          if (!isAcceptablePin(newPin)) return fail(req, 400, "setup_weak_pin", MSG.setupWeakPin);
          if (await verifyPin(newPin.replace(/[\s-]/g, ""), auth.account.pinHash)) {
            return fail(req, 400, "setup_weak_pin", "اختر رمزًا شخصيًا مختلفًا عن الرمز المؤقت.");
          }
          const done = await deps.db.completeTempPin(
            auth.account.id, auth.account.pinHash, await hashPin(newPin));
          if (!done) return fail(req, 410, "temp_code_expired", MSG.tempExpired);
          await deps.db.deleteOtherSessions(auth.account.id, auth.tokenHash);
          const church = auth.account.churchId
            ? await deps.db.getChurch(auth.account.churchId) : null;
          return json(req, 200, {
            ok: true, mustSetPin: false,
            messageAr: "تم تعيين رمزك الشخصي، ومات الرمز المؤقت ولن يعمل ثانية.",
            account: publicAccount({ ...auth.account, pinIsTemporary: false }),
            church: church ? churchMeta(church) : null,
          });
        }
        case "logout": {
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          await deps.db.deleteSession(auth.tokenHash); // إلغاء خادمي فوري
          return json(req, 200, { ok: true });
        }
        case "me": {
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          const church = auth.account.churchId
            ? await deps.db.getChurch(auth.account.churchId) : null;
          return json(req, 200, {
            ok: true, account: publicAccount(auth.account),
            mustSetPin: !!auth.account.pinIsTemporary,
            tempCodeExpiresAt: auth.account.pinIsTemporary ? auth.account.tempExpiresAt : null,
            church: church ? churchMeta(church) : null,
          });
        }
        case "registry-read": {
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder-only", MSG.founderOnly);
          const churches = await deps.db.listChurches();
          return json(req, 200, {
            ok: true,
            data: {
              founder: { name: "صموئيل سمعان", code: auth.account.code },
              churches: churches.map(churchMeta), deletedChurches: [],
            },
          });
        }
        case "registry-write": {
          // تعديل وصفية الكنائس وإيقافها وحذفها للمؤسس وحده؛ إنشاء كنيسة
          // جديدة عبر church-create حصرًا، ولا بيانات داخلية من هنا أبدًا.
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder-only", MSG.founderOnly);
          const data = body.data as any;
          if (!data || !Array.isArray(data.churches)) return fail(req, 400, "bad_request", MSG.badRequest);
          if (containsForbiddenKey(data, 0)) return fail(req, 400, "plain-pin-forbidden", MSG.plaintextForbidden);
          const existing = await deps.db.listChurches();
          const byId = new Map(existing.map((c) => [c.id, c]));
          const keep = new Set<string>();
          for (const entry of data.churches) {
            const cur = byId.get(String(entry?.id || ""));
            if (!cur) return fail(req, 400, "bad_request", "إنشاء كنيسة جديدة من «مشاركة التطبيق» فقط.");
            const slug = normalizeSlug(str(entry.linkSlug));
            if (!validSlug(slug)) return fail(req, 400, "bad_request", "رابط الكنيسة غير صالح.");
            if (existing.some((c) => c.id !== cur.id && c.slug === slug)) {
              return fail(req, 409, "slug-taken", MSG.slugTaken);
            }
            keep.add(cur.id);
            await deps.db.updateChurchMeta({
              ...cur,
              country: str(entry.country) || cur.country,
              city: str(entry.city) || cur.city,
              churchName: str(entry.churchName) || cur.churchName,
              pastorName: str(entry.pastorName) || cur.pastorName,
              slug, active: entry.active !== false,
              updatedAt: now().toISOString(),
            });
          }
          for (const c of existing) if (!keep.has(c.id)) await deps.db.deleteChurch(c.id);
          const churches = await deps.db.listChurches();
          return json(req, 200, {
            ok: true,
            data: {
              founder: { name: "صموئيل سمعان", code: auth.account.code },
              churches: churches.map(churchMeta), deletedChurches: [],
            },
          });
        }
        case "church-create": {
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder-only", MSG.founderOnly);
          const country = str(body.country), city = str(body.city);
          const churchName = str(body.churchName), pastorName = str(body.pastorName);
          const pastorCode = normCode(body.pastorCode ?? body.code);
          const slug = normalizeSlug(str(body.linkSlug ?? body.slug));
          if (!country || !city || !churchName || !pastorName || !pastorCode || !validSlug(slug)) {
            return fail(req, 400, "bad_request", "املأ البلد والمدينة واسم الكنيسة واسم الراعي ورقم تعريفه ورابط كنيسته الخاص.");
          }
          if (await deps.db.getChurchBySlug(slug)) return fail(req, 409, "slug-taken", MSG.slugTaken);
          if (await deps.db.getChurchByPastorCode(pastorCode)) {
            return fail(req, 409, "pastor-code-taken", MSG.pastorCodeTaken);
          }
          const idBytes = new Uint8Array(6); crypto.getRandomValues(idBytes);
          const churchId = "ch" + bytesToHex(idBytes);
          let churchCode = "";
          for (let i = 0; i < 10 && !churchCode; i++) {
            const b = new Uint8Array(3); crypto.getRandomValues(b);
            const cand = "CH-" + bytesToHex(b).toUpperCase().slice(0, 5);
            if (!await deps.db.getChurchByCode(cand)) churchCode = cand;
          }
          const nowIso = now().toISOString();
          const church: ChurchRow = {
            id: churchId, slug, country, city, churchName, pastorName,
            pastorCode, churchCode, active: true, createdAt: nowIso, updatedAt: nowIso,
          };
          if (!await deps.db.createChurch(church, churchSeed(church, nowIso))) {
            return fail(req, 409, "slug-taken", MSG.slugTaken);
          }
          const issued = await issueTempCodeFor(church, pastorCode, pastorName, "pastor");
          if (!issued) return fail(req, 500, "server_error", "أُنشئت الكنيسة وتعذّر إصدار الرمز المؤقت للراعي. أصدره من قائمة الكنائس.");
          return json(req, 200, {
            ok: true, church: churchMeta(church),
            tempCode: issued.tempCode, tempCodeExpiresAt: issued.tempCodeExpiresAt,
            tempCodeHours: issued.tempCodeHours,
          });
        }
        case "read":
        case "write": {
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          if (auth.account.role === "founder" || !auth.account.churchId) {
            return fail(req, 403, "founder-isolated", MSG.founderIsolated);
          }
          const outdated = await checkClientVersion(req, body);
          if (outdated) return outdated;
          const church = await deps.db.getChurch(auth.account.churchId);
          if (!church) return fail(req, 404, "church-not-found", MSG.churchNotFound);
          if (!church.active) return fail(req, 403, "church-inactive", MSG.churchInactive);
          const row = await deps.db.getChurchData(church.id);
          if (action === "read") {
            const full = row?.data ?? churchSeed(church, now().toISOString());
            // العضو يستلم المصفّى خادميًا فقط؛ الراعي يستلم الكامل
            const data = auth.account.role === "member"
              ? filterChurchDataForMember(full, auth.account) : full;
            return json(req, 200, {
              ok: true, data, filtered: auth.account.role === "member",
              revision: row?.revision ?? 0, church: churchMeta(church),
            });
          }
          const data = body.data as any;
          if (!data || typeof data !== "object" || Array.isArray(data)) {
            return fail(req, 400, "bad_request", MSG.badRequest);
          }
          if (containsForbiddenKey(data, 0)) {
            return fail(req, 400, "plain-pin-forbidden", MSG.plaintextForbidden);
          }
          if (auth.account.role === "member") {
            // كتابة العضو (من بيانات مصفّاة) تُدمج في الكاملة المخزّنة،
            // فلا تُفقد بيانات لا يراها ولا يتغيّر ما ليس له.
            const merged = row ? mergeMemberWrite(row.data, data, auth.account) : null;
            if (!merged) {
              return fail(req, 403, "member-write-forbidden",
                "العضو لا يغيّر بيانات الكنيسة الوصفية ولا الأعضاء وخدماتهم؛ ذلك للراعي.");
            }
            const savedMember = await deps.db.saveChurchData(church.id, merged, auth.account.id);
            if (!savedMember) return fail(req, 500, "server_error", "تعذّر الحفظ على الخادم. حاول من جديد.");
            return json(req, 200, { ok: true, revision: savedMember.revision, updatedAt: savedMember.updatedAt });
          }
          const clean = clone(data);
          delete clean.session;
          // هوية الكنيسة الوصفية من سجل المؤسس حصرًا
          clean.settings = {
            ...(clean.settings || {}), churchName: church.churchName, country: church.country,
            city: church.city, churchCode: church.churchCode, churchId: church.id,
          };
          if (clean.pastor) { clean.pastor.name = church.pastorName; clean.pastor.code = church.pastorCode; }
          if (Array.isArray(clean.members)) {
            for (const m of clean.members) m.role = (m.isPastor || m.title === "راعٍ") ? "pastor" : "member";
          }
          const saved = await deps.db.saveChurchData(church.id, clean, auth.account.id);
          if (!saved) return fail(req, 500, "server_error", "تعذّر الحفظ على الخادم. حاول من جديد.");
          return json(req, 200, { ok: true, revision: saved.revision, updatedAt: saved.updatedAt });
        }
        case "founder-issue-temp-code":
        case "pastor-issue-member-temp-code":
        case "create-invite": {
          // المؤسس يصدر للراعي فقط. الراعي يصدر لأعضاء كنيسته هو فقط،
          // باسم كنيسته ورابطها، ولا يقدر إعطاء التطبيق لكنيسة أخرى.
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          const pastorIssuing = action === "pastor-issue-member-temp-code";
          if (pastorIssuing ? auth.account.role !== "pastor"
                            : auth.account.role !== "founder") {
            return fail(req, 403, "forbidden", pastorIssuing
              ? "إصدار رمز العضو لراعي كنيسته فقط."
              : MSG.founderOnlyCode);
          }
          const church = await deps.db.getChurch(
            pastorIssuing ? String(auth.account.churchId || "") : str(body.churchId));
          if (!church) return fail(req, 404, "church-not-found", MSG.churchNotFound);
          if (!church.active) return fail(req, 403, "church-inactive", MSG.churchInactive);
          let role = pastorIssuing ? "member" : (str(body.role) || "pastor");
          if (!pastorIssuing && role !== "pastor") {
            return fail(req, 403, "founder-pastor-only",
              "المؤسس يصدر الرمز للراعي فقط؛ أعضاء الكنيسة يصدر لهم راعيهم.");
          }
          let code = "", displayName = "";
          if (role === "pastor") {
            code = church.pastorCode; displayName = church.pastorName;
          } else if (role === "member") {
            const row = await deps.db.getChurchData(church.id);
            const memberId = str(body.memberId);
            const memberCode = normCode(body.code ?? body.memberCode);
            const member = (row?.data?.members || []).find((m: any) =>
              (memberId && String(m.id) === memberId) ||
              (memberCode && normalizeDigits(String(m.code)) === memberCode));
            if (!member) return fail(req, 404, "member-not-found", MSG.memberNotFound);
            code = normalizeDigits(String(member.code)); displayName = String(member.name);
            // من حدّده الراعي راعيًا يتمتع بصلاحيات الراعي الأساسية نفسها
            if (pastorIssuing && (member.isPastor || member.title === "راعٍ")) role = "pastor";
          } else {
            return fail(req, 400, "bad_request", MSG.badRequest);
          }
          const issued = await issueTempCodeFor(church, code, displayName, role);
          if (!issued) return fail(req, 500, "server_error", "تعذّر إصدار الرمز المؤقت. حاول من جديد.");
          return json(req, 200, {
            ok: true, church: churchMeta(church), code, displayName, role,
            tempCode: issued.tempCode, tempCodeExpiresAt: issued.tempCodeExpiresAt,
            tempCodeHours: issued.tempCodeHours,
          });
        }
        case "change-pin": {
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          const currentPin = normPin(body.currentPin);
          const newPin = normPin(body.newPin);
          if (!await verifyPin(currentPin, auth.account.pinHash)) {
            return fail(req, 401, "wrong-current-pin", MSG.wrongCurrentPin);
          }
          if (!isAcceptablePin(newPin)) return fail(req, 400, "setup_weak_pin", MSG.setupWeakPin);
          await deps.db.updateAccountPin(auth.account.id, await hashPin(newPin));
          // تغيير الرمز يلغي جلسات الأجهزة الأخرى فورًا؛ جلسة هذا الجهاز
          // تبقى لأنه أثبت رمزه الحالي للتو.
          await deps.db.deleteOtherSessions(auth.account.id, auth.tokenHash);
          return json(req, 200, { ok: true, messageAr: "تم تغيير رمزك الشخصي، وأُلغيت جلسات أجهزتك الأخرى." });
        }
        case "contact": {
          // رقم تواصل المؤسس سرّ خادمي لا يوجد في الكود العام؛ يُعاد
          // بجلسة راعٍ أو مؤسس فقط (قسم «تواصل معنا» للرعاة).
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "pastor" && auth.account.role !== "founder") {
            return fail(req, 403, "pastor-only", MSG.pastorOnly);
          }
          const phone = str(deps.env.founderContactPhone);
          if (!phone) {
            return fail(req, 503, "contact_not_configured",
              "رقم التواصل غير مضبوط على الخادم بعد. يلزم ضبطه في أسرار الخادم أولًا.");
          }
          return json(req, 200, { ok: true, name: "صموئيل سمعان", phone });
        }
        case "download-url": {
          const auth = await requireSession(req, body, action);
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
        case "backup-export": {
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder-only", MSG.founderOnly);
          const churches = await deps.db.listChurches();
          const rows = [];
          for (const c of churches) {
            const row = await deps.db.getChurchData(c.id);
            rows.push({ rowId: "ajf-church-" + c.id, churchId: c.id, data: row?.data ?? null });
          }
          return json(req, 200, {
            ok: true,
            registry: {
              founder: { name: "صموئيل سمعان", code: auth.account.code },
              churches: churches.map(churchMeta), deletedChurches: [],
            },
            churches: rows,
          });
        }
        case "restore": {
          // استعادة مؤكدة للمؤسس وحده: بيانات الكنائس ووصفيتها، بلا رموز
          // (الحسابات ورموزها لا تُستبدل من ملف؛ انظر DEPLOY-AR.md).
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          if (auth.account.role !== "founder") return fail(req, 403, "founder-only", MSG.founderOnly);
          if (body.confirm !== true) return fail(req, 400, "restore-confirm", MSG.restoreConfirm);
          const registry = body.registry as any;
          const rows = Array.isArray(body.churches) ? body.churches : null;
          if (!registry || !Array.isArray(registry.churches) || !rows) {
            return fail(req, 400, "bad_request", MSG.badRequest);
          }
          if (containsForbiddenKey(rows, 0)) {
            return fail(req, 400, "plain-pin-forbidden", MSG.plaintextForbidden);
          }
          const lines: string[] = [];
          for (const entry of registry.churches) {
            const id = String(entry?.id || "");
            const slug = normalizeSlug(str(entry?.linkSlug));
            if (!id || !validSlug(slug)) { lines.push("✗ كنيسة بلا معرّف أو رابط صالح: تُركت."); continue; }
            const existing = await deps.db.getChurch(id);
            const church: ChurchRow = {
              id, slug, country: str(entry.country), city: str(entry.city),
              churchName: str(entry.churchName), pastorName: str(entry.pastorName),
              pastorCode: str(entry.code), churchCode: str(entry.churchCode),
              active: entry.active !== false,
              createdAt: entry.createdAt || now().toISOString(), updatedAt: now().toISOString(),
            };
            if (existing) await deps.db.updateChurchMeta(church);
            else await deps.db.createChurch(church, churchSeed(church, now().toISOString()));
            const row = rows.find((r: any) => String(r?.churchId || "") === id);
            if (row?.data) {
              const clean = clone(row.data); delete clean.session;
              await deps.db.saveChurchData(id, clean, auth.account.id);
              lines.push(`✓ كنيسة «${church.churchName}»: استُعيدت بياناتها.`);
            } else {
              lines.push(`— كنيسة «${church.churchName}»: وصفية فقط، لا بيانات صف في النسخة.`);
            }
          }
          return json(req, 200, { ok: true, lines });
        }
        case "push-test":
        case "push-send": {
          const auth = await requireSession(req, body, action);
          if (auth instanceof Response) return auth;
          const kind = action === "push-test" ? "test" : str(body.kind);
          if (!["test", "service", "member", "reply"].includes(kind)) {
            return fail(req, 400, "bad_request", MSG.badRequest);
          }
          if ((kind === "service" || kind === "member") && auth.account.role !== "pastor") {
            return fail(req, 403, "pastor-only", MSG.pastorOnly);
          }
          if (kind === "reply" && auth.account.role !== "member") {
            return fail(req, 403, "member-only", "ردّ العضو إلى الراعي من حساب عضو فقط.");
          }
          const appId = deps.env.oneSignalAppId;
          const apiKey = deps.env.oneSignalRestApiKey;
          if (!appId || !apiKey) {
            return json(req, 503, {
              ok: false, configured: false, error: "push_not_configured",
              reason: "push_not_configured", messageAr: MSG.pushNotConfigured, detail: MSG.pushNotConfigured,
            });
          }
          // المستلمون خادميًا من بيانات الكنيسة؛ النص الفوري عام بلا محتوى حساس
          let codes: string[] = [];
          let contents = "عندك إشعار جديد في تطبيق عند قدمي يسوع. افتح التطبيق لقراءته.";
          if (kind === "test") {
            if (!auth.account.churchId) return fail(req, 400, "bad_request", MSG.badRequest);
            codes = [auth.account.code];
            contents = "هذا إشعار اختبار: الإشعارات تعمل على هذا الجهاز.";
          } else {
            const churchId = auth.account.churchId as string;
            const church = await deps.db.getChurch(churchId);
            if (!church || !church.active) return fail(req, 403, "church-inactive", MSG.churchInactive);
            const row = await deps.db.getChurchData(churchId);
            const members = row?.data?.members || [];
            if (kind === "service") {
              const service = str(body.service);
              if (!service) return fail(req, 400, "bad_request", MSG.badRequest);
              codes = members.filter((m: any) => (m.services || []).includes(service))
                .map((m: any) => String(m.code));
              contents = "عندك إشعار جديد لخدمتك في تطبيق عند قدمي يسوع. افتح التطبيق لقراءته.";
            } else if (kind === "member") {
              const member = members.find((m: any) => String(m.id) === str(body.memberId));
              if (!member) return fail(req, 404, "member-not-found", MSG.memberNotFound);
              codes = [String(member.code)];
            } else { // reply: إلى الراعي فقط
              codes = [church.pastorCode];
              contents = "وصلك ردّ جديد من عضو في تطبيق عند قدمي يسوع. افتح التطبيق لقراءته.";
            }
          }
          const externalIds = codes.map((c) => `${auth.account.churchId}:${c}`);
          if (!externalIds.length) {
            return json(req, 200, {
              ok: false, configured: true, error: "push_no_recipients", recipients: 0,
              messageAr: MSG.pushNoRecipients, detail: MSG.pushNoRecipients,
            });
          }
          const res = await fetchFn("https://onesignal.com/api/v1/notifications", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Basic ${apiKey}` },
            body: JSON.stringify({
              app_id: appId,
              include_aliases: { external_id: externalIds },
              target_channel: "push",
              headings: { ar: "عند قدمي يسوع", en: "At Jesus Feet" },
              contents: { ar: contents, en: "You have a new notification. Open the app to read it." },
            }),
          });
          if (!res.ok) return fail(req, 502, "push_failed", MSG.pushFailed);
          const data: any = await res.json().catch(() => ({}));
          const recipients = typeof data?.recipients === "number" ? data.recipients : null;
          if (!data?.id || recipients === 0) {
            return json(req, 200, {
              ok: false, configured: true, error: "push_no_recipients", recipients: 0,
              messageAr: MSG.pushNoRecipients, detail: MSG.pushNoRecipients,
            });
          }
          return json(req, 200, {
            ok: true, configured: true, recipients, messageAr: MSG.pushSent, detail: MSG.pushSent,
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
