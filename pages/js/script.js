// Frontend/js/script.js
const API_BASE_URL = '/school';

let currentRole = 'student';
let currentTemplateLang = 'en';
let editLang = 'en';

let aiTranslateDebounceTimer = null;
let isTranslating = false; // ထပ်ခါတလဲလဲ မတောင်းစေရန်

const memoryRecords = {
  student: { my: {}, en: {}, ja: {} },
  sponsor: { my: {}, en: {}, ja: {} }
};

const myanmarTownshipsData = {
  '၁/': [{ my: 'မကန', en: 'MaKaNa' }, { my: 'မညန', en: 'MaNyaNa' }, { my: 'ဗမန', en: 'BaMaNa' }, { my: 'ဖကန', en: 'PhaKaNa' }],
  '၂/': [{ my: 'လကန', en: 'LaKaNa' }, { my: 'ဒမဆ', en: 'DaMaSa' }, { my: 'ပသန', en: 'PaThaNa' }],
  '၃/': [{ my: 'ဘအန', en: 'BaAhNa' }, { my: 'မဝတ', en: 'MaWaTa' }, { my: 'ကဒန', en: 'KaDaNa' }],
  '၄/': [{ my: 'ဟခန', en: 'HaKhaNa' }, { my: 'တတန', en: 'TaTaNa' }, { my: 'ဖလန', en: 'PhaLaNa' }],
  '၅/': [{ my: 'စကန', en: 'SaKaNa' }, { my: 'မရန', en: 'MaRaNa' }, { my: 'ရဘန', en: 'YaBaNa' }, { my: 'ခဥန', en: 'KhaOuNa' }],
  '၆/': [{ my: 'မမန', en: 'MaMaNa' }, { my: 'ထဝန', en: 'HtaWaNa' }, { my: 'ကသန', en: 'KaThaNa' }],
  '၇/': [{ my: 'တငန', en: 'TaNgaNa' }, { my: 'ပခန', en: 'PaKhaNa' }, { my: 'ညလပ', en: 'NyaLaPa' }],
  '၈/': [{ my: 'မကန', en: 'MaKaNa' }, { my: 'မလန', en: 'MaLaNa' }, { my: 'ပခက', en: 'PaKhaKa' }, { my: 'သရန', en: 'ThaYaNa' }],
  '၉/': [
    { my: 'အမရ', en: 'AhMaRa' }, { my: 'မမန', en: 'MaMaNa' }, { my: 'မတလ', en: 'MaTaLa' }, { my: 'ခမစ', en: 'KhaMaSa' },
    { my: 'ပဘတ', en: 'PaBaTa' }, { my: 'စကန', en: 'SaKaNa' }, { my: 'ပသက', en: 'PaThaKa' }, { my: 'မရက', en: 'MaRaKa' },
    { my: 'တသန', en: 'TaThaNa' }, { my: 'ကပတ', en: 'KaPaTa' }
  ],
  '၁၀/': [{ my: 'မလမ', en: 'MaLaMa' }, { my: 'သဖရ', en: 'ThaPhaYa' }, { my: 'မဒန', en: 'MaDaNa' }],
  '၁၁/': [{ my: 'စတန', en: 'SaTaNa' }, { my: 'မပန', en: 'MaPaNa' }, { my: 'သတန', en: 'ThaTaNa' }],
  '၁၂/': [
    { my: 'ဒဂန', en: 'DaGaNa' }, { my: 'ကမရ', en: 'KaMaRa' }, { my: 'လမန', en: 'LaMaNa' }, { my: 'သကတ', en: 'ThaKaTa' },
    { my: 'ဗဟန', en: 'BaHaNa' }, { my: 'ရကန', en: 'YaKaNa' }, { my: 'မရက', en: 'MaRaKa' }, { my: 'ဥကတ', en: 'OuKaTa' }
  ],
  '၁၃/': [{ my: 'တကန', en: 'TaKaNa' }, { my: 'လလန', en: 'LaLaNa' }, { my: 'ကလန', en: 'KaLaNa' }, { my: 'ညရန', en: 'NyaYaNa' }],
  '၁၄/': [{ my: 'ပသန', en: 'PaThaNa' }, { my: 'ဟသတ', en: 'HaThaTa' }, { my: 'မအပ', en: 'MaAhPa' }, { my: 'ဓနဖ', en: 'DaNaPha' }]
};

