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
import {
  getSupportedImageMimeType,
  MAX_IMAGE_UPLOAD_SIZE_BYTES,
} from "@/utils/imageLimits";

type TImageUploadResult = {
  data: {
    url: string;
    path?: string;
  };
};

const imageUpload = async (image: File): Promise<TImageUploadResult> => {
  const confirmed = await requestApiConfirmation("uploadImage");
  if (!confirmed) {
    throw new Error("Image upload was cancelled.");
  }

  const mimeType = getSupportedImageMimeType(image);
  if (!mimeType || image.size === 0 || image.size > MAX_IMAGE_UPLOAD_SIZE_BYTES) {
    throw new Error("Choose a JPEG, PNG, or WebP image up to 15 MB.");
  }
  const token = store.getState().auth.token;
  if (!token) {
    throw new Error("Sign in before uploading an image.");
  }

  const finishRequest = beginApiRequest();
  try {
    const supportSession =
      store.getState().auth.user?.role !== "superadmin" ||
      typeof window === "undefined"
        ? null
        : window.sessionStorage.getItem(SUPPORT_SESSION_STORAGE_KEY);
    const body = new FormData();
    const uploadFile =
      image.type === mimeType
        ? image
        : new File([image], image.name || `image.${mimeType.split("/")[1]}`, {
            type: mimeType,
          });
    body.append("image", uploadFile, uploadFile.name);
    const response = await fetch(`${API_BASE_URL}/uploads/images`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        ...(isDirectApiTunnel
          ? { "ngrok-skip-browser-warning": "true" }
          : {}),
        ...(supportSession ? { "x-support-session": supportSession } : {}),
      },
      body,
    });
    const result = (await response.json().catch(() => undefined)) as
      | {
          success?: boolean;
          message?: string;
          data?: { url?: unknown; path?: unknown };
        }
      | undefined;
    if (!response.ok) {
      throw new Error(result?.message || "Image upload failed.");
    }

    const imageUrl = result?.data?.url;
    if (
      !result?.success ||
      typeof imageUrl !== "string" ||
      !imageUrl.trim()
    ) {
      throw new Error(result?.message || "Image upload failed.");
    }

    return {
      data: {
        url: imageUrl,
        path:
          typeof result.data?.path === "string" ? result.data.path : undefined,
      },
    };
  } finally {
    finishRequest();
  }
};

export default imageUpload;
