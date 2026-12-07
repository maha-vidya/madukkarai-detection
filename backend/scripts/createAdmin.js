import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

import connectDB from "../config/db.js";
import User from "../models/User.js";

dotenv.config();

const createAdmin = async () => {
    try {

        await connectDB();

        const existingUser = await User.findOne({
            email: "mahavidyajp@gmail.com"
        });

        if (existingUser) {
            console.log("✅ Admin already exists");
            process.exit();
        }

        const hashedPassword = await bcrypt.hash("Admin@123", 10);

        await User.create({
            email: "mahavidyajp@gmail.com",
            password: hashedPassword,
            role: "admin"
        });

        console.log("✅ Admin Created Successfully");

        process.exit();

    } catch (error) {

        console.log(error);

        process.exit(1);

    }
};

createAdmin();