function myanmarToEnglishDigits(str = '') {
  const map = { '၀':'0', '၁':'1', '၂':'2', '၃':'3', '၄':'4', '၅':'5', '၆':'6', '၇':'7', '၈':'8', '၉':'9' };
  return String(str).replace(/[၀-၉]/g, c => map[c] || c);
}

function englishToMyanmarDigits(str = '') {
  const map = { '0':'၀', '1':'၁', '2':'၂', '3':'၃', '4':'၄', '5':'၅', '6':'၆', '7':'၇', '8':'၈', '9':'၉' };
  return String(str).replace(/[0-9]/g, c => map[c] || c);
}

function getWarekiDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const reiwaYear = year - 2018;
  return `令和${reiwaYear}年${month}月${day}日`;
}

function handleMyanmarLiveInput() {
  renderTemplatesFromFields();
  triggerAITranslateDebounce();
}

document.addEventListener('DOMContentLoaded', () => {
  handleRegionChange();
  setupLiveInputListeners();
  setupManualEditListeners();
  setupFormSubmit();

  const dateEl = document.getElementById('doc_ja_trans_date');
  if (dateEl) dateEl.innerText = getWarekiDate();

  renderTemplatesFromFields();
});

function handleRegionChange() {
  const regEl = document.getElementById('nrc_region');
  const tspSelect = document.getElementById('nrc_township');
  if (!regEl || !tspSelect) return;

  const reg = regEl.value;
  tspSelect.innerHTML = '';

  const list = myanmarTownshipsData[reg] || [];
  list.forEach(t => {
    const opt = document.createElement('option');
    opt.value = t.my;
    opt.innerText = t.my;
    tspSelect.appendChild(opt);
  });

  buildNRCString();
}

function buildNRCString() {
  const regEl = document.getElementById('nrc_region');
  const tspEl = document.getElementById('nrc_township');
  const typeEl = document.getElementById('nrc_type');
  const digitsEl = document.getElementById('nrc_digits');

  if (!regEl || !tspEl || !typeEl || !digitsEl) return;

  const reg = regEl.value;
  const tsp = tspEl.value;
  const type = typeEl.value;
  const digits = digitsEl.value.trim();

  const fullMy = `${reg}${tsp}${type}${digits}`;
  const nrcMyEl = document.getElementById('nrc_number_my');
  if (nrcMyEl) nrcMyEl.value = fullMy;

  const regEng = myanmarToEnglishDigits(reg).replace('/', '');
  const selTspObj = (myanmarTownshipsData[reg] || []).find(t => t.my === tsp);
  const tspEng = selTspObj ? selTspObj.en : tsp;
  const typeEng = (type === '(နိုင်)') ? '(N)' : (type === '(ဧည့်)' ? '(A)' : '(P)');
  const digitsEng = myanmarToEnglishDigits(digits);

  const fallbackEng = `${regEng}/${tspEng}${typeEng}${digitsEng}`;
  
  const nrcEnEl = document.getElementById('nrc_number_en');
  const nrcJaEl = document.getElementById('nrc_number_ja');

  if (nrcEnEl && (!nrcEnEl.value || nrcEnEl.value.includes('{{'))) nrcEnEl.value = fallbackEng;
  if (nrcJaEl && (!nrcJaEl.value || nrcJaEl.value.includes('{{'))) nrcJaEl.value = fallbackEng;

  renderTemplatesFromFields();
  triggerAITranslateDebounce();
}

function handleDateCalendarChange(type) {
  const calInput = document.getElementById(`${type === 'dob' ? 'date_of_birth' : 'issue_date'}_calendar`);
  if (!calInput || !calInput.value) return;

  const [y, m, d] = calInput.value.split('-');
  const myanmarDateStr = `${englishToMyanmarDigits(d)}.${englishToMyanmarDigits(m)}.${englishToMyanmarDigits(y)}`;
  
  const textInput = document.getElementById(type === 'dob' ? 'date_of_birth_my' : 'issue_date_my');
  if (textInput) textInput.value = myanmarDateStr;

  renderTemplatesFromFields();
  triggerAITranslateDebounce();
}

