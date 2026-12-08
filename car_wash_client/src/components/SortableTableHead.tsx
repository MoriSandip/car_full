import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";

export type SortDirection = "asc" | "desc";

type SortableTableHeadProps = {
  label: ReactNode;
  sortKey: string;
  activeSortKey: string;
  sortDirection: SortDirection;
  onSort: (sortKey: string) => void;
  className?: string;
};

const SortableTableHead = ({
  label,
  sortKey,
  activeSortKey,
  sortDirection,
  onSort,
  className,
}: SortableTableHeadProps) => {
  const isActive = sortKey === activeSortKey;
  const Icon = isActive
    ? sortDirection === "asc"
      ? ArrowUp
      : ArrowDown
    : ArrowUpDown;

  return (
    <TableHead
      aria-sort={
        isActive
          ? sortDirection === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
      className={className}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="-ml-3 h-8 gap-2 px-3 font-semibold uppercase tracking-wide text-slate-600 hover:text-slate-950"
        onClick={() => onSort(sortKey)}
      >
        {label}
        <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      </Button>
    </TableHead>
  );
};

export default SortableTableHead;
