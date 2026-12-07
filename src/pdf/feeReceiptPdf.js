import React from 'react';
import adminFeesApi from '../api/adminFees.api';
import {
  generatePdfBlob,
  downloadPdfDocument,
  openPdfDocumentInTab,
  openPdfLoadingTab,
  printPdfDocument,
} from './pdfEngine';

const buildFeeReceiptDoc = async (paymentsInput, fallbackContext = {}) => {
  const { default: FeeReceiptDocument } = await import('./documents/FeeReceiptDocument');
  return React.createElement(FeeReceiptDocument, {
    payments: paymentsInput,
    fallbackContext,
  });
};

const resolveFeeReceiptFilename = (paymentsInput) => {
  const list = Array.isArray(paymentsInput) ? paymentsInput : [paymentsInput];
  if (list.length === 1 && list[0]) {
    const p = list[0];
    const cleanNo = String(p.receipt_no || `REC_${p.id || 'receipt'}`).replace(
      /[^a-zA-Z0-9_-]/g,
      '_'
    );
    return `Fee_Receipt_${cleanNo}.pdf`;
  }
  const datePart = new Date().toISOString().split('T')[0];
  return `Fee_Receipts_Batch_${list.length}_${datePart}.pdf`;
};

const fetchPaymentReceiptRecords = async (paramsOrId) => {
  const res = await adminFeesApi.getPaymentReceiptData(paramsOrId);
  const records = Array.isArray(res?.data) ? res.data : res?.data ? [res.data] : [];
  if (records.length === 0) {
    throw new Error('Payment receipt record not found.');
  }
  return records;
};

export const generateFeeReceiptPdfBlob = (paymentsInput, fallbackContext = {}) =>
  generatePdfBlob(() => buildFeeReceiptDoc(paymentsInput, fallbackContext));

export const downloadFeeReceiptPdf = (paymentsInput, fallbackContext = {}, fileName) =>
  downloadPdfDocument(
    () => buildFeeReceiptDoc(paymentsInput, fallbackContext),
    fileName || resolveFeeReceiptFilename(paymentsInput)
  );

export const openFeeReceiptPdfInTab = (paymentsInput, fallbackContext = {}, options = {}) =>
  openPdfDocumentInTab(
    () => buildFeeReceiptDoc(paymentsInput, fallbackContext),
    {
      title: 'Fee Receipt PDF',
      subtitle: 'Preparing official fee receipt in browser PDF viewer...',
      fallbackFileName: resolveFeeReceiptFilename(paymentsInput),
      ...options,
    }
  );

export const printFeeReceiptPdf = (paymentsInput, fallbackContext = {}) =>
  printPdfDocument(() => buildFeeReceiptDoc(paymentsInput, fallbackContext));

/**
 * Fetches structured Fee Receipt JSON by payment ID (or batch params) and opens the
 * client-generated vector PDF directly in a new browser PDF viewer tab.
 */
export const openFeeReceiptByIdInTab = async (
  paramsOrId,
  { receiptNo = '', fallbackContext = {} } = {}
) => {
  const tabTitle = receiptNo ? `Fee Receipt - ${receiptNo}` : 'Fee Receipt PDF';
  // Synchronously open loading tab inside click event so popup blockers never block it
  const viewerTab = openPdfLoadingTab(
    tabTitle,
    'Generating official fee receipt PDF in your browser...'
  );

  try {
    const records = await fetchPaymentReceiptRecords(paramsOrId);
    return await openPdfDocumentInTab(
      () => buildFeeReceiptDoc(records, fallbackContext),
      {
        viewerTab,
        fallbackFileName: resolveFeeReceiptFilename(records),
      }
    );
  } catch (err) {
    if (viewerTab && !viewerTab.closed) {
      viewerTab.close();
    }
    throw err;
  }
};

export const downloadFeeReceiptById = async (
  paramsOrId,
  { fallbackContext = {}, fileName } = {}
) => {
  const records = await fetchPaymentReceiptRecords(paramsOrId);
  return await downloadFeeReceiptPdf(records, fallbackContext, fileName);
};

export const printFeeReceiptById = async (paramsOrId, { fallbackContext = {} } = {}) => {
  const records = await fetchPaymentReceiptRecords(paramsOrId);
  return await printFeeReceiptPdf(records, fallbackContext);
};
