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
const track = async (ref, run, size) => {
  const screen = window.tbScreen || location.pathname.split("/").pop() || "-", fn = caller(), col = where_(ref);
  const s = await run();
  add(screen, fn, col, s.metadata && s.metadata.fromCache ? 0 : size(s));
  return s;
};

export const getDoc = ref => track(ref, () => F.getDoc(ref), () => 1);
export const getDocs = q => track(q, () => F.getDocs(q), s => s.size || 1);
export const getCountFromServer = q => track(q, () => F.getCountFromServer(q), s => Math.ceil(s.data().count / 1000) || 1);
export const runTransaction = (db, body, opts) => F.runTransaction(db, t => {
  const get = t.get.bind(t);
  t.get = ref => track(ref, () => get(ref), () => 1);
  return body(t);
}, opts);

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
