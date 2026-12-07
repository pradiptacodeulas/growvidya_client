import { apiFetch } from './fetch.config';
import apiClient from './axios.config';
import {
  generateLibraryClearancePdfBlob,
  generateLibraryIdCardPdfBlob,
} from '../pdf/libraryAndPayrollPdf';

const buildQs = (params = {}) => {
  const clean = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') clean[k] = v;
  });
  const qs = new URLSearchParams(clean).toString();
  return qs ? `?${qs}` : '';
};

// 0. Dynamic Schema Options, Lightweight Lookups & Location Search
export const fetchLibraryOptionsApi = async () => await apiFetch('/admin/library/options');
export const fetchLibraryLookupApi = async (entity, params = {}, options = {}) =>
  await apiFetch(`/admin/library/lookups/${encodeURIComponent(entity)}${buildQs(params)}`, options);
export const searchLibraryCountriesApi = async (params) =>
  await apiFetch(`/admin/library/locations/countries${buildQs(params)}`);
export const searchLibraryCitiesApi = async (params) =>
  await apiFetch(`/admin/library/locations/cities${buildQs(params)}`);

// 1. Settings & Member Policies
export const fetchLibrarySettingsApi = async () => await apiFetch('/admin/library/settings');
export const updateLibrarySettingsApi = async (data) =>
  await apiFetch('/admin/library/settings', { method: 'PUT', body: JSON.stringify(data) });
export const fetchLibraryFeeComponentsApi = async () =>
  await apiFetch('/admin/library/settings/fee-components');

export const fetchLibraryPoliciesApi = async (params) =>
  await apiFetch(`/admin/library/policies${buildQs(params)}`);
export const fetchLibraryPolicyByIdApi = async (id) =>
  await apiFetch(`/admin/library/policies/${id}`);
export const createLibraryPolicyApi = async (data) =>
  await apiFetch('/admin/library/policies', { method: 'POST', body: JSON.stringify(data) });
