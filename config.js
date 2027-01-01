'use strict';
/* إعداد واحد واضح لربط التطبيق بالوسيط الخادمي ajf-churches-gateway.
   عنوان الوسيط فقط؛ لا كلمة سر ولا مفتاح ولا رمز هنا أبدًا.
   appVersionCode رقم الإصدار الداخلي (الإصدار ١ ثابت حتى يخبر جابر)،
   وعند بناء APK يختم build.sh الرقمين في النسخة المغلّفة. */
window.AJF_CONFIG = {
  apiBase: 'https://dgbguujgomwswydljypd.supabase.co/functions/v1/ajf-churches-gateway',
  appVersionCode: 1,
  appVersionName: '1',
  versionUrl: 'version.json'
};
