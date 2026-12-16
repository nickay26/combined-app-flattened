// ==========================================
// CONFIGURATION & GLOBAL STATE
// ==========================================
const API_BASE_URL = '/school';

let currentTemplateLang = 'en'; // 'en' | 'ja'
let editLang = 'en';            // 'en' | 'ja'
let bizDebounceTimer = null;
let rawTemplateArrayBuffers = { en: null, ja: null };
let lastGeneratedBlob = null;

const DOCX_TEMPLATES = {
  en: 'templates/notary3_business_license_en.docx',
  ja: 'templates/notary3_business_license_ja.docx'
};

// ==========================================
// CLIENT-SIDE TRANSLATION ENGINES (NO WAITING)
// ==========================================
function toEnDigits(str = '') {
  const map = { '၀':'0', '၁':'1', '၂':'2', '၃':'3', '၄':'4', '၅':'5', '၆':'6', '၇':'7', '၈':'8', '၉':'9' };
  return String(str || '').replace(/[၀-၉]/g, c => map[c] || c);
}

function toRomanLicense(str = '') {
  if (!str) return '';
  let res = toEnDigits(str);
  return res.replace(/မ\//g, 'M/')
            .replace(/-က\//g, '-Ka/')
            .replace(/က\//g, 'Ka/')
            .replace(/\(က\)/g, '(Ka)');
}

function romanizeNRC(nrcStr = '') {
  if (!nrcStr) return '';
  let res = toEnDigits(nrcStr);
  const townMap = {
    'အမရ': 'AhMaRa', 'မမန': 'MaMaNa', 'ဒဂန': 'DaGaNa', 'ကမရ': 'KaMaRa',
    'မရက': 'MaRaKa', 'ဆပဝ': 'SaPaWa', 'ဗတထ': 'BaTaHta', 'လမန': 'LaMaNa'
  };
  for (const [k, v] of Object.entries(townMap)) {
    res = res.replace(k, v);
  }
  res = res.replace('(နိုင်)', '(N)').replace('(ဧည့်)', '(A)').replace('(ပြု)', '(P)');
  return res;
}

// မြန်မာအမည်များကို အင်္ဂလိပ်လို တိုက်ရိုက်အသံထွက်ပြောင်းပေးသည့် Rule
function romanizeMyanmarName(myText = '') {
  if (!myText) return '';
  const syllables = {
    'ဦး': 'U', 'ဒေါ်': 'Daw', 'မောင်': 'Maung', 'ကို': 'Ko', 'မ': 'Ma',
    'အေး': 'Aye', 'မြင့်': 'Myint', 'မြတ်': 'Myat', 'အောင်': 'Aung',
    'ကျော်': 'Kyaw', 'သူ': 'Thu', 'ဇင်': 'Zin', 'ဝင်း': 'Win',
    'သန်း': 'Than', 'ထွန်း': 'Tun', 'စိုး': 'Soe', 'နိုင်': 'Naing',
    'မင်း': 'Min', 'ခိုင်': 'Khine', 'လင်း': 'Lin', 'ဖြိုး': 'Phyo',
    'ရွှေ': 'Shwe', 'ရောင်': 'Yaung', 'နန္ဒာ': 'Nandar', 'သီရိ': 'Thiri',
    'ဆု': 'Hsu', 'မိုး': 'Moe', 'နွေး': 'Nway', 'သဇင်': 'Thazin'
  };

  let clean = myText.trim();
  let result = [];
  
  for (const [k, v] of Object.entries(syllables)) {
    clean = clean.split(k).join(' ' + v + ' ');
  }
  
  result = clean.split(/\s+/).filter(Boolean);
  return result.length > 0 ? result.join(' ') : myText;
}

// မြန်မာဆိုင်အမျိုးအစား / လိပ်စာများကို အင်္ဂလိပ်လိုပြောင်းပေးသည့် Rule
function translateCommonTerms(str = '') {
  if (!str) return '';
  let res = toEnDigits(str);
  const dict = {
    'ကုန်စုံဆိုင်': 'General Merchandise Store',
    'ကုန်ရောင်းဝယ်ရေး': 'Trading & Commerce',
    'စားသောက်ဆိုင်': 'Restaurant',
    'လက်ဖက်ရည်ဆိုင်': 'Tea Shop',
    'အထည်ဆိုင်': 'Clothing Store',
    'ဆေးဆိုင်': 'Pharmacy',
    'မန္တလေးမြို့': 'Mandalay',
    'ရန်ကုန်မြို့': 'Yangon',
    'ချမ်းအေးသာစံမြို့နယ်': 'Chanayethazan Township',
    'အောင်မြေသာစံမြို့နယ်': 'Aungmyethazan Township',
    'မဟာအောင်မြေမြို့နယ်': 'Mahaaungmye Township',
    'လမ်း': 'Street',
    'အမှတ်': 'No.'
  };

  for (const [k, v] of Object.entries(dict)) {
    res = res.replace(new RegExp(k, 'g'), v);
  }
  return res;
}

// ==========================================
// INITIAL SETUP
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
  setupBizLiveListeners();
  setupBizManualEditListeners();
  await preloadWordTemplates();

  syncAllFieldsFast();
  await updateWordPreviewWithData();
  triggerBizAI();
});

async function preloadWordTemplates() {
  for (const lang of ['en', 'ja']) {
    try {
      const res = await fetch(DOCX_TEMPLATES[lang]);
      if (res.ok) {
        rawTemplateArrayBuffers[lang] = await res.arrayBuffer();
      }
    } catch (e) {
      console.warn(`Template load failed for ${lang}:`, e.message);
    }
  }
}

// မြန်မာဘက်မှ အချက်အလက်များကို အင်္ဂလိပ်/ဂျပန်သို့ ချက်ချင်းပြောင်းပေးခြင်း
function syncAllFieldsFast() {
  const getVal = (id) => (document.getElementById(id)?.value || '').trim();
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };

  const myLic = getVal('lic_no_my');
  const myFile = getVal('file_no_my');
  const myBizName = getVal('biz_name_my');
  const myBizType = getVal('biz_type_my');
  const myOwner = getVal('owner_name_my');
  const myNrc = getVal('owner_nrc_my');
  const myAddr = getVal('biz_addr_my');
  const myIssue = getVal('issue_date_my');
  const myExpiry = getVal('expiry_date_my');

  // English Sync
  setVal('lic_no_en', toRomanLicense(myLic));
  setVal('file_no_en', toRomanLicense(myFile));
  if (myBizName) setVal('biz_name_en', romanizeMyanmarName(myBizName));
  if (myBizType) setVal('biz_type_en', translateCommonTerms(myBizType));
  if (myOwner) setVal('owner_name_en', romanizeMyanmarName(myOwner));
  setVal('owner_nrc_en', romanizeNRC(myNrc));
  if (myAddr) setVal('biz_addr_en', translateCommonTerms(myAddr));
  setVal('issue_date_en', toEnDigits(myIssue));
  setVal('expiry_date_en', toEnDigits(myExpiry));

  // Japanese Default Sync
  setVal('lic_no_ja', toRomanLicense(myLic));
  setVal('file_no_ja', toRomanLicense(myFile));
  setVal('owner_nrc_ja', romanizeNRC(myNrc));
  setVal('issue_date_ja', toEnDigits(myIssue));
  setVal('expiry_date_ja', toEnDigits(myExpiry));
}

