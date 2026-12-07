import express from "express";
import multer from "multer";

import authMiddleware from "../middleware/auth.middleware.js";
import { detectImage } from "../controllers/detection.controller.js";

const router = express.Router();

const upload = multer({
    dest: "uploads/",
    limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB, matches the frontend hint
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith("image/")) return cb(null, true);
        cb(new Error("Only image files are allowed."));
    }
});

router.post(
    "/image",
    authMiddleware,
    upload.single("file"),
    detectImage
);

export default router;
