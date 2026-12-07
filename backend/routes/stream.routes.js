import express from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import requireRole from "../middleware/role.middleware.js";
import { getFeeds, setDroneUrl, whep } from "../controllers/stream.controller.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/feeds", getFeeds);
router.put("/drone", requireRole("admin"), setDroneUrl);
router.post("/whep/:feed", express.text({ type: "application/sdp", limit: "200kb" }), whep);

export default router;
