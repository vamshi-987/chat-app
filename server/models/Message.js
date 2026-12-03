import mongoose from "mongoose";

// LEGACY: messages used to be stored inside the conversation document. They
// are now separate ChatMessage documents; old arrays are moved over the first
// time a conversation is opened (utils/conversations.js). Not loaded unless
// asked for (select: false).
const legacyMessageSchema = new mongoose.Schema(
  {
    sId: { type: String, required: true },
    text: { type: String },
    image: { type: String },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

// A conversation between two users. (The model is called "Message" for
// historical reasons; individual messages live in models/ChatMessage.js.)
const messageSchema = new mongoose.Schema({
  // Both user ids in this conversation. Used for permission checks, and lets a
  // message-send create the recipient's chat entry (see routes/messages.js).
  participants: { type: [String], default: [] },
  messages: { type: [legacyMessageSchema], default: undefined, select: false },
  // Per-user "cleared" timestamp: messages older than this are hidden from that
  // user only. Set when a user deletes the conversation, so restarting it
  // doesn't bring back the history they deleted (the other user keeps it).
  clearedAt: { type: Map, of: Number, default: {} },
  createdAt: { type: Date, default: () => new Date() },
});

messageSchema.index({ participants: 1 });

const Message = mongoose.model("Message", messageSchema);
export default Message;
