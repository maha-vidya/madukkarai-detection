import api from "./axios";

const getAuthHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

/**
 * Run detection on an image.
 * @param prompt Optional comma-separated object names (e.g. "car, person, boat").
 *               When given, the AI service uses open-vocabulary YOLOE to find
 *               exactly those objects; when empty, the default trained model runs.
 */
export const detectImage = async (file: File, prompt?: string) => {
  const formData = new FormData();

  formData.append("file", file);
  if (prompt && prompt.trim()) formData.append("prompt", prompt.trim());

  return api.post("/detection/image", formData, {
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "multipart/form-data",
    },
    // Open-vocabulary inference can take longer, especially on first load.
    timeout: 60000,
  });
};
