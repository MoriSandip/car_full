import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import ListPagination from "@/components/ListPagination";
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
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data, isLoading, isFetching, isError, refetch } =
    useGetCashCollectionsQuery({
      page,
      limit: 100,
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
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={isFetching}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Refresh
                </Button>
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
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Booking date</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Service / car</TableHead>
                      <TableHead>Assigned worker</TableHead>
                      <TableHead>Collector / reporter</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Collection status</TableHead>
                      <TableHead>Settlement verification</TableHead>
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
                          <TableCell className="whitespace-nowrap">
                            {new Date(booking.bookingDate).toLocaleDateString()}
                            <div className="text-xs text-muted-foreground">
                              {booking.bookingTime}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {booking.customerId?.name || "Customer"}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {booking.customerId?.phone || booking.customerId?.email || ""}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div>{booking.serviceNameSnapshot || "Car wash"}</div>
                            <div className="text-xs text-muted-foreground">{car}</div>
                          </TableCell>
                          <TableCell>{booking.workerId?.name || "Unassigned"}</TableCell>
                          <TableCell>
                            <div>{collector}</div>
                            {booking.cashCollectionReportedStatus && (
                              <div className="text-xs text-muted-foreground">
                                Worker reported: {booking.cashCollectionReportedStatus}
                              </div>
                            )}
                            <div className="text-xs text-muted-foreground">
                              {booking.cashCollectionUpdatedAt
                                ? new Date(
                                    booking.cashCollectionUpdatedAt,
                                  ).toLocaleString()
                                : "Not reported"}
                            </div>
                          </TableCell>
                          <TableCell>₹{Number(booking.amountPayable || 0).toFixed(2)}</TableCell>
                          <TableCell>
                            <div>{statusLabel}</div>
                            <div className="text-xs text-muted-foreground">
                              Payment: {booking.paymentStatus}
                            </div>
                            {canRecordAdminPayment && (
                              <SupportWriteAction>
                              <Button
                                size="sm"
                                variant="outline"
                                className="mt-2"
                                disabled={paymentState.isLoading}
                                onClick={() => recordCashAsAdmin(booking._id)}
                              >
                                Record cash received
                              </Button>
                              </SupportWriteAction>
                            )}
                          </TableCell>
                          <TableCell className="min-w-64">
                            <div>
                              {booking.cashSettlementStatus ?? "Pending review"}
                            </div>
                            {latestSettlement && (
                              <div className="mt-1 text-xs text-muted-foreground">
                                {latestSettlement.note}
                                {latestSettlement.reference
                                  ? ` · Ref: ${latestSettlement.reference}`
                                  : ""}
                              </div>
                            )}
                            {booking.cashSettlementUpdatedBy?.name && (
                              <div className="text-xs text-muted-foreground">
                                Reviewed by {booking.cashSettlementUpdatedBy.name}
                              </div>
                            )}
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
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={settlementState.isLoading}
                                    onClick={() =>
                                      recordSettlementDecision(booking._id, "Verified")
                                    }
                                  >
                                    Verify
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={settlementState.isLoading}
                                  onClick={() =>
                                    recordSettlementDecision(booking._id, "Disputed")
                                  }
                                >
                                  Flag dispute
                                </Button>
                              </div>
                            </SupportWriteAction>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {!data?.data.length && (
                      <TableRow>
                        <TableCell
                          colSpan={8}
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
                pageSize={100}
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
