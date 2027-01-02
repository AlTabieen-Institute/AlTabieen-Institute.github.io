/* عدّاد القراءات: يلفّ دوال القراءة ويسجّل عدد المستندات في هذا الجهاز فقط (بلا أي قراءة إضافية) */
import * as F from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const KEY = "tb_reads";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { rows: {}, log: [] }; } catch (e) { return { rows: {}, log: [] }; } };
const now = () => new Date(Date.now() + 3 * 3600000).toISOString(); // توقيت +3
const where_ = ref => { try { const p = ref.type === "document" ? ref.parent.path : ref.path || ref._query.path.segments.join("/") || ref._query.collectionGroup; return p || "?"; } catch (e) { return "?"; } };
const caller = () => { const m = (new Error().stack || "").split("\n").map(l => (l.match(/^\s*at (?:async )?([\w$.]+) \(/) || l.match(/^([\w$]+)@/) || [])[1]).filter(n => n && !/^(Module\.)?(caller|track|getDoc|getDocs|getCountFromServer|Promise\.all|Array\.map|Object\.get)$/.test(n)); return m[0] || "-"; };

function add(screen, fn, col, n) {
  try {
    const d = load(), t = now(), day = t.slice(0, 10);
    const k = [day, window.tbRole || "?", screen, fn, col].join("|");
    const r = d.rows[k] || (d.rows[k] = [0, 0]);
    r[0]++; r[1] += n;
    d.log.push([t.slice(5, 19).replace("T", " "), screen, col, n]);
    d.log = d.log.slice(-300);
    const old = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    for (const x in d.rows) if (x.slice(0, 10) < old) delete d.rows[x];
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch (e) {}
}
/* ذاكرة مؤقتة (ثوانٍ لكل مجموعة)، تُمسح عند الكتابة أو إعادة تحميل الصفحة */
const TTL = { students: 600, mosques: 600, halaqat: 600, config: 600, approvers: 600, requests: 300, users: 300, tops: 120, points: 120 };
const mem = new Map();
const drop = col => { for (const [k, v] of mem) if (v.col === col) mem.delete(k); };
export const fresh = () => mem.clear();
function cached(ref, kind, run) {
  const col = where_(ref).split("/")[0], home = (window.tbScreen || "").startsWith("home") && window.tbRole !== "طالب";
  let sec = kind === "count" ? 120 : TTL[col] || (home && (col === "attendance" || col === "follow") ? 120 : 0), key;
  try { key = kind + "|" + (ref.type === "document" ? ref.path : JSON.stringify(ref._query)); } catch (e) { sec = 0; }
  if (!sec) return run();
  const hit = mem.get(key);
  if (hit && Date.now() < hit.end) return hit.p;
  const p = run();
  mem.set(key, { col, p, end: Date.now() + sec * 1000 });
  p.catch(() => mem.delete(key));
  return p;
}
/* الكتابة: تمسح المحفوظ من المجموعة نفسها قبلها وبعدها */
const writing = async (cols, run) => { cols.forEach(drop); try { return await run(); } finally { cols.forEach(drop); } };
const colOf = r => where_(r).split("/")[0];
export const addDoc = (r, d) => writing([colOf(r)], () => F.addDoc(r, d));
export const setDoc = (r, ...a) => writing([colOf(r)], () => F.setDoc(r, ...a));
export const updateDoc = (r, ...a) => writing([colOf(r)], () => F.updateDoc(r, ...a));
export const deleteDoc = r => writing([colOf(r)], () => F.deleteDoc(r));
export const writeBatch = db => {
  const b = F.writeBatch(db), cols = new Set(), w = {};
  for (const m of ["set", "update", "delete"]) w[m] = (r, ...a) => { cols.add(colOf(r)); b[m](r, ...a); return w; };
  w.commit = () => writing([...cols], () => b.commit());
  return w;
};
const track = async (ref, run, size) => {
  const screen = window.tbScreen || location.pathname.split("/").pop() || "-", fn = caller(), col = where_(ref);
  const s = await run();
  add(screen, fn, col, s.metadata && s.metadata.fromCache ? 0 : size(s));
  return s;
};

export const getDoc = ref => cached(ref, "doc", () => track(ref, () => F.getDoc(ref), () => 1));
export const getDocs = q => cached(q, "docs", () => track(q, () => F.getDocs(q), s => s.size || 1));
export const getCountFromServer = q => cached(q, "count", () => track(q, () => F.getCountFromServer(q), s => Math.ceil(s.data().count / 1000) || 1));
export const runTransaction = (db, body, opts) => {
  const cols = new Set();
  return F.runTransaction(db, t => {
    const get = t.get.bind(t), w = { get: ref => track(ref, () => get(ref), () => 1) };
    for (const m of ["set", "update", "delete"]) w[m] = (r, ...a) => { cols.add(colOf(r)); t[m](r, ...a); return w; };
    return body(w);
  }, opts).finally(() => cols.forEach(drop));
};

const today = () => now().slice(0, 10);
export const readsToday = () => Object.entries(load().rows).reduce((n, [k, v]) => n + (k.startsWith(today()) ? v[1] : 0), 0);
export const clearReads = () => { try { localStorage.removeItem(KEY); } catch (e) {} };
export function readsReport() {
  const d = load(), rows = Object.entries(d.rows).map(([k, v]) => [...k.split("|"), ...v]);
  const group = (title, idx) => {
    const m = {};
    rows.forEach(r => { const k = idx.map(i => r[i]).join(" | "); m[k] = (m[k] || 0) + r[6]; });
    return ["", "== " + title + " ==", ...Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, n]) => n + "\t" + k)];
  };
  return ["تقرير قراءات التابعين — " + now().slice(0, 16).replace("T", " "),
    "ملاحظة: يشمل هذا الجهاز فقط، ولا يشمل قراءات قواعد الأمان ولا Firebase Console.",
    ...group("المجموع لكل يوم وحساب", [0, 1]),
    ...group("حسب الشاشة", [0, 1, 2]),
    ...group("حسب المجموعة", [0, 4]),
    "", "== التفاصيل: اليوم | الحساب | الشاشة | الدالة | المجموعة | مرات الطلب | القراءات ==",
    ...rows.sort((a, b) => b[6] - a[6]).map(r => r.join(" | ")),
    "", "== آخر 300 طلب: الوقت | الشاشة | المجموعة | القراءات ==",
    ...d.log.map(r => r.join(" | "))].join("\n");
}