// ==========================================
// FORM LISTENERS
// ==========================================
function setupBizLiveListeners() {
  const myanmarIds = [
    'lic_no_my', 'file_no_my', 'biz_name_my', 'biz_type_my',
    'owner_name_my', 'owner_nrc_my', 'biz_addr_my',
    'issue_date_my', 'expiry_date_my', 'issuing_dept_my', 'officer_rank_my'
  ];

  myanmarIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        // စာရိုက်တိုင်း ချက်ချင်း Client-side ပြောင်းပြီး Preview တန်းပြမည်
        syncAllFieldsFast();
        updateWordPreviewWithData();
        triggerBizAI();
      });
    }
  });
}

function setupBizManualEditListeners() {
  const editIds = [
    'lic_no_en', 'file_no_en', 'biz_name_en', 'biz_type_en', 'owner_name_en', 'owner_nrc_en', 'biz_addr_en', 'issue_date_en', 'expiry_date_en',
    'lic_no_ja', 'file_no_ja', 'biz_name_ja', 'biz_type_ja', 'owner_name_ja', 'owner_nrc_ja', 'biz_addr_ja', 'issue_date_ja', 'expiry_date_ja'
  ];

  editIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', updateWordPreviewWithData);
    }
  });
}

function triggerBizAI() {
  clearTimeout(bizDebounceTimer);
  bizDebounceTimer = setTimeout(() => {
    performBizAITranslate();
  }, 1000);
}

