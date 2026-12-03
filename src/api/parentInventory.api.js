import axiosInstance from './axios.config';

export const fetchParentChildInventoryKitsApi = async (studentId) => {
  const res = await axiosInstance.get('/parent/inventory/child-kits', {
    params: studentId ? { student_id: studentId } : {},
  });
  return res.data;
};
