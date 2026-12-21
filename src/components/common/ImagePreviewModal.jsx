import { Button, Modal } from 'react-bootstrap';

const ImagePreviewModal = ({
  show,
  onHide,
  imageUrl,
  title = 'Activity Photo',
  subtitle = '',
}) => {
  return (
    <Modal show={Boolean(show && imageUrl)} onHide={onHide} centered size="lg">
      <Modal.Header closeButton>
        <div>
          <Modal.Title as="h5" className="fw-bold mb-0">
            {title}
          </Modal.Title>
          {subtitle ? <div className="text-muted small mt-1">{subtitle}</div> : null}
        </div>
      </Modal.Header>
      <Modal.Body className="text-center bg-light p-3">
        {imageUrl && (
          <img
            src={imageUrl}
            alt={title}
            className="img-fluid rounded border bg-white"
            style={{ maxHeight: '72vh', objectFit: 'contain' }}
          />
        )}
      </Modal.Body>
      <Modal.Footer className="d-flex justify-content-between align-items-center">
        {imageUrl ? (
          <Button
            as="a"
            href={imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            variant="outline-primary"
            size="sm"
          >
            <i className="ti ti-external-link me-1"></i>
            Open Full Size
          </Button>
        ) : (
          <span />
        )}
        <Button type="button" variant="secondary" size="sm" onClick={onHide}>
          Close
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default ImagePreviewModal;
