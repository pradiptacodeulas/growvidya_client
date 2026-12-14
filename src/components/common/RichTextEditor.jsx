import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Form } from 'react-bootstrap';
import {
  EditorContent,
  EditorContext,
  useCurrentEditor,
  useEditor,
  useEditorState,
} from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import { TableKit } from '@tiptap/extension-table/kit';
import TextAlign from '@tiptap/extension-text-align';
import { FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import { promptInput } from '../../utils/confirmModal';
import {
  clearRichTextDraft,
  getNormalizedEditorHtml,
  loadRichTextDraft,
  saveRichTextDraft,
} from '../../utils/richText.util';

const FONT_FAMILY_OPTIONS = [
  { label: 'Default Font', value: '' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Segoe UI', value: 'Segoe UI, system-ui, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: 'Times New Roman, Times, serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Trebuchet MS', value: 'Trebuchet MS, sans-serif' },
  { label: 'Courier New', value: 'Courier New, Courier, monospace' },
];

const FONT_SIZE_OPTIONS = [
  { label: 'Size', value: '' },
  { label: '10px', value: '10px' },
  { label: '12px', value: '12px' },
  { label: '14px', value: '14px' },
  { label: '16px', value: '16px' },
  { label: '18px', value: '18px' },
  { label: '20px', value: '20px' },
  { label: '24px', value: '24px' },
  { label: '28px', value: '28px' },
  { label: '32px', value: '32px' },
  { label: '36px', value: '36px' },
];

function normalizeFontFamilyKey(raw) {
  return String(raw || '')
    .replace(/['"]+/g, '')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function resolveActiveFontFamily(raw) {
  const normalized = normalizeFontFamilyKey(raw);
  if (!normalized) return '';
  const exact = FONT_FAMILY_OPTIONS.find(
    (opt) => opt.value && normalizeFontFamilyKey(opt.value) === normalized
  );
  if (exact) return exact.value;
  const primaryName = normalized.split(',')[0]?.trim();
  const byPrimary = FONT_FAMILY_OPTIONS.find(
    (opt) => opt.value && normalizeFontFamilyKey(opt.value).split(',')[0]?.trim() === primaryName
  );
  return byPrimary ? byPrimary.value : String(raw || '').trim();
}

/**
 * Normalize a user-entered link URL and block unsafe schemes (e.g. javascript:).
 */
function normalizeLinkUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) {
    return null;
  }
  if (/^(https?:|mailto:|tel:|\/|#)/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

/**
 * Shared link prompt flow used by both the main toolbar and the selection BubbleMenu.
 * Saves and restores the ProseMirror selection so opening the modal never loses focus.
 */
async function openLinkPrompt(editor) {
  if (!editor) return;

  const { from, to } = editor.state.selection;
  const previousUrl = editor.getAttributes('link').href || '';

  const rawUrl = await promptInput({
    title: previousUrl ? 'Edit Link' : 'Insert Link',
    message: 'Enter the destination URL (leave blank to remove the link):',
    placeholder: 'https://example.com',
    defaultValue: previousUrl,
    confirmText: previousUrl ? 'Update Link' : 'Insert Link',
  });

  // User clicked Cancel
  if (rawUrl === null) {
    editor.chain().focus().setTextSelection({ from, to }).run();
    return;
  }

  const normalized = normalizeLinkUrl(rawUrl);
  if (normalized === null) {
    editor.chain().focus().setTextSelection({ from, to }).run();
    return;
  }

  // Empty input removes the link
  if (!normalized) {
    editor.chain().focus().setTextSelection({ from, to }).extendMarkRange('link').unsetLink().run();
    return;
  }

  // If the cursor is collapsed and not inside an existing link, insert clickable link text
  if (from === to && !previousUrl) {
    editor
      .chain()
      .focus()
      .setTextSelection({ from, to })
      .insertContent({
        type: 'text',
        text: normalized,
        marks: [{ type: 'link', attrs: { href: normalized } }],
      })
      .run();
    return;
  }

  editor
    .chain()
    .focus()
    .setTextSelection({ from, to })
    .extendMarkRange('link')
    .setLink({ href: normalized })
    .run();
}

/**
 * Prevents toolbar buttons from stealing focus from ProseMirror before running commands.
 */
const preventFocusLoss = (event) => {
  event.preventDefault();
};

const ToolbarButton = ({
  onClick,
  isActive = false,
  disabled = false,
  title,
  ariaLabel,
  children,
}) => (
  <button
    type="button"
    className={`tiptap-toolbar-btn ${isActive ? 'is-active' : ''}`}
    onMouseDown={preventFocusLoss}
    onClick={onClick}
    disabled={disabled}
    title={title}
    aria-label={ariaLabel || title}
    aria-pressed={isActive}
  >
    {children}
  </button>
);

/**
 * Primary Formatting Toolbar
 * Reads the editor from EditorContext and subscribes only to toolbar-relevant state
 * via useEditorState so typing does not trigger unnecessary toolbar re-renders.
 */
const EditorToolbar = ({ disabled }) => {
  const { editor } = useCurrentEditor();

  const state = useEditorState({
    editor,
    selector: ({ editor: instance }) => {
      if (!instance) return null;
      const headingLevel = instance.isActive('heading', { level: 2 })
        ? 'h2'
        : instance.isActive('heading', { level: 3 })
          ? 'h3'
          : instance.isActive('heading', { level: 4 })
            ? 'h4'
            : 'p';

      const textStyleAttrs = instance.getAttributes('textStyle') || {};
      const fontFamily = resolveActiveFontFamily(textStyleAttrs.fontFamily);
      const fontSize = String(textStyleAttrs.fontSize || '').trim();

      return {
        canUndo: instance.can().chain().focus().undo().run(),
        canRedo: instance.can().chain().focus().redo().run(),
        headingLevel,
        fontFamily,
        fontSize,
        isBold: instance.isActive('bold'),
        isItalic: instance.isActive('italic'),
        isUnderline: instance.isActive('underline'),
        isStrike: instance.isActive('strike'),
        alignLeft: instance.isActive({ textAlign: 'left' }),
        alignCenter: instance.isActive({ textAlign: 'center' }),
        alignRight: instance.isActive({ textAlign: 'right' }),
        alignJustify: instance.isActive({ textAlign: 'justify' }),
        isBulletList: instance.isActive('bulletList'),
        isOrderedList: instance.isActive('orderedList'),
        canSinkList: instance.can().sinkListItem('listItem'),
        canLiftList: instance.can().liftListItem('listItem'),
        isBlockquote: instance.isActive('blockquote'),
        isLink: instance.isActive('link'),
        isTable: instance.isActive('table'),
      };
    },
  });

  if (!editor || !state) return null;

  const handleHeadingChange = (e) => {
    const val = e.target.value;
    if (val === 'p') {
      editor.chain().focus().setParagraph().run();
    } else {
      const level = Number(val.replace('h', ''));
      editor.chain().focus().toggleHeading({ level }).run();
    }
  };

  const handleFontFamilyChange = (e) => {
    const val = e.target.value;
    if (!val) {
      editor.chain().focus().unsetFontFamily().run();
    } else {
      editor.chain().focus().setFontFamily(val).run();
    }
  };

  const handleFontSizeChange = (e) => {
    const val = e.target.value;
    if (!val) {
      editor.chain().focus().unsetFontSize().run();
    } else {
      editor.chain().focus().setFontSize(val).run();
    }
  };

  const hasCustomFontFamily =
    Boolean(state.fontFamily) &&
    !FONT_FAMILY_OPTIONS.some((opt) => opt.value === state.fontFamily);
  const hasCustomFontSize =
    Boolean(state.fontSize) && !FONT_SIZE_OPTIONS.some((opt) => opt.value === state.fontSize);

  return (
    <div className="tiptap-toolbar" role="toolbar" aria-label="Rich text formatting">
      {/* History */}
      <ToolbarButton
        onClick={() => editor.chain().focus().undo().run()}
        disabled={disabled || !state.canUndo}
        title="Undo (Ctrl+Z)"
      >
        <i className="ti ti-arrow-back-up" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().redo().run()}
        disabled={disabled || !state.canRedo}
        title="Redo (Ctrl+Y)"
      >
        <i className="ti ti-arrow-forward-up" />
      </ToolbarButton>

      <div className="tiptap-toolbar-divider" />

      {/* Block Format, Font Family & Font Size */}
      <Form.Select
        size="sm"
        className="tiptap-toolbar-select"
        style={{ width: '122px' }}
        value={state.headingLevel}
        onChange={handleHeadingChange}
        disabled={disabled}
        aria-label="Text style"
        title="Text style"
      >
        <option value="p">Paragraph</option>
        <option value="h2">Heading 1</option>
        <option value="h3">Heading 2</option>
        <option value="h4">Heading 3</option>
      </Form.Select>

      <Form.Select
        size="sm"
        className="tiptap-toolbar-select"
        style={{ width: '138px' }}
        value={state.fontFamily}
        onChange={handleFontFamilyChange}
        disabled={disabled}
        aria-label="Font family"
        title="Font family"
      >
        {FONT_FAMILY_OPTIONS.map((opt) => (
          <option
            key={opt.label}
            value={opt.value}
            style={opt.value ? { fontFamily: opt.value } : undefined}
          >
            {opt.label}
          </option>
        ))}
        {hasCustomFontFamily && (
          <option value={state.fontFamily}>{state.fontFamily.split(',')[0]}</option>
        )}
      </Form.Select>

      <Form.Select
        size="sm"
        className="tiptap-toolbar-select"
        style={{ width: '82px' }}
        value={state.fontSize}
        onChange={handleFontSizeChange}
        disabled={disabled}
        aria-label="Font size"
        title="Font size"
      >
        {FONT_SIZE_OPTIONS.map((opt) => (
          <option key={opt.label} value={opt.value}>
            {opt.label}
          </option>
        ))}
        {hasCustomFontSize && <option value={state.fontSize}>{state.fontSize}</option>}
      </Form.Select>

      <div className="tiptap-toolbar-divider" />

      {/* Inline Formatting */}
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleBold().run()}
        isActive={state.isBold}
        disabled={disabled}
        title="Bold (Ctrl+B)"
      >
        <i className="ti ti-bold" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleItalic().run()}
        isActive={state.isItalic}
        disabled={disabled}
        title="Italic (Ctrl+I)"
      >
        <i className="ti ti-italic" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        isActive={state.isUnderline}
        disabled={disabled}
        title="Underline (Ctrl+U)"
      >
        <i className="ti ti-underline" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleStrike().run()}
        isActive={state.isStrike}
        disabled={disabled}
        title="Strikethrough"
      >
        <i className="ti ti-strikethrough" />
      </ToolbarButton>

      <div className="tiptap-toolbar-divider" />

      {/* Alignment */}
      <ToolbarButton
        onClick={() => editor.chain().focus().setTextAlign('left').run()}
        isActive={state.alignLeft}
        disabled={disabled}
        title="Align Left"
      >
        <i className="ti ti-align-left" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().setTextAlign('center').run()}
        isActive={state.alignCenter}
        disabled={disabled}
        title="Align Center"
      >
        <i className="ti ti-align-center" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().setTextAlign('right').run()}
        isActive={state.alignRight}
        disabled={disabled}
        title="Align Right"
      >
        <i className="ti ti-align-right" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().setTextAlign('justify').run()}
        isActive={state.alignJustify}
        disabled={disabled}
        title="Justify"
      >
        <i className="ti ti-align-justified" />
      </ToolbarButton>

      <div className="tiptap-toolbar-divider" />

      {/* Lists & Indentation */}
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        isActive={state.isBulletList}
        disabled={disabled}
        title="Bulleted List"
      >
        <i className="ti ti-list" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        isActive={state.isOrderedList}
        disabled={disabled}
        title="Numbered List"
      >
        <i className="ti ti-list-numbers" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().liftListItem('listItem').run()}
        disabled={disabled || !state.canLiftList}
        title="Outdent List Item"
      >
        <i className="ti ti-indent-decrease" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().sinkListItem('listItem').run()}
        disabled={disabled || !state.canSinkList}
        title="Indent List Item"
      >
        <i className="ti ti-indent-increase" />
      </ToolbarButton>

      <div className="tiptap-toolbar-divider" />

      {/* Links, Blocks & Tables */}
      <ToolbarButton
        onClick={() => openLinkPrompt(editor)}
        isActive={state.isLink}
        disabled={disabled}
        title={state.isLink ? 'Edit Link' : 'Insert Link'}
      >
        <i className="ti ti-link" />
      </ToolbarButton>
      {state.isLink && (
        <ToolbarButton
          onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
          disabled={disabled}
          title="Remove Link"
        >
          <i className="ti ti-unlink" />
        </ToolbarButton>
      )}
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        isActive={state.isBlockquote}
        disabled={disabled}
        title="Blockquote"
      >
        <i className="ti ti-quote" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        disabled={disabled}
        title="Insert Divider Line"
      >
        <i className="ti ti-separator" />
      </ToolbarButton>
      <ToolbarButton
        onClick={() =>
          editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
        }
        isActive={state.isTable}
        disabled={disabled}
        title="Insert 3×3 Table"
      >
        <i className="ti ti-table" />
      </ToolbarButton>

      <div className="tiptap-toolbar-divider" />

      {/* Clear Formatting */}
      <ToolbarButton
        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        disabled={disabled}
        title="Clear Formatting"
      >
        <i className="ti ti-clear-formatting" />
      </ToolbarButton>
    </div>
  );
};

