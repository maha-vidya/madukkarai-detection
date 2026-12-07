import express from "express";

import authMiddleware from "../middleware/auth.middleware.js";
import requireRole from "../middleware/role.middleware.js";
import {
    analytics,
    createMission,
    deleteMission,
    endMission,
    getMission,
    listMissions
} from "../controllers/mission.controller.js";

export const missionRouter = express.Router();
missionRouter.use(authMiddleware);
missionRouter.get("/", listMissions);
missionRouter.post("/", createMission);
missionRouter.get("/:id", getMission);
missionRouter.post("/:id/end", endMission);
missionRouter.delete("/:id", requireRole("admin"), deleteMission);

export const analyticsRouter = express.Router();
analyticsRouter.get("/", authMiddleware, analytics);
