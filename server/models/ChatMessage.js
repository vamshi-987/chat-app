import mongoose from "mongoose";

// One document per message. Conversations can grow without limit (no 16 MB
// document cap) and are read a page at a time.
const chatMessageSchema = new mongoose.Schema({
  conversationId: { type: String, required: true }, // Message (conversation) _id
  sId: { type: String, required: true }, // sender id
  text: { type: String },
  image: { type: String },
  createdAt: { type: Date, default: () => new Date() },
  // Position in the old embedded array, for messages moved over from it. The
  // unique index below makes that move safe to repeat (see utils/conversations.js).
  legacyIndex: { type: Number },
});

// Newest-first pages within a conversation.
chatMessageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });
// Images a user sent (account deletion).
chatMessageSchema.index({ sId: 1, image: 1 });
chatMessageSchema.index(
  { conversationId: 1, legacyIndex: 1 },
  { unique: true, partialFilterExpression: { legacyIndex: { $exists: true } } }
);

chatMessageSchema.methods.toPublic = function () {
  const out = { id: this._id.toString(), sId: this.sId, createdAt: this.createdAt };
  if (this.image) out.image = this.image;
  else out.text = this.text;
  return out;
};

const ChatMessage = mongoose.model("ChatMessage", chatMessageSchema);
export default ChatMessage;