/**
 * Contextual Table Toolbar
 * Renders cleanly underneath the primary toolbar only when the cursor is inside a table.
 */
const TableToolbar = ({ disabled }) => {
  const { editor } = useCurrentEditor();

  const isInTable = useEditorState({
    editor,
    selector: ({ editor: instance }) => Boolean(instance?.isActive('table')),
  });

  if (!editor || !isInTable || disabled) return null;

  return (
    <div className="tiptap-table-toolbar" role="toolbar" aria-label="Table controls">
      <span className="fw-semibold text-secondary me-1">
        <i className="ti ti-table me-1" />
        Table:
      </span>
      <ToolbarButton
        onClick={() => editor.chain().focus().addRowBefore().run()}
        title="Add Row Above"
      >
        + Row Above
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().addRowAfter().run()}
        title="Add Row Below"
      >
        + Row Below
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().deleteRow().run()} title="Delete Row">
        Del Row
      </ToolbarButton>
      <div className="tiptap-toolbar-divider" />
      <ToolbarButton
        onClick={() => editor.chain().focus().addColumnBefore().run()}
        title="Add Column Left"
      >
        + Col Left
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().addColumnAfter().run()}
        title="Add Column Right"
      >
        + Col Right
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().deleteColumn().run()}
        title="Delete Column"
      >
        Del Col
      </ToolbarButton>
      <div className="tiptap-toolbar-divider" />
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleHeaderRow().run()}
        title="Toggle Header Row"
      >
        Header Row
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().deleteTable().run()}
        title="Delete Entire Table"
      >
        <span className="text-danger">Delete Table</span>
      </ToolbarButton>
    </div>
  );
};

