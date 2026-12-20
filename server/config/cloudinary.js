// Cloudinary Configuration — Images ko cloud par save karke permanent URL lene ke liye
import { v2 as cloudinary } from "cloudinary";
import dotenv from "dotenv";

dotenv.config();

const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

const isCloudinaryConfigured = Boolean(
  cloudName &&
    apiKey &&
    apiSecret &&
    !cloudName.includes("your_cloud")
);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });
}

/**
 * Image ke Buffer (RAM bytes) ko Cloudinary par upload karta hai.
 * Agar Cloudinary keys .env me set na hon, toh local testing ke liye base64 Data URL return karta hai.
 */
export async function uploadBufferToCloudinary(
  buffer,
  mimeType = "image/png",
  folder = "magic_ai"
) {
  const fallbackDataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  if (!isCloudinaryConfigured) {
    return fallbackDataUrl;
  }

  return new Promise((resolve) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "image" },
      (error, result) => {
        if (error) {
          console.warn("⚠️ Cloudinary upload failed (using inline fallback):", error.message);
          return resolve(fallbackDataUrl);
        }
        resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });
}
