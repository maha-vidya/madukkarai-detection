import api from "./axios";

const getAuthHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

export const getDashboardStats = async () => {
  return api.get("/dashboard/stats", {
    headers: getAuthHeaders(),
  });
};