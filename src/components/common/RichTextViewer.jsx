import { useMemo } from 'react';
import { sanitizeRichTextHtml, isRichTextEmpty } from '../../utils/richText.util';

/**
 * RichTextViewer
 * Safe, unified read-only renderer for HTML authored in <RichTextEditor />.
 * Always sanitizes via DOMPurify and applies `.rich-text-content` typography/table styles.
 */
const RichTextViewer = ({
  html,
  emptyText = 'No details provided.',
  className = '',
  style = undefined,
}) => {
  const sanitizedHtml = useMemo(() => sanitizeRichTextHtml(html), [html]);

  if (isRichTextEmpty(sanitizedHtml)) {
    return (
      <div className={`rich-text-content ${className}`.trim()} style={style}>
        <p className="text-muted mb-0">{emptyText}</p>
      </div>
    );
  }

  return (
    <div
      className={`rich-text-content ${className}`.trim()}
      style={style}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
};

export default RichTextViewer;
