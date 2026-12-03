import express from "express";
import multer from "multer";
import requireAuth from "../middleware/auth.js";
import { uploadLimit } from "../middleware/rateLimits.js";
import { IMAGE_TYPES, saveImage } from "../utils/storage.js";

const router = express.Router();

// Keep the file in memory, then hand it to storage (Cloudinary or local disk).
// 4 MB: Vercel Functions reject request bodies over 4.5 MB.
const MAX_BYTES = 4 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES },
});

// Turn multer's "file too large" error into a clear 413 instead of a 500.
const receiveFile = (req, res, next) =>
  upload.single("file")(req, res, (err) => {
    if (err?.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ message: "Image is too large. Please choose one under 4 MB." });
    }
    next(err);
  });

// Store an image and return its URL. The upload is recorded against the user,
// and only that user can then use the URL as an avatar or in a message.
router.post("/", requireAuth, uploadLimit, receiveFile, async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "No file uploaded" });
  if (!IMAGE_TYPES[req.file.mimetype]) {
    return res.status(400).json({ message: "Only PNG, JPEG, GIF and WebP images are allowed" });
  }

  try {
    res.json({ url: await saveImage(req.file, req.userId) });
  } catch (error) {
    console.error("upload error:", error);
    res.status(500).json({ message: "Upload failed" });
  }
});

export default router;
