import express from "express";

import {
    login,
    getProfile,
    updateProfile,
    changePassword
} from "../controllers/auth.controller.js";

import authMiddleware from "../middleware/auth.middleware.js";

const router = express.Router();

// ==========================
// Public Routes
// ==========================

// Login
router.post("/login", login);

// ==========================
// Protected Routes
// ==========================

// Get Logged-in User Profile
router.get("/profile", authMiddleware, getProfile);

// Update Logged-in User Profile
router.put("/profile", authMiddleware, updateProfile);

// Change Password
router.put("/change-password", authMiddleware, changePassword);

export default router;