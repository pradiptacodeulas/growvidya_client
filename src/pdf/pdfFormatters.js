const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const convertChunk = (num) => {
  let n = num;
  let str = '';
  if (n >= 100) {
    str += `${ONES[Math.floor(n / 100)]} Hundred `;
    n %= 100;
  }
  if (n >= 20) {
    str += `${TENS[Math.floor(n / 10)]} `;
    n %= 10;
  }
  if (n > 0) {
    str += `${ONES[n]} `;
  }
  return str.trim();
};

/**
 * Converts a numeric INR value into Indian currency words (Crore / Lakh / Thousand / Paise).
 */
export const numberToIndianWords = (amount) => {
  const rawNum = Math.abs(Number(amount) || 0);
  const intPart = Math.floor(rawNum);
  if (intPart === 0 && rawNum === 0) return 'Zero Rupees Only';

  const crore = Math.floor(intPart / 10000000);
  const lakh = Math.floor((intPart % 10000000) / 100000);
  const thousand = Math.floor((intPart % 100000) / 1000);
  const hundred = intPart % 1000;

  let result = '';
  if (crore > 0) result += `${convertChunk(crore)} Crore `;
  if (lakh > 0) result += `${convertChunk(lakh)} Lakh `;
  if (thousand > 0) result += `${convertChunk(thousand)} Thousand `;
  if (hundred > 0) result += `${convertChunk(hundred)} `;

  const paise = Math.round((rawNum - intPart) * 100);
  let words = result.trim();
  words = words ? `${words} Rupees` : 'Zero Rupees';

  if (paise > 0) {
    words += ` and ${convertChunk(paise)} Paise`;
  }

  return `${words} Only`;
};

/**
 * Formats an amount as Indian Rupees (e.g. ₹12,345.00).
 */
export const formatInrCurrency = (amount) => {
  const num = parseFloat(amount || 0);
  const safeNum = Number.isNaN(num) ? 0 : num;
  return `₹${safeNum.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/**
 * Formats a date string into DD MMM YYYY (e.g. 04 Dec 2026).
 */
export const formatReceiptDate = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(dateStr);
  }
};

/**
 * Strips repeated school name prefix/substring from branch names and addresses.
 */
export const stripSchoolNameFromField = (fieldValue, schoolName) => {
  let clean = String(fieldValue || '').trim();
  if (!clean || !schoolName) return clean;

  const escapedSchoolName = String(schoolName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  clean = clean.replace(new RegExp(escapedSchoolName, 'gi'), '');
  clean = clean.replace(/^[\s,(\-–/]+/, '').replace(/[\s,)\-–/]+$/, '').trim();
  return clean;
};

/**
 * Normalizes a payment/receipt object from Admin ViewReceipt, Admin Dashboard Modal,
 * or Parent Fees into a single consistent shape consumed by FeeReceiptDocument.
 */
export const normalizeFeeReceiptData = (raw = {}, fallbackContext = {}) => {
  const schoolName = String(
    raw.school_name ||
      raw.schoolName ||
      fallbackContext.schoolName ||
      ''
  ).trim();

  const rawBranchName = raw.branch_name || raw.branchName || fallbackContext.branchName || '';
  const rawAddress =
    raw.branch_address ||
    raw.school_address ||
    raw.schoolAddress ||
    fallbackContext.schoolAddress ||
    '';

  const branchName = stripSchoolNameFromField(rawBranchName, schoolName);
  const schoolAddress = stripSchoolNameFromField(rawAddress, schoolName);

  const phone = raw.school_phone || raw.schoolPhone || fallbackContext.schoolPhone || '';
  const email = raw.school_email || raw.schoolEmail || fallbackContext.schoolEmail || '';
  const contactParts = [];
  if (phone) contactParts.push(`Phone: ${phone}`);
  if (email) contactParts.push(`Email: ${email}`);

  const fullNameFromParts = `${raw.first_name || ''} ${raw.last_name || ''}`.trim();
  const studentName =
    fullNameFromParts ||
    raw.student_name ||
    fallbackContext.studentName ||
    '-';

  const className = raw.class_name || fallbackContext.className || '-';
  const sectionName = raw.section_name || fallbackContext.sectionName || '';
  const classSection = `${className}${sectionName ? ` (${sectionName})` : ''}`;

  const amountPaid = parseFloat(raw.amount_paid ?? raw.amount ?? 0) || 0;
  const totalInvoiced = parseFloat(raw.invoice_total ?? 0) || 0;
  const totalDue =
    raw.invoice_due !== undefined && raw.invoice_due !== null
      ? parseFloat(raw.invoice_due) || 0
      : 0;

  const items =
    Array.isArray(raw.items) && raw.items.length > 0
      ? raw.items.map((item, idx) => ({
          serial: idx + 1,
          description: item.component_name || item.name || 'Fee Component',
          amount: parseFloat(item.amount || 0) || 0,
        }))
      : [
          {
            serial: 1,
            description: raw.invoice_title || raw.fee_title || 'Fee Payment Installment',
            amount: amountPaid,
          },
        ];

  const txnNo = String(
    raw.transaction_id || raw.txn_no || raw.reference_no || raw.cheque_no || ''
  ).trim();

  return {
    id: raw.id || raw.payment_id || raw.receipt_no || 'receipt',
    schoolName,
    branchName,
    schoolAddress,
    schoolContact: contactParts.join(' | '),
    receiptNo: String(raw.receipt_no || (raw.id ? `REC-${raw.id}` : '-')),
    paymentDate: formatReceiptDate(raw.payment_date || raw.created_at),
    invoiceNo: raw.invoice_no ? String(raw.invoice_no) : '',
    txnNo,
    studentName,
    admissionNumber: String(
      raw.admission_number || raw.admission_no || fallbackContext.admissionNumber || '-'
    ),
    classSection,
    rollNumber: String(raw.roll_number || raw.roll_no || fallbackContext.rollNumber || '-'),
    paymentMethod: String(
      raw.payment_mode_name || raw.payment_method || 'Online'
    ),
    academicSession: String(
      raw.academic_year || raw.invoice_title || raw.fee_title || '-'
    ),
    items,
    showInvoiceTotal: totalInvoiced > 0 && Math.abs(totalInvoiced - amountPaid) > 0.005,
    totalInvoiced,
    amountPaid,
    showDue: raw.invoice_due !== undefined && raw.invoice_due !== null && totalDue > 0,
    totalDue,
    amountInWords: numberToIndianWords(amountPaid),
    remarksOrTerms:
      raw.notes && String(raw.notes).trim()
        ? String(raw.notes).trim()
        : 'This is an official computer-generated fee payment receipt. Retain this receipt for future reference.',
  };
};
