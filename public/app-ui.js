/* app-ui.js — intake overlay, language toggle (EN / Myanmar), section filtering.
   Loaded after script.js. Does not touch FIELDS/D/save()/Excel logic — it only
   shows/hides existing elements and swaps the text of elements marked data-i18n. */

(function () {
  const LS_LANG = "mk_lang";
  const LS_TOGGLES = "mk_toggles";
  const LS_INTAKE_DONE = "mk_intakeDone";

  // Light-touch dictionary: chrome text only (headings, nav, intake copy).
  // Field labels and legal/essay text stay English + Japanese, unchanged.
  const DICT = {
    editAnswers: { en: "Edit your answers", my: "သင့်အဖြေများကို ပြင်ဆင်ရန်" },
    railNote: { en: "Showing every section — hide the ones that don't apply from “Edit your answers” above.", my: "အပိုင်းအားလုံးကို ပြသထားသည် — မလိုအပ်သည်များကို “အဖြေများကို ပြင်ဆင်ရန်” မှတစ်ဆင့် ဖျောက်နိုင်ပါသည်။" },
    tab1: { en: "Application Form", my: "လျှောက်လွှာ" },
    tab2: { en: "Academic, Work & Language", my: "ပညာရေး၊ အလုပ်အကိုင် နှင့် ဘာသာစကား" },
    tab3: { en: "Study Purpose & Signature", my: "ပညာသင်ရည်ရွယ်ချက် နှင့် လက်မှတ်" },
    tab4: { en: "Declaration Form - For Student", my: "ကျောင်းသား ကတိကဝတ်လွှာ" },
    tab5: { en: "Declaration - Dormitory", my: "ကျောင်းအိပ်ဆောင် ကတိကဝတ်" },
    tab6: { en: "Financial Support - Student", my: "ငွေကြေးထောက်ပံ့မှု - ကျောင်းသား" },
    tab7: { en: "Funds Formation Explanation", my: "ကုန်ကျစရိတ် ရှင်းလင်းချက်" },
    tab8: { en: "Pledge of Support - Supporter", my: "ထောက်ပံ့သူ ကတိကဝတ်" },
    tab9: { en: "Family Members List", my: "မိသားစုစာရင်း" },
    revealNote: { en: "Shown because you answered Yes — this stays hidden for everyone else.", my: "‘ဟုတ်ကဲ့’ ဟု ဖြေထားသောကြောင့် ပြသထားခြင်း — အခြားသူများအတွက် ဖျောက်ထားပါမည်။" },
    intakeEyebrow: { en: "Before we begin · 出願の前に", my: "စတင်ရန် မတိုင်မီ · 出願の前に" },
    intakeTitle: { en: "A few quick questions, so we only ask you what applies.", my: "သင့်အတွက် သက်ဆိုင်သည့်အချက်များသာ မေးနိုင်ရန် မေးခွန်းအနည်းငယ်" },
    intakeSub: { en: "Your answers decide which sections appear next. You can change this anytime from “Edit your answers”.", my: "သင့်အဖြေများအပေါ် မူတည်၍ နောက်တွင် ပြသမည့်အပိုင်းများကို ဆုံးဖြတ်ပါမည်။ “အဖြေများကို ပြင်ဆင်ရန်” မှတစ်ဆင့် အချိန်မရွေး ပြန်ပြင်နိုင်ပါသည်။" },
    toggleDorm: { en: "Moving into the dormitory?", my: "ကျောင်းအိပ်ဆောင်သို့ ပြောင်းရွှေ့မည်လား။" },
    toggleDormHelp: { en: "Adds the Dormitory Pledge section.", my: "ကျောင်းအိပ်ဆောင် ကတိကဝတ် အပိုင်းကို ထည့်ပေးပါမည်။" },
    toggleSupporter: { en: "Does someone else support you financially?", my: "သင့်ကို ငွေကြေးထောက်ပံ့ပေးမည့်သူ ရှိပါသလား။" },
    toggleSupporterHelp: { en: "Adds the Pledge of Support - Supporter section.", my: "ထောက်ပံ့သူ ကတိကဝတ် အပိုင်းကို ထည့်ပေးပါမည်။" },
    toggleFamily: { en: "List family members with you?", my: "မိသားစုဝင်များကို ဖော်ပြမည်လား။" },
    toggleFamilyHelp: { en: "Adds the Family Members List section.", my: "မိသားစုစာရင်း အပိုင်းကို ထည့်ပေးပါမည်။" },
    intakeContinue: { en: "Continue to the form →", my: "ပုံစံသို့ ဆက်သွားမည် →" },
    intakeFootnote: { en: "Staff manage the Excel templates and cell mapping from their own area — applicants never see that screen.", my: "ဝန်ထမ်းများသည် Excel template နှင့် cell mapping ကို သီးခြားနေရာမှ စီမံပါသည် — လျှောက်ထားသူများ ထိုစခရင်ကို လုံးဝမမြင်ရပါ။" },
    pastEntryQuestion: { en: "14. Past Entry into Japan (過去の出入国歴)", my: "၁၄။ ဂျပန်သို့ ယခင်ဝင်ရောက်မှု (過去の出入国歴)" },
    addSchool: { en: "+ Add another school", my: "+ ကျောင်းနောက်တစ်ခု ထည့်ရန်" },
    addFamily: { en: "+ Add another family member", my: "+ မိသားစုဝင် နောက်တစ်ဦး ထည့်ရန်" },
    addJapanFamily: { en: "+ Add another family member / acquaintance in Japan", my: "+ ဂျပန်ရှိ မိသားစု/အသိမိတ်ဆွေ နောက်တစ်ဦး ထည့်ရန်" },
    addEmployment: { en: "+ Add another employer", my: "+ အလုပ်ရှင် နောက်တစ်ဦး ထည့်ရန်" },
    addGap: { en: "+ Add another period", my: "+ ကာလ နောက်တစ်ခု ထည့်ရန်" },
    addJpSchool: { en: "+ Add another institution", my: "+ အဖွဲ့အစည်း နောက်တစ်ခု ထည့်ရန်" },
    addOtherCert: { en: "+ Add another certification", my: "+ အသိအမှတ်ပြုလက်မှတ် နောက်တစ်ခု ထည့်ရန်" },
    removeLast: { en: "− Remove last", my: "− နောက်ဆုံးတစ်ခု ဖြုတ်ရန်" }
  };

  const TOGGLE_KEYS = ["dorm", "supporter", "family"];

  function readToggles() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_TOGGLES) || "{}");
      return { dorm: !!raw.dorm, supporter: !!raw.supporter, family: raw.family !== false };
    } catch (e) {
      return { dorm: false, supporter: false, family: true };
    }
  }
  function writeToggles(t) {
    try { localStorage.setItem(LS_TOGGLES, JSON.stringify(t)); } catch (e) {}
  }
  function readLang() {
    try { return localStorage.getItem(LS_LANG) === "my" ? "my" : "en"; } catch (e) { return "en"; }
  }
  function writeLang(l) {
    try { localStorage.setItem(LS_LANG, l); } catch (e) {}
  }

  function applyLanguage(lang) {
    document.body.classList.toggle("lang-my", lang === "my");
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      const entry = DICT[key];
      if (entry) el.textContent = lang === "my" ? entry.my : entry.en;
    });
    document.querySelectorAll("#langEnBtn, #intakeLangEnBtn").forEach((b) => b.setAttribute("aria-pressed", String(lang === "en")));
    document.querySelectorAll("#langMyBtn, #intakeLangMyBtn").forEach((b) => b.setAttribute("aria-pressed", String(lang === "my")));
    writeLang(lang);
  }

  function applyToggleUI(toggles) {
    document.querySelectorAll("[data-toggle-key]").forEach((el) => {
      const key = el.dataset.toggleKey;
      if (el.classList.contains("toggle-card")) {
        el.setAttribute("aria-pressed", String(!!toggles[key]));
      }
    });
    applySectionVisibility(toggles);
  }

  function applySectionVisibility(toggles) {
    let activeHidden = false;
    document.querySelectorAll("#tabRail [data-toggle-key]").forEach((btn) => {
      const key = btn.dataset.toggleKey;
      const show = !!toggles[key];
      btn.style.display = show ? "" : "none";
      if (!show && btn.classList.contains("bg-blue-900")) activeHidden = true;
    });
    if (activeHidden) {
      const firstVisible = [...document.querySelectorAll("#tabRail .tab-btn")].find((b) => b.style.display !== "none");
      if (firstVisible && typeof window.switchTab === "function") {
        const id = firstVisible.id.replace("tab-", "");
        window.switchTab(id);
      }
    }
  }

  function wireIntake() {
    const overlay = document.getElementById("intakeOverlay");
    if (!overlay) return;
    const toggles = readToggles();

    overlay.querySelectorAll(".toggle-card[data-toggle-key]").forEach((card) => {
      const key = card.dataset.toggleKey;
      card.setAttribute("aria-pressed", String(!!toggles[key]));
      card.addEventListener("click", () => {
        toggles[key] = !toggles[key];
        card.setAttribute("aria-pressed", String(toggles[key]));
        writeToggles(toggles);
        applySectionVisibility(toggles);
      });
    });

    const continueBtn = document.getElementById("intakeContinueBtn");
    if (continueBtn) continueBtn.addEventListener("click", () => {
      try { localStorage.setItem(LS_INTAKE_DONE, "1"); } catch (e) {}
      overlay.classList.add("hidden");
    });

    const editLink = document.getElementById("editAnswersLink");
    if (editLink) editLink.addEventListener("click", () => overlay.classList.remove("hidden"));

    let done = false;
    try { done = localStorage.getItem(LS_INTAKE_DONE) === "1"; } catch (e) {}
    if (done) overlay.classList.add("hidden");
  }

  function syncPastEntrySegButtons() {
    const sel = document.getElementById("pastEntrySelect");
    const yesBtn = document.getElementById("pastEntryYesBtn");
    const noBtn = document.getElementById("pastEntryNoBtn");
    if (!sel || !yesBtn || !noBtn) return;
    const isYes = sel.value === "Yes";
    yesBtn.setAttribute("aria-pressed", String(isYes));
    noBtn.setAttribute("aria-pressed", String(!isYes));
  }

  function wirePastEntryButtons() {
    const sel = document.getElementById("pastEntrySelect");
    const yesBtn = document.getElementById("pastEntryYesBtn");
    const noBtn = document.getElementById("pastEntryNoBtn");
    if (!sel || !yesBtn || !noBtn) return;
    function setVal(v) {
      if (sel.value === v) { syncPastEntrySegButtons(); return; }
      sel.value = v;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      syncPastEntrySegButtons();
    }
    yesBtn.addEventListener("click", () => setVal("Yes"));
    noBtn.addEventListener("click", () => setVal("No"));
    syncPastEntrySegButtons();

    const _togglePastEntry = window.togglePastEntry;
    if (typeof _togglePastEntry === "function") {
      window.togglePastEntry = function () {
        _togglePastEntry();
        syncPastEntrySegButtons();
      };
    }
  }

  // Generic repeater: a block marked data-repeat-group="X" data-repeat-index="1..N"
  // starts visible only for index 1; a sibling .repeat-add[data-repeat-group="X"]
  // grows an Add/Remove control that reveals the next hidden block, up to N blocks
  // (N = however many are marked — index 4+ blocks are left unmarked and stay hidden forever).
  function initRepeaters() {
    document.querySelectorAll(".repeat-add[data-repeat-group]").forEach((zone) => {
      const group = zone.dataset.repeatGroup;
      const blocks = [...document.querySelectorAll('[data-repeat-group="' + group + '"][data-repeat-index]')]
        .sort((a, b) => Number(a.dataset.repeatIndex) - Number(b.dataset.repeatIndex));
      if (!blocks.length) return;
      const max = blocks.length;

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "add-btn i18n";
      if (zone.dataset.addI18n) addBtn.dataset.i18n = zone.dataset.addI18n;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "remove-btn i18n";
      removeBtn.dataset.i18n = "removeLast";

      function visibleBlocks() { return blocks.filter((b) => b.style.display !== "none"); }
      function render() {
        const n = visibleBlocks().length;
        addBtn.style.display = n < max ? "" : "none";
        removeBtn.style.display = n > 1 ? "" : "none";
        const lang = document.body.classList.contains("lang-my") ? "my" : "en";
        const addKey = zone.dataset.addI18n && DICT[zone.dataset.addI18n];
        if (addKey) addBtn.textContent = addKey[lang];
        removeBtn.textContent = DICT.removeLast[lang];
      }
      addBtn.addEventListener("click", () => {
        const next = blocks.find((b) => b.style.display === "none");
        if (next) { next.style.display = ""; render(); }
      });
      removeBtn.addEventListener("click", () => {
        const visible = visibleBlocks();
        const last = visible[visible.length - 1];
        if (last && Number(last.dataset.repeatIndex) > 1) {
          last.querySelectorAll("input, select, textarea").forEach((el) => {
            el.value = "";
            el.dispatchEvent(new Event("change", { bubbles: true }));
          });
          last.style.display = "none";
          render();
        }
      });
      zone.append(addBtn, removeBtn);
      render();
    });
  }

  function wireLangButtons() {
    const pairs = [["langEnBtn", "en"], ["langMyBtn", "my"], ["intakeLangEnBtn", "en"], ["intakeLangMyBtn", "my"]];
    pairs.forEach(([id, lang]) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", () => applyLanguage(lang));
    });
  }

  // Course length (studyDurationYears) is read-only and auto-computed from
  // studyStartYear/Month + studyEndYear/Month, so staff only enters the dates
  // once and the "N-year course" value is always in sync with them.
  function computeStudyDurationYears() {
    const num = (name) => {
      const el = document.querySelector('[name="' + name + '"]');
      const n = el ? parseInt(el.value, 10) : NaN;
      return Number.isFinite(n) ? n : NaN;
    };
    const sy = num("studyStartYear"), ey = num("studyEndYear");
    if (!Number.isFinite(sy) || !Number.isFinite(ey)) return "";
    const sm = num("studyStartMonth"), em = num("studyEndMonth");
    const smV = Number.isFinite(sm) ? sm : 4; // Japanese school years conventionally start in April
    const emV = Number.isFinite(em) ? em : smV;
    const months = (ey * 12 + emV) - (sy * 12 + smV);
    if (months <= 0) return "";
    return String(Math.round(months / 12));
  }
  function syncStudyDuration() {
    const el = document.querySelector('[name="studyDurationYears"]');
    if (!el) return;
    const val = computeStudyDurationYears();
    if (el.value !== val) {
      el.value = val;
      if (typeof window.setField === "function") window.setField("appForm.studyDurationYears", val, el);
    }
  }
  const STUDY_DATE_FIELDS = ["appForm.studyStartYear", "appForm.studyStartMonth", "appForm.studyEndYear", "appForm.studyEndMonth"];

  // Section 19 ("Explanation of Periods Not Covered Above") only needs to be
  // filled in when sections 16-18 (Academic Record / Employment History /
  // Military Service) actually leave a gap in the timeline. We compute that
  // from the dates already entered, instead of making the user decide.
  function monthIndex(y, m) { return y * 12 + m; }
  function readPeriod(fromYearName, fromMonthName, toYearName, toMonthName) {
    const val = (name) => { const el = document.querySelector('[name="' + name + '"]'); return el ? el.value.trim() : ""; };
    const fy = parseInt(val(fromYearName), 10), ty = parseInt(val(toYearName), 10);
    if (!Number.isFinite(fy) || !Number.isFinite(ty)) return null;
    const fmRaw = parseInt(val(fromMonthName), 10), tmRaw = parseInt(val(toMonthName), 10);
    const fm = Number.isFinite(fmRaw) ? fmRaw : 1;   // unknown "from" month: assume earliest (Jan)
    const tm = Number.isFinite(tmRaw) ? tmRaw : 12;  // unknown "to" month: assume latest (Dec)
    const from = monthIndex(fy, fm), to = monthIndex(ty, tm);
    return to >= from ? { from, to } : null;
  }
  function collectCoveragePeriods() {
    const periods = [];
    for (let i = 1; i <= 4; i++) {
      const p = readPeriod("sch" + i + "FromYear", "sch" + i + "FromMonth", "sch" + i + "ToYear", "sch" + i + "ToMonth");
      if (p) periods.push(p);
    }
    for (let i = 1; i <= 4; i++) {
      const p = readPeriod("emp" + i + "FromYear", "emp" + i + "FromMonth", "emp" + i + "ToYear", "emp" + i + "ToMonth");
      if (p) periods.push(p);
    }
    const milSel = document.querySelector('[name="militaryService"]');
    if (milSel && milSel.value === "Yes") {
      const p = readPeriod("militaryFromYear", "militaryFromMonth", "militaryToYear", "militaryToMonth");
      if (p) periods.push(p);
    }
    return periods;
  }
  function hasUncoveredGap(periods) {
    if (periods.length < 2) return false; // nothing to compare against yet
    const sorted = [...periods].sort((a, b) => a.from - b.from);
    let coveredTo = sorted[0].to;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].from > coveredTo + 1) return true; // more than one month between periods
      coveredTo = Math.max(coveredTo, sorted[i].to);
    }
    return false;
  }
  function updateGapVisibility() {
    const section = document.getElementById("gapSection");
    if (!section) return;
    section.style.display = hasUncoveredGap(collectCoveragePeriods()) ? "" : "none";
  }

  const _setField = window.setField;
  if (typeof _setField === "function") {
    window.setField = function (path, value, from) {
      _setField(path, value, from);
      if (STUDY_DATE_FIELDS.includes(path)) syncStudyDuration();
      if (path.indexOf("academic.") === 0) updateGapVisibility();
      if (path.indexOf("basic.") === 0) pushSharedStudent();
    };
  }

  // --- Cross-app bridge: whichever student is open in Metro becomes the
  // student School Forms has selected too, automatically. Metro already
  // remembers "which student is open" in localStorage.mk_student (set by
  // switchTo() before it calls fillForm()); School Forms' own picker
  // (pages/index.html + sync-student.js) reads the student from
  // localStorage.schoolForms_selectedStudentId/_Basic. Previously only School
  // Forms' own dropdown wrote those keys, so picking a student in Metro never
  // carried over - you had to pick them again on the School Forms side. This
  // pushes the same "basic" fields School Forms already expects (same shape
  // as GET /school/api/metro-students/:id returns) every time the form is
  // (re)painted for a student, so switching to the School Forms tab - or an
  // already-open School Forms tab/iframe, via the "storage" event - just
  // shows that student with no re-selection needed. */
  function pushSharedStudent() {
    try {
      const id = localStorage.getItem("mk_student");
      if (!id) return;
      const val = (key) => {
        const el = document.querySelector('[data-sync="' + key + '"]:not([readonly])');
        return el ? el.value.trim() : "";
      };
      const name = val("name");
      if (!name) return; // nothing worth sharing yet (blank/new student)
      // The Guarantor (Dormitory Pledge + the Pledge of Support's own "Guarantor" section) and the
      // Financial Supporter are the same real person, so Metro already keeps their name/relationship/
      // nationality/DOB/address/phone in sync with each other via the matching data-sync="guarantor*"
      // attributes on dormGuarantor*/finGuarantor*/supporter* (same mechanism as the student's own
      // basic info). Share that person's identity out too, the same way, so School Forms doesn't need
      // it retyped either.
      const guarantorName = val("guarantorName");
      const guarantor = guarantorName ? {
        name: guarantorName,
        relationship: val("guarantorRelationship"),
        nationality: val("guarantorNationality"),
        birthYear: val("guarantorBirthYear"),
        birthMonth: val("guarantorBirthMonth"),
        birthDay: val("guarantorBirthDay"),
        address: val("guarantorAddress"),
        phone: val("guarantorPhone"),
      } : null;
      const basic = {
        name,
        nationality: val("nationality"),
        sex: val("sex"),
        birthYear: val("birthYear"),
        birthMonth: val("birthMonth"),
        birthDay: val("birthDay"),
        email: val("email"),
        mobilePhone: val("mobilePhone"),
        guarantor,
      };
      if (localStorage.getItem("schoolForms_selectedStudentId") === id &&
          localStorage.getItem("schoolForms_selectedStudentBasic") === JSON.stringify(basic)) return; // no change
      localStorage.setItem("schoolForms_selectedStudentId", id);
      localStorage.setItem("schoolForms_selectedStudentBasic", JSON.stringify(basic));
    } catch (e) { /* storage blocked/unavailable - School Forms just keeps its last selection */ }
  }

  const _fillForm = window.fillForm;
  if (typeof _fillForm === "function") {
    window.fillForm = function () {
      _fillForm();
      syncStudyDuration();
      updateGapVisibility();
      pushSharedStudent();
    };
  }

  document.addEventListener("DOMContentLoaded", () => {
    const toggles = readToggles();
    wireIntake();
    wireLangButtons();
    wirePastEntryButtons();
    initRepeaters();
    applyLanguage(readLang());
    applyToggleUI(toggles);
    syncStudyDuration();
    updateGapVisibility();
  });

  // re-apply visibility whenever a tab is actually switched, in case markup
  // changes later (keeps the hidden tabs hidden even after a live update)
  const _switchTab = window.switchTab;
  if (typeof _switchTab === "function") {
    window.switchTab = function (id) {
      _switchTab(id);
      applySectionVisibility(readToggles());
    };
  }
})();

