import { Spinner } from 'react-bootstrap';

const PageLoader = () => (
  <div
    className="d-flex justify-content-center align-items-center py-5 my-5"
    style={{ minHeight: '400px' }}
  >
    <Spinner
      animation="border"
      variant="primary"
      role="status"
      style={{ width: '2.5rem', height: '2.5rem' }}
    >
      <span className="visually-hidden">Loading...</span>
    </Spinner>
  </div>
);

export default PageLoader;
