// Cross-page field sync for School Forms.
//
// Metro System already does this *within* its own one-page form: any two
// inputs sharing a `data-sync="xxx"` attribute are kept equal across tabs
// (see public/script.js). School Forms is six separate HTML pages shown one
// at a time in an iframe, so the same idea is implemented here with
// localStorage + the "storage" event instead of in-memory state — same
// pages are same-origin, so this works without a server round trip.
//
// To link a field on a page into a sync group, give it the matching
// data-sync="<group>" attribute. Everything else is automatic:
//   - typing in a synced field saves it under schoolForms_field_<group>
//   - every page with a field in that group picks up the new value,
//     on load and live (via the "storage" event) while another tab/page
//     with the same group open is edited.
//
// Groups currently wired up (see each page's inputs):
//   student_name, student_dob, student_nationality  — the applicant
//   guarantor_name, guarantor_relationship, guarantor_address,
//   guarantor_phone, guarantor_reason, guarantor_method — the supporter
//
// This intentionally does NOT touch fields that only look alike (e.g. the
// EN/JP tax certificate's "Sponsor Name" fields hold the name in two
// different scripts/alphabets — forcing them equal would overwrite a
// hand-translated value with the wrong-language one).
(function () {
  const PREFIX = "schoolForms_field_";
  const keyFor = (group) => PREFIX + group;

  function fire(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function setRaw(group, value) {
    if (value === undefined || value === null || value === "") return;
    try { localStorage.setItem(keyFor(group), value); } catch (e) { /* storage blocked */ }
  }

  function applyAll() {
    document.querySelectorAll("[data-sync]").forEach((el) => {
      let stored;
      try { stored = localStorage.getItem(keyFor(el.dataset.sync)); } catch (e) { return; }
      if (stored !== null && el.value !== stored) {
        el.value = stored;
        fire(el);
      }
    });
  }

  function wire() {
    document.querySelectorAll("[data-sync]").forEach((el) => {
      el.addEventListener("input", () => setRaw(el.dataset.sync, el.value));
    });
  }

  // --- Bridge: whichever student is open in Metro. ---
  // Metro pushes it into localStorage.schoolForms_selectedStudentBasic
  // (see public/app-ui.js, pushSharedStudent()) every time that student's
  // form is (re)painted or edited there. This folds that into the same
  // data-sync groups everything else here uses, rather than being a
  // separate mechanism, so one applyAll() picks up both at once.
  const METRO_BASIC_KEY = "schoolForms_selectedStudentBasic";
  function applyMetroBasic() {
    let basic;
    try { basic = JSON.parse(localStorage.getItem(METRO_BASIC_KEY) || "null"); } catch (e) { return; }
    if (!basic) return;
    setRaw("student_name", basic.name);
    setRaw("student_nationality", basic.nationality);
    if (basic.birthYear && basic.birthMonth && basic.birthDay) {
      setRaw("student_dob", `${basic.birthYear}年${+basic.birthMonth}月${+basic.birthDay}日`);
    }
    // The Guarantor and Financial Supporter are the same person in Metro (see public/app-ui.js,
    // pushSharedStudent()) - fold their info into these groups too, the same way the student's own
    // basic info is above. guarantor_reason/guarantor_method have nothing from Metro to push (Metro
    // doesn't collect free-text reason/method essays) - they stay page-local, still shared live
    // between pages that have them via the ordinary data-sync mechanism above.
    const g = basic.guarantor;
    if (g) {
      setRaw("guarantor_name", g.name);
      setRaw("guarantor_relationship", g.relationship);
      setRaw("guarantor_address", g.address);
      setRaw("guarantor_phone", g.phone);
    }
  }

  // This script tag is placed at the end of the page, after every field it
  // targets already exists in the DOM, so it applies the synced values right
  // away rather than waiting for DOMContentLoaded.
  //
  // It also re-applies once more on DOMContentLoaded (harmless if that's
  // already fired by the time this runs). That second pass matters on pages
  // that restore their own previously-saved draft on DOMContentLoaded —
  // without this, a stale draft value loaded after our first pass would
  // silently overwrite the correct synced one. Running last, guaranteed,
  // means the synced value always wins.
  function syncNow() { applyMetroBasic(); applyAll(); }

  wire();
  syncNow();
  document.addEventListener("DOMContentLoaded", syncNow);
  // Some pages restore their own saved draft, or auto-fill a field from another one (e.g.
  // business-license.html romanizing the Myanmar owner name into its English field), from their own
  // DOMContentLoaded or load handler. "load" fires strictly after DOMContentLoaded and every
  // DOMContentLoaded listener (this page's own included) has already run, so re-applying here
  // guarantees the synced value has the final say, the same fix already used in sync-student.js.
  window.addEventListener("load", syncNow);

  window.addEventListener("storage", (e) => {
    if (!e.key) return;
    if (e.key === METRO_BASIC_KEY || e.key.indexOf(PREFIX) === 0) syncNow();
  });

  // Exposed for debugging / for anything that wants to push a value into a
  // group directly (e.g. from a browser console), the same way a synced
  // field or the Metro bridge above would.
  window.schoolFormsSync = {
    set(group, value) {
      setRaw(group, value);
      applyAll();
    },
  };
})();
