import { useState } from "react";
import { toast } from "sonner";
import { RotateCcw, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import ListPagination from "@/components/ListPagination";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  PaymentTransaction,
  useGetPaymentTransactionsQuery,
  useRejectPaymentRefundRequestMutation,
  useRefundPaymentTransactionMutation,
} from "@/redux/features/payment/transactionsApi";

const PaymentTransactions = () => {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [provider, setProvider] = useState("");
  const [selected, setSelected] = useState<PaymentTransaction | null>(null);
  const [reason, setReason] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const { data, isLoading, isFetching, isError, refetch } =
    useGetPaymentTransactionsQuery({
      page,
      limit: 100,
      ...(status ? { status } : {}),
      ...(provider ? { provider } : {}),
    }, { pollingInterval: 30_000 });
  const [refund, refundState] = useRefundPaymentTransactionMutation();
  const [rejectRefundRequest, rejectRequestState] =
    useRejectPaymentRefundRequestMutation();
  const totalPages = Math.max(1, data?.meta?.totalPages ?? 1);
  const totalTransactions = data?.meta?.total ?? data?.data.length ?? 0;

  const submitRefund = async () => {
    if (!selected || reason.trim().length < 3) {
      toast.error("Enter a reason for the refund.");
      return;
    }
    if (
      !["Stripe", "Wallet"].includes(selected.provider) &&
      !refundReference.trim()
    ) {
      toast.error("Enter the cash/UPI refund reference.");
      return;
    }
    const requestedAmount = Number(refundAmount);
    const remainingAmount = selected.amount - (selected.refundedAmount ?? 0);
    if (
      !Number.isFinite(requestedAmount) ||
      requestedAmount <= 0 ||
      requestedAmount > remainingAmount
    ) {
      toast.error(`Refund amount must be between ₹0.01 and ₹${remainingAmount.toFixed(2)}.`);
      return;
    }
    if (
      selected.membershipId &&
      Math.round(requestedAmount * 100) !== Math.round(remainingAmount * 100)
    ) {
      toast.error("Membership payments must be refunded in full.");
      return;
    }
    try {
      await refund({
        transactionId: selected._id,
        reason: reason.trim(),
        amount: requestedAmount,
        ...(refundReference.trim()
          ? { refundReference: refundReference.trim() }
          : {}),
      }).unwrap();
      toast.success("Refund recorded.");
      setSelected(null);
      setReason("");
      setRefundReference("");
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Refund could not be recorded.");
    }
  };

  const submitRejectRefundRequest = async () => {
    if (!selected || reason.trim().length < 3) {
      toast.error("Enter a reason for rejecting the refund request.");
      return;
    }
    try {
      await rejectRefundRequest({
        transactionId: selected._id,
        reason: reason.trim(),
      }).unwrap();
      toast.success("Refund request rejected.");
      setSelected(null);
      setReason("");
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Refund request could not be rejected.");
    }
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div>
        <h1 className="text-2xl font-bold">Payments & reconciliation</h1>
        <p className="text-sm text-muted-foreground">
          Review payment attempts and track refunds across bookings and memberships.
        </p>
      </div>
      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle>Transactions</CardTitle>
                <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Refresh
                </Button>
              </div>
            }
            hasActiveFilters={Boolean(status || provider)}
          >
            <div className="flex flex-wrap gap-3">
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border bg-background px-3 text-sm"
              aria-label="Filter by payment status"
            >
              <option value="">All statuses</option>
              {["Pending", "Paid", "Failed", "Refunded"].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              value={provider}
              onChange={(event) => {
                setProvider(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border bg-background px-3 text-sm"
              aria-label="Filter by provider"
            >
              <option value="">All methods</option>
              {["Stripe", "Cash", "UPI", "Wallet"].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            </div>
          </CollapsibleFilterPanel>
          {isError ? (
            <p className="text-sm text-red-600">Transactions could not be loaded.</p>
          ) : isLoading ? (
            <p className="text-sm text-muted-foreground">Loading transactions...</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>For</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.data ?? []).map((transaction) => (
                    <TableRow key={transaction._id}>
                      <TableCell>{new Date(transaction.createdAt).toLocaleString()}</TableCell>
                      <TableCell>
                        {transaction.customerId?.name || transaction.customerId?.email || "—"}
                      </TableCell>
                      <TableCell>
                        {transaction.bookingId
                          ? `Booking · ${transaction.bookingId.serviceNameSnapshot}`
                          : transaction.membershipId
                            ? "Membership"
                            : transaction.purpose === "WalletRecharge"
                              ? "Wallet recharge"
                            : "—"}
                      </TableCell>
                      <TableCell>
                        <div>₹{transaction.amount}</div>
                        {(transaction.refundedAmount ?? 0) > 0 ? (
                          <div className="text-xs text-muted-foreground">
                            Refunded ₹{transaction.refundedAmount?.toFixed(2)}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>{transaction.provider}</TableCell>
                      <TableCell>
                        <div>{transaction.status}</div>
                        {transaction.refundRequestStatus ? (
                          <div className="text-xs text-muted-foreground">
                            Refund request: {transaction.refundRequestStatus}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="max-w-40 truncate">
                        {transaction.refundReference || transaction.reference || "—"}
                      </TableCell>
                      <TableCell>
                        {transaction.status === "Paid" &&
                        transaction.purpose !== "WalletRecharge" ? (
                          <SupportWriteAction>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelected(transaction);
                                setReason(transaction.refundRequestReason || "");
                                setRefundAmount(
                                  Math.max(
                                    0,
                                    transaction.amount -
                                      (transaction.refundedAmount ?? 0),
                                  ).toFixed(2),
                                );
                              }}
                            >
                              <RotateCcw className="mr-1 h-4 w-4" />
                              {transaction.refundRequestStatus === "Pending"
                                ? "Approve refund"
                                : "Refund"}
                            </Button>
                            {transaction.refundRequestStatus === "Pending" ? (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => {
                                  setSelected(transaction);
                                  setReason("");
                                  setRefundAmount(
                                    Math.max(
                                      0,
                                      transaction.amount -
                                        (transaction.refundedAmount ?? 0),
                                    ).toFixed(2),
                                  );
                                }}
                              >
                                Reject
                              </Button>
                            ) : null}
                          </SupportWriteAction>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!data?.data.length ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">
                        No transactions found.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
          )}
          <ListPagination
            page={data?.meta?.page ?? page}
            totalPages={totalPages}
            totalItems={totalTransactions}
            pageSize={100}
            isLoading={isFetching}
            itemLabel="transactions"
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selected?.refundRequestStatus === "Pending"
                ? "Review refund request"
                : "Refund payment"}
            </DialogTitle>
            <DialogDescription>
              {selected?.refundRequestStatus === "Pending"
                ? `Customer reason: ${selected.refundRequestReason || "Not provided"}. Approving issues the refund; rejecting records your explanation.`
                : selected?.provider === "Stripe"
                ? "This submits a refund through Stripe. Refunds may take time to appear in the customer’s account."
                : selected?.provider === "Wallet"
                  ? "The amount will be returned to the customer’s wallet."
                  : "Confirm that the offline refund has been issued, then record its reference."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm">
              {selected?.provider} · ₹{selected?.amount}
              {selected && (selected.refundedAmount ?? 0) > 0
                ? ` · Refunded ₹${selected.refundedAmount?.toFixed(2)}`
                : ""}
            </p>
            <div className="space-y-2">
              <Label htmlFor="refund-amount">Refund amount (INR)</Label>
              <Input
                id="refund-amount"
                type="number"
                min="0.01"
                max={
                  selected
                    ? selected.amount - (selected.refundedAmount ?? 0)
                    : undefined
                }
                step="0.01"
                value={refundAmount}
                onChange={(event) => setRefundAmount(event.target.value)}
              />
              {selected ? (
                <p className="text-xs text-muted-foreground">
                  Remaining refundable balance: ₹
                  {(selected.amount - (selected.refundedAmount ?? 0)).toFixed(2)}.
                  {selected.membershipId
                    ? " Memberships must be refunded in full."
                    : ""}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-reason">Reason</Label>
              <Textarea
                id="refund-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
              />
            </div>
            {selected &&
            !["Stripe", "Wallet"].includes(selected.provider) ? (
              <div className="space-y-2">
                <Label htmlFor="refund-reference">Refund reference</Label>
                <Input
                  id="refund-reference"
                  value={refundReference}
                  onChange={(event) => setRefundReference(event.target.value)}
                  maxLength={120}
                />
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelected(null)}>Cancel</Button>
            {selected?.refundRequestStatus === "Pending" ? (
              <Button
                variant="destructive"
                onClick={submitRejectRefundRequest}
                disabled={rejectRequestState.isLoading || reason.trim().length < 3}
              >
                {rejectRequestState.isLoading ? "Rejecting..." : "Reject request"}
              </Button>
            ) : null}
            <Button
              onClick={submitRefund}
              disabled={
                refundState.isLoading ||
                !refundAmount ||
                Number(refundAmount) >
                  (selected?.amount ?? 0) - (selected?.refundedAmount ?? 0) ||
                Boolean(
                  selected?.membershipId &&
                    Math.round(Number(refundAmount) * 100) !==
                      Math.round(
                        (selected.amount - (selected.refundedAmount ?? 0)) * 100,
                      ),
                )
              }
            >
              {refundState.isLoading
                ? "Processing..."
                : selected?.refundRequestStatus === "Pending"
                  ? "Approve & refund"
                  : "Confirm refund"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PaymentTransactions;
