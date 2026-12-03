import express from "express";
import User from "../models/User.js";
import Chat from "../models/Chat.js";
import Message from "../models/Message.js";
import ChatMessage from "../models/ChatMessage.js";
import Upload from "../models/Upload.js";
import requireAuth from "../middleware/auth.js";
import asyncHandler from "../middleware/asyncHandler.js";
import { searchLimit } from "../middleware/rateLimits.js";
import { migrateLegacyMessages } from "../utils/conversations.js";
import { deleteImages, isOwnUpload } from "../utils/storage.js";
import { endSession } from "../utils/session.js";
import { emitChatsUpdate } from "../socket.js";

const router = express.Router();

// Current logged-in user.
router.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json(user.toPublic());
}));

// Update profile (name / bio / avatar).
router.put("/me", requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) return res.status(404).json({ message: "User not found" });

  const update = {};
  if (typeof req.body.name === "string") update.name = req.body.name.trim().slice(0, 60);
  if (typeof req.body.bio === "string") update.bio = req.body.bio.trim().slice(0, 300);

  const oldAvatar = user.avatar;
  if (typeof req.body.avatar === "string" && req.body.avatar !== oldAvatar) {
    // Only an image this user uploaded via POST /api/upload — never an
    // arbitrary URL (tracking pixels, other people's images, etc.).
    if (!(await isOwnUpload(req.body.avatar, req.userId))) {
      return res.status(400).json({ message: "Invalid profile picture. Upload it first." });
    }
    update.avatar = req.body.avatar;
  }

  user.set(update);
  await user.save();

  // The old picture is no longer used anywhere: delete it from storage.
  if (update.avatar && oldAvatar) await deleteImages([oldAvatar]);

  res.json(user.toPublic());
}));

// Permanently delete the current user's account, their data and their images.
router.delete("/me", requireAuth, asyncHandler(async (req, res) => {
  const userId = req.userId;

  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ message: "User not found" });

  // Everyone this user had a conversation with, so we can refresh their lists
  // once the user is gone (their chat entry will no longer resolve).
  const conversations = await Message.find({ participants: userId });
  const conversationIds = conversations.map((c) => c._id.toString());
  const otherIds = new Set();
  for (const convo of conversations) {
    for (const p of convo.participants) {
      if (p !== userId) otherIds.add(p);
    }
  }

  // Images to delete: everything this user uploaded (recorded uploads), plus
  // for older data without upload records, their avatar and every image they
  // sent. Old embedded messages are moved first so their images are found too.
  for (const id of conversationIds) await migrateLegacyMessages(id);
  const [uploads, sentImages] = await Promise.all([
    Upload.find({ owner: userId }).select("url"),
    ChatMessage.find({ sId: userId, image: { $exists: true, $ne: "" } }).select("image"),
  ]);
  const imageUrls = [user.avatar, ...uploads.map((u) => u.url), ...sentImages.map((m) => m.image)];

  // Remove the conversations (and their messages) for both sides, this user's
  // chat list, this user's entry in every other chat list, then the account.
  await ChatMessage.deleteMany({ conversationId: { $in: conversationIds } });
  await Message.deleteMany({ participants: userId });
  await Chat.deleteOne({ userId });
  await Chat.updateMany(
    { "chatsData.rId": userId },
    { $pull: { chatsData: { rId: userId } } }
  );
  await User.deleteOne({ _id: userId });

  // Best effort: a storage error is logged but doesn't undo the deletion.
  await deleteImages(imageUrls);

  // Nudge the remaining participants so the deleted user drops out of their UI.
  for (const id of otherIds) emitChatsUpdate(id);

  endSession(req, res);
  res.json({ ok: true });
}));

// Heartbeat used by the client to keep lastSeen fresh.
router.post("/lastseen", requireAuth, asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.userId, { lastSeen: Date.now() });
  res.json({ ok: true });
}));

// Search users by exact username.
router.get("/search", requireAuth, searchLimit, asyncHandler(async (req, res) => {
  const username = String(req.query.username || "").trim().toLowerCase();
  if (!username) return res.json({ user: null });

  const user = await User.findOne({ username });
  if (!user || user._id.toString() === req.userId) {
    return res.json({ user: null });
  }
  res.json({ user: user.toPublic() });
}));

export default router;
