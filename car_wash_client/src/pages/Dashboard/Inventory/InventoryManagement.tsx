import { FormEvent, useEffect, useMemo, useState } from "react";
import { Ban, Download, PackageCheck, PackagePlus, Pencil, Plus, RefreshCw, Search, Truck } from "lucide-react";
import { toast } from "sonner";
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import { Button } from "@/components/ui/button";
import { CompanyFeatureGate } from "@/components/layout/CompanyFeatureGate";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import RequestSoftDeleteAction from "@/components/layout/RequestSoftDeleteAction";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGetSocietiesQuery } from "@/redux/features/society/societyApi";
import { isDecimalInput } from "@/utils/decimalInput";
import {
  inventoryUnits,
  type InventoryItem,
  type InventoryPurchaseOrder,
  type InventorySupplier,
  useAdjustInventoryStockMutation,
  useCancelInventoryOrderMutation,
  useCreateInventoryItemMutation,
  useCreateInventoryOrderMutation,
  useCreateInventorySupplierMutation,
  useGetInventoryItemsQuery,
  useGetInventoryLedgerQuery,
  useGetInventoryOrdersQuery,
  useGetInventoryStockQuery,
  useGetInventorySuppliersQuery,
  useGetInventorySuppliersPageQuery,
  useLazyGetInventoryStockQuery,
  usePlaceInventoryOrderMutation,
  useReceiveInventoryOrderMutation,
  useUpdateInventoryItemMutation,
  useUpdateInventorySupplierMutation,
} from "@/redux/features/inventory/inventoryApi";

type SocietyOption = { _id: string; name: string; status?: string; isDeleted?: boolean };
type ItemForm = {
  sku: string;
  name: string;
  category: string;
  unit: (typeof inventoryUnits)[number];
  defaultUnitCost: string;
  reorderLevel: string;
  isActive: boolean;
};
type SupplierForm = {
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  isActive: boolean;
};
type OrderLineForm = { itemId: string; quantity: string; unitCost: string };
type StockForm = {
  itemId: string;
  type: "Receipt" | "Consumption" | "Adjustment";
  quantity: string;
  unitCost: string;
  note: string;
};
type CsvCell = string | number | null | undefined;

const emptyItem: ItemForm = {
  sku: "",
  name: "",
  category: "",
  unit: "piece",
  defaultUnitCost: "0",
  reorderLevel: "0",
  isActive: true,
};
const emptySupplier: SupplierForm = {
  name: "",
  contactName: "",
  phone: "",
  email: "",
  address: "",
  isActive: true,
};
const newOrderLine = (): OrderLineForm => ({
  itemId: "",
  quantity: "1",
  unitCost: "0",
});
const emptyStockForm: StockForm = {
  itemId: "",
  type: "Consumption",
  quantity: "",
  unitCost: "",
  note: "",
};

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

const csvValue = (value: CsvCell) => {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};