/* ================= Shared gate: sign in, then choose/add a student, before anything else =================
   Sign-in itself is unchanged (script.js already wires #loginForm/#loginName/#loginPass/#loginError, and
   whichever password matches decides the role - there's no separate role picker). This section only adds
   the step that comes right after: forcing a conscious student pick before the real app shows. That choice
   already flows into School Forms automatically (pushSharedStudent(), above), so picking it here is the one
   place you ever need to pick it. */
(function () {
  const gateOverlay = document.getElementById("studentGateOverlay");
  if (!gateOverlay) return; // older index.html without the gate markup - skip quietly, nothing else changes

  function studentOptions() {
    const sel = document.getElementById("studentSelect");
    return sel ? [...sel.options].map((o) => ({ id: o.value, name: o.textContent || "(new student)" })) : [];
  }

  function renderGateList() {
    const list = document.getElementById("gateList");
    if (!list) return;
    const q = (document.getElementById("gateSearch")?.value || "").trim().toLowerCase();
    const currentId = document.getElementById("studentSelect")?.value;
    list.innerHTML = "";
    for (const s of studentOptions()) {
      if (q && !s.name.toLowerCase().includes(q)) continue;
      const initials = (s.name.match(/\b[A-Za-z0-9က-႟]/g) || ["?"]).slice(0, 2).join("").toUpperCase();
      const row = document.createElement("button");
      row.type = "button";
      row.className = "gate-row";
      row.setAttribute("role", "option");
      row.setAttribute("aria-pressed", String(s.id === currentId));
      const avatar = document.createElement("span");
      avatar.className = "gate-row-avatar";
      avatar.textContent = initials;
      const name = document.createElement("span");
      name.className = "gate-row-name";
      name.textContent = s.name;
      row.append(avatar, name);
      row.onclick = () => { window.switchTo(s.id); renderGateList(); };
      list.appendChild(row);
    }
  }

  function showGate() { gateOverlay.classList.remove("hidden"); renderGateList(); }
  function hideGate() {
    gateOverlay.classList.add("hidden");
    try { sessionStorage.setItem("mk_gate_done", "1"); } catch (e) { /* storage blocked - gate just reshows next load, harmless */ }
  }
  // true once script.js's own init has decided sign-in is off (it unhides #openBar only on that branch) -
  // read lazily (not at parse time), since that decision happens inside script.js's DOMContentLoaded handler.
  function isAuthOn() {
    const bar = document.getElementById("openBar");
    return !(bar && !bar.classList.contains("hidden"));
  }

  document.getElementById("gateSearch")?.addEventListener("input", renderGateList);
  document.getElementById("gateAddBtn")?.addEventListener("click", () => { document.getElementById("newStudentBtn")?.click(); renderGateList(); });
  document.getElementById("gateContinueBtn")?.addEventListener("click", hideGate);
  // Reopen the same gate to switch students later - it's the same list/search/add-student UI either way,
  // just shown again on demand instead of only once at sign-in.
  document.getElementById("switchStudentBtn")?.addEventListener("click", showGate);
  // Only meaningful when sign-in is actually on (open-access deployments have no session to end).
  document.getElementById("logoutBtn")?.addEventListener("click", () => window.showLogin());

  // Keep the gate's own list in step with the real one - a new student added, a live update from
  // another staff member, search typed elsewhere - whenever the gate happens to be open.
  const _renderStudents = window.renderStudents;
  if (typeof _renderStudents === "function") {
    window.renderStudents = function () {
      _renderStudents();
      if (!gateOverlay.classList.contains("hidden")) renderGateList();
    };
  }

  // start() is what script.js calls once sign-in is done (or immediately, if sign-in is off) - that's
  // the moment to ask for a student, once per sign-in. A later sign-out (showLogin()) resets that, so a
  // different staff member picking up the same tab gets asked again instead of inheriting the old pick.
  const _start = window.start;
  if (typeof _start === "function") {
    window.start = function () {
      _start();
      document.getElementById("logoutBtn")?.classList.toggle("hidden", !isAuthOn());
      if (!sessionStorage.getItem("mk_gate_done")) showGate(); else gateOverlay.classList.add("hidden");
    };
  }
  const _showLogin = window.showLogin;
  if (typeof _showLogin === "function") {
    window.showLogin = function (msg) {
      _showLogin(msg);
      try { sessionStorage.removeItem("mk_gate_done"); } catch (e) {}
      gateOverlay.classList.add("hidden");
    };
  }
})();
