import api from "./axios";

const getAuthHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

export const getProfile = async () => {
  return api.get("/auth/profile", {
    headers: getAuthHeaders(),
  });
};

export const updateProfile = async (data: {
  email: string;
}) => {
  return api.put("/auth/profile", data, {
    headers: getAuthHeaders(),
  });
};

export const changePassword = async (data: {
  oldPassword: string;
  newPassword: string;
}) => {
  return api.put("/auth/change-password", data, {
    headers: getAuthHeaders(),
  });
};