function setupLiveInputListeners() {
  const myanmarInputIds = [
    'holder_name_my', 'father_name_my', 'date_of_birth_my', 
    'issue_date_my', 'race_religion_my', 'height_my', 'blood_type',
    'distinguished_marks', 'officer_name_my', 'officer_rank_my',
    'card_sr_no', 'cert_no', 'occupation_my', 'address_my',
    'nrc_digits'
  ];

  myanmarInputIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        renderTemplatesFromFields();
        triggerAITranslateDebounce();
      });
      el.addEventListener('change', () => {
        renderTemplatesFromFields();
        triggerAITranslateDebounce();
      });
    }
  });

  ['translator_name', 'translator_qual', 'translator_phone', 'translator_email', 'translator_address'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', updateTranslatorDetailsLive);
  });
}

function setupManualEditListeners() {
  const editIds = [
    'nrc_number_en', 'issue_date_en', 'holder_name_en', 'father_name_en', 
    'date_of_birth_en', 'race_religion_en', 'occupation_en', 'address_en', 
    'officer_name_en', 'officer_rank_en',
    'nrc_number_ja', 'issue_date_ja', 'holder_name_ja', 'father_name_ja', 
    'date_of_birth_ja', 'race_religion_ja', 'occupation_ja', 'address_ja',
    'officer_name_ja', 'officer_rank_ja'
  ];

  editIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', renderTemplatesFromFields);
    }
  });
}

// စာရိုက်ပြီး ၁ စက္ကန့် စောင့်ပြီးမှ AI ကို တစ်ကြိမ်သာ တောင်းဆိုရန် ထိန်းချုပ်ခြင်း
function triggerAITranslateDebounce() {
  clearTimeout(aiTranslateDebounceTimer);
  aiTranslateDebounceTimer = setTimeout(() => {
    performBackgroundAITranslate();
  }, 1000);
}

