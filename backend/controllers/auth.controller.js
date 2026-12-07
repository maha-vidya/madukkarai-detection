import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// ==========================
// Login API
// ==========================

export const login = async (req, res) => {


    try {

        const email = String(req.body?.email ?? "").trim().toLowerCase();
        const password = req.body?.password;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const user = await User.findOne({ email });


        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }


        const isMatch = await bcrypt.compare(password, user.password);


        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const token = jwt.sign(
            {
                id: user._id,
                email: user.email,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );


        return res.status(200).json({
            success: true,
            message: "Login successful.",
            token,
            user: {
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {

        console.error("LOGIN ERROR:");
        console.error(error);

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }

};

// ==========================
// Update User Profile
// ==========================

export const updateProfile = async (req, res) => {

    try {

        const { email } = req.body;

        const user = await User.findById(req.user.id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        if (email !== undefined) {
            const next = String(email).trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) {
                return res.status(400).json({ success: false, message: "Enter a valid email address." });
            }
            if (next !== user.email && (await User.exists({ email: next }))) {
                return res.status(409).json({ success: false, message: "That email is already used by another account." });
            }
            user.email = next;
        }

        await user.save();

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully.",
            user: {
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }

};

// ==========================
// Change Password
// ==========================

export const changePassword = async (req, res) => {

    try {

        const {
            oldPassword,
            newPassword
        } = req.body;

        if (!oldPassword || !newPassword) {

            return res.status(400).json({
                success: false,
                message: "Old and new password are required."
            });

        }

        if (String(newPassword).length < 10) {
            return res.status(400).json({ success: false, message: "New password must be at least 10 characters." });
        }

        const user = await User.findById(req.user.id);

        if (!user) {

            return res.status(404).json({
                success: false,
                message: "User not found."
            });

        }

        const isMatch = await bcrypt.compare(
            oldPassword,
            user.password
        );

        if (!isMatch) {

            return res.status(401).json({
                success: false,
                message: "Old password is incorrect."
            });

        }

        const hashedPassword = await bcrypt.hash(
            newPassword,
            10
        );

        user.password = hashedPassword;

        await user.save();

        return res.status(200).json({
            success: true,
            message: "Password changed successfully."
        });

    } catch (error) {

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }

};

// ==========================
// Get Logged-in User Profile
// ==========================

export const getProfile = async (req, res) => {

    try {

        const user = await User.findById(req.user.id).select("-password");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        return res.status(200).json({
            success: true,
            user
        });

    } catch (error) {

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }

};