/* الإنترنت أولًا حتى تظهر التحديثات فورًا، والمحفوظ عند انقطاعه */
const C = "tb-v2";
self.addEventListener("install", () => self.skipWaiting());
/* حذف المخزّن القديم المنفوخ */
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  const same = u.origin === location.origin;
  /* المكتبات والخطوط ثابتة الإصدار: المحفوظ أولًا */
  const lib = (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/")) || u.hostname === "fonts.gstatic.com" || u.hostname === "fonts.googleapis.com";
  if (lib) return e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(C).then(c => c.put(r, copy)); } return res; })));
  if (!same || u.pathname.endsWith("version.json")) return;
  const key = u.origin + u.pathname;
  e.respondWith(fetch(r.url, { cache: "no-cache", credentials: "same-origin" })
    .then(res => { if (res.ok) { const copy = res.clone(); caches.open(C).then(c => c.put(key, copy)); } return res; })
    .catch(() => caches.match(key).then(hit => hit || Response.error())));
});
