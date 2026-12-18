import DOMPurify from 'dompurify';

/**
 * Shared rich-text utilities for Tiptap editor output and read-only announcement views.
 *
 * Persistence architecture:
 * - Database stores clean semantic HTML (`editor.getHTML()`) so web portals, mobile apps,
 *   push notification previews, CSV exports, and PDF circulars all stay 100% compatible.
 * - Unsaved browser drafts (Create forms) are stored as ProseMirror JSON (`editor.getJSON()`)
 *   in localStorage so formatting round-trips losslessly across accidental page refreshes.
 */

const ALLOWED_TAGS = [
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'mark',
  'span',
  'a',
  'ul',
  'ol',
  'li',
  'blockquote',
  'hr',
  'code',
  'pre',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'colgroup',
  'col',
  'div',
];

const ALLOWED_ATTR = [
  'href',
  'target',
  'rel',
  'style',
  'class',
  'colspan',
  'rowspan',
];

const SAFE_STYLE_VALIDATORS = {
  'text-align': (val) => /^(left|right|center|justify)$/i.test(val),
  'font-family': (val) =>
    Boolean(val) &&
    !/[;{}()\\]|url\s*:|expression\s*\(/i.test(val) &&
    /^[a-zA-Z0-9\s,'"-]+$/.test(val),
  'font-size': (val) => /^\d+(\.\d+)?(px|pt|em|rem|%)$/i.test(val),
  'font-weight': (val) => /^(normal|bold|bolder|lighter|[1-9]00)$/i.test(val),
  'font-style': (val) => /^(normal|italic|oblique)$/i.test(val),
  'text-decoration': (val) =>
    /^(none|underline|line-through|underline line-through|line-through underline)$/i.test(val),
};

function sanitizeInlineStyle(rawStyle) {
  if (!rawStyle || typeof rawStyle !== 'string') return '';
  const safeDeclarations = [];
  rawStyle.split(';').forEach((decl) => {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) return;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    const validator = SAFE_STYLE_VALIDATORS[prop];
    if (validator && validator(val)) {
      safeDeclarations.push(`${prop}: ${val}`);
    }
  });
  return safeDeclarations.join('; ');
}

let purifyHookRegistered = false;

function ensureDomPurifyHooks() {
  if (purifyHookRegistered || typeof window === 'undefined') return;
  if (typeof DOMPurify?.addHook === 'function') {
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName === 'A') {
        const href = node.getAttribute('href') || '';
        // Only allow http(s), mailto, tel, or relative links
        if (href && !/^(https?:|mailto:|tel:|\/|#)/i.test(href.trim())) {
          node.removeAttribute('href');
        }
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }

      if (node.hasAttribute && node.hasAttribute('style')) {
        const safeStyle = sanitizeInlineStyle(node.getAttribute('style') || '');
        if (safeStyle) {
          node.setAttribute('style', safeStyle);
        } else {
          node.removeAttribute('style');
        }
      }
    });
    purifyHookRegistered = true;
  }
}

/**
 * Sanitize rich HTML before rendering via dangerouslySetInnerHTML.
 * Strips scripts, inline event handlers, and unsafe URL schemes while preserving
 * all Tiptap formatting (headings, lists, links, alignment, blockquotes, and tables).
 */
export function sanitizeRichTextHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  ensureDomPurifyHooks();
  const hasHtmlMarkup = /<\/?[a-z][\s\S]*>/i.test(rawHtml);
  const prepared = hasHtmlMarkup
    ? rawHtml
    : rawHtml
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\r?\n/g, '<br />');
  return DOMPurify.sanitize(prepared, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
  });
}

/**
 * Extract clean single-line plain text from rich HTML (for table cells, cards,
 * tooltips, and client-side search filters).
 */
export function getRichTextPlainText(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  const withSpaces = rawHtml
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|pre)>/gi, ' ');

  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(withSpaces, 'text/html');
      return (doc.body?.textContent || '')
        .replace(/\u00A0/g, ' ')
        .replace(/\u200B/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    } catch {
      // Fall through to regex fallback
    }
  }

  return withSpaces
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\u200B/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Determine whether an HTML string has no meaningful visible content
 * (e.g. '', '<p></p>', '<p><br></p>', or whitespace-only paragraphs).
 */
export function isRichTextEmpty(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return true;
  const textOnly = rawHtml
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u200B/g, '')
    .trim();
  return textOnly.length === 0;
}

/**
 * Read clean HTML from a Tiptap editor instance.
 * Uses Tiptap's native `editor.isEmpty` so blank editors emit '' instead of '<p></p>'.
 */
export function getNormalizedEditorHtml(editor) {
  if (!editor) return '';
  if (editor.isEmpty) return '';
  const html = editor.getHTML();
  return isRichTextEmpty(html) ? '' : html;
}

/**
 * Save an unsaved ProseMirror JSON draft to localStorage (used on Create forms).
 */
export function saveRichTextDraft(draftKey, jsonDoc) {
  if (!draftKey || typeof window === 'undefined') return;
  try {
    if (!jsonDoc) {
      localStorage.removeItem(draftKey);
      return;
    }
    localStorage.setItem(draftKey, JSON.stringify(jsonDoc));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Load a previously saved ProseMirror JSON draft from localStorage.
 */
export function loadRichTextDraft(draftKey) {
  if (!draftKey || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(draftKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.type === 'doc' && Array.isArray(parsed.content)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Remove a saved draft from localStorage (call on form submit or explicit discard).
 */
export function clearRichTextDraft(draftKey) {
  if (!draftKey || typeof window === 'undefined') return;
  try {
    localStorage.removeItem(draftKey);
  } catch {
    // Ignore storage errors
  }
}
