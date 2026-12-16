// async function downloadWord(lang) {
//     const formData = {
//         sponsor_name: document.getElementById('sponsor_name')?.value || '',
//         biz_name: document.getElementById('biz_name')?.value || '',
//         biz_type: document.getElementById('biz_type')?.value || '',
//         biz_address: document.getElementById('biz_address')?.value || '',
//         taxpayer_no: document.getElementById('taxpayer_no')?.value || '',
//         tax_year: document.getElementById('tax_year')?.value || '',
//         tax_amount: document.getElementById('tax_amount')?.value || '',
//         bank_branch: document.getElementById('bank_branch')?.value || '',
//         receipt_date: document.getElementById('receipt_date')?.value || '',
//         book_no: document.getElementById('book_no')?.value || 'MD-101675' // 💡 Book No အသစ်ထည့်ခြင်း
//     };

//     console.log("Captured Form Data from Frontend:", formData);

//     try {
//         const response = await fetch(`${API_BASE_URL}/api/generate-tax-docx`, {
//             method: 'POST',
//             headers: { 
//                 'Content-Type': 'application/json' 
//             },
//             body: JSON.stringify({ 
//                 lang: lang, 
//                 formData: formData 
//             })
//         });

//         if (!response.ok) {
//             const errData = await response.json();
//             throw new Error(errData.message || 'Failed to generate document');
//         }

//         const blob = await response.blob();
//         const url = window.URL.createObjectURL(blob);
//         const a = document.createElement('a');
//         a.href = url;
//         a.download = `Tax_Receipt_${lang.toUpperCase()}.docx`;
//         document.body.appendChild(a);
//         a.click();
//         a.remove();
//         window.URL.revokeObjectURL(url);

//         console.log('Tax Word file downloaded successfully!');
//     } catch (error) {
//         console.error('Download Error:', error);
//         alert('Download Error: ' + error.message);
//     }
// }

const API_BASE_URL = '/school';

async function downloadWord(lang) {
  const formData = {
    book_no: document.getElementById('book_no').value,
    sponsor_name: document.getElementById('sponsor_name').value,
    biz_name: document.getElementById('biz_name').value,
    biz_type: document.getElementById('biz_type').value,
    biz_address: document.getElementById('biz_address').value,
    taxpayer_no: document.getElementById('taxpayer_no').value,
    tax_year: document.getElementById('tax_year').value,
    tax_amount: document.getElementById('tax_amount').value,
    bank_branch: document.getElementById('bank_branch').value,
    receipt_date: document.getElementById('receipt_date').value
  };

  try {
    const response = await fetch(`${API_BASE_URL}/api/generate-tax-docx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang, formData })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.message || `Server error: ${response.status}`);
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Tax_Receipt_${lang.toUpperCase()}_${formData.book_no || 'doc'}.docx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    console.error('Download error:', err);
    alert('Download failed: ' + err.message);
  }
}