/**
 * Floating BubbleMenu for quick inline formatting when highlighting text.
 */
const SelectionBubbleMenu = ({ disabled }) => {
  const { editor } = useCurrentEditor();

  const state = useEditorState({
    editor,
    selector: ({ editor: instance }) => {
      if (!instance) return null;
      return {
        isBold: instance.isActive('bold'),
        isItalic: instance.isActive('italic'),
        isUnderline: instance.isActive('underline'),
        isStrike: instance.isActive('strike'),
        isLink: instance.isActive('link'),
      };
    },
  });

  if (!editor || !state || disabled) return null;

  return (
    <BubbleMenu editor={editor} className="tiptap-bubble-menu">
      <button
        type="button"
        className={`tiptap-bubble-btn ${state.isBold ? 'is-active' : ''}`}
        onMouseDown={preventFocusLoss}
        onClick={() => editor.chain().focus().toggleBold().run()}
        title="Bold"
      >
        <i className="ti ti-bold" />
      </button>
      <button
        type="button"
        className={`tiptap-bubble-btn ${state.isItalic ? 'is-active' : ''}`}
        onMouseDown={preventFocusLoss}
        onClick={() => editor.chain().focus().toggleItalic().run()}
        title="Italic"
      >
        <i className="ti ti-italic" />
      </button>
      <button
        type="button"
        className={`tiptap-bubble-btn ${state.isUnderline ? 'is-active' : ''}`}
        onMouseDown={preventFocusLoss}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        title="Underline"
      >
        <i className="ti ti-underline" />
      </button>
      <button
        type="button"
        className={`tiptap-bubble-btn ${state.isStrike ? 'is-active' : ''}`}
        onMouseDown={preventFocusLoss}
        onClick={() => editor.chain().focus().toggleStrike().run()}
        title="Strikethrough"
      >
        <i className="ti ti-strikethrough" />
      </button>
      <button
        type="button"
        className={`tiptap-bubble-btn ${state.isLink ? 'is-active' : ''}`}
        onMouseDown={preventFocusLoss}
        onClick={() => openLinkPrompt(editor)}
        title={state.isLink ? 'Edit Link' : 'Insert Link'}
      >
        <i className="ti ti-link" />
      </button>
    </BubbleMenu>
  );
};

