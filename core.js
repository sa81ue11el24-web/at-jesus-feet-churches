'use strict';
/* منطق «عند قدمي يسوع للكنائس» القابل للاختبار: جلسة، تنقّل، تحديثات،
   بحث مستقل، عميل وسيط. يعمل في المتصفح (window.AjfCore) وفي Node.
   لا أسرار هنا، ولا رمز دخول يُحفظ على الجهاز أبدًا — رمز الجلسة فقط. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AjfCore = api;
})(typeof self !== 'undefined' ? self : this, function () {

  const SESSION_KEY = 'ajf-churches-session-v2';
  function createSessionStore(storage) {
    return {
      load() {
        try {
          const s = JSON.parse(storage.getItem(SESSION_KEY) || 'null');
          return (s && s.sessionToken && s.account && s.account.code) ? s : null;
        } catch (e) { return null; }
      },
      save(session) {
        // لا يُحفظ أي رمز دخول: رمز الجلسة وهوية الحساب ووصفية الكنيسة فقط
        const clean = {
          sessionToken: session.sessionToken, expiresAt: session.expiresAt,
          account: session.account, church: session.church || null
        };
        storage.setItem(SESSION_KEY, JSON.stringify(clean));
      },
      clear() { storage.removeItem(SESSION_KEY); }
    };
  }

  /* التنقّل: رجوع للسابق بنفس المكان ثم الرئيسية */
  function createNavStack(homeHash) {
    const stack = []; let current = null;
    return {
      visit(entry) {
        if (current && current.hash !== entry.hash) stack.push(current);
        current = entry;
      },
      setCurrent(entry) { current = entry; },
      updateCurrent(patch) { if (current) Object.assign(current, patch); },
      current() { return current; },
      depth() { return stack.length; },
      back() {
        if (stack.length) { const prev = stack.pop(); current = prev; return prev; }
        const home = { hash: homeHash || '#/home', scrollY: 0, ui: null };
        current = home; return home;
      }
    };
  }

  function isNewerVersion(remote, local) {
    const r = parseInt(remote, 10), l = parseInt(local, 10);
    return Number.isFinite(r) && Number.isFinite(l) && r > l;
  }
  function isBelowMinVersionCode(appVersionCode, minVersionCode) {
    const a = parseInt(appVersionCode, 10), m = parseInt(minVersionCode, 10);
    return Number.isFinite(a) && Number.isFinite(m) && a < m;
  }

  /* بحث عربي متسامح مع الهمزات والتاء المربوطة — شاشة بحث مستقلة */
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[ً-ٰٟ]/g, '').replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/\s+/g, ' ').trim();
  }
  function searchAll(db, query, opts) {
    opts = opts || {};
    const q = norm(query);
    const out = { members: [], services: [], notifications: [], gallery: [] };
    if (!q || !db) return out;
    const hit = (parts) => norm(parts.filter(Boolean).join(' ')).includes(q);
    const myServices = opts.myServices || null; // للعضو: شركاؤه فقط
    for (const m of db.members || []) {
      if (myServices && !(m.services || []).some((s) => myServices.includes(s))) continue;
      if (hit([m.name, (m.services || []).join(' ')])) out.members.push(m);
    }
    for (const s of db.services || []) {
      if (myServices && !myServices.includes(s.name)) continue;
      if (hit([s.name])) out.services.push(s);
    }
    for (const n of db.notifications || []) {
      if (opts.visibleNotification && !opts.visibleNotification(n)) continue;
      if (hit([n.text, n.target])) out.notifications.push(n);
    }
    for (const g of db.gallery || []) if (hit([g.title])) out.gallery.push(g);
    return out;
  }
  function countResults(r) {
    return r.members.length + r.services.length + r.notifications.length + r.gallery.length;
  }

  /* عميل الوسيط: POST بجسم JSON فيه action، والجلسة في الجسم.
     الأخطاء {error, messageAr} وتُعرض messageAr. */
  function createApiClient(opts) {
    const fetchFn = opts.fetchFn;
    const clientVersionCode = opts.appVersionCode;
    const base = String(opts.apiBase || '').replace(/\/+$/, '');
    async function call(action, body) {
      if (!base) { const e = new Error('لم يُربط الوسيط الخادمي بعد'); e.code = 'not-configured'; throw e; }
      let res;
      try {
        res = await fetchFn(base, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.assign({ action }, body || {}))
        });
      } catch (err) {
        const e = new Error('لا اتصال بالوسيط الآن'); e.code = 'network'; throw e;
      }
      let data = null;
      try { data = await res.json(); } catch (e) { /* بلا JSON */ }
      if (!res.ok || (data && data.ok === false)) {
        const e = new Error((data && (data.messageAr || data.detail)) || ('خطأ من الوسيط (' + res.status + ')'));
        e.code = (data && (data.reason || data.error)) || 'server';
        e.status = res.status; e.data = data;
        throw e;
      }
      return data || {};
    }
    return {
      configured: !!base, call,
      login(body) { return call('login', body); },
      logout(sessionToken) { return call('logout', { sessionToken }); },
      me(sessionToken) { return call('me', { sessionToken }); },
      read(sessionToken) { return call('read', { sessionToken, clientVersionCode }); },
      write(sessionToken, data) { return call('write', { sessionToken, clientVersionCode, data }); },
      version() { return call('version', {}); },
      downloadUrl(sessionToken) { return call('download-url', { sessionToken }); },
      pushTest(sessionToken) { return call('push-test', { sessionToken }); },
      pushSend(sessionToken, body) { return call('push-send', Object.assign({ sessionToken }, body)); }
    };
  }

  function normalizeVersionInfo(info, appVersionCode) {
    info = info || {};
    return {
      currentVersionCode: appVersionCode,
      latestVersionCode: info.versionCode,
      latestVersionName: info.versionName || '',
      minVersionCode: info.minVersionCode,
      notesAr: info.notesAr || '',
      updateAvailable: isNewerVersion(info.versionCode, appVersionCode),
      forcedUpdate: isBelowMinVersionCode(appVersionCode, info.minVersionCode)
    };
  }
  async function checkForUpdate(opts) {
    const res = await opts.fetchFn(opts.versionUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error('تعذّر جلب ملف النسخة (' + res.status + ')');
    return normalizeVersionInfo(await res.json(), opts.appVersionCode);
  }

  return {
    SESSION_KEY, createSessionStore, createNavStack,
    isNewerVersion, isBelowMinVersionCode, norm, searchAll, countResults,
    createApiClient, checkForUpdate, normalizeVersionInfo
  };
});
