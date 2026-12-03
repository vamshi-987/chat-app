import mongoose from "mongoose";

// One document per stored image. Records who uploaded it, so that only the
// uploader can use it as an avatar or in a message, and so it can be deleted
// when the image is replaced or the account is deleted.
const uploadSchema = new mongoose.Schema({
  url: { type: String, required: true, unique: true },
  owner: { type: String, required: true, index: true }, // user id
  provider: { type: String, enum: ["cloudinary", "local"], required: true },
  key: { type: String, required: true }, // Cloudinary public_id or local file name
  createdAt: { type: Date, default: () => new Date() },
});

const Upload = mongoose.model("Upload", uploadSchema);
export default Upload;
