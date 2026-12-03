import mongoose from "mongoose";

mongoose.connection.on("connected", () => console.log("MongoDB connected"));
mongoose.connection.on("error", (err) => console.error("MongoDB error:", err.message));

let pending = null;

// Connect once and reuse the connection. Safe to call on every request: in
// serverless (Vercel) the module stays warm between requests, so this returns
// the cached connection; if a connection attempt fails, the next call retries
// instead of remembering the failure forever.
const connectDB = () => {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!pending) {
    const uri = process.env.MONGO_URI;
    if (!uri) {
      return Promise.reject(
        new Error("MONGO_URI is not set. Add your MongoDB connection string to server/.env")
      );
    }
    pending = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 10000 })
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
};

export default connectDB;
