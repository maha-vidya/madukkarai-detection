import axios from "axios";
import FormData from "form-data";
import fs from "fs";

export const detectImage = async (req, res) => {

    try {

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "No image uploaded."
            });
        }

        const form = new FormData();

        form.append(
            "file",
            fs.createReadStream(req.file.path)
        );

        const response = await axios.post(
            "http://127.0.0.1:8000/detect",
            form,
            {
                headers: form.getHeaders()
            }
        );

        return res.status(200).json(response.data);

    } catch (error) {

        console.error(error.message);

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }

};