import React from 'react';
import adminFeesApi from '../api/adminFees.api';
import {
  downloadPdfDocument,
  openPdfDocumentInTab,
  openPdfLoadingTab,
  printPdfDocument,
} from './pdfEngine';

const buildFeeInvoiceDoc = async (invoicesInput, fallbackContext = {}) => {
  const { default: FeeInvoiceDocument } = await import('./documents/FeeInvoiceDocument');
  return React.createElement(FeeInvoiceDocument, {
    invoices: invoicesInput,
    fallbackContext,
  });
};

const resolveInvoiceFilename = (invoicesInput) => {
  const list = Array.isArray(invoicesInput) ? invoicesInput : [invoicesInput];
  if (list.length === 1 && list[0]) {
    const clean = String(list[0].invoice_no || `INV_${list[0].id || ''}`).replace(/[^a-zA-Z0-9_-]/g, '_');
    return `Fee_Invoice_${clean}.pdf`;
  }
  return `Fee_Invoices_Batch_${list.length}_${new Date().toISOString().split('T')[0]}.pdf`;
};

export const openFeeInvoicePdfInTab = (invoicesInput, fallbackContext = {}, options = {}) =>
  openPdfDocumentInTab(
    () => buildFeeInvoiceDoc(invoicesInput, fallbackContext),
    {
      title: 'Fee Invoice PDF',
      subtitle: 'Preparing official fee invoice in browser PDF viewer...',
      fallbackFileName: resolveInvoiceFilename(invoicesInput),
      ...options,
    }
  );

export const downloadFeeInvoicePdf = (invoicesInput, fallbackContext = {}, fileName) =>
  downloadPdfDocument(
    () => buildFeeInvoiceDoc(invoicesInput, fallbackContext),
    fileName || resolveInvoiceFilename(invoicesInput)
  );

export const printFeeInvoicePdf = (invoicesInput, fallbackContext = {}) =>
  printPdfDocument(() => buildFeeInvoiceDoc(invoicesInput, fallbackContext));

export const openFeeInvoiceByIdInTab = async (invoiceId, { invoiceNo = '', fallbackContext = {} } = {}) => {
  const viewerTab = openPdfLoadingTab(
    invoiceNo ? `Fee Invoice - ${invoiceNo}` : 'Fee Invoice PDF',
    'Generating official fee invoice PDF in your browser...'
  );
  try {
    const res = await adminFeesApi.getInvoiceById(invoiceId);
    const invoice = res?.data;
    if (!invoice) throw new Error('Invoice not found.');
    return await openPdfDocumentInTab(() => buildFeeInvoiceDoc(invoice, fallbackContext), {
      viewerTab,
      fallbackFileName: resolveInvoiceFilename(invoice),
    });
  } catch (err) {
    if (viewerTab && !viewerTab.closed) viewerTab.close();
    throw err;
  }
};

export const openBatchFeeInvoicesInTab = async (invoiceIds = [], fallbackContext = {}) => {
  const viewerTab = openPdfLoadingTab(
    `Fee Invoices Batch (${invoiceIds.length})`,
    `Generating ${invoiceIds.length} fee invoice PDFs in your browser...`
  );
  try {
    const res = await adminFeesApi.getBatchInvoiceDetails(invoiceIds);
    const list = Array.isArray(res?.data) ? res.data : [];
    if (list.length === 0) throw new Error('No invoices found for batch export.');
    return await openPdfDocumentInTab(() => buildFeeInvoiceDoc(list, fallbackContext), {
      viewerTab,
      fallbackFileName: resolveInvoiceFilename(list),
    });
  } catch (err) {
    if (viewerTab && !viewerTab.closed) viewerTab.close();
    throw err;
  }
};
