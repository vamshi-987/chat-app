import express from "express";
import mongoose from "mongoose";
import Message from "../models/Message.js";
import ChatMessage from "../models/ChatMessage.js";
import Chat from "../models/Chat.js";
import requireAuth from "../middleware/auth.js";
import asyncHandler from "../middleware/asyncHandler.js";
import { sendMessageLimit } from "../middleware/rateLimits.js";
import { isParticipant, migrateLegacyMessages } from "../utils/conversations.js";
import { isOwnUpload } from "../utils/storage.js";
import { emitChatsUpdate, emitNewMessage } from "../socket.js";

const router = express.Router();

const PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 100;

// Load a conversation the user may access, or send a 404 (also for conversations
// that exist but aren't theirs, so ids can't be probed). Returns null if a
// response was sent.
const loadConversation = async (req, res) => {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    res.status(404).json({ message: "Conversation not found" });
    return null;
  }
  const conversation = await Message.findById(id);
  if (!conversation || !(await isParticipant(conversation, req.userId))) {
    res.status(404).json({ message: "Conversation not found" });
    return null;
  }
  return conversation;
};

// Messages the user deleted the conversation before stay hidden for them.
const visibleFilter = (conversation, userId) => {
  const clearedAt = conversation.clearedAt?.get(userId) || 0;
  const filter = { conversationId: conversation._id.toString() };
  if (clearedAt) filter.createdAt = { $gt: new Date(clearedAt) };
  return filter;
};

// A page of messages, newest first.
//   GET /api/messages/:id?limit=30            → the newest messages
//   GET /api/messages/:id?before=<id>&limit=30 → older messages, for "load more"
// Response: { messages: [...], hasMore }
router.get("/:id", requireAuth, asyncHandler(async (req, res) => {
  const conversation = await loadConversation(req, res);
  if (!conversation) return;
  await migrateLegacyMessages(conversation._id);

  const limit = Math.min(Math.max(Number(req.query.limit) || PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const filter = visibleFilter(conversation, req.userId);

  // Cursor: messages strictly older than message `before` (ties on createdAt
  // broken by _id, matching the sort order).
  if (req.query.before) {
    if (!mongoose.isValidObjectId(req.query.before)) {
      return res.status(400).json({ message: "Invalid cursor" });
    }
    const cursor = await ChatMessage.findOne({
      _id: req.query.before,
      conversationId: filter.conversationId,
    });
    if (!cursor) return res.status(400).json({ message: "Invalid cursor" });
    filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
    ];
  }

  // Fetch one extra to know whether there's another page.
  const docs = await ChatMessage.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1);
  const hasMore = docs.length > limit;
  res.json({ messages: docs.slice(0, limit).map((m) => m.toPublic()), hasMore });
}));

// Image URLs shared in a conversation, newest first (the "Media" panel).
router.get("/:id/media", requireAuth, asyncHandler(async (req, res) => {
  const conversation = await loadConversation(req, res);
  if (!conversation) return;
  await migrateLegacyMessages(conversation._id);

  const filter = { ...visibleFilter(conversation, req.userId), image: { $exists: true, $ne: "" } };
  const docs = await ChatMessage.find(filter).sort({ createdAt: -1, _id: -1 }).limit(60).select("image");
  res.json({ images: docs.map((d) => d.image) });
}));

// Send a text or image message.
router.post("/:id", requireAuth, sendMessageLimit, asyncHandler(async (req, res) => {
  const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
  const image = typeof req.body.image === "string" ? req.body.image : "";

  if (!text && !image) {
    return res.status(400).json({ message: "Message is empty" });
  }
  if (text.length > 5000) {
    return res.status(400).json({ message: "Message is too long (max 5000 characters)" });
  }
  // Only images this user uploaded via POST /api/upload — never arbitrary URLs.
  if (image && !(await isOwnUpload(image, req.userId))) {
    return res.status(400).json({ message: "Invalid image. Upload it first." });
  }

  const conversation = await loadConversation(req, res);
  if (!conversation) return;
  const messageId = conversation._id.toString();

  const doc = await ChatMessage.create({
    conversationId: messageId,
    sId: req.userId,
    ...(image ? { image } : { text }),
  });

  const preview = image ? "Image" : text;
  const now = Date.now();

  // Who's in this conversation. Prefer the stored participant list; fall back to
  // whoever currently has a chat entry (for older conversations without it).
  let participants = conversation.participants?.length ? [...conversation.participants] : [];
  if (!participants.length) {
    const chats = await Chat.find({ "chatsData.messageId": messageId }).select("userId");
    participants = chats.map((c) => c.userId);
  }
  if (!participants.includes(req.userId)) participants.push(req.userId);

  // Update each participant's chat entry — creating the recipient's entry here
  // if they don't have one yet. This is the point at which the recipient first
  // sees the conversation (it isn't pushed to them when the chat is created).
  for (const p of participants) {
    const isSender = p === req.userId;
    const otherId = participants.find((x) => x !== p) || req.userId;

    const updated = await Chat.updateOne(
      { userId: p, "chatsData.messageId": messageId },
      {
        $set: {
          "chatsData.$.lastMessage": preview,
          "chatsData.$.updatedAt": now,
          "chatsData.$.messageSeen": isSender,
        },
      }
    );
    if (updated.matchedCount === 0) {
      await Chat.updateOne(
        { userId: p },
        { $push: { chatsData: { messageId, lastMessage: preview, rId: otherId, updatedAt: now, messageSeen: isSender } } },
        { upsert: true }
      );
    }
  }

  // Notify all participants (both sender and recipient) in real time.
  for (const p of participants) {
    emitChatsUpdate(p);
    if (p !== req.userId) emitNewMessage(p, messageId);
  }

  res.json({ message: doc.toPublic() });
}));

export default router;
