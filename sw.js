// يخلي البرنامج يفتح من غير نت، ويبعت إشعار يومي بالمتأخرين.
// license.json مش بيتخزن أبداً عشان القفل يشتغل.
const CACHE = 'gym-v5';
const DATA = 'gym-data'; // ملخص بيانات اللاعبين للإشعارات (البرنامج بيحدّثه)
const FILES = ['./', 'index.html', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png', 'badge-96.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== DATA).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // الخط (Google Fonts): من الكاش الأول عشان يفضل شغال من غير نت
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res;
    })));
    return;
  }
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('license.json') || url.pathname.endsWith('version.json') || url.pathname.includes('__')) return;
  // ملفات البرنامج: النت الأول (عشان التحديثات توصل)، ولو مفيش نت يفتح من الكاش
  e.respondWith(
    fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});

/* ===== إشعار يومي والبرنامج مقفول (Chrome بيصحّي البرنامج في الخلفية لو متثبت) ===== */
const u = p => new URL(p, self.registration.scope).href;
function today() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
async function dailyCheck() {
  const c = await caches.open(DATA);
  const r = await c.match(u('./__summary'));
  if (!r) return;
  const s = await r.json();
  if (!s.notify) return;
  const t = today();
  const last = await c.match(u('./__lastNotified'));
  if (last && (await last.text()) === t) return;
  let late = 0, soon = 0;
  for (const p of s.players) {
    const left = Math.round((new Date(p.e + 'T00:00') - new Date(t + 'T00:00')) / 86400000);
    if (left < 0) late++; else if (left <= s.soonDays) soon++;
  }
  if (!late && !soon) return;
  await c.put(u('./__lastNotified'), new Response(t));
  const parts = [];
  if (late) parts.push((late === 1 ? 'لاعب واحد متأخر' : late === 2 ? 'لاعبان متأخران' : late <= 10 ? `${late} لاعبين متأخرين` : `${late} لاعباً متأخراً`) + ' عن الدفع');
  if (soon) parts.push(soon === 1 ? 'اشتراك واحد ينتهي قريباً' : soon === 2 ? 'اشتراكان ينتهيان قريباً' : soon <= 10 ? `${soon} اشتراكات تنتهي قريباً` : `${soon} اشتراكاً ينتهي قريباً`);
  await self.registration.showNotification(s.gymName, {
    body: 'لديك ' + parts.join(' و') + '. افتح البرنامج وأرسل لهم تذكيراً 💪',
    icon: 'icon-192.png', badge: 'badge-96.png', dir: 'rtl', lang: 'ar',
    tag: 'daily', renotify: true, vibrate: [200, 100, 200]
  });
}
self.addEventListener('periodicsync', e => { if (e.tag === 'gym-check') e.waitUntil(dailyCheck()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    for (const w of ws) if ('focus' in w) return w.focus();
    return clients.openWindow('./');
  }));
});
