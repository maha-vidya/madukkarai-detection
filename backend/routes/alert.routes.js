import express from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import {
    acknowledgeAlert,
    acknowledgeAll,
    alertImage,
    alertStats,
    getAlert,
    listAlerts
} from "../controllers/alert.controller.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", listAlerts);
router.get("/stats", alertStats);
router.post("/acknowledge-all", acknowledgeAll);
router.get("/:id", getAlert);
router.get("/:id/image", alertImage);
router.patch("/:id/acknowledge", acknowledgeAlert);

export default router;
