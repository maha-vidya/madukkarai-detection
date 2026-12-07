import dotenv from "dotenv";
import bcrypt from "bcryptjs";

import mongoose from "mongoose";
import User from "../models/User.js";

dotenv.config();

// Reads ADMIN_EMAIL and ADMIN_PASSWORD from backend/.env (never hard-code them:
// a password in the source is a password everyone with the code knows).
const createAdmin = async () => {
    const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const password = String(process.env.ADMIN_PASSWORD || "");

    if (!email || !password) {
        console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env first.");
        process.exit(1);
    }
    if (password.length < 10) {
        console.error("ADMIN_PASSWORD must be at least 10 characters.");
        process.exit(1);
    }

    try {
        try {
            await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
        } catch (error) {
            console.error(`❌ Cannot reach MongoDB at ${process.env.MONGO_URI}: ${error.message}`);
            console.error("Start MongoDB first (see README), then run this again.");
            process.exit(1);
        }

        const existing = await User.findOne({ email });
        if (existing) {
            if (process.argv.includes("--reset-password")) {
                existing.password = await bcrypt.hash(password, 10);
                await existing.save();
                console.log(`✅ Password for ${email} reset to ADMIN_PASSWORD`);
            } else {
                console.log(`✅ Admin ${email} already exists (password unchanged; add --reset-password to reset it)`);
            }
            process.exit(0);
        }

        await User.create({ email, password: await bcrypt.hash(password, 10), role: "admin" });
        console.log(`✅ Admin ${email} created`);
        process.exit(0);
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
};

createAdmin();
