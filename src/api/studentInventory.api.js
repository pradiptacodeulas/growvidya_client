import axiosInstance from './axios.config';

export const fetchStudentInventoryKitsApi = async (params = {}) => {
  const res = await axiosInstance.get('/student/inventory/my-kits', { params });
  return res.data;
};

export const fetchParentChildInventoryKitsApi = async (studentId) => {
  const res = await axiosInstance.get('/parent/inventory/child-kits', {
    params: studentId ? { student_id: studentId } : {},
  });
  return res.data;
};
