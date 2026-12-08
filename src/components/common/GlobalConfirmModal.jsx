import { useState, useEffect, useRef } from 'react';
import { Button, Form, Modal } from 'react-bootstrap';
import { subscribeConfirmModal } from '../../utils/confirmModal';

const VARIANT_CONFIG = {
  danger: {
    btnVariant: 'danger',
    icon: 'ti-alert-triangle text-danger',
    badgeBg: 'bg-danger-subtle',
  },
  warning: {
    btnVariant: 'warning',
    icon: 'ti-alert-circle text-warning-emphasis',
    badgeBg: 'bg-warning-subtle',
  },
  primary: {
    btnVariant: 'primary',
    icon: 'ti-info-circle text-primary',
    badgeBg: 'bg-primary-subtle',
  },
  success: {
    btnVariant: 'success',
    icon: 'ti-circle-check text-success',
    badgeBg: 'bg-success-subtle',
  },
};

const GlobalConfirmModal = () => {
  const [modalState, setModalState] = useState(null);
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    return subscribeConfirmModal((request) => {
      setModalState(request);
      setInputValue(request?.defaultValue || '');
    });
  }, []);

  useEffect(() => {
    if (modalState?.mode === 'prompt') {
      const timer = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [modalState]);

  const vConfig = VARIANT_CONFIG[modalState?.variant] || VARIANT_CONFIG.danger;

  const handleCancel = () => {
    if (!modalState) return;
    modalState.resolve(modalState.mode === 'prompt' ? null : false);
    setModalState(null);
  };

  const handleConfirm = (e) => {
    if (e) e.preventDefault();
    if (!modalState) return;
    if (modalState.mode === 'prompt') {
      modalState.resolve(inputValue.trim() || null);
    } else {
      modalState.resolve(true);
    }
    setModalState(null);
  };

  return (
    <Modal show={Boolean(modalState)} onHide={handleCancel} centered>
      {modalState && (
        <Form onSubmit={handleConfirm}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="d-flex align-items-center gap-2 fw-bold">
              <span
                className={`d-inline-flex align-items-center justify-content-center rounded-circle ${vConfig.badgeBg}`}
                style={{ width: '32px', height: '32px' }}
              >
                <i className={`ti ${modalState.icon || vConfig.icon}`}></i>
              </span>
              <span>{modalState.title}</span>
            </Modal.Title>
          </Modal.Header>

          <Modal.Body>
            {modalState.message && (
              <p className="mb-0" style={{ whiteSpace: 'pre-line' }}>
                {modalState.message}
              </p>
            )}

            {modalState.mode === 'prompt' && (
              <Form.Control
                ref={inputRef}
                type="text"
                className="mt-3"
                placeholder={modalState.placeholder || ''}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
              />
            )}
          </Modal.Body>

          <Modal.Footer>
            <Button variant="outline-secondary" type="button" onClick={handleCancel}>
              {modalState.cancelText || 'Cancel'}
            </Button>
            <Button variant={vConfig.btnVariant} type="submit">
              {modalState.confirmText || 'Confirm'}
            </Button>
          </Modal.Footer>
        </Form>
      )}
    </Modal>
  );
};

export default GlobalConfirmModal;
