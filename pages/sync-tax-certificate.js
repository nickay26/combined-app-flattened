// Shared by tax_certificate_en.html and tax_certificate_jp.html.
// These two pages are separate documents (the "English" / "日本語" sub-tabs of the
// same Tax Certificate), each with its own localStorage key and its own DB record -
// so without this, switching from one language to the other loses every field you
// just typed, even the ones that aren't language-specific (township, letter number,
// certificate date, business name, NRC number, the three fiscal-year rows, officer
// name). This keeps exactly those shared, non-translated fields in sync between the
// two pages via one small localStorage object, so you only type them once.
//
// Left OUT on purpose, because each page needs its own, differently-written value:
//   - inp_letter_en (EN) / inp_letter_ja (JP): formatted differently per language
//   - inp_sponsor_name (EN, Latin script) / inp_sponsor_kana (JP, Katakana)
//   - inp_trans_name_kana / inp_trans_name_en / inp_trans_date: JP-only translator block
(function () {
  const SHARED_FIELDS = [
    "inp_township", "inp_region", "inp_letter_short", "inp_cert_date",
    "inp_biz_name", "inp_biz_type", "inp_sponsor_nrc", "inp_fy_phrase",
    "inp_fy1_label", "inp_fy1_income", "inp_fy1_tax",
    "inp_fy2_label", "inp_fy2_income", "inp_fy2_tax",
    "inp_fy3_label", "inp_fy3_income", "inp_fy3_tax",
    "inp_officer"
  ];
  const STORAGE_KEY = "tax_certificate_shared_fields";

  function readShared() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function writeShared(id, value) {
    const shared = readShared();
    shared[id] = value;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(shared)); } catch (e) { /* ignore */ }
  }

  function applyShared() {
    const shared = readShared();
    SHARED_FIELDS.forEach((id) => {
      const val = shared[id];
      if (val === undefined || val === "") return;
      const el = document.getElementById(id);
      if (!el || el.value === val) return;
      el.value = val;
      // existing per-page oninput="syncForm()" handlers pick this up and refresh
      // the preview + reschedule autosave automatically.
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  function wireInputs() {
    SHARED_FIELDS.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", () => writeShared(id, el.value));
    });
  }

  wireInputs();
  // "load" fires strictly after DOMContentLoaded, i.e. after this page's own
  // loadFromStorage() + syncForm() have already restored its last saved draft -
  // so applying the shared values here guarantees they have the final say,
  // the same ordering trick sync-student.js uses for the same reason.
  window.addEventListener("load", applyShared);
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) applyShared();
  });
})();
