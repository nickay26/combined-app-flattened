// Loaded only by Supporter.html (the Supporter Q&A letter, written entirely in Burmese script).
// sync-student.js deliberately skips this page for the guarantor's name/relationship/address/
// phone, because Metro keeps that person's details in Latin script and filling them in directly
// would silently replace existing Burmese text with Latin instead of translating it. This does
// the translation first - via the same Gemini-backed /school/api/translate endpoint every other
// MY<->EN/JA translation in this app already uses - then fills in the Burmese signature-block
// fields (#sig_name / #sig_relation / #sig_address1). The phone number needs no translation, so
// it's copied over as-is, just like on every other synced page.
(function () {
  const CACHE_KEY = "supporter_qa_mm_translation_cache";

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function writeCache(sourceKey, translated) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ sourceKey, translated })); } catch (e) { /* ignore */ }
  }

  function fillIfDifferent(id, value) {
    if (!value) return;
    const el = document.getElementById(id);
    if (!el || el.value === value) return;
    el.value = value;
    // the page's own oninput handler (syncForm) picks this up and refreshes the preview/
    // autosave automatically, same as every manually-typed edit.
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function applyTranslated(translated) {
    if (!translated) return;
    fillIfDifferent("sig_name", translated.name);
    fillIfDifferent("sig_relation", translated.relationship);
    fillIfDifferent("sig_address1", translated.address);
  }

  async function applyGuarantor(g) {
    if (!g || !g.name) return;
    fillIfDifferent("sig_phone", g.phone); // digits only - no translation needed

    const texts = { name: g.name || "", relationship: g.relationship || "", address: g.address || "" };
    const sourceKey = JSON.stringify(texts);

    const cache = readCache();
    if (cache.sourceKey === sourceKey && cache.translated) {
      applyTranslated(cache.translated); // already translated this exact data before - skip the API call
      return;
    }

    try {
      const res = await fetch("/school/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetLang: "my", texts }),
      });
      const data = await res.json();
      if (data && data.success && data.translated) {
        writeCache(sourceKey, data.translated);
        applyTranslated(data.translated);
      }
    } catch (e) {
      // translation service unreachable/unavailable - leave the Burmese fields as they are;
      // nothing gets silently overwritten with untranslated Latin text either way.
    }
  }

  function loadSelected() {
    try {
      const raw = localStorage.getItem("schoolForms_selectedStudentBasic");
      if (raw) {
        const basic = JSON.parse(raw);
        applyGuarantor(basic && basic.guarantor);
      }
    } catch (e) { /* ignore malformed/blocked storage */ }
  }

  // "load" (not DOMContentLoaded) so this runs after the page's own loadDataToStorage() has
  // already restored its last saved draft, the same ordering sync-student.js and
  // sync-tax-certificate.js use for the same reason - the synced data has the final say.
  window.addEventListener("load", loadSelected);
  window.addEventListener("storage", (e) => {
    if (e.key === "schoolForms_selectedStudentBasic") loadSelected();
  });
})();
