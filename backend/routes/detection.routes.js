import express from "express";
import multer from "multer";

import authMiddleware from "../middleware/auth.middleware.js";
import { detectImage } from "../controllers/detection.controller.js";

const router = express.Router();

const upload = multer({
    dest: "uploads/"
});

router.post(
    "/image",
    upload.single("file"),
    detectImage
);

export default router;