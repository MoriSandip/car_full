import {RefreshCw} from "lucide-react";
import {useState} from "react";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import IconActionButton from "@/components/IconActionButton";
import useServerTable from "@/components/useServerTable";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useGetMyCashTransactionsQuery,
  type WorkerCashTransaction,
} from "@/redux/features/worker/workerApi";

const formatMoney = (amount: number) =>
  `₹${Number(amount || 0).toFixed(2)}`;

const formatDateTime = (value?: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

const formatDate = (value?: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
};

const statusClass: Record<WorkerCashTransaction["status"], string> = {
  Paid: "bg-emerald-100 text-emerald-700",
  Pending: "bg-amber-100 text-amber-700",
  Failed: "bg-rose-100 text-rose-700",
  Refunded: "bg-violet-100 text-violet-700",
};

const WorkerCashTransactions = () => {
  const table = useServerTable("receivedAt");
  const [status, setStatus] = useState<
    "" | WorkerCashTransaction["status"]
  >("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const {data, isLoading, isFetching, isError, refetch} =
    useGetMyCashTransactionsQuery({
      page: table.page,
      limit: table.pageSize,
      sortBy: table.sortBy,
      sortOrder: table.sortOrder,
      ...(status ? {status} : {}),
      ...(from ? {from} : {}),
      ...(to ? {to} : {}),
    });
  const summary = data?.meta?.summary;
  const totalPages = Math.max(1, data?.meta?.totalPages ?? 1);
  const transactions = data?.data ?? [];

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Cash transactions
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cash collections recorded for your assigned bookings.
          </p>
        </div>
        <IconActionButton
          label="Refresh cash transactions"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw
            className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
          />
        </IconActionButton>
      </header>

      <div className="counter-card-grid">
        {[
          ["Cash received", formatMoney(summary?.paidAmount ?? 0)],
          ["Transactions", summary?.transactionCount ?? 0],
          ["Refunded", formatMoney(summary?.refundedAmount ?? 0)],
        ].map(([label, value]) => (
          <Card key={String(label)} className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">
                {label}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xl font-bold text-slate-900">
              {value}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="shadow-sm">
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={<CardTitle>My cash report</CardTitle>}
            hasActiveFilters={Boolean(status || from || to)}
          >
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-xs font-medium text-slate-500">
              Status
              <select
                value={status}
                onChange={(event) => {
                  const value = event.target.value;
                  setStatus(
                    value === "Pending" ||
                      value === "Paid" ||
                      value === "Failed" ||
                      value === "Refunded"
                      ? value
                      : "",
                  );
                  table.setPage(1);
                }}
                className="h-10 min-w-40 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
              >
                <option value="">All statuses</option>
                <option value="Paid">Received</option>
                <option value="Pending">Pending</option>
                <option value="Failed">Failed</option>
                <option value="Refunded">Refunded</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-slate-500">
              From
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => {
                  setFrom(event.target.value);
                  table.setPage(1);
                }}
                className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-slate-500">
              To
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => {
                  setTo(event.target.value);
                  table.setPage(1);
                }}
                className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
              />
            </label>
          </div>
          </CollapsibleFilterPanel>

          {isError ? (
            <p role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
              Cash transactions could not be loaded. Refresh and try again.
            </p>
          ) : isLoading ? (
            <p className="p-4 text-sm text-slate-500">
              Loading your cash transactions...
            </p>
          ) : transactions.length ? (
            <>
              <div className="overflow-x-auto">
                <Table className="min-w-[1700px]">
                  <TableHeader>
                    <TableRow>
                      <SortableTableHead label="Received" sortKey="receivedAt" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Customer" sortKey="customerName" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Phone" sortKey="customerPhone" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Email" sortKey="customerEmail" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Service" sortKey="serviceName" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Booking date" sortKey="bookingDate" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Booking time" sortKey="bookingTime" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Registration" sortKey="registrationNumber" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Make" sortKey="carMake" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Model" sortKey="carModel" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Recorded by" sortKey="recordedBy" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Amount" sortKey="amount" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Status" sortKey="status" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Reference" sortKey="reference" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.map((transaction) => {
                      return (
                        <TableRow key={transaction._id}>
                          <TableCell className="whitespace-nowrap">
                            {formatDateTime(
                              transaction.verifiedAt || transaction.createdAt,
                            )}
                          </TableCell>
                          <TableCell className="font-medium text-slate-900">
                            {transaction.customerId?.name || "Customer"}
                          </TableCell>
                          <TableCell>{transaction.customerId?.phone || "—"}</TableCell>
                          <TableCell>{transaction.customerId?.email || "—"}</TableCell>
                          <TableCell>
                            {transaction.bookingId?.serviceNameSnapshot || "Car wash"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {formatDate(transaction.bookingId?.bookingDate)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {transaction.bookingId?.bookingTime || "—"}
                          </TableCell>
                          <TableCell>
                            {transaction.bookingId?.carId?.registrationNumber || "—"}
                          </TableCell>
                          <TableCell>
                            {transaction.bookingId?.carId?.make || "—"}
                          </TableCell>
                          <TableCell>
                            {transaction.bookingId?.carId?.model || "—"}
                          </TableCell>
                          <TableCell>
                            {transaction.recordedByWorker?.name ||
                              transaction.recordedBy?.name ||
                              "—"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-semibold">
                            {formatMoney(transaction.amount)}
                          </TableCell>
                          <TableCell>
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass[transaction.status]}`}
                            >
                              {transaction.status === "Paid"
                                ? "Received"
                                : transaction.status}
                            </span>
                          </TableCell>
                          <TableCell>{transaction.reference || "—"}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <ListPagination
                page={data?.meta?.page ?? table.page}
                totalPages={totalPages}
                totalItems={data?.meta?.total ?? 0}
                pageSize={table.pageSize}
                isLoading={isFetching}
                itemLabel="transactions"
                onPageChange={table.setPage}
              />
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center">
              <p className="font-semibold text-slate-800">
                No cash transactions found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Cash collections recorded for your assigned bookings will appear here.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
};

export default WorkerCashTransactions;
