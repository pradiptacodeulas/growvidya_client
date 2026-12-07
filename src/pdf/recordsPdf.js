import React from 'react';
import { generatePdfBlob, openPdfDocumentInTab } from './pdfEngine';
import { normalizeImageForReactPdf } from './normalizeImageForReactPdf';

const normalizeItemImages = async (item, keys = []) => {
  if (!item || typeof item !== 'object') return item;
  const clone = { ...item };
  await Promise.all(
    keys.map(async (k) => {
      if (clone[k]) {
        clone[k] = await normalizeImageForReactPdf(clone[k]);
      }
    })
  );
  return clone;
};

/**
 * Generates CR80 (54mm x 86mm) School ID Card PDF Blob (Student / Teacher / Staff, Single or Batch).
 */
export const generateIdCardPdfBlob = async (type = 'student', items = []) => {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  const safeItems = await Promise.all(
    list.map((it) =>
      normalizeItemImages(it, ['school_logo_data_uri', 'photo_data_uri', 'qr_code_data_uri'])
    )
  );
  const { default: IdCardDocument } = await import('./documents/IdCardDocument');
  return await generatePdfBlob(React.createElement(IdCardDocument, { type, items: safeItems }));
};

/**
 * Generates A4 Portrait Exam Admit Card PDF Blob (Single or Batch).
 */
export const generateAdmitCardPdfBlob = async (items = []) => {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  const safeItems = await Promise.all(
    list.map((it) => normalizeItemImages(it, ['school_logo_data_uri', 'student_photo_data_uri']))
  );
  const { default: AdmitCardDocument } = await import('./documents/AdmitCardDocument');
  return await generatePdfBlob(React.createElement(AdmitCardDocument, { items: safeItems }));
};

/**
 * Generates A4 Portrait Marksheet / Report Card PDF Blob (Single or Batch).
 */
export const generateMarksheetPdfBlob = async (items = []) => {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  const safeItems = await Promise.all(
    list.map((it) => normalizeItemImages(it, ['school_logo_data_uri', 'student_photo_data_uri']))
  );
  const { default: MarksheetDocument } = await import('./documents/MarksheetDocument');
  return await generatePdfBlob(React.createElement(MarksheetDocument, { items: safeItems }));
};

/**
 * Opens a Marksheet / Report Card PDF directly in a new browser PDF viewer tab.
 */
export const openMarksheetPdfInTab = async (items = [], options = {}) => {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  const safeItems = await Promise.all(
    list.map((it) => normalizeItemImages(it, ['school_logo_data_uri', 'student_photo_data_uri']))
  );
  const { default: MarksheetDocument } = await import('./documents/MarksheetDocument');
  return await openPdfDocumentInTab(
    () => React.createElement(MarksheetDocument, { items: safeItems }),
    {
      title: 'Student Marksheet PDF',
      subtitle: 'Preparing official report card in browser PDF viewer...',
      fallbackFileName: 'Student_Marksheet.pdf',
      ...options,
    }
  );
};

/**
 * Generates A4 Portrait Student Certificate PDF Blob (Single or Bulk).
 */
export const generateCertificatesPdfBlob = async (certificates = []) => {
  const list = (Array.isArray(certificates) ? certificates : [certificates]).filter(Boolean);
  const safeList = await Promise.all(
    list.map((c) => normalizeItemImages(c, ['school_logo_data_uri', 'border_image_data_uri']))
  );
  const { default: CertificateDocument } = await import('./documents/CertificateDocument');
  return await generatePdfBlob(
    React.createElement(CertificateDocument, { certificates: safeList })
  );
};
