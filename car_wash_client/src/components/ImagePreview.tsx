import { useState } from "react";
import type { ImgHTMLAttributes } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveImageUrl } from "@/utils/imageUrl";

type ImagePreviewProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: unknown;
};

const ImagePreview = ({
  src,
  alt,
  className,
  style,
  onError,
  ...props
}: ImagePreviewProps) => {
  const resolvedSource = resolveImageUrl(src);
  const [failedSource, setFailedSource] = useState("");

  if (!resolvedSource || failedSource === resolvedSource) {
    return (
      <span
        role="img"
        aria-label={alt || "Image unavailable"}
        className={cn(
          "inline-flex items-center justify-center bg-slate-50 text-slate-400",
          className,
        )}
        style={{
          ...style,
          width: style?.width ?? props.width,
          height: style?.height ?? props.height,
        }}
      >
        <ImageOff className="h-5 w-5" aria-hidden="true" />
      </span>
    );
  }

  return (
    <img
      {...props}
      src={resolvedSource}
      alt={alt}
      className={className}
      style={style}
      onError={(event) => {
        setFailedSource(resolvedSource);
        onError?.(event);
      }}
    />
  );
};

export default ImagePreview;
