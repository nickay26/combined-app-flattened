// Shared by tax_certificate_en.html and tax_certificate_jp.html.
// These two pages are separate documents (the "English" / "日本語" sub-tabs of the
// same Tax Certificate), each with its own localStorage key and its own DB record -
// so without this, switching from one language to the other loses every field you
// just typed.
//
// Two different kinds of shared field, handled two different ways:
//
// RAW_FIELDS are language-neutral (a code or a number), so they're copied across
// as-is: Letter Short No., Sponsor NRC, and the three fiscal-year rows (label/
// income/tax).
//
// TEXT_FIELDS are proper nouns and prose, so copying the Latin text as-is into the
// Japanese page (or vice versa) would be wrong - a Japanese certificate should show
// the township/officer name in Katakana and the date/phrase in Japanese convention,
// not untranslated English. These are translated via /school/api/translate-tax-
// certificate (the same Gemini-backed translation every other MY/EN/JA conversion
// in this app already uses) before being filled in, and the result is cached so
// retyping the same thing twice doesn't re-translate it.
//
// Left OUT on purpose, because each page needs its own, independently-written value:
//   - inp_letter_en (EN) / inp_letter_ja (JP): formatted differently per language
//   - inp_trans_name_kana / inp_trans_name_en / inp_trans_date: JP-only translator block
(function () {
  const RAW_FIELDS = [
    "inp_letter_short", "inp_sponsor_nrc",
    "inp_fy1_label", "inp_fy1_income", "inp_fy1_tax",
    "inp_fy2_label", "inp_fy2_income", "inp_fy2_tax",
    "inp_fy3_label", "inp_fy3_income", "inp_fy3_tax"
  ];
  // TEXT_FIELDS: `key` is what /school/api/translate-tax-certificate expects/returns.
  // `enId`/`jaId` are usually the same DOM id on both pages, except sponsor_name -
  // the EN page's Latin-script field is #inp_sponsor_name, the JP page's Katakana
  // field is #inp_sponsor_kana (same person, differently-named/written field).
  const TEXT_FIELDS = [
    { key: "township", enId: "inp_township", jaId: "inp_township" },
    { key: "region", enId: "inp_region", jaId: "inp_region" },
    { key: "biz_name", enId: "inp_biz_name", jaId: "inp_biz_name" },
    { key: "biz_type", enId: "inp_biz_type", jaId: "inp_biz_type" },
    { key: "sponsor_name", enId: "inp_sponsor_name", jaId: "inp_sponsor_kana" },
    { key: "officer", enId: "inp_officer", jaId: "inp_officer" },
    { key: "cert_date", enId: "inp_cert_date", jaId: "inp_cert_date" },
    { key: "fy_phrase", enId: "inp_fy_phrase", jaId: "inp_fy_phrase" },
  ];

  const RAW_STORAGE_KEY = "tax_certificate_shared_fields";
  const TEXT_STORAGE_KEY = "tax_certificate_shared_text_fields";
  const TRANSLATION_CACHE_KEY = "tax_certificate_translation_cache";

  const myLang = document.getElementById("inp_letter_ja") ? "ja" : "en";
  const otherLang = myLang === "ja" ? "en" : "ja";

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
  }

  function fillIfDifferent(id, value) {
    if (value === undefined || value === "") return;
    const el = document.getElementById(id);
    if (!el || el.value === value) return;
    el.value = value;
    // existing per-page oninput="syncForm()" handlers pick this up and refresh
    // the preview + reschedule autosave automatically.
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // --- RAW_FIELDS: direct copy, same as before ---
  function applyRawShared() {
    const shared = readJSON(RAW_STORAGE_KEY, {});
    RAW_FIELDS.forEach((id) => fillIfDifferent(id, shared[id]));
  }
  function wireRawInputs() {
    RAW_FIELDS.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", () => {
        const shared = readJSON(RAW_STORAGE_KEY, {});
        shared[id] = el.value;
        writeJSON(RAW_STORAGE_KEY, shared);
      });
    });
  }

  // --- TEXT_FIELDS: keep each language's own last-typed values, and translate
  // the other language's values into this page's language when they're newer. ---
  function fieldIdFor(field) {
    return myLang === "ja" ? field.jaId : field.enId;
  }

  function readTextFieldValues() {
    const values = {};
    TEXT_FIELDS.forEach((field) => {
      const el = document.getElementById(fieldIdFor(field));
      values[field.key] = el ? el.value : "";
    });
    return values;
  }

  function wireTextInputs() {
    TEXT_FIELDS.forEach((field) => {
      const el = document.getElementById(fieldIdFor(field));
      if (!el) return;
      el.addEventListener("input", () => {
        const store = readJSON(TEXT_STORAGE_KEY, {});
        store[myLang] = readTextFieldValues();
        store.lastEditedLang = myLang;
        writeJSON(TEXT_STORAGE_KEY, store);
      });
    });
  }

  function applyTranslated(translated) {
    TEXT_FIELDS.forEach((field) => fillIfDifferent(fieldIdFor(field), translated[field.key]));
  }

  async function applyTextShared() {
    const store = readJSON(TEXT_STORAGE_KEY, {});
    if (!store.lastEditedLang || store.lastEditedLang === myLang) return; // nothing newer to pull in
    const sourceValues = store[store.lastEditedLang];
    if (!sourceValues || !Object.values(sourceValues).some((v) => v)) return;

    const direction = store.lastEditedLang === "en" ? "en-to-ja" : "ja-to-en";
    const sourceKey = direction + ":" + JSON.stringify(sourceValues);

    const cache = readJSON(TRANSLATION_CACHE_KEY, {});
    if (cache.sourceKey === sourceKey && cache.translated) {
      applyTranslated(cache.translated);
      return;
    }

    try {
      const res = await fetch("/school/api/translate-tax-certificate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction, texts: sourceValues }),
      });
      const data = await res.json();
      if (data && data.success && data.translated) {
        writeJSON(TRANSLATION_CACHE_KEY, { sourceKey, translated: data.translated });
        applyTranslated(data.translated);
      }
    } catch (e) {
      // translation service unreachable/unavailable - leave this page's fields as they
      // are; nothing gets silently overwritten with untranslated text either way.
    }
  }

  wireRawInputs();
  wireTextInputs();
  // "load" fires strictly after DOMContentLoaded, i.e. after this page's own
  // loadFromStorage() + syncForm() have already restored its last saved draft -
  // so applying the shared values here guarantees they have the final say,
  // the same ordering trick sync-student.js uses for the same reason.
  window.addEventListener("load", () => {
    applyRawShared();
    applyTextShared();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === RAW_STORAGE_KEY) applyRawShared();
    if (e.key === TEXT_STORAGE_KEY) applyTextShared();
  });
})();