const downloadCsv = (filename: string, rows: CsvCell[][]) => {
  const csv = `\uFEFF${rows.map((row) => row.map(csvValue).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

const errorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (typeof data === "object" && data !== null && "message" in data) {
      if (typeof data.message === "string") return data.message;
    }
  }
  return error instanceof Error ? error.message : "Inventory operation failed.";
};

const extractArray = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  if (typeof value !== "object" || value === null) return [];
  const record = value as Record<string, unknown>;
  for (const key of ["data", "result", "results", "items"]) {
    const candidate = record[key];
    if (Array.isArray(candidate)) return candidate;
    if (candidate && typeof candidate === "object") {
      const nested = extractArray(candidate);
      if (nested.length) return nested;
    }
  }
  return [];
};

const isSociety = (value: unknown): value is SocietyOption =>
  typeof value === "object" &&
  value !== null &&
  "_id" in value &&
  "name" in value &&
  typeof value._id === "string" &&
  typeof value.name === "string";

const referenceLabel = (
  value: string | { name?: string } | undefined,
  fallback: string,
) => (typeof value === "object" && value?.name ? value.name : fallback);

const dateOnly = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString("en-IN") : "—";

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <p className="mt-2 text-2xl font-bold tabular-nums">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  );
}

export default function InventoryManagement() {
  const stockTable = useServerTable("name");
  const orderTable = useServerTable("createdAt");
  const supplierTable = useServerTable("name");
  const ledgerTable = useServerTable("createdAt");
  const [section, setSection] = useState("stock");
  const [societyId, setSocietyId] = useState("");
  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [itemForm, setItemForm] = useState<ItemForm>(emptyItem);
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<InventorySupplier | null>(null);
  const [supplierForm, setSupplierForm] = useState<SupplierForm>(emptySupplier);
  const [stockDialogOpen, setStockDialogOpen] = useState(false);
  const [stockForm, setStockForm] = useState<StockForm>(emptyStockForm);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [orderSupplierId, setOrderSupplierId] = useState("");
  const [expectedAt, setExpectedAt] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [orderLines, setOrderLines] = useState<OrderLineForm[]>([newOrderLine()]);
  const [receiveTarget, setReceiveTarget] = useState<InventoryPurchaseOrder | null>(null);
  const [receiveQuantities, setReceiveQuantities] = useState<Record<string, string>>({});
  const [itemSearch, setItemSearch] = useState("");
  const [orderStatus, setOrderStatus] = useState<
    InventoryPurchaseOrder["status"] | "All"
  >("All");
  const [ledgerItemId, setLedgerItemId] = useState("");

  const societiesQuery = useGetSocietiesQuery();
  const verifiedSocieties = useMemo(
    () =>
      extractArray(societiesQuery.data)
        .filter(isSociety)
        .filter((society) => society.status === "VERIFIED" && society.isDeleted !== true),
    [societiesQuery.data],
  );
  useEffect(() => {
    if (!societyId && verifiedSocieties[0]) setSocietyId(verifiedSocieties[0]._id);
  }, [societyId, verifiedSocieties]);

  const itemsQuery = useGetInventoryItemsQuery();
  const suppliersQuery = useGetInventorySuppliersQuery();
  const supplierListQuery = useGetInventorySuppliersPageQuery({
    page: supplierTable.page,
    limit: supplierTable.pageSize,
    sortBy: supplierTable.sortBy,
    sortOrder: supplierTable.sortOrder,
  });
  const stockQuery = useGetInventoryStockQuery(
    {
      societyId,
      search: itemSearch.trim() || undefined,
      page: stockTable.page,
      limit: stockTable.pageSize,
      sortBy: stockTable.sortBy,
      sortOrder: stockTable.sortOrder,
    },
    { skip: !societyId },
  );
  const ordersQuery = useGetInventoryOrdersQuery(
    {
      societyId,
      status: orderStatus === "All" ? undefined : orderStatus,
      page: orderTable.page,
      limit: orderTable.pageSize,
      sortBy: orderTable.sortBy,
      sortOrder: orderTable.sortOrder,
    },
    { skip: !societyId },
  );
  const ledgerQuery = useGetInventoryLedgerQuery(
    {
      societyId,
      itemId: ledgerItemId || undefined,
      page: ledgerTable.page,
      limit: ledgerTable.pageSize,
      sortBy: ledgerTable.sortBy,
      sortOrder: ledgerTable.sortOrder,
    },
    { skip: !societyId },
  );

  const [createItem] = useCreateInventoryItemMutation();
  const [updateItem] = useUpdateInventoryItemMutation();
  const [createSupplier] = useCreateInventorySupplierMutation();
  const [updateSupplier] = useUpdateInventorySupplierMutation();
  const [adjustStock] = useAdjustInventoryStockMutation();
  const [createOrder] = useCreateInventoryOrderMutation();
  const [placeOrder] = usePlaceInventoryOrderMutation();
  const [receiveOrder] = useReceiveInventoryOrderMutation();
  const [cancelOrder] = useCancelInventoryOrderMutation();
  const [loadStockExport, stockExportState] = useLazyGetInventoryStockQuery();

  const items = itemsQuery.data?.data ?? [];
  const activeItems = items.filter((item) => item.isActive);
  const suppliers = suppliersQuery.data?.data ?? [];
  const activeSuppliers = suppliers.filter((supplier) => supplier.isActive);
  const stockResponse = stockQuery.data?.data;
  const stockRows = stockResponse?.data ?? [];
  const orderResponse = ordersQuery.data?.data;
  const orders = orderResponse?.data ?? [];
  const supplierListResponse = supplierListQuery.data?.data;
  const supplierRows = supplierListResponse?.data ?? [];
  const ledgerResponse = ledgerQuery.data?.data;
  const ledgerEntries = ledgerResponse?.data ?? [];

  const resetItemDialog = () => {
    setSelectedItem(null);
    setItemForm(emptyItem);
    setItemDialogOpen(false);
  };
  const openNewItem = () => {
    setSelectedItem(null);
    setItemForm(emptyItem);
    setItemDialogOpen(true);
  };
  const openEditItem = (item: InventoryItem) => {
    setSelectedItem(item);
    setItemForm({
      sku: item.sku,
      name: item.name,
      category: item.category,
      unit: item.unit,
      defaultUnitCost: String(item.defaultUnitCost),
      reorderLevel: String(item.reorderLevel),
      isActive: item.isActive,
    });
    setItemDialogOpen(true);
  };
  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = {
      sku: itemForm.sku.trim(),
      name: itemForm.name.trim(),
      category: itemForm.category.trim(),
      unit: itemForm.unit,
      defaultUnitCost: Number(itemForm.defaultUnitCost),
      reorderLevel: Number(itemForm.reorderLevel),
    };
    try {
      if (selectedItem) {
        await updateItem({
          id: selectedItem._id,
          body: { ...payload, isActive: itemForm.isActive },
        }).unwrap();
        toast.success("Inventory item updated.");
      } else {
        await createItem(payload).unwrap();
        toast.success("Inventory item created.");
      }
      resetItemDialog();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const openNewSupplier = () => {
    setSelectedSupplier(null);
    setSupplierForm(emptySupplier);
    setSupplierDialogOpen(true);
  };
  const openEditSupplier = (supplier: InventorySupplier) => {
    setSelectedSupplier(supplier);
    setSupplierForm({
      name: supplier.name,
      contactName: supplier.contactName || "",
      phone: supplier.phone || "",
      email: supplier.email || "",
      address: supplier.address || "",
      isActive: supplier.isActive,
    });
    setSupplierDialogOpen(true);
  };
  const saveSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = {
      name: supplierForm.name.trim(),
      contactName: supplierForm.contactName.trim(),
      phone: supplierForm.phone.trim(),
      email: supplierForm.email.trim(),
      address: supplierForm.address.trim(),
    };
    try {
      if (selectedSupplier) {
        await updateSupplier({
          id: selectedSupplier._id,
          body: { ...payload, isActive: supplierForm.isActive },
        }).unwrap();
        toast.success("Supplier updated.");
      } else {
        await createSupplier(payload).unwrap();
        toast.success("Supplier created.");
      }
      setSupplierDialogOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const saveStockTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!societyId) return;
    try {
      await adjustStock({
        societyId,
        itemId: stockForm.itemId,
        type: stockForm.type,
        quantity: Number(stockForm.quantity),
        unitCost: stockForm.unitCost ? Number(stockForm.unitCost) : undefined,
        note: stockForm.note.trim(),
      }).unwrap();
      toast.success("Stock transaction recorded.");
      setStockDialogOpen(false);
      setStockForm(emptyStockForm);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const openOrderDialog = () => {
    setOrderSupplierId(activeSuppliers[0]?._id ?? "");
    setExpectedAt("");
    setOrderNotes("");
    setOrderLines([newOrderLine()]);
    setOrderDialogOpen(true);
  };
  const setOrderLine = (index: number, patch: Partial<OrderLineForm>) => {
    setOrderLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line,
      ),
    );
  };
  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!societyId) return;
    try {
      await createOrder({
        societyId,
        supplierId: orderSupplierId,
        expectedAt: expectedAt || undefined,
        notes: orderNotes.trim(),
        lines: orderLines.map((line) => ({
          itemId: line.itemId,
          quantity: Number(line.quantity),
          unitCost: Number(line.unitCost),
        })),
      }).unwrap();
      toast.success("Draft purchase order created.");
      setOrderDialogOpen(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const openReceiveDialog = (order: InventoryPurchaseOrder) => {
    setReceiveTarget(order);
    setReceiveQuantities(
      Object.fromEntries(
        order.lines
          .filter((line) => line.orderedQuantity > line.receivedQuantity)
          .map((line) => [
            line.itemId,
            String(line.orderedQuantity - line.receivedQuantity),
          ]),
      ),
    );
  };
  const submitReceipt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!receiveTarget) return;
    const lines = receiveTarget.lines
      .map((line) => ({
        itemId: line.itemId,
        quantity: Number(receiveQuantities[line.itemId] || 0),
      }))
      .filter((line) => line.quantity > 0);
    if (!lines.length) {
      toast.error("Enter at least one received quantity.");
      return;
    }
    try {
      await receiveOrder({ id: receiveTarget._id, lines }).unwrap();
      toast.success("Received quantities added to society stock.");
      setReceiveTarget(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const refreshInventory = () => {
    void Promise.all([
      societiesQuery.refetch(),
      itemsQuery.refetch(),
      suppliersQuery.refetch(),
      supplierListQuery.refetch(),
      ...(societyId
        ? [stockQuery.refetch(), ordersQuery.refetch(), ledgerQuery.refetch()]
        : []),
    ]);
  };

  const exportStock = async () => {
    if (!stockResponse) return;
    try {
      const response = await loadStockExport({
        societyId,
        search: itemSearch.trim() || undefined,
      }).unwrap();
      downloadCsv(`inventory-stock-${societyId}.csv`, [
        ["SKU", "Item", "Category", "Quantity", "Unit", "Reorder level", "Average cost", "Stock value", "Status"],
        ...response.data.data.map((row) => [
          row.sku,
          row.name,
          row.category,
          row.quantity,
          row.unit,
          row.reorderLevel,
          row.averageUnitCost,
          row.stockValue,
          row.lowStock ? "Low stock" : row.isActive ? "In stock" : "Inactive",
        ]),
      ]);
      toast.success("Stock report exported.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const exportLedger = () => {
    if (!ledgerResponse) return;
    downloadCsv(`inventory-ledger-${societyId}-page-${ledgerTable.page}.csv`, [
      ["Date", "Item", "Transaction", "Quantity change", "Before", "After", "Unit cost", "Note"],
      ...ledgerEntries.map((entry) => [
        entry.createdAt,
        entry.itemId !== null && typeof entry.itemId === "object"
          ? `${entry.itemId.sku ?? ""} ${entry.itemId.name ?? ""}`
          : "",
        entry.type,
        entry.quantityDelta,
        entry.quantityBefore,
        entry.quantityAfter,
        entry.unitCost,
        entry.note,
      ]),
    ]);
    toast.success("Ledger page exported.");
  };

  const selectSociety = (nextSocietyId: string) => {
    setSocietyId(nextSocietyId);
    stockTable.setPage(1);
    orderTable.setPage(1);
    ledgerTable.setPage(1);
  };
  const selectOrderStatus = (value: string) => {
    setOrderStatus(value as InventoryPurchaseOrder["status"] | "All");
    orderTable.setPage(1);
  };
  const selectLedgerItem = (value: string) => {
    setLedgerItemId(value === "all" ? "" : value);
    ledgerTable.setPage(1);
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory Management</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Society-wise consumables, stock movements, suppliers and procurement.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Stock location
            <Select value={societyId} onValueChange={selectSociety}>
              <SelectTrigger className="min-w-52 bg-white">
                <SelectValue placeholder="Choose a verified society" />
              </SelectTrigger>
              <SelectContent>
                {verifiedSocieties.map((society) => (
                  <SelectItem key={society._id} value={society._id}>
                    {society.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <Button
            type="button"
            variant="outline"
            onClick={refreshInventory}
            disabled={
              societiesQuery.isFetching ||
              itemsQuery.isFetching ||
              suppliersQuery.isFetching ||
              stockQuery.isFetching
            }
            className="self-end"
          >
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </header>

      {societiesQuery.isError ? (
        <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
          Could not load societies.
        </p>
      ) : null}
      {itemsQuery.isError || suppliersQuery.isError ? (
        <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
          Could not load inventory catalog or suppliers.
        </p>
      ) : null}
      {!verifiedSocieties.length && !societiesQuery.isLoading ? (
        <p className="rounded-md border bg-white p-5 text-sm text-muted-foreground">
          Verify a society before managing its inventory.
        </p>
      ) : null}

      {stockResponse ? (
        <section className="counter-card-grid">
          <Metric
            label="Active items"
            value={stockResponse.summary.itemCount}
            detail="Catalog items available for stock operations"
          />
          <Metric
            label="Low stock"
            value={stockResponse.summary.lowStockCount}
            detail="At or below configured reorder level"
          />
          <Metric
            label="Estimated stock value"
            value={money(stockResponse.summary.totalStockValue)}
            detail="Quantity × weighted average unit cost"
          />
        </section>
      ) : null}

      {stockResponse?.summary.lowStockCount ? (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {stockResponse.summary.lowStockCount} item(s) are at or below reorder level for this society.
        </div>
      ) : null}

      <Tabs value={section} onValueChange={setSection}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="stock">Stock & Items</TabsTrigger>
          <TabsTrigger value="orders">Purchase Orders</TabsTrigger>
          <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
          <TabsTrigger value="ledger">Stock Ledger</TabsTrigger>
        </TabsList>

        <TabsContent value="stock" className="space-y-4">
          <Card>
            <CardContent>
              <CollapsibleFilterPanel
                className="mb-4"
                title={
                  <div className="flex w-full flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle>Consumables & stock</CardTitle>
                      <CardDescription>
                        Balances are tracked separately for each verified society.
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <CompanyFeatureGate feature="dataImportExport">
                        <Button type="button" variant="outline" onClick={() => void exportStock()} disabled={!stockResponse || stockExportState.isLoading}>
                          <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                          Export stock CSV
                        </Button>
                      </CompanyFeatureGate>
                      <SupportWriteAction>
                        <Button type="button" variant="outline" onClick={() => {
                          setStockForm(emptyStockForm);
                          setStockDialogOpen(true);
                        }} disabled={!societyId || !activeItems.length}>
                          <PackagePlus className="mr-2 h-4 w-4" aria-hidden="true" />
                          Stock transaction
                        </Button>
                        <Button type="button" onClick={openNewItem}>
                          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                          Add item
                        </Button>
                      </SupportWriteAction>
                    </div>
                  </div>
                }
                hasActiveFilters={Boolean(itemSearch.trim())}
              >
                <label className="flex items-center gap-2 px-1">
                  <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span className="sr-only">Search inventory items</span>
                  <input
                    type="search"
                    value={itemSearch}
                    onChange={(event) => {
                      setItemSearch(event.target.value);
                      stockTable.setPage(1);
                    }}
                    placeholder="Search SKU, item or category"
                    className="h-10 w-full bg-transparent text-sm outline-none"
                  />
                </label>
              </CollapsibleFilterPanel>
              <div className="overflow-x-auto">
                <table className="list-table w-full min-w-max">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <SortableTableHead label="SKU" sortKey="sku" activeSortKey={stockTable.sortBy} sortDirection={stockTable.sortOrder} onSort={stockTable.sortByColumn} />
                      <SortableTableHead label="Item" sortKey="name" activeSortKey={stockTable.sortBy} sortDirection={stockTable.sortOrder} onSort={stockTable.sortByColumn} />
                      <SortableTableHead label="Category" sortKey="category" activeSortKey={stockTable.sortBy} sortDirection={stockTable.sortOrder} onSort={stockTable.sortByColumn} />
                      <SortableTableHead label="On hand" sortKey="quantity" activeSortKey={stockTable.sortBy} sortDirection={stockTable.sortOrder} onSort={stockTable.sortByColumn} />
                      <SortableTableHead label="Unit" sortKey="unit" activeSortKey={stockTable.sortBy} sortDirection={stockTable.sortOrder} onSort={stockTable.sortByColumn} />
                      <SortableTableHead label="Reorder at" sortKey="reorderLevel" activeSortKey={stockTable.sortBy} sortDirection={stockTable.sortOrder} onSort={stockTable.sortByColumn} />
                      <SortableTableHead label="Avg. cost" sortKey="averageUnitCost" activeSortKey={stockTable.sortBy} sortDirection={stockTable.sortOrder} onSort={stockTable.sortByColumn} />
                      <SortableTableHead label="Stock value" sortKey="stockValue" activeSortKey={stockTable.sortBy} sortDirection={stockTable.sortOrder} onSort={stockTable.sortByColumn} />
                      <SortableTableHead label="Status" sortKey="status" activeSortKey={stockTable.sortBy} sortDirection={stockTable.sortOrder} onSort={stockTable.sortByColumn} />
                      <th className="px-3 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockQuery.isLoading ? (
                      <tr><td className="px-3 py-8 text-center text-muted-foreground" colSpan={10}>Loading stock…</td></tr>
                    ) : stockRows.length ? (
                      stockRows.map((item) => (
                        <tr key={item.itemId} className="border-b last:border-0">
                          <td className="px-3 py-3 font-mono text-xs">{item.sku}</td>
                          <td className="px-3 py-3 font-medium">{item.name}</td>
                          <td className="px-3 py-3">{item.category}</td>
                          <td className="px-3 py-3 tabular-nums">{item.quantity}</td>
                          <td className="px-3 py-3">{item.unit}</td>
                          <td className="px-3 py-3 tabular-nums">{item.reorderLevel}</td>
                          <td className="px-3 py-3">{money(item.averageUnitCost)}</td>
                          <td className="px-3 py-3">{money(item.stockValue)}</td>
                          <td className="px-3 py-3">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                              !item.isActive
                                ? "bg-slate-100 text-slate-600"
                                : item.lowStock
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-800"
                            }`}>
                              {!item.isActive ? "Inactive" : item.lowStock ? "Low stock" : "In stock"}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <SupportWriteAction>
                              <IconActionButton label={`Edit ${item.name}`} onClick={() => openEditItem(item)}>
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </IconActionButton>
                            </SupportWriteAction>
                            <RequestSoftDeleteAction
                              targetType="inventory-item"
                              targetId={item.itemId}
                              recordLabel={item.name}
                            />
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr><td className="px-3 py-8 text-center text-muted-foreground" colSpan={10}>{itemSearch ? "No items match this search." : "No inventory items yet. Add items to start tracking stock."}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <ListPagination
                page={stockTable.page}
                totalPages={Math.max(1, stockResponse?.meta?.totalPages ?? 1)}
                totalItems={stockResponse?.meta?.total ?? stockRows.length}
                pageSize={stockTable.pageSize}
                isLoading={stockQuery.isFetching}
                itemLabel="stock items"
                onPageChange={stockTable.setPage}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="orders" className="space-y-4">
          <Card>
            <CardHeader>
              <CollapsibleFilterPanel
                title={
                  <div className="flex w-full flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle>Purchase management</CardTitle>
                      <CardDescription>
                        Draft orders can be placed, partially received, or cancelled before receipt.
                      </CardDescription>
                    </div>
                    <SupportWriteAction>
                  <Button type="button" onClick={openOrderDialog} disabled={!societyId || !activeSuppliers.length || !activeItems.length}>
                    <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                    Create purchase order
                  </Button>
                    </SupportWriteAction>
                  </div>
                }
                hasActiveFilters={orderStatus !== "All"}
              >
                <Select value={orderStatus} onValueChange={selectOrderStatus}>
                  <SelectTrigger className="w-44 bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All order statuses</SelectItem>
                    <SelectItem value="Draft">Draft</SelectItem>
                    <SelectItem value="Ordered">Ordered</SelectItem>
                    <SelectItem value="PartiallyReceived">Partially received</SelectItem>
                    <SelectItem value="Received">Received</SelectItem>
                    <SelectItem value="Cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </CollapsibleFilterPanel>
            </CardHeader>
            <CardContent>
              {!activeSuppliers.length ? (
                <p className="mb-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                  Add an active supplier before creating purchase orders.
                </p>
              ) : null}
              <div className="overflow-x-auto">
                <table className="list-table w-full min-w-max">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <SortableTableHead label="Order" sortKey="orderNumber" activeSortKey={orderTable.sortBy} sortDirection={orderTable.sortOrder} onSort={orderTable.sortByColumn} />
                      <SortableTableHead label="Supplier" sortKey="supplierName" activeSortKey={orderTable.sortBy} sortDirection={orderTable.sortOrder} onSort={orderTable.sortByColumn} />
                      <SortableTableHead label="Created" sortKey="createdAt" activeSortKey={orderTable.sortBy} sortDirection={orderTable.sortOrder} onSort={orderTable.sortByColumn} />
                      <SortableTableHead label="Expected" sortKey="expectedAt" activeSortKey={orderTable.sortBy} sortDirection={orderTable.sortOrder} onSort={orderTable.sortByColumn} />
                      <SortableTableHead label="Items" sortKey="itemCount" activeSortKey={orderTable.sortBy} sortDirection={orderTable.sortOrder} onSort={orderTable.sortByColumn} />
                      <SortableTableHead label="Total" sortKey="totalCost" activeSortKey={orderTable.sortBy} sortDirection={orderTable.sortOrder} onSort={orderTable.sortByColumn} />
                      <SortableTableHead label="Status" sortKey="status" activeSortKey={orderTable.sortBy} sortDirection={orderTable.sortOrder} onSort={orderTable.sortByColumn} />
                      <th className="px-3 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordersQuery.isLoading ? (
                      <tr><td className="px-3 py-8 text-center text-muted-foreground" colSpan={8}>Loading purchase orders…</td></tr>
                    ) : orders.length ? (
                      orders.map((order) => {
                        const total = order.lines.reduce(
                          (sum, line) => sum + line.orderedQuantity * line.unitCost,
                          0,
                        );
                        return (
                          <tr key={order._id} className="border-b last:border-0">
                            <td className="px-3 py-3 font-mono text-xs">{order.orderNumber}</td>
                            <td className="px-3 py-3">{referenceLabel(order.supplierId, "Supplier")}</td>
                            <td className="px-3 py-3">{dateOnly(order.createdAt)}</td>
                            <td className="px-3 py-3">{dateOnly(order.expectedAt)}</td>
                            <td className="px-3 py-3">{order.lines.length}</td>
                            <td className="px-3 py-3">{money(total)}</td>
                            <td className="px-3 py-3">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                order.status === "Received"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : order.status === "PartiallyReceived"
                                    ? "bg-blue-100 text-blue-800"
                                    : order.status === "Cancelled"
                                      ? "bg-slate-100 text-slate-600"
                                      : "bg-amber-100 text-amber-800"
                              }`}>
                                {order.status === "PartiallyReceived" ? "Partially received" : order.status}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex flex-wrap gap-1">
                                <SupportWriteAction>
                                  {order.status === "Draft" ? (
                                    <IconActionButton label={`Place order ${order.orderNumber}`} onClick={async () => {
                                    try {
                                      await placeOrder(order._id).unwrap();
                                      toast.success("Purchase order placed.");
                                    } catch (error) {
                                      toast.error(errorMessage(error));
                                    }
                                  }}>
                                    <Truck className="h-4 w-4" aria-hidden="true" />
                                  </IconActionButton>
                                  ) : null}
                                  {order.status === "Ordered" || order.status === "PartiallyReceived" ? (
                                    <IconActionButton label={`Receive order ${order.orderNumber}`} onClick={() => openReceiveDialog(order)}>
                                      <PackageCheck className="h-4 w-4" aria-hidden="true" />
                                    </IconActionButton>
                                  ) : null}
                                  {order.status === "Draft" || order.status === "Ordered" ? (
                                    <IconActionButton label={`Cancel order ${order.orderNumber}`} onClick={async () => {
                                    try {
                                      await cancelOrder(order._id).unwrap();
                                      toast.success("Purchase order cancelled.");
                                    } catch (error) {
                                      toast.error(errorMessage(error));
                                    }
                                  }}>
                                    <Ban className="h-4 w-4" aria-hidden="true" />
                                  </IconActionButton>
                                  ) : null}
                                </SupportWriteAction>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr><td className="px-3 py-8 text-center text-muted-foreground" colSpan={8}>No purchase orders for this society.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <ListPagination
                page={orderTable.page}
                totalPages={orderResponse?.meta.totalPages ?? 0}
                totalItems={orderResponse?.meta.total ?? 0}
                pageSize={orderTable.pageSize}
                isLoading={ordersQuery.isFetching}
                itemLabel="purchase orders"
                onPageChange={orderTable.setPage}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="suppliers" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Suppliers</CardTitle>
                <CardDescription>Maintain supplier contacts for purchasing.</CardDescription>
              </div>
              <SupportWriteAction>
                <Button type="button" onClick={openNewSupplier}>
                  <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                  Add supplier
                </Button>
              </SupportWriteAction>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="list-table w-full min-w-max">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <SortableTableHead label="Supplier" sortKey="name" activeSortKey={supplierTable.sortBy} sortDirection={supplierTable.sortOrder} onSort={supplierTable.sortByColumn} />
                      <SortableTableHead label="Contact" sortKey="contactName" activeSortKey={supplierTable.sortBy} sortDirection={supplierTable.sortOrder} onSort={supplierTable.sortByColumn} />
                      <SortableTableHead label="Phone" sortKey="phone" activeSortKey={supplierTable.sortBy} sortDirection={supplierTable.sortOrder} onSort={supplierTable.sortByColumn} />
                      <SortableTableHead label="Email" sortKey="email" activeSortKey={supplierTable.sortBy} sortDirection={supplierTable.sortOrder} onSort={supplierTable.sortByColumn} />
                      <SortableTableHead label="Address" sortKey="address" activeSortKey={supplierTable.sortBy} sortDirection={supplierTable.sortOrder} onSort={supplierTable.sortByColumn} />
                      <SortableTableHead label="Status" sortKey="isActive" activeSortKey={supplierTable.sortBy} sortDirection={supplierTable.sortOrder} onSort={supplierTable.sortByColumn} />
                      <th className="px-3 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {supplierListQuery.isLoading ? (
                      <tr><td className="px-3 py-8 text-center text-muted-foreground" colSpan={7}>Loading suppliers…</td></tr>
                    ) : supplierRows.length ? (
                      supplierRows.map((supplier) => (
                        <tr key={supplier._id} className="border-b last:border-0">
                          <td className="px-3 py-3 font-medium">{supplier.name}</td>
                          <td className="px-3 py-3">{supplier.contactName || "—"}</td>
                          <td className="px-3 py-3">{supplier.phone || "—"}</td>
                          <td className="px-3 py-3">{supplier.email || "—"}</td>
                          <td className="max-w-56 truncate px-3 py-3">{supplier.address || "—"}</td>
                          <td className="px-3 py-3">{supplier.isActive ? "Active" : "Inactive"}</td>
                          <td className="px-3 py-3">
                            <SupportWriteAction>
                              <IconActionButton label={`Edit supplier ${supplier.name}`} onClick={() => openEditSupplier(supplier)}>
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </IconActionButton>
                            </SupportWriteAction>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr><td className="px-3 py-8 text-center text-muted-foreground" colSpan={7}>No suppliers yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <ListPagination
                page={supplierTable.page}
                totalPages={supplierListResponse?.meta.totalPages ?? 0}
                totalItems={supplierListResponse?.meta.total ?? 0}
                pageSize={supplierTable.pageSize}
                isLoading={supplierListQuery.isFetching}
                itemLabel="suppliers"
                onPageChange={supplierTable.setPage}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger" className="space-y-4">
          <Card>
            <CardHeader>
              <CollapsibleFilterPanel
                title={
                  <div className="flex w-full flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle>Stock movement ledger</CardTitle>
                      <CardDescription>
                        Receipts, purchases, consumption, and adjustments are recorded with before/after balances.
                      </CardDescription>
                    </div>
                    <CompanyFeatureGate feature="dataImportExport">
                      <Button type="button" variant="outline" onClick={exportLedger} disabled={!ledgerResponse}>
                        <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                        Export this page
                      </Button>
                    </CompanyFeatureGate>
                  </div>
                }
                hasActiveFilters={Boolean(ledgerItemId)}
              >
                <Select value={ledgerItemId || "all"} onValueChange={selectLedgerItem}>
                  <SelectTrigger className="w-52 bg-white">
                    <SelectValue placeholder="All items" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All items</SelectItem>
                    {items.map((item) => (
                      <SelectItem key={item._id} value={item._id}>
                        {item.sku} · {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </CollapsibleFilterPanel>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="list-table w-full min-w-max">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <SortableTableHead label="Date" sortKey="createdAt" activeSortKey={ledgerTable.sortBy} sortDirection={ledgerTable.sortOrder} onSort={ledgerTable.sortByColumn} />
                      <SortableTableHead label="Item" sortKey="itemName" activeSortKey={ledgerTable.sortBy} sortDirection={ledgerTable.sortOrder} onSort={ledgerTable.sortByColumn} />
                      <SortableTableHead label="SKU" sortKey="itemSku" activeSortKey={ledgerTable.sortBy} sortDirection={ledgerTable.sortOrder} onSort={ledgerTable.sortByColumn} />
                      <SortableTableHead label="Movement" sortKey="type" activeSortKey={ledgerTable.sortBy} sortDirection={ledgerTable.sortOrder} onSort={ledgerTable.sortByColumn} />
                      <SortableTableHead label="Change" sortKey="quantityDelta" activeSortKey={ledgerTable.sortBy} sortDirection={ledgerTable.sortOrder} onSort={ledgerTable.sortByColumn} />
                      <SortableTableHead label="Before" sortKey="quantityBefore" activeSortKey={ledgerTable.sortBy} sortDirection={ledgerTable.sortOrder} onSort={ledgerTable.sortByColumn} />
                      <SortableTableHead label="After" sortKey="quantityAfter" activeSortKey={ledgerTable.sortBy} sortDirection={ledgerTable.sortOrder} onSort={ledgerTable.sortByColumn} />
                      <SortableTableHead label="Unit cost" sortKey="unitCost" activeSortKey={ledgerTable.sortBy} sortDirection={ledgerTable.sortOrder} onSort={ledgerTable.sortByColumn} />
                      <SortableTableHead label="Note" sortKey="note" activeSortKey={ledgerTable.sortBy} sortDirection={ledgerTable.sortOrder} onSort={ledgerTable.sortByColumn} />
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerQuery.isLoading ? (
                      <tr><td className="px-3 py-8 text-center text-muted-foreground" colSpan={9}>Loading stock ledger…</td></tr>
                    ) : ledgerEntries.length ? (
                      ledgerEntries.map((entry) => (
                        <tr key={entry._id} className="border-b last:border-0">
                          <td className="px-3 py-3">{dateOnly(entry.createdAt)}</td>
                          <td className="px-3 py-3">{entry.itemId !== null && typeof entry.itemId === "object" ? entry.itemId.name ?? "Inventory item" : "Inventory item"}</td>
                          <td className="px-3 py-3 font-mono text-xs">{entry.itemId !== null && typeof entry.itemId === "object" ? entry.itemId.sku ?? "—" : "—"}</td>
                          <td className="px-3 py-3">{entry.type}</td>
                          <td className={`px-3 py-3 tabular-nums ${entry.quantityDelta < 0 ? "text-red-700" : "text-emerald-700"}`}>
                            {entry.quantityDelta > 0 ? "+" : ""}{entry.quantityDelta}
                          </td>
                          <td className="px-3 py-3 tabular-nums">{entry.quantityBefore}</td>
                          <td className="px-3 py-3 tabular-nums">{entry.quantityAfter}</td>
                          <td className="px-3 py-3">{money(entry.unitCost)}</td>
                          <td className="max-w-64 truncate px-3 py-3">{entry.note || "—"}</td>
                        </tr>
                      ))
                    ) : (
                      <tr><td className="px-3 py-8 text-center text-muted-foreground" colSpan={9}>No stock movements recorded.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <ListPagination
                page={ledgerTable.page}
                totalPages={ledgerResponse?.meta.totalPages ?? 0}
                totalItems={ledgerResponse?.meta.total ?? 0}
                pageSize={ledgerTable.pageSize}
                isLoading={ledgerQuery.isFetching}
                itemLabel="stock movements"
                onPageChange={ledgerTable.setPage}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={itemDialogOpen} onOpenChange={setItemDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedItem ? "Edit inventory item" : "Add inventory item"}</DialogTitle>
            <DialogDescription>Define the reusable product and its default reorder threshold.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveItem} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="inventory-sku">SKU</Label>
                <Input id="inventory-sku" required maxLength={40} value={itemForm.sku} onChange={(event) => setItemForm({ ...itemForm, sku: event.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="inventory-name">Name</Label>
                <Input id="inventory-name" required maxLength={120} value={itemForm.name} onChange={(event) => setItemForm({ ...itemForm, name: event.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="inventory-category">Category</Label>
                <Input id="inventory-category" required maxLength={80} value={itemForm.category} onChange={(event) => setItemForm({ ...itemForm, category: event.target.value })} placeholder="Cleaning chemical, tools…" />
              </div>
              <div className="grid gap-2">
                <Label>Unit</Label>
                <Select value={itemForm.unit} onValueChange={(value) => setItemForm({ ...itemForm, unit: value as ItemForm["unit"] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {inventoryUnits.map((unit) => <SelectItem key={unit} value={unit}>{unit}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="inventory-cost">Default unit cost (₹)</Label>
                <Input id="inventory-cost" type="text" inputMode="decimal" pattern="[0-9]*([.][0-9]{0,2})?" value={itemForm.defaultUnitCost} onChange={(event) => { if (isDecimalInput(event.target.value)) setItemForm({ ...itemForm, defaultUnitCost: event.target.value }); }} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="inventory-reorder">Low-stock threshold</Label>
                <Input id="inventory-reorder" type="number" min="0" step="0.001" value={itemForm.reorderLevel} onChange={(event) => setItemForm({ ...itemForm, reorderLevel: event.target.value })} />
              </div>
            </div>
            {selectedItem ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={itemForm.isActive} onChange={(event) => setItemForm({ ...itemForm, isActive: event.target.checked })} />
                Item active
              </label>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={resetItemDialog}>Cancel</Button>
              <Button type="submit">{selectedItem ? "Save item" : "Create item"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={supplierDialogOpen} onOpenChange={setSupplierDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedSupplier ? "Edit supplier" : "Add supplier"}</DialogTitle>
            <DialogDescription>Supplier details are available to all society purchase orders.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveSupplier} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="supplier-name">Supplier name</Label>
                <Input id="supplier-name" required maxLength={120} value={supplierForm.name} onChange={(event) => setSupplierForm({ ...supplierForm, name: event.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="supplier-contact">Contact person</Label>
                <Input id="supplier-contact" value={supplierForm.contactName} onChange={(event) => setSupplierForm({ ...supplierForm, contactName: event.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="supplier-phone">Phone</Label>
                <Input id="supplier-phone" value={supplierForm.phone} onChange={(event) => setSupplierForm({ ...supplierForm, phone: event.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="supplier-email">Email</Label>
                <Input id="supplier-email" type="email" value={supplierForm.email} onChange={(event) => setSupplierForm({ ...supplierForm, email: event.target.value })} />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="supplier-address">Address</Label>
                <Input id="supplier-address" value={supplierForm.address} onChange={(event) => setSupplierForm({ ...supplierForm, address: event.target.value })} />
              </div>
            </div>
            {selectedSupplier ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={supplierForm.isActive} onChange={(event) => setSupplierForm({ ...supplierForm, isActive: event.target.checked })} />
                Supplier active
              </label>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSupplierDialogOpen(false)}>Cancel</Button>
              <Button type="submit">{selectedSupplier ? "Save supplier" : "Create supplier"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={stockDialogOpen} onOpenChange={setStockDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record stock movement</DialogTitle>
            <DialogDescription>
              Consumption reduces available stock; adjustments may add or remove a correction quantity.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveStockTransaction} className="grid gap-4">
            <div className="grid gap-2">
              <Label>Item</Label>
              <Select value={stockForm.itemId} onValueChange={(value) => setStockForm({ ...stockForm, itemId: value })}>
                <SelectTrigger><SelectValue placeholder="Select item" /></SelectTrigger>
                <SelectContent>
                  {activeItems.map((item) => <SelectItem key={item._id} value={item._id}>{item.sku} · {item.name} ({item.unit})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>Movement</Label>
                <Select value={stockForm.type} onValueChange={(value) => setStockForm({ ...stockForm, type: value as StockForm["type"] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Consumption">Consumption / issue</SelectItem>
                    <SelectItem value="Receipt">Manual receipt</SelectItem>
                    <SelectItem value="Adjustment">Correction</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="stock-quantity">
                  Quantity {stockForm.type === "Adjustment" ? "(negative to remove)" : ""}
                </Label>
                <Input id="stock-quantity" type="number" step="0.001" required min={stockForm.type === "Adjustment" ? undefined : "0.001"} value={stockForm.quantity} onChange={(event) => setStockForm({ ...stockForm, quantity: event.target.value })} />
              </div>
              {stockForm.type === "Receipt" ? (
                <div className="grid gap-2">
                  <Label htmlFor="stock-unit-cost">Unit cost (₹, optional)</Label>
                  <Input id="stock-unit-cost" type="text" inputMode="decimal" pattern="[0-9]*([.][0-9]{0,2})?" value={stockForm.unitCost} onChange={(event) => { if (isDecimalInput(event.target.value)) setStockForm({ ...stockForm, unitCost: event.target.value }); }} />
                </div>
              ) : null}
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="stock-note">Reason / note</Label>
                <Input id="stock-note" maxLength={500} required value={stockForm.note} onChange={(event) => setStockForm({ ...stockForm, note: event.target.value })} placeholder="e.g. daily chemical issue, damaged bottle…" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStockDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Record movement</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={orderDialogOpen} onOpenChange={setOrderDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Create purchase order</DialogTitle>
            <DialogDescription>
              Creates a draft for the selected society. Place it before recording a delivery.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitOrder} className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>Supplier</Label>
                <Select value={orderSupplierId} onValueChange={setOrderSupplierId}>
                  <SelectTrigger><SelectValue placeholder="Select supplier" /></SelectTrigger>
                  <SelectContent>
                    {activeSuppliers.map((supplier) => <SelectItem key={supplier._id} value={supplier._id}>{supplier.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="order-expected">Expected delivery</Label>
                <Input id="order-expected" type="date" value={expectedAt} onChange={(event) => setExpectedAt(event.target.value)} />
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Order items</h3>
                <Button type="button" size="sm" variant="outline" onClick={() => setOrderLines((current) => [...current, newOrderLine()])}>
                  <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                  Add line
                </Button>
              </div>
              {orderLines.map((line, index) => (
                <div key={`order-line-${index}`} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_120px_140px_auto]">
                  <div className="grid gap-2">
                    <Label>Item</Label>
                    <Select value={line.itemId} onValueChange={(itemId) => {
                      const item = activeItems.find((candidate) => candidate._id === itemId);
                      setOrderLine(index, {
                        itemId,
                        unitCost: String(item?.defaultUnitCost ?? 0),
                      });
                    }}>
                      <SelectTrigger><SelectValue placeholder="Select item" /></SelectTrigger>
                      <SelectContent>
                        {activeItems.map((item) => <SelectItem key={item._id} value={item._id}>{item.sku} · {item.name} ({item.unit})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={`order-quantity-${index}`}>Quantity</Label>
                    <Input id={`order-quantity-${index}`} type="number" min="0.001" step="0.001" required value={line.quantity} onChange={(event) => setOrderLine(index, { quantity: event.target.value })} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={`order-cost-${index}`}>Unit cost (₹)</Label>
                    <Input id={`order-cost-${index}`} type="text" inputMode="decimal" pattern="[0-9]*([.][0-9]{0,2})?" required value={line.unitCost} onChange={(event) => { if (isDecimalInput(event.target.value)) setOrderLine(index, { unitCost: event.target.value }); }} />
                  </div>
                  <Button type="button" size="sm" variant="ghost" className="self-end" disabled={orderLines.length === 1} onClick={() => setOrderLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>
                    Remove
                  </Button>
                </div>
              ))}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="order-notes">Notes</Label>
              <Input id="order-notes" maxLength={1000} value={orderNotes} onChange={(event) => setOrderNotes(event.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOrderDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Save draft order</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(receiveTarget)} onOpenChange={(open) => {
        if (!open) setReceiveTarget(null);
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Receive purchase order</DialogTitle>
            <DialogDescription>
              Enter delivered quantities. Partial receipts are supported and stock updates are audited.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitReceipt} className="grid gap-4">
            {receiveTarget?.lines
              .filter((line) => line.orderedQuantity > line.receivedQuantity)
              .map((line) => (
                <div key={line._id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px] sm:items-end">
                  <div className="text-sm">
                    <p className="font-medium">{line.itemNameSnapshot} · {line.skuSnapshot}</p>
                    <p className="text-xs text-muted-foreground">
                      Outstanding: {line.orderedQuantity - line.receivedQuantity} {line.unitSnapshot}
                    </p>
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor={`receive-${line._id}`}>Received</Label>
                    <Input id={`receive-${line._id}`} type="number" min="0" max={line.orderedQuantity - line.receivedQuantity} step="0.001" value={receiveQuantities[line.itemId] ?? "0"} onChange={(event) => setReceiveQuantities((current) => ({ ...current, [line.itemId]: event.target.value }))} />
                  </div>
                </div>
              ))}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReceiveTarget(null)}>Cancel</Button>
              <Button type="submit">Record receipt</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
