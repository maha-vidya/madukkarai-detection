import axios from "axios";

const api = axios.create({
    baseURL: "http://localhost:8000",
});

export const detectVideo = async (file: File) => {
    const formData = new FormData();

    formData.append("file", file);

    const response = await api.post(
        "/video/detect",
        formData,
        {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }
    );

    return response.data;
};