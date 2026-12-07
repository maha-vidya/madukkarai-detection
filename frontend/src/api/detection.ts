import api from "./axios";

const getAuthHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

export const detectImage = async (file: File) => {
  const formData = new FormData();

  formData.append("file", file);

  return api.post("/detection/image", formData, {
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "multipart/form-data",
    },
  });
};