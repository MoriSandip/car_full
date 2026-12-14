import { API_BASE_URL } from "@/redux/api/baseApi";

const isHttpUrl = (value: string) => /^https?:\/\//i.test(value);

const getConfiguredApiOrigin = () => {
  if (!isHttpUrl(API_BASE_URL)) return "";
  return new URL(API_BASE_URL).origin;
};

export const resolveImageSource = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) {
      const source = resolveImageSource(item);
      if (source) return source;
    }
    return "";
  }
  if (value && typeof value === "object") {
    const image = value as {
      url?: unknown;
      secure_url?: unknown;
      imageUrl?: unknown;
      src?: unknown;
      uri?: unknown;
    };
    return resolveImageSource(
      image.url ?? image.secure_url ?? image.imageUrl ?? image.src ?? image.uri,
    );
  }
  return "";
};

export const resolveImageUrl = (value: unknown): string => {
  const source = resolveImageSource(value);
  if (
    !source ||
    /^(?:data:|blob:|file:)/i.test(source)
  ) {
    return source;
  }

  const apiOrigin = getConfiguredApiOrigin();
  if (isHttpUrl(source)) {
    try {
      const url = new URL(source);
      const imagePath = url.pathname.replace(
        /^\/api\/v\d+(?=\/uploads\/images(?:\/|$))/i,
        "",
      );
      const isLocalHost = ["localhost", "127.0.0.1", "10.0.2.2"].includes(
        url.hostname,
      );
      if (isLocalHost && imagePath.startsWith("/uploads/images/")) {
        const pathWithSuffix = `${imagePath}${url.search}${url.hash}`;
        if (apiOrigin) return new URL(pathWithSuffix, apiOrigin).toString();
        const apiPath = API_BASE_URL.startsWith("/")
          ? API_BASE_URL.replace(/\/+$/, "")
          : "";
        return `${apiPath}${pathWithSuffix}`;
      }
      if (imagePath !== url.pathname) url.pathname = imagePath;
      return url.toString();
    } catch {
      return source;
    }
  }

  if (source.startsWith("//")) {
    return `${typeof window === "undefined" ? "https:" : window.location.protocol}${source}`;
  }

  const imagePath = source
    .replace(/\\/g, "/")
    .replace(/^\/?api\/v\d+(?=\/uploads\/images(?:\/|$))/i, "");
  const rootedPath = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  if (apiOrigin) return new URL(rootedPath, apiOrigin).toString();
  const apiPath = API_BASE_URL.startsWith("/")
    ? API_BASE_URL.replace(/\/+$/, "")
    : "";
  return `${apiPath}${rootedPath}`;
};