async function performBackgroundAITranslate() {
  if (isTranslating) return; // ယခင် Request မပြီးသေးလျှင် စောင့်မည်

  const nameEl = document.getElementById('holder_name_my');
  const nrcEl = document.getElementById('nrc_number_my');

  const nameMy = nameEl ? nameEl.value.trim() : '';
  const nrcMy = nrcEl ? nrcEl.value.trim() : '';

  if (!nameMy && !nrcMy) {
    renderTemplatesFromFields();
    return;
  }

  const getVal = (id) => (document.getElementById(id) ? document.getElementById(id).value.trim() : '');

  const payload = {
    holder_name_my: nameMy,
    father_name_my: getVal('father_name_my'),
    nrc_number_my: nrcMy,
    date_of_birth_my: getVal('date_of_birth_my'),
    issue_date_my: getVal('issue_date_my'),
    race_religion_my: getVal('race_religion_my'),
    address_my: getVal('address_my'),
    occupation_my: getVal('occupation_my'),
    officer_name_my: getVal('officer_name_my'),
    officer_rank_my: getVal('officer_rank_my')
  };

  const badge = document.querySelector('.live-badge');
  if (badge) {
    badge.innerText = '⚡ AI Translating...';
    badge.style.background = '#fef3c7';
    badge.style.color = '#b45309';
  }

  isTranslating = true;

  try {
    const res = await fetch(`${API_BASE_URL}/api/ai-translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();

    if (data.success && data.translations) {
      const en = data.translations.en || {};
      const ja = data.translations.ja || {};

      const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el && val !== undefined && val !== null) {
          el.value = val;
        }
      };

      // English Fields
      setVal('holder_name_en', en.holder_name);
      setVal('father_name_en', en.father_name);
      setVal('nrc_number_en', en.nrc_number);
      setVal('date_of_birth_en', en.date_of_birth);
      setVal('issue_date_en', en.issue_date);
      setVal('race_religion_en', en.race_religion);
      setVal('address_en', en.address);
      setVal('occupation_en', en.occupation);
      setVal('officer_name_en', en.officer_name);
      setVal('officer_rank_en', en.officer_rank);

      // Japanese Fields
      setVal('holder_name_ja', ja.holder_name);
      setVal('father_name_ja', ja.father_name);
      setVal('nrc_number_ja', ja.nrc_number);
      setVal('date_of_birth_ja', ja.date_of_birth);
      setVal('issue_date_ja', ja.issue_date);
      setVal('race_religion_ja', ja.race_religion);
      setVal('address_ja', ja.address);
      setVal('occupation_ja', ja.occupation);
      setVal('officer_name_ja', ja.officer_name || en.officer_name);
      setVal('officer_rank_ja', ja.officer_rank || '入国管理局 郡担当官');

      memoryRecords[currentRole].en = en;
      memoryRecords[currentRole].ja = ja;

      renderTemplatesFromFields();
    }
  } catch (err) {
    console.error('AI Translate Background Network Error:', err);
  } finally {
    isTranslating = false;
    if (badge) {
      badge.innerText = '● Live Synced';
      badge.style.background = '#dcfce7';
      badge.style.color = '#16a34a';
    }
  }
}

function updateTranslatorDetailsLive() {
  const getVal = (id) => (document.getElementById(id) ? document.getElementById(id).value : '');
  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.innerText = txt;
  };

  setTxt('doc_ja_trans_name', getVal('translator_name'));
  setTxt('doc_ja_trans_qual', getVal('translator_qual') ? `(${getVal('translator_qual')})` : '');
  setTxt('doc_ja_trans_org', getVal('translator_address'));
  setTxt('doc_ja_trans_phone', getVal('translator_phone'));
  setTxt('doc_ja_trans_email', getVal('translator_email'));
}

function renderTemplatesFromFields() {
  const getVal = (id) => {
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  };

  const setDoc = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.innerText = val || '';
  };

  const height = getVal('height_my') || "5' 4\"";
  const blood = getVal('blood_type') || "B";
  const marks = getVal('distinguished_marks') || "None";
  const srNo = getVal('card_sr_no') || "1234";
  const certNo = getVal('cert_no') || "5678";

  // English Template
  setDoc('doc_en_nrc', getVal('nrc_number_en'));
  setDoc('doc_en_issued', getVal('issue_date_en'));
  setDoc('doc_en_name', getVal('holder_name_en'));
  setDoc('doc_en_father', getVal('father_name_en'));
  setDoc('doc_en_dob', getVal('date_of_birth_en'));
  setDoc('doc_en_race', getVal('race_religion_en'));
  setDoc('doc_en_height', height);
  setDoc('doc_en_blood', blood);
  setDoc('doc_en_marks', marks);

  setDoc('doc_en_officer_name', getVal('officer_name_en') || 'U Win Naing');
  setDoc('doc_en_officer_rank', getVal('officer_rank_en') || 'Township Immigration Officer');

  setDoc('doc_en_sr_no', srNo);
  setDoc('doc_en_cert_no', certNo);
  setDoc('doc_en_job', getVal('occupation_en') || 'Student');
  setDoc('doc_en_address', getVal('address_en'));

  // Japanese Template
  setDoc('doc_ja_nrc', getVal('nrc_number_ja') || getVal('nrc_number_en'));
  setDoc('doc_ja_issued', getVal('issue_date_ja'));
  setDoc('doc_ja_name', getVal('holder_name_ja'));
  setDoc('doc_ja_father', getVal('father_name_ja'));
  setDoc('doc_ja_dob', getVal('date_of_birth_ja'));
  setDoc('doc_ja_race', getVal('race_religion_ja') || 'ビルマ族 / 仏教');
  setDoc('doc_ja_height', height);
  setDoc('doc_ja_blood', blood);
  setDoc('doc_ja_marks', (marks === 'None' || marks === 'မှဲ့ရှိ') ? 'なし' : marks);

  setDoc('doc_ja_officer_name', getVal('officer_name_ja') || 'ウー・ウィン・ナイン');
  setDoc('doc_ja_officer_rank', getVal('officer_rank_ja') || '入国管理局 郡担当官');

  setDoc('doc_ja_sr_no', srNo);
  setDoc('doc_ja_cert_no', certNo);
  setDoc('doc_ja_job', getVal('occupation_ja') || '学生');
  setDoc('doc_ja_address', getVal('address_ja'));

  updateTranslatorDetailsLive();
}

function switchTemplateTab(lang) {
  currentTemplateLang = lang;

  const pillEn = document.getElementById('pillEn');
  const pillJa = document.getElementById('pillJa');
  const viewEn = document.getElementById('templateViewEn');
  const viewJa = document.getElementById('templateViewJa');

  if (pillEn) pillEn.classList.toggle('active', lang === 'en');
  if (pillJa) pillJa.classList.toggle('active', lang === 'ja');
  if (viewEn) viewEn.classList.toggle('active', lang === 'en');
  if (viewJa) viewJa.classList.toggle('active', lang === 'ja');

  renderTemplatesFromFields();
}

function switchEditLang(lang) {
  editLang = lang;
  const btnEn = document.getElementById('btnEditEn');
  const btnJa = document.getElementById('btnEditJa');
  const grpEn = document.getElementById('editGroupEn');
  const grpJa = document.getElementById('editGroupJa');

  if (btnEn) btnEn.classList.toggle('active', lang === 'en');
  if (btnJa) btnJa.classList.toggle('active', lang === 'ja');
  if (grpEn) grpEn.classList.toggle('active', lang === 'en');
  if (grpJa) grpJa.classList.toggle('active', lang === 'ja');
}

function switchRole(role) {
  saveFormToMemory(currentRole);
  currentRole = role;

  const btnStudent = document.getElementById('btnStudentRole');
  const btnSponsor = document.getElementById('btnSponsorRole');
  if (btnStudent) btnStudent.classList.toggle('active', role === 'student');
  if (btnSponsor) btnSponsor.classList.toggle('active', role === 'sponsor');

  const title = document.getElementById('formTitle');
  if (role === 'student') {
    if (title) title.innerText = '၁။ ကျောင်းသား NRC အချက်အလက် ထည့်သွင်းရန်';
    loadFormFromMemory('student');
  } else {
    if (title) title.innerText = '၁။ ထောက်ပံ့သူ/မိဘ NRC အချက်အလက် ထည့်သွင်းရန်';

    if (!memoryRecords.sponsor.my.address_my && memoryRecords.student.my.address_my) {
      memoryRecords.sponsor.my.address_my = memoryRecords.student.my.address_my;
      memoryRecords.sponsor.my.race_religion_my = memoryRecords.student.my.race_religion_my || 'ဗမာ/ဗုဒ္ဓ';
      if (memoryRecords.student.my.father_name_my) {
        memoryRecords.sponsor.my.holder_name_my = memoryRecords.student.my.father_name_my;
      }
    }
    loadFormFromMemory('sponsor');
  }
}

function saveFormToMemory(role) {
  const getVal = (id) => (document.getElementById(id) ? document.getElementById(id).value : '');

  memoryRecords[role] = {
    my: {
      nrc_region: getVal('nrc_region'),
      nrc_township: getVal('nrc_township'),
      nrc_type: getVal('nrc_type'),
      nrc_digits: getVal('nrc_digits'),
      nrc_number_my: getVal('nrc_number_my'),
      holder_name_my: getVal('holder_name_my'),
      father_name_my: getVal('father_name_my'),
      date_of_birth_my: getVal('date_of_birth_my'),
      issue_date_my: getVal('issue_date_my'),
      race_religion_my: getVal('race_religion_my'),
      height_my: getVal('height_my'),
      blood_type: getVal('blood_type'),
      distinguished_marks: getVal('distinguished_marks'),
      officer_name_my: getVal('officer_name_my'),
      officer_rank_my: getVal('officer_rank_my'),
      card_sr_no: getVal('card_sr_no'),
      cert_no: getVal('cert_no'),
      occupation_my: getVal('occupation_my'),
      address_my: getVal('address_my')
    },
    en: {
      nrc_number: getVal('nrc_number_en'),
      issue_date: getVal('issue_date_en'),
      holder_name: getVal('holder_name_en'),
      father_name: getVal('father_name_en'),
      date_of_birth: getVal('date_of_birth_en'),
      race_religion: getVal('race_religion_en'),
      occupation: getVal('occupation_en'),
      address: getVal('address_en'),
      officer_name: getVal('officer_name_en'),
      officer_rank: getVal('officer_rank_en')
    },
    ja: {
      nrc_number: getVal('nrc_number_ja'),
      issue_date: getVal('issue_date_ja'),
      holder_name: getVal('holder_name_ja'),
      father_name: getVal('father_name_ja'),
      date_of_birth: getVal('date_of_birth_ja'),
      race_religion: getVal('race_religion_ja'),
      occupation: getVal('occupation_ja'),
      address: getVal('address_ja'),
      officer_name: getVal('officer_name_ja'),
      officer_rank: getVal('officer_rank_ja')
    }
  };
}

function loadFormFromMemory(role) {
  const d = memoryRecords[role].my || {};
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val || '';
  };

  if (d.nrc_region) {
    setVal('nrc_region', d.nrc_region);
    handleRegionChange();
    setVal('nrc_township', d.nrc_township);
    setVal('nrc_type', d.nrc_type);
    setVal('nrc_digits', d.nrc_digits);
  }
  setVal('holder_name_my', d.holder_name_my);
  setVal('father_name_my', d.father_name_my);
  setVal('date_of_birth_my', d.date_of_birth_my);
  setVal('issue_date_my', d.issue_date_my || '၁၀.၀၃.၂၀၁၈');
  setVal('race_religion_my', d.race_religion_my || 'ဗမာ/ဗုဒ္ဓ');
  setVal('height_my', d.height_my || "5' 4\"");
  setVal('blood_type', d.blood_type || 'B');
  setVal('distinguished_marks', d.distinguished_marks || 'None');
  setVal('officer_name_my', d.officer_name_my || 'ဦးဝင်းနိုင်');
  setVal('officer_rank_my', d.officer_rank_my || 'မြို့နယ်ဦးစီးမှူး');
  setVal('card_sr_no', d.card_sr_no || '1234');
  setVal('cert_no', d.cert_no || '5678');
  setVal('occupation_my', d.occupation_my || (role === 'student' ? 'ကျောင်းသား' : 'မှီခို'));
  setVal('address_my', d.address_my);

  renderTemplatesFromFields();
}

function setupFormSubmit() {
  const form = document.getElementById('nrcLiveForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    saveFormToMemory(currentRole);

    const getVal = (id) => (document.getElementById(id) ? document.getElementById(id).value : '');

    const payload = {
      role_type: currentRole,
      ...memoryRecords[currentRole].my,
      translations: {
        en: {
          nrc_number_trans: getVal('nrc_number_en'),
          issue_date_trans: getVal('issue_date_en'),
          holder_name_trans: getVal('holder_name_en'),
          father_name_trans: getVal('father_name_en'),
          date_of_birth_trans: getVal('date_of_birth_en'),
          race_religion_trans: getVal('race_religion_en'),
          address_trans: getVal('address_en')
        },
        ja: {
          nrc_number_trans: getVal('nrc_number_ja'),
          issue_date_trans: getVal('issue_date_ja'),
          holder_name_trans: getVal('holder_name_ja'),
          father_name_trans: getVal('father_name_ja'),
          date_of_birth_trans: getVal('date_of_birth_ja'),
          race_religion_trans: getVal('race_religion_ja'),
          address_trans: getVal('address_ja')
        }
      }
    };

    try {
      const res = await fetch(`${API_BASE_URL}/api/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        const recIdEl = document.getElementById('recordId');
        if (recIdEl) recIdEl.value = data.recordId;
        alert(`✓ ${currentRole.toUpperCase()} NRC ဒေတာနှင့် AI ဘာသာပြန်ချက်များအား သိမ်းဆည်းပြီးပါပြီ။`);
      }
    } catch (err) {
      alert('ချိတ်ဆက်မှု အမှား: ' + err.message);
    }
  });
}

function resetCurrentForm() {
  const form = document.getElementById('nrcLiveForm');
  if (form) form.reset();
  const recId = document.getElementById('recordId');
  if (recId) recId.value = '';
  memoryRecords[currentRole] = { my: {}, en: {}, ja: {} };
  handleRegionChange();
  renderTemplatesFromFields();
}

function exportDocument(format) {
  const recIdEl = document.getElementById('recordId');
  const recordId = recIdEl ? recIdEl.value : '';
  if (!recordId) {
    alert('စာရွက်စာတမ်း ထုတ်ယူရန်အတွက် ဦးစွာ [💾 ဒေတာသိမ်းဆည်းမည်] ခလုတ်ကို နှိပ်ပေးပါ။');
    return;
  }
  window.open(`${API_BASE_URL}/api/export/nrc/${recordId}?lang=${currentTemplateLang}&format=${format}&role=${currentRole}`, '_blank');
}