/**
 * Footer Status Bar showing live word and character counts.
 */
const EditorStatusBar = () => {
  const { editor } = useCurrentEditor();

  const counts = useEditorState({
    editor,
    selector: ({ editor: instance }) => {
      if (!instance) return { words: 0, chars: 0 };
      const text = instance.getText().trim();
      if (!text) return { words: 0, chars: 0 };
      const words = text.split(/\s+/).filter(Boolean).length;
      return { words, chars: text.length };
    },
  });

  if (!counts) return null;

  return (
    <div className="tiptap-statusbar">
      <span>
        {counts.words} {counts.words === 1 ? 'word' : 'words'} · {counts.chars}{' '}
        {counts.chars === 1 ? 'character' : 'characters'}
      </span>
      <span className="d-none d-sm-inline">Select text for quick formatting · Ctrl+Z to undo</span>
    </div>
  );
};

/**
 * RichTextEditor (Tiptap v3)
 *
 * Props:
 * - value: HTML string from parent form state (persisted to MySQL)
 * - onChange: (html: string) => void
 * - placeholder: Placeholder shown when editor is empty
 * - disabled: Disables editing and toolbar controls (e.g. while submitting)
 * - minHeight: Minimum editor height in pixels (default: 220)
 * - draftKey: Optional localStorage key for Create forms to auto-save & restore ProseMirror JSON drafts
 */
