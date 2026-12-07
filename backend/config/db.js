import mongoose from "mongoose";

// Fail fast instead of queueing queries while the database is down.
mongoose.set("bufferCommands", false);

const RETRY_MS = 5000;

// Keeps retrying, so the API stays up (and reports "Database not connected")
// until MongoDB is started.
const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
        console.log("✅ MongoDB Connected");
    } catch (error) {
        console.error(`❌ MongoDB Connection Failed (${error.message}). Retrying in ${RETRY_MS / 1000}s…`);
        setTimeout(connectDB, RETRY_MS);
    }
};

mongoose.connection.on("disconnected", () => console.error("⚠️  MongoDB disconnected"));

export default connectDB;
