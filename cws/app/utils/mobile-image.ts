import type { Asset, PhotoQuality } from 'react-native-image-picker';
import { API_BASE_URL } from '../config/api';

export type SupportedImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';
export const MAX_IMAGE_UPLOAD_SIZE_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_UPLOAD_BASE64_LENGTH =
  Math.ceil((MAX_IMAGE_UPLOAD_SIZE_BYTES * 4) / 3) + 4;
export const MAX_IMAGE_UPLOAD_DATA_URL_LENGTH =
  MAX_IMAGE_UPLOAD_BASE64_LENGTH + 32;

export type NormalizedImageAsset = Asset & {
  base64: string;
  type: SupportedImageMimeType;
};

const MIME_EXTENSION: Record<SupportedImageMimeType, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const getApiOrigin = () => API_BASE_URL.replace(/\/api\/v\d+\/?$/i, '');

export const resolveMobileImageUri = (value?: string | null) => {
  const source = value?.trim() || '';
  if (!source || /^(?:data:|file:|content:|ph:)/i.test(source)) return source;

  const apiOrigin = getApiOrigin();
  if (/^https?:\/\//i.test(source)) {
    try {
      const url = new URL(source);
      const imagePath = url.pathname.replace(
        /^\/api\/v\d+(?=\/uploads\/images(?:\/|$))/i,
        '',
      );
      const isLocalHost = ['localhost', '127.0.0.1', '10.0.2.2'].includes(
        url.hostname,
      );
      if (
        apiOrigin &&
        isLocalHost &&
        imagePath.startsWith('/uploads/images/')
      ) {
        return new URL(
          `${imagePath}${url.search}${url.hash}`,
          apiOrigin,
        ).toString();
      }
      if (imagePath !== url.pathname) {
        return `${url.origin}${imagePath}${url.search}${url.hash}`;
      }
    } catch {
      return source;
    }
    return source;
  }

  if (source.startsWith('//')) {
    return `${apiOrigin.startsWith('https:') ? 'https:' : 'http:'}${source}`;
  }
  if (!apiOrigin) return source;

  const imagePath = source
    .replace(/\\/g, '/')
    .replace(/^\/?api\/v\d+(?=\/uploads\/images(?:\/|$))/i, '');
  return new URL(imagePath.startsWith('/') ? imagePath : `/${imagePath}`, apiOrigin)
    .toString();
};

export const describeImageAsset = (asset?: Asset) => {
  if (!asset) return 'The picker returned no image asset.';

  const uriScheme =
    /^([a-z][a-z0-9+.-]*):/i.exec(asset.uri || '')?.[1] || 'missing';
  const fileExtension =
    /\.([a-z0-9]+)(?:[?#].*)?$/i
      .exec(asset.fileName || asset.uri || '')?.[1]
      ?.toLowerCase() || 'missing';
  const dimensions =
    asset.width && asset.height ? `${asset.width}x${asset.height}` : 'missing';
  const dataLength = asset.base64?.trim().length || 0;

  return [
    `Picker details: MIME=${asset.type || 'missing'}`,
    `base64=${dataLength ? `present (${dataLength} chars)` : 'missing'}`,
    `URI scheme=${uriScheme}`,
    `extension=${fileExtension}`,
    `dimensions=${dimensions}`,
    `fileSize=${asset.fileSize ?? 'missing'}`,
  ].join('; ');
};

export const photoPickerOptions = (
  quality: PhotoQuality,
  maxDimension: number,
  includeBase64 = true,
) => ({
  mediaType: 'photo' as const,
  selectionLimit: 1,
  includeBase64,
  quality,
  maxWidth: maxDimension,
  maxHeight: maxDimension,
  assetRepresentationMode: 'compatible' as const,
});

export const getImageUploadDescriptor = (asset: Asset) => {
  const uri = asset.uri?.trim() || '';
  if (!uri) {
    throw new Error(
      `The picker returned no image URI. ${describeImageAsset(asset)}`,
    );
  }
  if (
    asset.fileSize !== undefined &&
    asset.fileSize > MAX_IMAGE_UPLOAD_SIZE_BYTES
  ) {
    throw new Error('Image must be 15 MB or smaller.');
  }
  if (asset.fileSize === 0) {
    throw new Error('The selected image file is empty.');
  }

  const type =
    normalizeMimeType(asset.type) ||
    mimeTypeFromSignature(asset.base64 || '') ||
    mimeTypeFromFileName(asset);
  if (!type) {
    throw new Error(
      `The picker returned an unsupported image format. Use JPEG, PNG, or WebP. ${describeImageAsset(
        asset,
      )}`,
    );
  }

  const suppliedName = (asset.fileName || uri.split('/').pop() || 'image')
    .split(/[?#]/)[0]
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.[^.]+$/, '');
  const name = `${suppliedName || 'image'}${MIME_EXTENSION[type]}`;
  return { uri, name, type };
};

export const createImageUploadFormData = (asset: Asset) => {
  const descriptor = getImageUploadDescriptor(asset);
  const formData = new FormData();
  formData.append('image', descriptor);
  return formData;
};

const normalizeMimeType = (value?: string): SupportedImageMimeType | null => {
  const mimeType = value?.split(';')[0].trim().toLowerCase();
  if (mimeType === 'image/jpg' || mimeType === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (
    mimeType === 'image/jpeg' ||
    mimeType === 'image/png' ||
    mimeType === 'image/webp'
  ) {
    return mimeType;
  }
  return null;
};

const mimeTypeFromSignature = (
  base64: string,
): SupportedImageMimeType | null => {
  if (base64.startsWith('/9j/')) return 'image/jpeg';
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png';
  return null;
};

const mimeTypeFromFileName = (asset: Asset): SupportedImageMimeType | null => {
  const fileName = asset.fileName || asset.uri || '';
  const extension = fileName
    .match(/\.([a-z0-9]+)(?:[?#].*)?$/i)?.[1]
    ?.toLowerCase();

  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'png') return 'image/png';
  if (extension === 'webp') return 'image/webp';
  return null;
};

export const normalizeImageAsset = (asset: Asset): NormalizedImageAsset => {
  let base64 = asset.base64?.trim() || '';
  let embeddedMimeType: string | undefined;

  if (base64.startsWith('data:')) {
    const commaIndex = base64.indexOf(',');
    const header = commaIndex < 0 ? '' : base64.slice(0, commaIndex);
    embeddedMimeType = /^data:(image\/[^;]+);base64$/i.exec(header)?.[1];
    base64 = commaIndex < 0 ? '' : base64.slice(commaIndex + 1);
  }
  base64 = base64.replace(/\s/g, '');

  if (!base64) {
    throw new Error(
      `The picker returned no image bytes. ${describeImageAsset(asset)}`,
    );
  }

  const type =
    mimeTypeFromSignature(base64) ||
    normalizeMimeType(embeddedMimeType) ||
    normalizeMimeType(asset.type) ||
    mimeTypeFromFileName(asset);
  if (!type) {
    throw new Error(
      `The picker returned an unsupported image format. Use JPEG, PNG, or WebP. ${describeImageAsset(
        asset,
      )}`,
    );
  }

  return { ...asset, base64, type };
};

export const imageDataUrl = (asset: Asset) => {
  const normalized = normalizeImageAsset(asset);
  return `data:${normalized.type};base64,${normalized.base64}`;
};
