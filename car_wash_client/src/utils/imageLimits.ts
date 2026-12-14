export const MAX_IMAGE_UPLOAD_SIZE_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_UPLOAD_BASE64_LENGTH =
  Math.ceil((MAX_IMAGE_UPLOAD_SIZE_BYTES * 4) / 3) + 4;
export const MAX_IMAGE_UPLOAD_DATA_URL_LENGTH =
  MAX_IMAGE_UPLOAD_BASE64_LENGTH + 32;

export const getSupportedImageMimeType = (
  file: Pick<File, "name" | "type">,
) => {
  const mimeType = file.type.split(";")[0].trim().toLowerCase();
  if (mimeType === "image/jpg" || mimeType === "image/pjpeg") {
    return "image/jpeg";
  }
  if (["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
    return mimeType;
  }

  const extension = file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  return null;
};
