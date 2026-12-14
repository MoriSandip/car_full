import { cn } from "@/lib/utils";
import ImagePreview from "@/components/ImagePreview";

type ListImageProps = {
  source: unknown;
  alt: string;
  className?: string;
};

const ListImage = ({ source, alt, className }: ListImageProps) => {
  return (
    <ImagePreview
      src={source}
      alt={alt}
      loading="lazy"
      className={cn(
        "inline-block shrink-0 rounded-lg border border-slate-200 bg-slate-50 object-cover",
        className,
      )}
    />
  );
};

export default ListImage;