export const updateLibraryPolicyApi = async (id, data) =>
  await apiFetch(`/admin/library/policies/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteLibraryPolicyApi = async (id) =>
  await apiFetch(`/admin/library/policies/${id}`, { method: 'DELETE' });

// 2. Physical Libraries & Racks/Shelves
export const fetchLibrariesApi = async (params) =>
  await apiFetch(`/admin/library/libraries${buildQs(params)}`);
export const searchLibraryLibrarianCandidatesApi = async (params) =>
  await apiFetch(`/admin/library/libraries/librarian-candidates${buildQs(params)}`);
export const fetchLibraryByIdApi = async (id) =>
  await apiFetch(`/admin/library/libraries/${id}`);
export const createLibraryApi = async (data) =>
  await apiFetch('/admin/library/libraries', { method: 'POST', body: JSON.stringify(data) });
export const updateLibraryApi = async (id, data) =>
  await apiFetch(`/admin/library/libraries/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteLibraryApi = async (id) =>
  await apiFetch(`/admin/library/libraries/${id}`, { method: 'DELETE' });

export const fetchRacksShelvesApi = async (params) =>
  await apiFetch(`/admin/library/racks${buildQs(params)}`);
export const fetchRackShelfByIdApi = async (id) =>
  await apiFetch(`/admin/library/racks/${id}`);
export const createRackShelfApi = async (data) =>
  await apiFetch('/admin/library/racks', { method: 'POST', body: JSON.stringify(data) });
export const updateRackShelfApi = async (id, data) =>
  await apiFetch(`/admin/library/racks/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteRackShelfApi = async (id) =>
  await apiFetch(`/admin/library/racks/${id}`, { method: 'DELETE' });

// 3. Categories, Authors, Publishers, Tags & Bibliographic Books
export const fetchLibraryCategoriesApi = async (params) =>
  await apiFetch(`/admin/library/categories${buildQs(params)}`);
export const fetchLibraryCategoryByIdApi = async (id) =>
  await apiFetch(`/admin/library/categories/${id}`);
export const createLibraryCategoryApi = async (data) =>
  await apiFetch('/admin/library/categories', { method: 'POST', body: JSON.stringify(data) });
export const updateLibraryCategoryApi = async (id, data) =>
  await apiFetch(`/admin/library/categories/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteLibraryCategoryApi = async (id) =>
  await apiFetch(`/admin/library/categories/${id}`, { method: 'DELETE' });

export const fetchLibraryAuthorsApi = async (params) =>
  await apiFetch(`/admin/library/authors${buildQs(params)}`);
export const fetchLibraryAuthorByIdApi = async (id) =>
  await apiFetch(`/admin/library/authors/${id}`);
export const createLibraryAuthorApi = async (data) =>
  await apiFetch('/admin/library/authors', { method: 'POST', body: JSON.stringify(data) });
export const updateLibraryAuthorApi = async (id, data) =>
  await apiFetch(`/admin/library/authors/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteLibraryAuthorApi = async (id) =>
  await apiFetch(`/admin/library/authors/${id}`, { method: 'DELETE' });

export const fetchLibraryPublishersApi = async (params) =>
  await apiFetch(`/admin/library/publishers${buildQs(params)}`);
export const fetchLibraryPublisherByIdApi = async (id) =>
  await apiFetch(`/admin/library/publishers/${id}`);
export const createLibraryPublisherApi = async (data) =>
  await apiFetch('/admin/library/publishers', { method: 'POST', body: JSON.stringify(data) });
export const updateLibraryPublisherApi = async (id, data) =>
  await apiFetch(`/admin/library/publishers/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteLibraryPublisherApi = async (id) =>
  await apiFetch(`/admin/library/publishers/${id}`, { method: 'DELETE' });

export const fetchLibraryBooksApi = async (params) =>
  await apiFetch(`/admin/library/books${buildQs(params)}`);
export const fetchLibraryBookByIdApi = async (id) =>
  await apiFetch(`/admin/library/books/${id}`);
export const createLibraryBookApi = async (data) =>
  await apiFetch('/admin/library/books', { method: 'POST', body: JSON.stringify(data) });
export const updateLibraryBookApi = async (id, data) =>
  await apiFetch(`/admin/library/books/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteLibraryBookApi = async (id) =>
  await apiFetch(`/admin/library/books/${id}`, { method: 'DELETE' });

// 4. Physical Book Copies (Accession Register)
export const fetchBookCopiesApi = async (params) =>
  await apiFetch(`/admin/library/copies${buildQs(params)}`);
export const fetchBookCopyByIdApi = async (id) =>
  await apiFetch(`/admin/library/copies/${id}`);
export const createBookCopyApi = async (data) =>
  await apiFetch('/admin/library/copies', { method: 'POST', body: JSON.stringify(data) });
export const updateBookCopyApi = async (id, data) =>
  await apiFetch(`/admin/library/copies/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteBookCopyApi = async (id) =>
  await apiFetch(`/admin/library/copies/${id}`, { method: 'DELETE' });

// 5. Vendors & Acquisitions
export const fetchLibraryVendorsApi = async (params) =>
  await apiFetch(`/admin/library/vendors${buildQs(params)}`);
export const fetchLibraryVendorByIdApi = async (id) =>
  await apiFetch(`/admin/library/vendors/${id}`);
export const createLibraryVendorApi = async (data) =>
  await apiFetch('/admin/library/vendors', { method: 'POST', body: JSON.stringify(data) });
export const updateLibraryVendorApi = async (id, data) =>
  await apiFetch(`/admin/library/vendors/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteLibraryVendorApi = async (id) =>
  await apiFetch(`/admin/library/vendors/${id}`, { method: 'DELETE' });

export const fetchLibraryAcquisitionsApi = async (params) =>
  await apiFetch(`/admin/library/acquisitions${buildQs(params)}`);
export const fetchLibraryAcquisitionByIdApi = async (id) =>
  await apiFetch(`/admin/library/acquisitions/${id}`);
export const createLibraryAcquisitionApi = async (data) =>
  await apiFetch('/admin/library/acquisitions', { method: 'POST', body: JSON.stringify(data) });

// 6. Members, Circulations (Issue, Renew, Return) & Reservations
export const fetchLibraryMembersApi = async (params) =>
  await apiFetch(`/admin/library/members${buildQs(params)}`);
export const searchLibraryMemberCandidatesApi = async (params) =>
  await apiFetch(`/admin/library/members/candidates${buildQs(params)}`);
export const fetchLibraryMemberByIdApi = async (id) =>
  await apiFetch(`/admin/library/members/${id}`);
export const downloadLibraryMemberIdCardPdfApi = async (id) => {
  const res = await apiClient.get(`/admin/library/members/${id}/id-card-pdf`, {
    params: { format: 'json' },
  });
  const member = res.data?.data;
  if (!member) throw new Error('Library member not found.');
  return await generateLibraryIdCardPdfBlob(member);
};
export const enrollLibraryMemberApi = async (data) =>
  await apiFetch('/admin/library/members', { method: 'POST', body: JSON.stringify(data) });
export const updateLibraryMemberApi = async (id, data) =>
  await apiFetch(`/admin/library/members/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const deleteLibraryMemberApi = async (id) =>
  await apiFetch(`/admin/library/members/${id}`, { method: 'DELETE' });

export const fetchLibraryCirculationsApi = async (params) =>
  await apiFetch(`/admin/library/circulations${buildQs(params)}`);
export const fetchLibraryCirculationByIdApi = async (id) =>
  await apiFetch(`/admin/library/circulations/${id}`);
export const issueLibraryBookApi = async (data) =>
  await apiFetch('/admin/library/circulations/issue', { method: 'POST', body: JSON.stringify(data) });
export const renewLibraryLoanApi = async (id, data = {}) =>
  await apiFetch(`/admin/library/circulations/${id}/renew`, { method: 'PUT', body: JSON.stringify(data) });
export const returnLibraryBookApi = async (id, data) =>
  await apiFetch(`/admin/library/circulations/${id}/return`, { method: 'PUT', body: JSON.stringify(data) });

export const fetchLibraryReservationsApi = async (params) =>
  await apiFetch(`/admin/library/reservations${buildQs(params)}`);
export const createLibraryReservationApi = async (data) =>
  await apiFetch('/admin/library/reservations', { method: 'POST', body: JSON.stringify(data) });
export const allocateLibraryReservationApi = async (id) =>
  await apiFetch(`/admin/library/reservations/${id}/allocate`, { method: 'PUT' });
export const fulfillLibraryReservationApi = async (id, data = {}) =>
  await apiFetch(`/admin/library/reservations/${id}/fulfill`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
export const cancelLibraryReservationApi = async (id) =>
  await apiFetch(`/admin/library/reservations/${id}/cancel`, { method: 'PUT' });

// 7. Fines, No-Dues Clearance, Audits & Overview
export const fetchLibraryFinesApi = async (params) =>
  await apiFetch(`/admin/library/fines${buildQs(params)}`);
export const fetchLibraryFineByIdApi = async (id) =>
  await apiFetch(`/admin/library/fines/${id}`);
export const createLibraryFineApi = async (data) =>
  await apiFetch('/admin/library/fines', { method: 'POST', body: JSON.stringify(data) });
export const settleOrWaiveLibraryFineApi = async (id, data) =>
  await apiFetch(`/admin/library/fines/${id}/settle`, { method: 'PUT', body: JSON.stringify(data) });

export const searchLibraryNoDuesCandidatesApi = async (params) =>
  await apiFetch(`/admin/library/no-dues/candidates${buildQs(params)}`);
export const checkLibraryNoDuesApi = async (params) =>
  await apiFetch(`/admin/library/no-dues${buildQs(params)}`);
export const fetchLibraryClearanceCertificatesApi = async (params) =>
  await apiFetch(`/admin/library/no-dues/certificates${buildQs(params)}`);
export const issueLibraryClearanceCertificateApi = async (data) =>
  await apiFetch('/admin/library/no-dues/certificates', {
    method: 'POST',
    body: JSON.stringify(data),
  });
export const fetchLibraryClearanceCertificatePdfApi = async (id, copy = 'ALL') => {
  const res = await apiClient.get(
    `/admin/library/no-dues/certificates/${id}/pdf${buildQs({ copy, format: 'json' })}`
  );
  const payload = res.data?.data;
  if (!payload?.certificate) throw new Error('Library clearance certificate not found.');
  return await generateLibraryClearancePdfBlob(
    payload.certificate,
    payload.copyType || copy,
    payload.school_logo_data_uri || ''
  );
};

export const fetchLibraryAuditsApi = async (params) =>
  await apiFetch(`/admin/library/audits${buildQs(params)}`);
export const fetchLibraryAuditDetailsApi = async (id, params) =>
  await apiFetch(`/admin/library/audits/${id}${buildQs(params)}`);
export const createLibraryAuditApi = async (data) =>
  await apiFetch('/admin/library/audits', { method: 'POST', body: JSON.stringify(data) });

export const fetchLibraryOverviewApi = async (params) =>
  await apiFetch(`/admin/library/overview${buildQs(params)}`);
