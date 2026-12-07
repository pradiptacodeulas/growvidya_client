import { ensurePdfFontsRegistered } from './registerPdfFonts';

let rendererModulePromise = null;

/**
 * Lazily loads @react-pdf/renderer so initial app startup bundle stays untouched.
 */
export const loadReactPdf = async () => {
  if (!rendererModulePromise) {
    rendererModulePromise = import('@react-pdf/renderer').then((mod) => {
      ensurePdfFontsRegistered(mod.Font);
      return mod;
    });
  }
  return rendererModulePromise;
};

/**
 * Synchronously opens a new blank browser tab with a clean loading card.
 * Must be called directly inside a user click handler before any `await` to avoid popup blockers.
 */
export const openPdfLoadingTab = (
  title = 'Generating PDF...',
  subtitle = 'Preparing high-resolution vector PDF. Please wait...'
) => {
  const viewerTab = window.open('about:blank', '_blank');
  if (viewerTab) {
    try {
      viewerTab.document.title = title;
      viewerTab.document.body.style.margin = '0';
      viewerTab.document.body.innerHTML = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; background: #f8fafc; margin: 0;">
          <div style="text-align: center; padding: 28px 36px; border-radius: 10px; background: #ffffff; box-shadow: 0 6px 24px rgba(15,23,42,0.08); max-width: 420px;">
            <div style="border: 3.5px solid #e2e8f0; border-top: 3.5px solid #24516b; border-radius: 50%; width: 38px; height: 38px; animation: spin 0.9s linear infinite; margin: 0 auto 14px;"></div>
            <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 6px;">${title}</div>
            <div style="font-size: 13px; color: #64748b;">${subtitle}</div>
          </div>
          <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
        </div>
      `;
    } catch {
      // Ignore cross-origin/document write restrictions if any
    }
  }
  return viewerTab;
};

/**
 * Generates a pure-vector PDF Blob imperatively on demand.
 * @param {Function|React.ReactElement} documentOrBuilder - React-PDF <Document /> element or async builder function
 * @returns {Promise<Blob>}
 */
export const generatePdfBlob = async (documentOrBuilder) => {
  const { pdf } = await loadReactPdf();
  const docElement =
    typeof documentOrBuilder === 'function'
      ? await documentOrBuilder()
      : documentOrBuilder;
  return await pdf(docElement).toBlob();
};

/**
 * Triggers a browser file download for an existing PDF Blob.
 */
export const triggerPdfBlobDownload = (blob, fileName = 'document.pdf') => {
  if (!blob) {
    throw new Error('No PDF blob available to download.');
  }
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => window.URL.revokeObjectURL(url), 10000);
};

/**
 * Generates a PDF Blob on demand and downloads it as a .pdf file.
 */
export const downloadPdfDocument = async (documentOrBuilder, fileName = 'document.pdf') => {
  const blob = await generatePdfBlob(documentOrBuilder);
  triggerPdfBlobDownload(blob, fileName);
  return blob;
};

/**
 * Opens an already-generated PDF Blob in a browser PDF viewer tab (Chrome/Edge native PDF viewer).
 */
export const openPdfBlobInTab = (
  blob,
  { viewerTab = null, fallbackFileName = 'document.pdf' } = {}
) => {
  const pdfBlob =
    blob?.type === 'application/pdf'
      ? blob
      : new Blob([blob], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(pdfBlob);

  if (viewerTab && !viewerTab.closed) {
    viewerTab.location.href = url;
  } else {
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (!opened) {
      triggerPdfBlobDownload(pdfBlob, fallbackFileName);
    }
  }

  // Keep Blob URL alive long enough for native browser Save/Print actions
  setTimeout(() => window.URL.revokeObjectURL(url), 10 * 60 * 1000);
  return url;
};

/**
 * Generates a PDF Blob and opens it directly in a new browser PDF viewer tab.
 * Closes the pre-opened loading tab cleanly if generation fails.
 */
export const openPdfDocumentInTab = async (
  documentOrBuilder,
  {
    viewerTab = null,
    title = 'Opening PDF...',
    subtitle = 'Preparing high-resolution vector PDF. Please wait...',
    fallbackFileName = 'document.pdf',
  } = {}
) => {
  const targetTab = viewerTab || openPdfLoadingTab(title, subtitle);
  try {
    const blob = await generatePdfBlob(documentOrBuilder);
    openPdfBlobInTab(blob, { viewerTab: targetTab, fallbackFileName });
    return blob;
  } catch (err) {
    if (targetTab && !targetTab.closed) {
      targetTab.close();
    }
    throw err;
  }
};

/**
 * Prints an existing PDF Blob cleanly using an invisible iframe.
 */
export const printPdfBlob = (blob) => {
  if (!blob) return;
  const url = window.URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  iframe.style.zIndex = '-9999';
  iframe.src = url;

  const cleanup = () => {
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
      window.URL.revokeObjectURL(url);
    }, 60000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    cleanup();
  };

  document.body.appendChild(iframe);
};

/**
 * Generates a PDF Blob on demand and triggers the browser print dialog.
 */
export const printPdfDocument = async (documentOrBuilder) => {
  const blob = await generatePdfBlob(documentOrBuilder);
  printPdfBlob(blob);
  return blob;
};
