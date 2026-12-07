import React from 'react';
import { openPdfDocumentInTab, openPdfLoadingTab } from './pdfEngine';
import { normalizeImageForReactPdf } from './normalizeImageForReactPdf';

export const openSubscriptionTaxInvoicePayloadInTab = async (payload, viewerTab = null) => {
  const safeLogo = await normalizeImageForReactPdf(payload?.companyLogoDataUri || '');
  const safePayload = { ...payload, companyLogoDataUri: safeLogo };
  const invNo = safePayload?.order?.invoice_no || safePayload?.order?.order_no || 'Tax_Invoice';
  const { default: SubscriptionTaxInvoiceDocument } = await import(
    './documents/SubscriptionTaxInvoiceDocument'
  );
  return await openPdfDocumentInTab(
    () => React.createElement(SubscriptionTaxInvoiceDocument, { payload: safePayload }),
    {
      viewerTab,
      title: `Tax Invoice - ${invNo}`,
      subtitle: 'Preparing official GST Tax Invoice PDF in your browser...',
      fallbackFileName: `${String(invNo).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
    }
  );
};

export { openPdfLoadingTab };