// ==========================================
// AI TRANSLATION (OPTIONAL ENHANCEMENT)
// ==========================================
async function performBizAITranslate() {
  const getVal = (id) => (document.getElementById(id)?.value || '').trim();

  const ownerName = getVal('owner_name_my');
  const bizName = getVal('biz_name_my');
  const bizType = getVal('biz_type_my');
  const bizAddr = getVal('biz_addr_my');

  if (!ownerName && !bizName) return;

  const payload = {
    lic_no_my: getVal('lic_no_my'),
    file_no_my: getVal('file_no_my'),
    biz_name_my: bizName,
    biz_type_my: bizType,
    owner_name_my: ownerName,
    owner_nrc_my: getVal('owner_nrc_my'),
    biz_addr_my: bizAddr,
    issue_date_my: getVal('issue_date_my'),
    expiry_date_my: getVal('expiry_date_my')
  };

  const badge = document.querySelector('.live-badge');
  if (badge) {
    badge.innerText = '⚡ AI Translating...';
    badge.style.background = '#fef3c7';
    badge.style.color = '#b45309';
  }

  try {
    const res = await fetch(`${API_BASE_URL}/api/ai-translate-biz`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();

    if (data.success && data.translations) {
      const { en, ja } = data.translations;
      const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el && val) el.value = val;
      };

      if (en) {
        if (en.biz_name) setVal('biz_name_en', en.biz_name);
        if (en.biz_type) setVal('biz_type_en', en.biz_type);
        if (en.owner_name) setVal('owner_name_en', en.owner_name);
        if (en.biz_addr) setVal('biz_addr_en', en.biz_addr);
        if (en.issue_date) setVal('issue_date_en', en.issue_date);
        if (en.expiry_date) setVal('expiry_date_en', en.expiry_date);
      }

      if (ja) {
        if (ja.biz_name) setVal('biz_name_ja', ja.biz_name);
        if (ja.biz_type) setVal('biz_type_ja', ja.biz_type);
        if (ja.owner_name) setVal('owner_name_ja', ja.owner_name);
        if (ja.biz_addr) setVal('biz_addr_ja', ja.biz_addr);
        if (ja.issue_date) setVal('issue_date_ja', ja.issue_date);
        if (ja.expiry_date) setVal('expiry_date_ja', ja.expiry_date);
      }

      await updateWordPreviewWithData();
    }
  } catch (err) {
    console.warn('AI offline, client-side translation in effect.');
  } finally {
    if (badge) {
      badge.innerText = '● Live Synced';
      badge.style.background = '#dcfce7';
      badge.style.color = '#16a34a';
    }
  }
}

