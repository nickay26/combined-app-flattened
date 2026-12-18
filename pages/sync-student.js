// Shared by Supporterfull.html, keihishibenshyou.html and learning_period_cert.html.
// Fills in the student's name from whichever student is currently selected in Metro
// (sign in there, then the student gate / "Switch student"), instead of retyping it
// on every document. Metro writes the selected student to localStorage directly; since
// all School Forms pages are same-origin iframes, they can read it directly, and the
// browser's "storage" event tells an already-open page when the selection changes.
(function () {
  // Supporterfull.html ("Supporter Letter") has no separate applicant-name field of its own - its
  // #inp_name IS the Guarantor/Financial Supporter's own name (see the "Supporter information"
  // section it sits in). Every other page that loads this script uses #inp_name for the student/
  // applicant's own name instead. #inp_signature exists only on Supporterfull.html, so it's used here
  // as the marker that tells the two apart.
  const isSupporterLetterPage = !!document.getElementById("inp_signature");

  function fillIfPresent(id, value) {
    if (!value) return;
    const el = document.getElementById(id);
    if (!el || el.value === value) return;
    el.value = value;
    // existing per-page oninput handlers (syncForm / syncFormToDoc / handleFormInput) pick this up
    // and refresh the preview/signature copies automatically.
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // keihishibenshyou.html and learning_period_cert.html both write the student's birth date as
  // one free-text "YYYY年MM月DD日" field (#inp_dob), matching the convention their own certificate
  // text already uses - Metro keeps it as three separate fields instead, so compose it here.
  function formatDob(basic) {
    if (!basic || !basic.birthYear || !basic.birthMonth || !basic.birthDay) return "";
    const pad2 = (n) => String(n).padStart(2, "0");
    return `${basic.birthYear}年${pad2(basic.birthMonth)}月${pad2(basic.birthDay)}日`;
  }

  function applyGuarantor(g) {
    if (!g) return;
    // keihishibenshyou.html (経費支弁書)
    fillIfPresent("inp_supporter_name_inline", g.name);
    fillIfPresent("inp_name_sig", g.name);
    fillIfPresent("inp_relation", g.relationship);
    // Supporterfull.html + keihishibenshyou.html both use these same ids for the guarantor's own info
    fillIfPresent("inp_relationship", g.relationship);
    fillIfPresent("inp_address", g.address);
    fillIfPresent("inp_phone", g.phone);
    // tax_certificate_en.html's Latin-script sponsor name. The JP version's own kana field
    // (#inp_sponsor_kana) isn't filled directly from here - it gets this same name
    // transliterated into Katakana instead, via sync-tax-certificate.js.
    fillIfPresent("inp_sponsor_name", g.name);
    // Supporter.html is left out on purpose: its whole letter, including the guarantor's own
    // name/relationship/address/phone in the signature block, is written in Burmese script, and
    // Metro only collects this person's details in Latin script - filling them in would silently
    // replace the Burmese text with the Latin one instead of translating it.
    // Supporterfull.html's own name field, only here (see isSupporterLetterPage above)
    if (isSupporterLetterPage) fillIfPresent("inp_name", g.name);
  }

  function applyStudent(basic) {
    if (!basic) return;
    const nameEl = document.getElementById("inp_name");
    if (nameEl && !isSupporterLetterPage && basic.name) {
      nameEl.value = basic.name;
      // existing per-page oninput handlers (syncForm / syncFormToDoc / handleFormInput)
      // pick this up and refresh the preview/signature copies automatically.
      nameEl.dispatchEvent(new Event("input", { bubbles: true }));
      nameEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
    // keihishibenshyou.html only (the only page with its own Nationality field)
    fillIfPresent("inp_nationality", basic.nationality);
    // keihishibenshyou.html + learning_period_cert.html (both use #inp_dob)
    fillIfPresent("inp_dob", formatDob(basic));
    applyGuarantor(basic.guarantor);
  }

  function loadSelected() {
    try {
      const raw = localStorage.getItem("schoolForms_selectedStudentBasic");
      if (raw) applyStudent(JSON.parse(raw));
    } catch (e) { /* ignore malformed/blocked storage */ }
  }

  document.addEventListener("DOMContentLoaded", loadSelected);
  // keihishibenshyou.html (経費支弁書 / Financial Support) restores its OWN previously-saved draft into
  // #inp_name on DOMContentLoaded too (a page-wide "remember what I last typed" feature, unrelated to the
  // synced student) - and since that listener happens to run after this one, it was winning and silently
  // overwriting the synced name with whatever name was in that old draft. "load" fires strictly after
  // DOMContentLoaded and after every DOMContentLoaded listener (on this page and any future one) has
  // already run, so applying the sync again here guarantees it has the final say, without having to touch
  // that page's own draft-restore feature (which is useful on its own, for every other field).
  window.addEventListener("load", loadSelected);
  window.addEventListener("storage", (e) => {
    if (e.key === "schoolForms_selectedStudentBasic") loadSelected();
  });
})();
