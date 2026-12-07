import React from 'react';
import {
  generatePdfBlob,
  downloadPdfDocument,
  openPdfDocumentInTab,
} from './pdfEngine';
import { normalizeImageForReactPdf } from './normalizeImageForReactPdf';

export const generateLibraryIdCardPdfBlob = async (member = {}) => {
  const [schoolLogo, memberPhoto] = await Promise.all([
    normalizeImageForReactPdf(member.school_logo_data_uri),
    normalizeImageForReactPdf(member.member_photo_data_uri),
  ]);
  const { default: LibraryIdCardDocument } = await import('./documents/LibraryIdCardDocument');
  return await generatePdfBlob(
    React.createElement(LibraryIdCardDocument, {
      member: {
        ...member,
        school_logo_data_uri: schoolLogo,
        member_photo_data_uri: memberPhoto,
      },
    })
  );
};

export const generateLibraryClearancePdfBlob = async (
  certificate = {},
  copyType = 'ALL',
  schoolLogoDataUri = ''
) => {
  const safeLogo = await normalizeImageForReactPdf(schoolLogoDataUri);
  const { default: LibraryClearanceDocument } = await import(
    './documents/LibraryClearanceDocument'
  );
  return await generatePdfBlob(
    React.createElement(LibraryClearanceDocument, {
      certificate,
      copyType,
      schoolLogoUri: safeLogo,
    })
  );
};

export const openLibraryFineReceiptInTab = async (fine = {}, schoolName = '') => {
  const { default: LibraryFineReceiptDocument } = await import(
    './documents/LibraryFineReceiptDocument'
  );
  const safeNo = String(fine.fine_no || fine.id || 'fine').replace(/[^a-zA-Z0-9_-]/g, '_');
  return await openPdfDocumentInTab(
    () => React.createElement(LibraryFineReceiptDocument, { fine, schoolName }),
    {
      title: `Library Fine Receipt - ${fine.fine_no || ''}`,
      subtitle: 'Generating library fine receipt PDF in your browser...',
      fallbackFileName: `Library_Fine_Receipt_${safeNo}.pdf`,
    }
  );
};

export const openSalarySlipPdfInTab = async (salary = {}, context = {}) => {
  const { default: SalarySlipDocument } = await import('./documents/SalarySlipDocument');
  const safeName = String(salary.employee_name || 'Employee').trim().replace(/\s+/g, '_');
  return await openPdfDocumentInTab(
    () => React.createElement(SalarySlipDocument, { salary, context }),
    {
      title: `Salary Slip - ${salary.employee_name || 'Employee'}`,
      subtitle: 'Generating official salary slip PDF in your browser...',
      fallbackFileName: `Salary_Slip_${safeName}_${salary.payment_date || 'slip'}.pdf`,
    }
  );
};

export const downloadSalarySlipPdf = async (salary = {}, context = {}) => {
  const { default: SalarySlipDocument } = await import('./documents/SalarySlipDocument');
  const safeName = String(salary.employee_name || 'Employee').trim().replace(/\s+/g, '_');
  return await downloadPdfDocument(
    () => React.createElement(SalarySlipDocument, { salary, context }),
    `Salary_Slip_${safeName}_${salary.payment_date || 'slip'}.pdf`
  );
};
