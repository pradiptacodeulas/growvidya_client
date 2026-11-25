import axiosInstance from './axios.config';

export const fetchTeacherInventoryCatalogApi = async () => {
  const res = await axiosInstance.get('/teacher/inventory/catalog');
  return res.data;
};

export const fetchTeacherRequisitionsApi = async () => {
  const res = await axiosInstance.get('/teacher/inventory/requisitions');
  return res.data;
};

export const createTeacherRequisitionApi = async (data) => {
  const res = await axiosInstance.post('/teacher/inventory/requisitions', data);
  return res.data;
};

export const fetchTeacherCustodyApi = async () => {
  const res = await axiosInstance.get('/teacher/inventory/custody');
  return res.data;
};
