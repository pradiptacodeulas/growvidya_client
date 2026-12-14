import apiClient from './axios.config';
import { generateIdCardPdfBlob } from '../pdf/recordsPdf';

const adminIdCardApi = {
  /**
   * Fetches paginated students for ID Card generation scoped to the selected academic year
   * (including promoted/graduated students from previous academic years).
   */
  getIdCardStudents: async (params = {}) => {
    const res = await apiClient.get('/admin/idcards/students', { params });
    return res.data;
  },

  /**
   * Fetches paginated ID Card Record History across academic years with year/type/class/search filters.
   */
  getIdCardHistory: async (params = {}) => {
    const res = await apiClient.get('/admin/idcards/history', { params });
    return res.data;
  },

  /**
   * Fetches structured ID card JSON and generates CR80 PDF Blob client-side via @react-pdf/renderer.
   * @param {Object} paramsOrData - { type, candidateIds, classId, sectionId, academicYearId, roleId }
   */
  downloadIdCardPdf: async (paramsOrData = {}) => {
    const isPost = Array.isArray(paramsOrData?.candidateIds) && paramsOrData.candidateIds.length > 5;
    const res = isPost
      ? await apiClient.post('/admin/idcards/pdf?format=json', paramsOrData)
      : await apiClient.get('/admin/idcards/pdf', {
          params: { ...paramsOrData, format: 'json' },
        });

    const payload = res.data?.data;
    const type = payload?.type || paramsOrData.type || 'student';
    const items = Array.isArray(payload?.items) ? payload.items : Array.isArray(payload) ? payload : [];
    if (items.length === 0) {
      throw new Error('No active ID card records found.');
    }
    return await generateIdCardPdfBlob(type, items);
  },

  /**
   * Fetches single candidate ID card JSON and generates CR80 PDF Blob client-side.
   */
  downloadSingleIdCardPdf: async (type, candidateId, params = {}) => {
    const res = await apiClient.get(`/admin/idcards/pdf/${type}/${candidateId}`, {
      params: { ...params, format: 'json' },
    });
    const payload = res.data?.data;
    const resolvedType = payload?.type || type || 'student';
    const items = Array.isArray(payload?.items) ? payload.items : Array.isArray(payload) ? payload : [];
    if (items.length === 0) {
      throw new Error('No active ID card record found.');
    }
    return await generateIdCardPdfBlob(resolvedType, items);
  },
};

export default adminIdCardApi;
