import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import cloudinary, { isCloudinaryConfigured } from "../config/cloudinary.js";
import Upload from "../models/Upload.js";

// Image types we accept, and the extension each is saved with. Anything else
// (HTML, SVG, scripts…) is rejected so an upload can never be served back as
// active content.
export const IMAGE_TYPES = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
};

const CLOUDINARY_FOLDER = "chat-app";

// Where local uploads are written when Cloudinary isn't configured.
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "uploads");
const LOCAL_PREFIX = "/api/uploads/";

// Store an image and record who uploaded it. Returns the public URL.
//
// Cloudinary in production; local disk as a fallback so the app runs with zero
// cloud accounts (local dev, Docker). Local files are served from /api/uploads
// (see index.js). Local disk is not suitable for hosts with ephemeral or
// read-only disks (Vercel, Render…).
export const saveImage = async (file, owner) => {
  let url, key, provider;

  if (isCloudinaryConfigured) {
    const dataUri = `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;
    const result = await cloudinary.uploader.upload(dataUri, {
      folder: CLOUDINARY_FOLDER,
      resource_type: "image",
    });
    url = result.secure_url;
    key = result.public_id;
    provider = "cloudinary";
  } else {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    key = `${crypto.randomUUID()}${IMAGE_TYPES[file.mimetype]}`;
    await fs.writeFile(path.join(UPLOAD_DIR, key), file.buffer);
    // PUBLIC_URL makes the URL absolute, needed only when the frontend is
    // hosted on a different origin than this API and doesn't proxy /api.
    const base = (process.env.PUBLIC_URL || "").replace(/\/$/, "");
    url = `${base}${LOCAL_PREFIX}${key}`;
    provider = "local";
  }

  await Upload.create({ url, owner, provider, key });
  return url;
};

// True if `url` is an image that `userId` uploaded through POST /api/upload.
export const isOwnUpload = async (url, userId) =>
  typeof url === "string" && url !== "" && Boolean(await Upload.exists({ url, owner: userId }));

// Work out where an image is stored from its URL. Used for images uploaded
// before uploads were recorded. Only recognises our own storage: our
// Cloudinary cloud and folder, or our local upload path — never anything else.
const locate = (url) => {
  if (typeof url !== "string" || !url) return null;

  const local = url.match(/\/api\/uploads\/([0-9a-f-]{36}\.(?:png|jpg|gif|webp))$/i);
  if (local) return { provider: "local", key: local[1] };

  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (cloud) {
    // https://res.cloudinary.com/<cloud>/image/upload/v123/chat-app/<id>.<ext>
    const prefix = `https://res.cloudinary.com/${cloud}/image/upload/`;
    if (url.startsWith(prefix)) {
      const rest = url.slice(prefix.length).replace(/^v\d+\//, "");
      const publicId = rest.replace(/\.[a-z0-9]+$/i, "");
      if (publicId.startsWith(`${CLOUDINARY_FOLDER}/`)) return { provider: "cloudinary", key: publicId };
    }
  }
  return null;
};

const removeStored = async ({ provider, key }) => {
  if (provider === "local") {
    // basename() keeps the delete inside UPLOAD_DIR whatever the key says.
    await fs.rm(path.join(UPLOAD_DIR, path.basename(key)), { force: true });
  } else if (provider === "cloudinary" && isCloudinaryConfigured) {
    await cloudinary.uploader.destroy(key, { resource_type: "image", invalidate: true });
  }
};

// Delete images by URL, best effort: a storage error is logged and never
// blocks the action that triggered it (profile update, account deletion).
// Uses the upload record when there is one, otherwise works the location out
// from the URL (older uploads).
export const deleteImages = async (urls) => {
  const unique = [...new Set(urls.filter((u) => typeof u === "string" && u))];
  if (!unique.length) return;

  const records = await Upload.find({ url: { $in: unique } });
  const byUrl = new Map(records.map((r) => [r.url, r]));

  const targets = unique
    .map((url) => byUrl.get(url) || locate(url))
    .filter(Boolean);

  // A few at a time, to stay polite to Cloudinary's API.
  for (let i = 0; i < targets.length; i += 10) {
    const results = await Promise.allSettled(targets.slice(i, i + 10).map(removeStored));
    results.forEach((r) => {
      if (r.status === "rejected") console.error("Image delete failed:", r.reason?.message || r.reason);
    });
  }

  await Upload.deleteMany({ url: { $in: unique } });
};
