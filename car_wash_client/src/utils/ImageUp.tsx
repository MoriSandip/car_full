import {
  beginApiRequest,
  requestApiConfirmation,
} from "@/redux/api/requestUi";
import {
  API_BASE_URL,
  isDirectApiTunnel,
  SUPPORT_SESSION_STORAGE_KEY,
} from "@/redux/api/baseApi";
import { store } from "@/redux/store";
import { MAX_IMAGE_UPLOAD_SIZE_BYTES } from "@/utils/imageLimits";

type TImageUploadResult = {
  data: {
    url: string;
  };
};

const imageUpload = async (image: File): Promise<TImageUploadResult> => {
  const confirmed = await requestApiConfirmation("uploadImage");
  if (!confirmed) {
    throw new Error("Image upload was cancelled.");
  }

  if (
    !["image/jpeg", "image/png", "image/webp"].includes(image.type) ||
    image.size === 0 ||
    image.size > MAX_IMAGE_UPLOAD_SIZE_BYTES
  ) {
    throw new Error("Choose a JPEG, PNG, or WebP image up to 15 MB.");
  }
  const token = store.getState().auth.token;
  if (!token) {
    throw new Error("Sign in before uploading an image.");
  }

  const bytes = new Uint8Array(await image.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }

  const finishRequest = beginApiRequest();
  try {
    const supportSession =
      store.getState().auth.user?.role !== "superadmin" ||
      typeof window === "undefined"
        ? null
        : window.sessionStorage.getItem(SUPPORT_SESSION_STORAGE_KEY);
    const response = await fetch(`${API_BASE_URL}/uploads/images`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...(isDirectApiTunnel
          ? { "ngrok-skip-browser-warning": "true" }
          : {}),
        ...(supportSession ? { "x-support-session": supportSession } : {}),
      },
      body: JSON.stringify({
        image: btoa(binary),
        mimeType: image.type,
      }),
    });
    if (!response.ok) {
      const error = (await response.json()) as { message?: string };
      throw new Error(error.message || "Image upload failed.");
    }

    const result = (await response.json()) as {
      success?: boolean;
      message?: string;
      data?: { url?: unknown };
    };
    const imageUrl = result.data?.url;
    if (
      !result.success ||
      typeof imageUrl !== "string" ||
      !imageUrl.trim()
    ) {
      throw new Error(result.message || "Image upload failed.");
    }

    return { data: { url: imageUrl } };
  } finally {
    finishRequest();
  }
};

export default imageUpload;
