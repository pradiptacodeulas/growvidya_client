import { useMemo } from 'react';
import { Typeahead } from 'react-bootstrap-typeahead';

const getOptionLabelText = (option, labelKey) => {
  if (option === null || option === undefined) return '';
  if (typeof option === 'string') return option;
  if (typeof labelKey === 'function') return String(labelKey(option) || '');
  return String(option[labelKey || 'label'] || '');
};

const getOptionIdentity = (option, labelKey) => {
  if (option === null || option === undefined) return '';
  if (typeof option === 'string') return option;
  if (option.id !== undefined && option.id !== null) return String(option.id);
  return getOptionLabelText(option, labelKey);
};

/**
 * Unified synchronous dropdown component for the entire Library module.
 * Built strictly on synchronous <Typeahead> (never AsyncTypeahead):
 * - Zero debounce cancellation bugs
 * - Clicking an already-selected dropdown always shows all options
 * - Caps visible DOM nodes to 50 (with pagination) for instant rendering on large lists
 * - Preserves historical/inactive selected items cleanly in Edit modals
 */
const LibrarySelect = ({
  id,
  options = [],
  selected = [],
  onChange,
  labelKey = 'label',
  placeholder = 'Select...',
  emptyLabel = 'No matches found.',
  isLoading = false,
  disabled = false,
  multiple = false,
  clearButton = true,
  allowNew = false,
  newSelectionPrefix = 'Use: ',
  maxResults = 50,
  paginate = true,
  positionFixed = true,
  flip = true,
  size,
  className = '',
  filterBy,
  renderMenuItemChildren,
  inputProps,
  ...rest
}) => {
  const normalizedSelected = useMemo(
    () => (Array.isArray(selected) ? selected.filter(Boolean) : selected ? [selected] : []),
    [selected]
  );

  // Merge any selected items missing from `options` (e.g. an inactive item in an Edit modal)
  const mergedOptions = useMemo(() => {
    const base = Array.isArray(options) ? options : [];
    if (normalizedSelected.length === 0) return base;
    const seen = new Set(base.map((opt) => getOptionIdentity(opt, labelKey)));
    const extras = normalizedSelected.filter(
      (sel) => !seen.has(getOptionIdentity(sel, labelKey))
    );
    return extras.length > 0 ? [...extras, ...base] : base;
  }, [options, normalizedSelected, labelKey]);

  const effectiveFilterBy = useMemo(() => {
    if (typeof filterBy === 'function' || Array.isArray(filterBy)) {
      return filterBy;
    }
    return (option, props) => {
      const text = String(props.text || '').trim().toLowerCase();
      const optLabel = getOptionLabelText(option, labelKey).toLowerCase();

      if (multiple) {
        const optId = getOptionIdentity(option, labelKey);
        const alreadySelected = (props.selected || []).some(
          (sel) => getOptionIdentity(sel, labelKey) === optId
        );
        if (alreadySelected) return false;
        if (!text) return true;
        return optLabel.includes(text);
      }

      const selectedLabel = getOptionLabelText(props.selected?.[0], labelKey)
        .trim()
        .toLowerCase();
      if (!text || text === selectedLabel) return true;
      return optLabel.includes(text);
    };
  }, [filterBy, labelKey, multiple]);

  return (
    <Typeahead
      id={id}
      labelKey={labelKey}
      options={mergedOptions}
      selected={normalizedSelected}
      onChange={onChange}
      filterBy={effectiveFilterBy}
      placeholder={isLoading ? 'Loading...' : placeholder}
      emptyLabel={isLoading ? 'Loading options...' : emptyLabel}
      disabled={disabled}
      multiple={multiple}
      clearButton={clearButton && !disabled}
      allowNew={allowNew}
      newSelectionPrefix={newSelectionPrefix}
      minLength={0}
      maxResults={maxResults}
      paginate={paginate}
      positionFixed={positionFixed}
      flip={flip}
      size={size}
      className={className}
      isLoading={isLoading}
      renderMenuItemChildren={renderMenuItemChildren}
      inputProps={inputProps}
      {...rest}
    />
  );
};

export default LibrarySelect;
