import { useMemo } from 'react';
import Select from 'react-select';
import CreatableSelect from 'react-select/creatable';

const buildBootstrapStyles = ({ size, isInvalid, customStyles }) => {
  const isSm = size === 'sm';
  const minHeight = isSm ? 31 : 36;
  const fontSize = isSm ? '0.8125rem' : '0.875rem';
  const borderRadius = isSm ? '0.25rem' : '0.375rem';

  const baseStyles = {
    control: (base, state) => {
      let borderColor = '#dee2e6';
      let boxShadow = 'none';

      if (isInvalid) {
        borderColor = '#dc3545';
        if (state.isFocused) {
          boxShadow = '0 0 0 0.25rem rgba(220, 53, 69, 0.25)';
        }
      } else if (state.isFocused) {
        borderColor = '#6e859c';
        boxShadow = '0 0 0 0.25rem rgba(var(--bs-primary-rgb, 10, 37, 64), 0.25)';
      }

      return {
        ...base,
        minHeight,
        fontSize,
        borderRadius,
        borderColor,
        boxShadow,
        backgroundColor: state.isDisabled ? '#e9ecef' : '#ffffff',
        cursor: state.isDisabled ? 'not-allowed' : 'default',
        transition: 'border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out',
        '&:hover': {
          borderColor: isInvalid ? '#dc3545' : state.isFocused ? '#6e859c' : '#ced4da',
        },
      };
    },
    valueContainer: (base) => ({
      ...base,
      padding: isSm ? '0 0.5rem' : '0.125rem 0.75rem',
      gap: '2px',
    }),
    input: (base) => ({
      ...base,
      margin: 0,
      paddingTop: 0,
      paddingBottom: 0,
      color: '#212529',
    }),
    placeholder: (base) => ({
      ...base,
      color: '#5c636a',
      marginLeft: 0,
      marginRight: 0,
    }),
    singleValue: (base, state) => ({
      ...base,
      color: state.isDisabled ? '#495057' : '#212529',
      marginLeft: 0,
      marginRight: 0,
    }),
    indicatorSeparator: (base) => ({
      ...base,
      backgroundColor: '#dee2e6',
    }),
    dropdownIndicator: (base) => ({
      ...base,
      padding: isSm ? '4px 6px' : '6px 8px',
      color: '#6c757d',
    }),
    clearIndicator: (base) => ({
      ...base,
      padding: isSm ? '4px 6px' : '6px 8px',
      color: '#6c757d',
      '&:hover': {
        color: '#dc3545',
      },
    }),
    multiValue: (base) => ({
      ...base,
      backgroundColor: 'var(--bs-primary-bg-subtle, #dfe5ec)',
      borderRadius: '0.25rem',
      margin: '2px 2px 2px 0',
    }),
    multiValueLabel: (base) => ({
      ...base,
      color: 'var(--bs-primary-text-emphasis, #061626)',
      fontSize: '0.85em',
      fontWeight: 500,
      padding: '2px 6px',
    }),
    multiValueRemove: (base) => ({
      ...base,
      color: 'var(--bs-primary-text-emphasis, #061626)',
      cursor: 'pointer',
      '&:hover': {
        backgroundColor: 'var(--bs-primary-border-subtle, #b6c4d4)',
        color: 'var(--bs-primary-text-emphasis, #061626)',
      },
    }),
    menuPortal: (base) => ({
      ...base,
      zIndex: 1080,
    }),
    menu: (base) => ({
      ...base,
      borderRadius: '0.375rem',
      border: '1px solid rgba(0, 0, 0, 0.15)',
      boxShadow: '0 0.5rem 1rem rgba(0, 0, 0, 0.15)',
      marginTop: '4px',
      fontSize,
      overflow: 'hidden',
    }),
    menuList: (base) => ({
      ...base,
      paddingTop: '4px',
      paddingBottom: '4px',
      maxHeight: '260px',
    }),
    option: (base, state) => ({
      ...base,
      padding: '0.45rem 0.75rem',
      cursor: state.isDisabled ? 'not-allowed' : 'pointer',
      backgroundColor: state.isSelected
        ? 'var(--bs-primary, #0a2540)'
        : state.isFocused
        ? '#e9ecef'
        : 'transparent',
      color: state.isSelected ? '#ffffff' : state.isDisabled ? '#6c757d' : '#212529',
      '&:active': {
        backgroundColor: state.isSelected ? 'var(--bs-primary, #0a2540)' : '#dee2e6',
      },
    }),
    noOptionsMessage: (base) => ({
      ...base,
      color: '#495057',
      fontSize: '0.875rem',
      fontWeight: 500,
      padding: '0.5rem 0.75rem',
    }),
    loadingMessage: (base) => ({
      ...base,
      color: '#495057',
      fontSize: '0.875rem',
      fontWeight: 500,
      padding: '0.5rem 0.75rem',
    }),
  };

  if (!customStyles) return baseStyles;

  const merged = { ...baseStyles };
  for (const key of Object.keys(customStyles)) {
    const baseFn = baseStyles[key];
    const customFn = customStyles[key];
    merged[key] = (provided, state) => {
      const styled = baseFn ? baseFn(provided, state) : provided;
      return typeof customFn === 'function' ? customFn(styled, state) : styled;
    };
  }
  return merged;
};

