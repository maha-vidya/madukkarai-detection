import express from "express";

const router = express.Router();

router.get("/", (req, res) => {
    res.json({
        success: true,
        message: "ASTROX Guardian Backend is Healthy"
    });
});

export default router;