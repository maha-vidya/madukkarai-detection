import express from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import requireRole from "../middleware/role.middleware.js";
import { createCamera, deleteCamera, listCameras, updateCamera } from "../controllers/camera.controller.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", listCameras);
router.post("/", requireRole("admin"), createCamera);
router.put("/:id", requireRole("admin"), updateCamera);
router.delete("/:id", requireRole("admin"), deleteCamera);

export default router;
