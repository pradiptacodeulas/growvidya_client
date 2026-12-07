import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Stack } from 'react-bootstrap';
import {
  useFloating,
  autoUpdate,
  offset,
  flip,
  shift,
  useDismiss,
  useRole,
  useClick,
  useInteractions,
  FloatingPortal,
  FloatingFocusManager,
  useTransitionStyles,
} from '@floating-ui/react';

const resolveInlineButtonVariant = (item) => {
  if (item.variant === 'danger') return 'outline-danger';
  if (item.variant === 'success') return 'outline-success';
  if (item.variant === 'warning') return 'outline-warning';
  if (item.variant === 'primary') return 'outline-primary';

  const label = String(item.label || '').toLowerCase();
  const icon = String(item.icon || '').toLowerCase();
  if (label.includes('delete') || label.includes('remove') || icon.includes('trash')) {
    return 'outline-danger';
  }
  if (label.includes('view') || label.includes('detail') || icon.includes('eye')) {
    return 'outline-primary';
  }
  if (label.includes('edit') || icon.includes('edit')) {
    return 'outline-secondary';
  }
  if (label.includes('approve') || label.includes('download') || label.includes('print')) {
    return 'outline-success';
  }
  return 'outline-secondary';
};

/**
 * Pure React Bootstrap Action Menu / Inline Action Stack.
 * - Renders clean inline Library-style icon buttons when <= 3 simple actions exist.
 * - Renders a portal-anchored Bootstrap `.dropdown-menu` when > 3 actions, dividers,
 *   headers, or custom children/trigger are passed (never clipped inside responsive tables).
 */
const TableActionMenu = ({
  items = [],
  children,
  trigger,
  placement = 'bottom-end',
  menuWidth = '185px',
  portal = true,
  inline = true,
  className = '',
  buttonClassName = '',
  iconClassName = 'ti ti-dots-vertical',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const validItems = (items || []).filter(Boolean);

  const canRenderInline =
    inline &&
    !children &&
    !trigger &&
    validItems.length > 0 &&
    validItems.length <= 3 &&
    validItems.every((it) => !it.divider && !it.header);

  const { refs, floatingStyles, context } = useFloating({
    open: isOpen,
    onOpenChange: setIsOpen,
    placement,
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({
        fallbackPlacements: [
          'top-end',
          'bottom-end',
          'top-start',
          'bottom-start',
          'left-start',
          'right-start',
        ],
        padding: 8,
      }),
      shift({ padding: 8 }),
    ],
  });

  const click = useClick(context);
  const dismiss = useDismiss(context, { outsidePressEvent: 'mousedown' });
  const role = useRole(context, { role: 'menu' });

  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role]);

  const { isMounted, styles: transitionStyles } = useTransitionStyles(context, {
    duration: 120,
    initial: { opacity: 0, transform: 'scale(0.96)' },
    open: { opacity: 1, transform: 'scale(1)' },
    close: { opacity: 0, transform: 'scale(0.96)' },
  });

  if (validItems.length === 0 && !children) {
    return <span className="text-muted small">-</span>;
  }

  // Library-style inline action buttons for <= 3 simple row actions
  if (canRenderInline) {
    return (
      <Stack direction="horizontal" gap={2} className="justify-content-end flex-nowrap">
        {validItems.map((item, idx) => {
          const variant = resolveInlineButtonVariant(item);
          const tooltip = item.title || item.label;
          const iconEl = item.icon ? <i className={item.icon}></i> : item.label;

          if (item.to) {
            return (
              <Button
                key={item.key || idx}
                as={Link}
                to={item.to}
                size="sm"
                variant={variant}
                title={tooltip}
                aria-label={tooltip}
                disabled={item.disabled}
                onClick={(e) => {
                  if (item.disabled) {
                    e.preventDefault();
                    return;
                  }
                  if (item.onClick) item.onClick(e);
                }}
              >
                {iconEl}
              </Button>
            );
          }

          return (
            <Button
              key={item.key || idx}
              type="button"
              size="sm"
              variant={variant}
              title={tooltip}
              aria-label={tooltip}
              disabled={item.disabled}
              onClick={(e) => {
                if (item.disabled) return;
                if (item.onClick) item.onClick(e);
              }}
            >
              {iconEl}
            </Button>
          );
        })}
      </Stack>
    );
  }

  const handleItemClick = (e, item) => {
    if (item.disabled) {
      e.preventDefault();
      return;
    }
    if (item.onClick) {
      item.onClick(e);
    }
    setIsOpen(false);
  };

  const renderContent = () => {
    if (children) {
      return typeof children === 'function'
        ? children({ close: () => setIsOpen(false) })
        : children;
    }

    return (
      <>
        {validItems.map((item, index) => {
          if (item.divider) {
            return <hr key={`divider-${index}`} className="dropdown-divider my-1" />;
          }

          if (item.header) {
            return (
              <h6 key={`header-${index}`} className="dropdown-header text-uppercase small">
                {item.header}
              </h6>
            );
          }

          const variantClass =
            item.variant === 'danger'
              ? 'text-danger'
              : item.variant === 'warning'
              ? 'text-warning'
              : item.variant === 'success'
              ? 'text-success'
              : item.variant === 'primary'
              ? 'text-primary'
              : '';

          const inner = (
            <span className="d-flex align-items-center gap-2">
              {item.icon && <i className={item.icon}></i>}
              <span>{item.label}</span>
            </span>
          );

          if (item.to) {
            return (
              <Link
                key={item.key || index}
                to={item.to}
                className={`dropdown-item ${variantClass} ${item.disabled ? 'disabled' : ''}`.trim()}
                onClick={(e) => handleItemClick(e, item)}
              >
                {inner}
              </Link>
            );
          }

          return (
            <button
              key={item.key || index}
              type="button"
              className={`dropdown-item ${variantClass}`.trim()}
              onClick={(e) => handleItemClick(e, item)}
              disabled={item.disabled}
              title={item.title}
            >
              {inner}
            </button>
          );
        })}
      </>
    );
  };

  const menuElement = isMounted && (
    <FloatingFocusManager context={context} modal={false} initialFocus={-1} returnFocus={true}>
      <div
        ref={refs.setFloating}
        style={{
          ...floatingStyles,
          zIndex: 1090,
        }}
        {...getFloatingProps()}
      >
        <div
          style={{
            ...transitionStyles,
            minWidth: menuWidth,
          }}
          className={`dropdown-menu show shadow-sm position-static ${className}`.trim()}
        >
          {renderContent()}
        </div>
      </div>
    </FloatingFocusManager>
  );

  return (
    <div className="d-inline-flex align-items-center">
      {trigger && React.isValidElement(trigger) ? (
        React.cloneElement(trigger, {
          ref: refs.setReference,
          ...getReferenceProps(),
          onClick: (e) => {
            if (trigger.props.onClick) trigger.props.onClick(e);
            if (getReferenceProps().onClick) getReferenceProps().onClick(e);
          },
        })
      ) : (
        <Button
          ref={refs.setReference}
          {...getReferenceProps()}
          type="button"
          variant="light"
          className={`border-0 text-dark d-inline-flex align-items-center justify-content-center p-0 ${buttonClassName}`.trim()}
          style={{
            width: '32px',
            height: '32px',
            backgroundColor: 'var(--bs-secondary-bg, #e9ecef)',
          }}
          title="Actions"
          aria-label="Actions menu"
        >
          {trigger || <i className={iconClassName}></i>}
        </Button>
      )}

      {portal ? <FloatingPortal>{menuElement}</FloatingPortal> : menuElement}
    </div>
  );
};

export default TableActionMenu;