const RichTextEditor = forwardRef(({
  value = '',
  onChange,
  placeholder = 'Write details here...',
  disabled = false,
  minHeight = 220,
  draftKey = null,
}, ref) => {
  // Tracks the last HTML string emitted by this editor so our own onUpdate cycle
  // never triggers a redundant setContent() that would reset cursor position.
  const lastEmittedHtmlRef = useRef(value || '');
  const onChangeRef = useRef(onChange);
  const draftTimerRef = useRef(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Restore any saved ProseMirror JSON draft on mount when creating a brand-new record
  const initialDraft = useMemo(() => {
    if (draftKey && !value) {
      return loadRichTextDraft(draftKey);
    }
    return null;
    // Intentionally evaluated once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  const [draftRestored, setDraftRestored] = useState(Boolean(initialDraft));

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          HTMLAttributes: {
            target: '_blank',
            rel: 'noopener noreferrer',
          },
        },
      }),
      Placeholder.configure({
        placeholder,
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      TextStyle,
      FontFamily,
      FontSize,
      TableKit.configure({
        table: {
          resizable: false,
          HTMLAttributes: {
            class: 'table table-bordered align-middle',
          },
        },
      }),
    ],
    [placeholder]
  );

  // Vite SPA (client-only), so default immediate rendering works cleanly without SSR hydration issues
  const editor = useEditor({
    extensions,
    content: initialDraft || value || '',
    editable: !disabled,
    onUpdate: ({ editor: instance }) => {
      const html = getNormalizedEditorHtml(instance);
      lastEmittedHtmlRef.current = html;
      onChangeRef.current?.(html);

      // Debounced localStorage JSON draft persistence for Create forms
      if (draftKey) {
        if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
        draftTimerRef.current = setTimeout(() => {
          if (instance.isEmpty) {
            clearRichTextDraft(draftKey);
          } else {
            saveRichTextDraft(draftKey, instance.getJSON());
          }
        }, 400);
      }
    },
  });

  // Sync restored draft HTML into parent form state once editor mounts
  useEffect(() => {
    if (!editor || !initialDraft) return;
    const restoredHtml = getNormalizedEditorHtml(editor);
    if (restoredHtml) {
      lastEmittedHtmlRef.current = restoredHtml;
      onChangeRef.current?.(restoredHtml);
    }
  }, [editor, initialDraft]);

  // Sync external `value` updates (e.g. when EditNotice/EditEvent/EditHoliday loads from API)
  useEffect(() => {
    if (!editor) return;
    const incoming = value || '';
    if (incoming === lastEmittedHtmlRef.current) return;

    const currentHtml = getNormalizedEditorHtml(editor);
    if (incoming === currentHtml) {
      lastEmittedHtmlRef.current = incoming;
      return;
    }

    lastEmittedHtmlRef.current = incoming;
    editor.commands.setContent(incoming, { emitUpdate: false });
  }, [editor, value]);

  // Keep editable state synced with `disabled` prop
  useEffect(() => {
    if (editor && editor.isEditable === disabled) {
      editor.setEditable(!disabled);
    }
  }, [editor, disabled]);

  // Expose imperative helpers (e.g. insertText at cursor for template entity buttons)
  useImperativeHandle(
    ref,
    () => ({
      insertText: (text) => {
        if (!editor || disabled || !text) return false;
        editor.chain().focus().insertContent(String(text)).run();
        return true;
      },
      focus: () => {
        editor?.commands.focus();
      },
    }),
    [editor, disabled]
  );

  // Clean up any pending draft debounce timer on unmount
  useEffect(() => {
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, []);

  const handleDiscardDraft = () => {
    if (draftKey) clearRichTextDraft(draftKey);
    setDraftRestored(false);
    if (editor) {
      lastEmittedHtmlRef.current = '';
      editor.commands.clearContent(false);
      onChangeRef.current?.('');
      editor.commands.focus();
    }
  };

  // Memoize EditorContext value to avoid unnecessary child re-renders (per official Tiptap React docs)
  const providerValue = useMemo(() => ({ editor }), [editor]);

  return (
    <EditorContext.Provider value={providerValue}>
      <div className={`tiptap-wrapper ${disabled ? 'tiptap-disabled' : ''}`}>
        <EditorToolbar disabled={disabled} />
        <TableToolbar disabled={disabled} />

        {draftRestored && !disabled && (
          <div className="tiptap-draft-banner">
            <span>
              <i className="ti ti-history me-1" />
              Restored unsaved draft from this browser.
            </span>
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
              onClick={handleDiscardDraft}
            >
              Discard draft
            </button>
          </div>
        )}

        <SelectionBubbleMenu disabled={disabled} />

        <EditorContent
          editor={editor}
          className="tiptap-editor-content"
          style={{ minHeight: `${minHeight}px` }}
        />

        <EditorStatusBar />
      </div>
    </EditorContext.Provider>
  );
});

RichTextEditor.displayName = 'RichTextEditor';

export default RichTextEditor;