/**
 * Unified Bootstrap 5-styled React Select component for the entire application.
 * - Supports single select, multi-select (`isMulti`), creatable (`isCreatable`),
 *   cascading dependent loading (`isLoading`, `isDisabled`), and validation (`isInvalid`).
 * - Portals dropdown menus to `document.body` (z-index 1080) so menus are never
 *   clipped inside modals, cards, or responsive tables.
 */
const AppSelect = ({
  id,
  inputId,
  options = [],
  value = null,
  onChange,
  placeholder = 'Select...',
  noOptionsMessage = 'No options found',
  loadingMessage = 'Loading...',
  isMulti = false,
  isClearable = true,
  isSearchable = true,
  isLoading = false,
  isDisabled = false,
  isInvalid = false,
  isCreatable = false,
  formatCreateLabel,
  getOptionLabel,
  getOptionValue,
  size,
  className = '',
  styles: customStyles,
  menuPortalTarget,
  closeMenuOnSelect,
  ...rest
}) => {
  const styles = useMemo(
    () => buildBootstrapStyles({ size, isInvalid, customStyles }),
    [size, isInvalid, customStyles]
  );

  const portalTarget =
    menuPortalTarget !== undefined
      ? menuPortalTarget
      : typeof document !== 'undefined'
      ? document.body
      : null;

  const resolvedGetOptionValue = useMemo(
    () =>
      getOptionValue ||
      ((opt) => {
        if (opt === null || opt === undefined) return '';
        if (typeof opt === 'string' || typeof opt === 'number') return String(opt);
        if (opt.value !== undefined && opt.value !== null) return String(opt.value);
        if (opt.id !== undefined && opt.id !== null) return String(opt.id);
        return String(opt.label ?? '');
      }),
    [getOptionValue]
  );

  const resolvedGetOptionLabel = useMemo(
    () =>
      getOptionLabel ||
      ((opt) => {
        if (opt === null || opt === undefined) return '';
        if (typeof opt === 'string' || typeof opt === 'number') return String(opt);
        return String(opt.label ?? opt.name ?? opt.value ?? opt.id ?? '');
      }),
    [getOptionLabel]
  );

  const SelectComponent = isCreatable ? CreatableSelect : Select;

  return (
    <SelectComponent
      inputId={inputId || id}
      className={className}
      classNamePrefix="app-select"
      options={Array.isArray(options) ? options : []}
      value={value}
      onChange={onChange}
      placeholder={isLoading ? 'Loading...' : placeholder}
      noOptionsMessage={() => (isLoading ? loadingMessage : noOptionsMessage)}
      loadingMessage={() => loadingMessage}
      isMulti={isMulti}
      isClearable={isClearable && !isDisabled}
      isSearchable={isSearchable}
      isLoading={isLoading}
      isDisabled={isDisabled}
      styles={styles}
      menuPortalTarget={portalTarget}
      menuPosition="fixed"
      menuPlacement="auto"
      closeMenuOnSelect={closeMenuOnSelect !== undefined ? closeMenuOnSelect : !isMulti}
      getOptionValue={resolvedGetOptionValue}
      getOptionLabel={resolvedGetOptionLabel}
      formatCreateLabel={formatCreateLabel}
      {...rest}
    />
  );
};

export default AppSelect;
