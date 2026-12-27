import { FileText, RefreshCw, RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type PaymentTransaction,
  useCreateCashReceiptLinkMutation,
  useGetMyPaymentTransactionsQuery,
  useRequestPaymentRefundMutation,
} from "@/redux/features/payment/transactionsApi";

const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

const CustomerPaymentHistory = () => {
  const { page, setPage, sortBy, sortOrder, sortByColumn, pageSize } =
    useServerTable("createdAt");
  const [provider, setProvider] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selectedRefund, setSelectedRefund] =
    useState<PaymentTransaction | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const { data, isLoading, isFetching, isError, refetch } =
    useGetMyPaymentTransactionsQuery({
      page,
      limit: pageSize,
      sortBy,
      sortOrder,
      ...(provider ? { provider } : {}),
      ...(status ? { status } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
  const [createReceiptLink, receiptState] =
    useCreateCashReceiptLinkMutation();
  const [requestRefund, refundRequestState] =
    useRequestPaymentRefundMutation();
  const summary = data?.meta?.summary;
  const totalPages = Math.max(1, data?.meta?.totalPages ?? 1);

  const downloadReceipt = async (bookingId: string) => {
    try {
      const result = await createReceiptLink(bookingId).unwrap();
      window.location.assign(result.url);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Receipt could not be opened.");
    }
  };

  const submitRefundRequest = async () => {
    if (!selectedRefund || refundReason.trim().length < 3) {
      toast.error("Add a reason for your refund request.");
      return;
    }
    try {
      await requestRefund({
        transactionId: selectedRefund._id,
        reason: refundReason.trim(),
      }).unwrap();
      toast.success("Refund request sent for administrator review.");
      setSelectedRefund(null);
      setRefundReason("");
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Refund request could not be sent.");
    }
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div>
        <h1 className="text-2xl font-bold">Payment history</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review your online and cash payments for bookings and memberships.
        </p>
      </div>

      <div className="counter-card-grid">
        {[
          ["Total paid", summary?.paidAmount ?? 0],
          ["Refunded", summary?.refundedAmount ?? 0],
          ["Online paid", summary?.onlinePaidAmount ?? 0],
          ["Cash paid", summary?.cashPaidAmount ?? 0],
          ["Pending", summary?.pendingAmount ?? 0],
        ].map(([label, amount]) => (
          <Card key={label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">{label}</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              ₹{Number(amount).toFixed(2)}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle>Transactions</CardTitle>
                <IconActionButton
                  label="Refresh payment history"
                  onClick={() => refetch()}
                  disabled={isFetching}
                >
                  <RefreshCw className="h-4 w-4" />
                </IconActionButton>
              </div>
            }
            hasActiveFilters={Boolean(provider || status || from || to)}
          >
            <div className="flex flex-wrap gap-3">
            <select
              value={provider}
              onChange={(event) => {
                setProvider(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border bg-background px-3 text-sm"
              aria-label="Filter by payment method"
            >
              <option value="">All methods</option>
              <option value="Stripe">Online (Stripe)</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Wallet">Wallet</option>
            </select>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border bg-background px-3 text-sm"
              aria-label="Filter by transaction status"
            >
              <option value="">All statuses</option>
              {["Pending", "Paid", "Failed", "Refunded"].map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              From
              <input
                type="date"
                value={from}
                max={to || localDate(new Date())}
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
                max={localDate(new Date())}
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
              Payment history could not be loaded.
            </p>
          ) : isLoading ? (
            <p className="text-sm text-muted-foreground">
              Loading your transactions...
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table className="min-w-max w-full">
                  <TableHeader>
                    <TableRow>
                      <SortableTableHead label="Transaction date" sortKey="createdAt" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Purpose" sortKey="purpose" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Service" sortKey="serviceName" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Start date" sortKey="scheduleDate" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="End date" sortKey="scheduleEndDate" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Time" sortKey="scheduleTime" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Method" sortKey="provider" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Amount" sortKey="amount" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Refunded" sortKey="refundedAmount" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Status" sortKey="status" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Refund request" sortKey="refundRequestStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Refund decision" sortKey="refundRequestDecisionReason" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Reference" sortKey="reference" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Collector" sortKey="collector" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(data?.data ?? []).map((transaction) => {
                      const booking = transaction.bookingId;
                      const membership = transaction.membershipId;
                      const description = booking
                        ? booking.serviceNameSnapshot || "Individual booking"
                        : transaction.purpose === "WalletRecharge"
                          ? "Wallet recharge"
                        : "Membership purchase";
                      return (
                        <TableRow key={transaction._id}>
                          <TableCell className="whitespace-nowrap">
                            {new Date(transaction.createdAt).toLocaleString()}
                          </TableCell>
                          <TableCell>{transaction.purpose || "—"}</TableCell>
                          <TableCell>{description}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            {booking
                              ? new Date(booking.bookingDate).toLocaleDateString()
                              : membership
                                ? new Date(membership.startDate).toLocaleDateString()
                                : "—"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {membership ? new Date(membership.endDate).toLocaleDateString() : "—"}
                          </TableCell>
                          <TableCell>{booking?.bookingTime || "—"}</TableCell>
                          <TableCell>
                            {transaction.provider === "Stripe"
                              ? "Online (Stripe)"
                              : transaction.provider === "Wallet"
                                ? "Wallet"
                              : transaction.provider}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">₹{Number(transaction.amount).toFixed(2)}</TableCell>
                          <TableCell className="whitespace-nowrap">₹{Number(transaction.refundedAmount ?? 0).toFixed(2)}</TableCell>
                          <TableCell>{transaction.status}</TableCell>
                          <TableCell>{transaction.refundRequestStatus || "—"}</TableCell>
                          <TableCell>{transaction.refundRequestDecisionReason || "—"}</TableCell>
                          <TableCell>{transaction.reference || "—"}</TableCell>
                          <TableCell>{transaction.recordedByWorker?.name || "—"}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex flex-wrap justify-end gap-2">
                              {transaction.status === "Paid" &&
                              transaction.purpose !== "WalletRecharge" &&
                              transaction.refundRequestStatus !== "Pending" &&
                              transaction.refundRequestStatus !== "Approved" ? (
                                <IconActionButton
                                  label="Request refund"
                                  onClick={() => setSelectedRefund(transaction)}
                                >
                                  <RotateCcw className="h-4 w-4" />
                                </IconActionButton>
                              ) : null}
                              {transaction.provider === "Cash" &&
                              transaction.status === "Paid" &&
                              booking?._id ? (
                                <IconActionButton
                                  label="Download cash receipt PDF"
                                  disabled={receiptState.isLoading}
                                  onClick={() => downloadReceipt(booking._id)}
                                >
                                  <FileText className="h-4 w-4" />
                                </IconActionButton>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {!data?.data?.length && (
                      <TableRow>
                        <TableCell
                          colSpan={15}
                          className="py-8 text-center text-muted-foreground"
                        >
                          No transactions match these filters.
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
                itemLabel="transactions"
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>
      <Dialog
        open={Boolean(selectedRefund)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedRefund(null);
            setRefundReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request a refund</DialogTitle>
            <DialogDescription>
              Your request will be reviewed by an administrator. No refund is
              issued until it is approved.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="customer-refund-reason">Reason</Label>
            <Textarea
              id="customer-refund-reason"
              value={refundReason}
              onChange={(event) => setRefundReason(event.target.value)}
              maxLength={500}
              required
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSelectedRefund(null)}
              disabled={refundRequestState.isLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={submitRefundRequest}
              disabled={refundRequestState.isLoading || refundReason.trim().length < 3}
            >
              {refundRequestState.isLoading ? "Submitting..." : "Submit request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomerPaymentHistory;
