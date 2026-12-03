import Message from "../models/Message.js";
import ChatMessage from "../models/ChatMessage.js";
import Chat from "../models/Chat.js";

// True if `userId` belongs to this conversation. Prefers the stored participant
// list; for legacy docs without one, falls back to the chat entries that
// reference the conversation. Prevents reading/writing other people's threads.
export const isParticipant = async (conversation, userId) => {
  if (conversation.participants?.length) return conversation.participants.includes(userId);
  const entry = await Chat.findOne({
    userId,
    "chatsData.messageId": conversation._id.toString(),
  }).select("_id");
  return Boolean(entry);
};

// Move messages from the old embedded array into ChatMessage documents.
//
// Safe to run any number of times, even concurrently: each moved message keeps
// its array position as `legacyIndex`, and a unique index on
// (conversationId, legacyIndex) turns a second copy into a duplicate-key error
// that is ignored. The array is removed only after every message is stored, so
// a failure part-way loses nothing — the next call simply finishes the job.
export const migrateLegacyMessages = async (conversationId) => {
  const convo = await Message.findById(conversationId).select("+messages");
  const legacy = convo?.messages;
  if (!legacy?.length) return;

  const id = convo._id.toString();
  const docs = legacy.map((m, i) => ({
    conversationId: id,
    sId: m.sId,
    ...(m.image ? { image: m.image } : { text: m.text }),
    createdAt: m.createdAt,
    legacyIndex: i,
  }));

  try {
    await ChatMessage.insertMany(docs, { ordered: false });
  } catch (err) {
    // Only duplicates (already moved by an earlier or parallel call) are fine.
    const errors = err.writeErrors || [];
    const onlyDuplicates = err.code === 11000 || (errors.length && errors.every((e) => e.code === 11000));
    if (!onlyDuplicates) throw err;
  }

  await Message.updateOne({ _id: convo._id }, { $unset: { messages: 1 } });
  console.log(`Moved ${docs.length} legacy messages of conversation ${id}`);
};
