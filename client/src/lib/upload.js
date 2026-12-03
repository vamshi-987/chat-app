import { api } from "./api";

// Keep in step with the server's limit (server/routes/upload.js). Hosts like
// Vercel reject request bodies over 4.5 MB before they reach the API.
const MAX_BYTES = 4 * 1024 * 1024;

// Uploads a file to the backend, which stores it on Cloudinary and returns the URL.
const upload = async (file) => {
  if (file.size > MAX_BYTES) {
    throw new Error("Image is too large. Please choose one under 4 MB.");
  }
  const formData = new FormData();
  formData.append("file", file);
  const res = await api.post("/upload", formData);
  return res.url;
};

export default upload;
