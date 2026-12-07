import { useMemo } from 'react';
import AppSelect from '../common/AppSelect';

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
  if (option.value !== undefined && option.value !== null) return String(option.value);
  return getOptionLabelText(option, labelKey);
};

/**
 * Backward-compatible adapter over `AppSelect` (`react-select`) for the Library module.
 * Preserves the exact `selected` (array) and `onChange(selectedArray)` contract across
 * all 17 Library pages while upgrading the underlying UI to Bootstrap-styled `react-select`.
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
  size,
  className = '',
  isInvalid = false,
  renderMenuItemChildren,
  inputProps,
  ...rawRest
}) => {
  const {
    maxResults,
    paginate,
    positionFixed,
    flip,
    filterBy,
    minLength,
    ...rest
  } = rawRest;
  void (maxResults, paginate, positionFixed, flip, filterBy, minLength);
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

  // Match selected items to references in mergedOptions so react-select highlights them cleanly
  const selectValue = useMemo(() => {
    if (normalizedSelected.length === 0) return multiple ? [] : null;
    const byId = new Map(mergedOptions.map((opt) => [getOptionIdentity(opt, labelKey), opt]));
    const resolved = normalizedSelected.map(
      (sel) => byId.get(getOptionIdentity(sel, labelKey)) || sel
    );
    return multiple ? resolved : resolved[0] || null;
  }, [normalizedSelected, mergedOptions, labelKey, multiple]);

  const handleChange = (nextVal) => {
    if (!onChange) return;
    if (multiple) {
      const arr = Array.isArray(nextVal) ? nextVal : [];
      onChange(
        arr.map((item) =>
          item?.__isNew__
            ? { id: item.value, label: item.label, customOption: true }
            : item
        )
      );
      return;
    }
    if (!nextVal) {
      onChange([]);
      return;
    }
    if (nextVal.__isNew__) {
      onChange([{ id: nextVal.value, label: nextVal.label, customOption: true }]);
      return;
    }
    onChange([nextVal]);
  };

  return (
    <AppSelect
      id={id}
      options={mergedOptions}
      value={selectValue}
      onChange={handleChange}
      getOptionLabel={(opt) => getOptionLabelText(opt, labelKey)}
      getOptionValue={(opt) => getOptionIdentity(opt, labelKey)}
      placeholder={placeholder}
      noOptionsMessage={emptyLabel}
      isLoading={isLoading}
      isDisabled={disabled}
      isMulti={multiple}
      isClearable={clearButton}
      isCreatable={allowNew}
      isInvalid={isInvalid}
      size={size}
      className={className}
      formatCreateLabel={(inputVal) => `${newSelectionPrefix}${inputVal}`}
      getNewOptionData={(inputVal, optionLabel) => ({
        id: inputVal,
        value: inputVal,
        label: inputVal,
        __isNew__: true,
        customOption: true,
        _displayLabel: optionLabel,
      })}
      formatOptionLabel={
        renderMenuItemChildren
          ? (opt, meta) =>
              meta.context === 'menu' && !opt?.__isNew__
                ? renderMenuItemChildren(opt)
                : opt?.__isNew__
                ? opt._displayLabel || `${newSelectionPrefix}${opt.label}`
                : getOptionLabelText(opt, labelKey)
          : undefined
      }
      required={inputProps?.required}
      {...rest}
    />
  );
};

export default LibrarySelect;
