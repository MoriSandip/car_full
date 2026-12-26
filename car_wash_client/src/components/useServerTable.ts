import { useState } from "react";

import type { SortDirection } from "@/components/SortableTableHead";

export const DEFAULT_TABLE_PAGE_SIZE = 25;

const useServerTable = (initialSortKey: string) => {
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState(initialSortKey);
  const [sortOrder, setSortOrder] = useState<SortDirection>("desc");

  const sortByColumn = (key: string) => {
    setPage(1);
    if (key === sortBy) {
      setSortOrder((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("asc");
    }
  };

  return {
    page,
    setPage,
    sortBy,
    sortOrder,
    sortByColumn,
    pageSize: DEFAULT_TABLE_PAGE_SIZE,
  };
};

export default useServerTable;
