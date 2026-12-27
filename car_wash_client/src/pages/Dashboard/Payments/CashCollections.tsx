import { Check, Flag, RefreshCw, WalletCards } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import ListPagination from "@/components/ListPagination";
import IconActionButton from "@/components/IconActionButton";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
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
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useGetCashCollectionsQuery,
  useReconcileCashSettlementMutation,
  useRecordOfflineBookingPaymentMutation,
} from "@/redux/features/payment/transactionsApi";

const today = () => new Date().toISOString().slice(0, 10);

const CashCollections = () => {
  const { page, setPage, sortBy, sortOrder, sortByColumn, pageSize } =
    useServerTable("bookingDate");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data, isLoading, isFetching, isError, refetch } =
    useGetCashCollectionsQuery({
      page,
      limit: pageSize,
      sortBy,
      sortOrder,
      ...(status ? { status } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
  const [recordPayment, paymentState] =
    useRecordOfflineBookingPaymentMutation();
  const [reconcileSettlement, settlementState] =
    useReconcileCashSettlementMutation();
  const [settlementNotes, setSettlementNotes] = useState<Record<string, string>>({});
  const [settlementReferences, setSettlementReferences] = useState<Record<string, string>>({});
  const summary = data?.meta?.summary;
  const totalPages = Math.max(1, data?.meta?.totalPages ?? 1);
  const recordCashAsAdmin = async (bookingId: string) => {
    try {
      await recordPayment({
        bookingId,
        body: { method: "Cash" },
      }).unwrap();
      toast.success("Cash receipt recorded.");
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Cash payment could not be recorded.");
    }
  };
  const recordSettlementDecision = async (
    bookingId: string,
    status: "Verified" | "Disputed",
  ) => {
    const note = settlementNotes[bookingId]?.trim() ?? "";
    if (note.length < 3) {
      toast.error("Add a short settlement note before recording a decision.");
      return;
    }
    try {
      await reconcileSettlement({
        bookingId,
        body: {
          status,
          note,
          ...(settlementReferences[bookingId]?.trim()
            ? { reference: settlementReferences[bookingId].trim() }
            : {}),
        },
      }).unwrap();
      toast.success(`Cash settlement marked ${status.toLowerCase()}.`);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Cash settlement could not be updated.");
    }
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div>
        <h1 className="text-2xl font-bold">Cash collections</h1>
        <p className="text-sm text-muted-foreground">
          Track cash reported by workers and payments resolved by admins.
        </p>
      </div>
      <div className="counter-card-grid">
        {[
          ["Cash collected", summary?.collectedAmount ?? 0],
          ["Outstanding", summary?.outstandingAmount ?? 0],
          ["Received", summary?.receivedCount ?? 0],
          ["Not received", summary?.notReceivedCount ?? 0],
          ["Verified settlements", summary?.verifiedSettlementCount ?? 0],
          ["Disputed settlements", summary?.disputedSettlementCount ?? 0],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">{label}</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              {typeof value === "number" && label !== "Received" && label !== "Not received"
                ? `₹${value.toFixed(2)}`
                : value}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle>Cash bookings</CardTitle>
                <IconActionButton
                  label="Refresh cash collections"
                  onClick={() => refetch()}
                  disabled={isFetching}
                >
                  <RefreshCw className="h-4 w-4" />
                </IconActionButton>
              </div>
            }
            hasActiveFilters={Boolean(status || from || to)}
          >
            <div className="flex flex-wrap gap-3">
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border bg-background px-3 text-sm"
              aria-label="Filter cash collection status"
            >
              <option value="">All collection statuses</option>
              <option value="NotRecorded">Not recorded</option>
              <option value="Received">Received</option>
              <option value="NotReceived">Not received</option>
            </select>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              From
              <input
                type="date"
                value={from}
                max={to || today()}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-md border bg-background px-3 text-sm text-foreground"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              To
              <input
                type="date"
                value={to}
                min={from || undefined}
                max={today()}
                onChange={(event) => {
                  setTo(event.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-md border bg-background px-3 text-sm text-foreground"
              />
            </label>
            </div>
          </CollapsibleFilterPanel>
          {isError ? (
            <p className="text-sm text-red-600">
              Cash collections could not be loaded.
            </p>
          ) : isLoading ? (
            <p className="text-sm text-muted-foreground">
              Loading cash collections...
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table className="min-w-max w-full">
                  <TableHeader>
                    <TableRow>
                      <SortableTableHead label="Booking date" sortKey="bookingDate" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Time" sortKey="bookingTime" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Customer" sortKey="customer" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Contact" sortKey="customerPhone" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Service" sortKey="serviceNameSnapshot" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Car" sortKey="car" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Assigned worker" sortKey="worker" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Collector" sortKey="collector" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Worker report" sortKey="cashCollectionReportedStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Reported at" sortKey="cashCollectionReportedAt" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Collected at" sortKey="cashCollectionUpdatedAt" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Amount" sortKey="amountPayable" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Collection status" sortKey="cashCollectionStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Payment status" sortKey="paymentStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Settlement status" sortKey="cashSettlementStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Settlement note" sortKey="cashSettlementNote" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Settlement reference" sortKey="cashSettlementReference" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Reviewed at" sortKey="cashSettlementUpdatedAt" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Reviewed by" sortKey="settlementReviewer" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(data?.data ?? []).map((booking) => {
                      const statusLabel =
                        booking.cashCollectionStatus ||
                        (booking.paymentStatus === "Paid"
                          ? "Received"
                          : "NotRecorded");
                      const car =
                        booking.carId?.registrationNumber ||
                        booking.carId?.carNumber ||
                        booking.carId?.plateNumber ||
                        "—";
                      const collector =
                        booking.cashCollectionUpdatedByWorker?.name ||
                        booking.cashCollectionUpdatedByAdmin?.name ||
                        "—";
                      const canRecordAdminPayment =
                        statusLabel === "NotReceived" &&
                        booking.paymentStatus !== "Paid" &&
                        booking.paymentStatus !== "Refunded";
                      const canVerifySettlement =
                        statusLabel === "Received" && booking.paymentStatus === "Paid";
                      const latestSettlement =
                        booking.cashSettlementHistory?.[
                          booking.cashSettlementHistory.length - 1
                        ];
                      return (
                        <TableRow key={booking._id}>
                          <TableCell className="whitespace-nowrap">{new Date(booking.bookingDate).toLocaleDateString()}</TableCell>
                          <TableCell className="whitespace-nowrap">{booking.bookingTime}</TableCell>
                          <TableCell>{booking.customerId?.name || "Customer"}</TableCell>
                          <TableCell>{booking.customerId?.phone || booking.customerId?.email || "—"}</TableCell>
                          <TableCell>{booking.serviceNameSnapshot || "Car wash"}</TableCell>
                          <TableCell>{car}</TableCell>
                          <TableCell>{booking.workerId?.name || "Unassigned"}</TableCell>
                          <TableCell>{collector}</TableCell>
                          <TableCell>{booking.cashCollectionReportedStatus || "—"}</TableCell>
                          <TableCell>{booking.cashCollectionReportedAt ? new Date(booking.cashCollectionReportedAt).toLocaleString() : "—"}</TableCell>
                          <TableCell>{booking.cashCollectionUpdatedAt ? new Date(booking.cashCollectionUpdatedAt).toLocaleString() : "—"}</TableCell>
                          <TableCell>₹{Number(booking.amountPayable || 0).toFixed(2)}</TableCell>
                          <TableCell>{statusLabel}</TableCell>
                          <TableCell>{booking.paymentStatus}</TableCell>
                          <TableCell>{booking.cashSettlementStatus ?? "Pending review"}</TableCell>
                          <TableCell>{booking.cashSettlementNote || latestSettlement?.note || "—"}</TableCell>
                          <TableCell>{booking.cashSettlementReference || latestSettlement?.reference || "—"}</TableCell>
                          <TableCell>{booking.cashSettlementUpdatedAt ? new Date(booking.cashSettlementUpdatedAt).toLocaleString() : "—"}</TableCell>
                          <TableCell>{booking.cashSettlementUpdatedBy?.name || "—"}</TableCell>
                          <TableCell className="min-w-64">
                            <SupportWriteAction>
                              {canRecordAdminPayment && (
                                <IconActionButton
                                  label="Record cash received"
                                  disabled={paymentState.isLoading}
                                  onClick={() => recordCashAsAdmin(booking._id)}
                                >
                                  <WalletCards className="h-4 w-4" />
                                </IconActionButton>
                              )}
                            </SupportWriteAction>
                            <input
                              value={settlementNotes[booking._id] ?? ""}
                              onChange={(event) =>
                                setSettlementNotes((current) => ({
                                  ...current,
                                  [booking._id]: event.target.value,
                                }))
                              }
                              maxLength={500}
                              placeholder="Settlement note"
                              aria-label={`Settlement note for booking ${booking._id}`}
                              className="mt-2 h-9 w-full rounded-md border bg-background px-2 text-sm"
                            />
                            <input
                              value={settlementReferences[booking._id] ?? ""}
                              onChange={(event) =>
                                setSettlementReferences((current) => ({
                                  ...current,
                                  [booking._id]: event.target.value,
                                }))
                              }
                              maxLength={120}
                              placeholder="Reference (optional)"
                              aria-label={`Settlement reference for booking ${booking._id}`}
                              className="mt-2 h-9 w-full rounded-md border bg-background px-2 text-sm"
                            />
                            <SupportWriteAction>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {canVerifySettlement && (
                                  <IconActionButton
                                    label="Verify cash settlement"
                                    disabled={settlementState.isLoading}
                                    onClick={() =>
                                      recordSettlementDecision(booking._id, "Verified")
                                    }
                                  >
                                    <Check className="h-4 w-4" />
                                  </IconActionButton>
                                )}
                                <IconActionButton
                                  label="Flag settlement dispute"
                                  disabled={settlementState.isLoading}
                                  onClick={() =>
                                    recordSettlementDecision(booking._id, "Disputed")
                                  }
                                >
                                  <Flag className="h-4 w-4" />
                                </IconActionButton>
                              </div>
                            </SupportWriteAction>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {!data?.data?.length && (
                      <TableRow>
                        <TableCell
                          colSpan={20}
                          className="py-8 text-center text-muted-foreground"
                        >
                          No cash bookings match these filters.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              <ListPagination
                page={data?.meta?.page ?? page}
                totalPages={totalPages}
                totalItems={data?.meta?.total ?? 0}
                pageSize={pageSize}
                isLoading={isFetching}
                itemLabel="bookings"
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default CashCollections;
