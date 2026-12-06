import { useId, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CollapsibleFilterPanelProps = {
  children: ReactNode;
  className?: string;
  hasActiveFilters?: boolean;
  title?: ReactNode;
};

const CollapsibleFilterPanel = ({
  children,
  className,
  hasActiveFilters = false,
  title,
}: CollapsibleFilterPanelProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  return (
    <div className={cn("relative mt-2 w-full space-y-3", className)}>
      <div className="flex min-h-9 items-center justify-between gap-3">
        {title ? <div className="min-w-0 flex-1">{title}</div> : null}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`${isOpen ? "Hide" : "Show"} filters${hasActiveFilters ? ", filters applied" : ""}`}
          aria-expanded={isOpen}
          aria-controls={panelId}
          title={hasActiveFilters ? "Filters applied" : "Filters"}
          onClick={() => setIsOpen((open) => !open)}
          className="relative h-9 w-9 shrink-0 text-muted-foreground"
        >
          <SlidersHorizontal className="h-4 w-4" />
          {hasActiveFilters ? (
            <span
              aria-hidden="true"
              className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary ring-2 ring-background"
            />
          ) : null}
        </Button>
      </div>
      <div
        id={panelId}
        hidden={!isOpen}
        className="w-full rounded-lg border bg-muted/20 p-3"
      >
        {children}
      </div>
    </div>
  );
};

export default CollapsibleFilterPanel;