// ==========================================
// LIVE WORD PREVIEW RENDERER
// ==========================================
async function updateWordPreviewWithData() {
  const container = document.getElementById('docx-container');
  if (!container) return;

  const arrayBuffer = rawTemplateArrayBuffers[currentTemplateLang] || rawTemplateArrayBuffers.en;
  if (!arrayBuffer) return;

  const getVal = (id) => (document.getElementById(id)?.value || '').trim();
  const isEn = currentTemplateLang === 'en';

  const licNo = isEn ? (getVal('lic_no_en') || toRomanLicense(getVal('lic_no_my'))) : (getVal('lic_no_ja') || toRomanLicense(getVal('lic_no_my')));
  const fileNo = isEn ? (getVal('file_no_en') || toRomanLicense(getVal('file_no_my'))) : (getVal('file_no_ja') || toRomanLicense(getVal('file_no_my')));
  const bizName = isEn ? (getVal('biz_name_en') || romanizeMyanmarName(getVal('biz_name_my'))) : (getVal('biz_name_ja') || getVal('biz_name_my'));
  const bizType = isEn ? (getVal('biz_type_en') || translateCommonTerms(getVal('biz_type_my'))) : (getVal('biz_type_ja') || getVal('biz_type_my'));
  const ownerName = isEn ? (getVal('owner_name_en') || romanizeMyanmarName(getVal('owner_name_my'))) : (getVal('owner_name_ja') || getVal('owner_name_my'));
  const ownerNrc = isEn ? (getVal('owner_nrc_en') || romanizeNRC(getVal('owner_nrc_my'))) : (getVal('owner_nrc_ja') || romanizeNRC(getVal('owner_nrc_my')));
  const bizAddr = isEn ? (getVal('biz_addr_en') || translateCommonTerms(getVal('biz_addr_my'))) : (getVal('biz_addr_ja') || getVal('biz_addr_my'));
  const issueDate = isEn ? (getVal('issue_date_en') || toEnDigits(getVal('issue_date_my'))) : (getVal('issue_date_ja') || toEnDigits(getVal('issue_date_my')));
  const expiryDate = isEn ? (getVal('expiry_date_en') || toEnDigits(getVal('expiry_date_my'))) : (getVal('expiry_date_ja') || toEnDigits(getVal('expiry_date_my')));

  const officeTitle = isEn ? 'Township Development Committee' : '郡開発委員会';
  const preamble = isEn ? 'This business license is granted in accordance with the City Development Law.' : '都市開発法に基づき、本営業許可証を交付する。';

  const templateData = {
    sponsor: {
      name_en: ownerName,
      nrc: ownerNrc,
      address_en: bizAddr
    },
    biz: {
      office_en: officeTitle,
      license_no: licNo,
      photo_date: issueDate,
      reg_no: fileNo,
      preamble_en: preamble,
      name_en: bizName,
      type_en: bizType,
      address_en: bizAddr,
      premises_en: isEn ? 'Single Storey Brick Building' : '平屋建 煉瓦造',
      fee: '50,000',
      challan_en: isEn ? ('Challan No. 1234 Dated ' + issueDate) : ('納付書番号 1234 交付日 ' + issueDate),
      valid_to_en: expiryDate
    },
    "sponsor.name_en": ownerName,
    "sponsor.nrc": ownerNrc,
    "sponsor.address_en": bizAddr,
    "biz.office_en": officeTitle,
    "biz.license_no": licNo,
    "biz.photo_date": issueDate,
    "biz.reg_no": fileNo,
    "biz.preamble_en": preamble,
    "biz.name_en": bizName,
    "biz.type_en": bizType,
    "biz.address_en": bizAddr,
    "biz.premises_en": isEn ? 'Single Storey Brick Building' : '平屋建 煉瓦造',
    "biz.fee": '50,000',
    "biz.challan_en": isEn ? ('Challan No. 1234 Dated ' + issueDate) : ('納付書番号 1234 交付日 ' + issueDate),
    "biz.valid_to_en": expiryDate,
    lic_no: licNo
  };

  try {
    const ZipConstructor = window.PizZip || window.JSZip;
    if (!ZipConstructor) return;

    const zip = new ZipConstructor(arrayBuffer.slice(0));
    const doc = new window.docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: '{{', end: '}}' },
      parser: function(tag) {
        return {
          get: function(scope) {
            if (tag === '.') return scope;
            if (scope[tag] !== undefined) return scope[tag];
            const parts = tag.split('.');
            let current = scope;
            for (let i = 0; i < parts.length; i++) {
              if (current === undefined || current === null) return '';
              current = current[parts[i]];
            }
            return current !== undefined && current !== null ? current : '';
          }
        };
      }
    });

    doc.render(templateData);

    const generatedBlob = doc.getZip().generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    lastGeneratedBlob = generatedBlob;

    container.innerHTML = '';
    await docx.renderAsync(generatedBlob, container, null, {
      className: 'docx-rendered-view',
      inWrapper: false,
      ignoreWidth: false,
      ignoreHeight: false
    });
  } catch (err) {
    console.error('Word Render Error:', err);
  }
}

// ==========================================
// TABS & ACTIONS
// ==========================================
function switchTemplateTab(lang) {
  currentTemplateLang = lang;
  document.getElementById('pillEn')?.classList.toggle('active', lang === 'en');
  document.getElementById('pillJa')?.classList.toggle('active', lang === 'ja');
  updateWordPreviewWithData();
}

function switchEditLang(lang) {
  editLang = lang;
  document.getElementById('btnEditEn')?.classList.toggle('active', lang === 'en');
  document.getElementById('btnEditJa')?.classList.toggle('active', lang === 'ja');
  document.getElementById('editGroupEn')?.classList.toggle('active', lang === 'en');
  document.getElementById('editGroupJa')?.classList.toggle('active', lang === 'ja');
}

function resetBizForm() {
  document.getElementById('bizLicenseForm')?.reset();
  updateWordPreviewWithData();
}

function downloadFilledWordDocument() {
  if (!lastGeneratedBlob) {
    alert('Word Document မထုတ်ယူမီ အချက်အလက်များ အရင်ဖြည့်သွင်းပေးပါ။');
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(lastGeneratedBlob);
  link.download = `Business_License_Notary_${currentTemplateLang.toUpperCase()}.docx`;
  link.click();
}