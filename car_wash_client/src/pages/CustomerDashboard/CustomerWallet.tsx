import { FormEvent, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { RefreshCw, Wallet as WalletIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  useConfirmStripeBookingPaymentMutation,
} from "@/redux/features/bookingNew/bookingNewApi";
import {
  useCreateWalletRechargeCheckoutMutation,
  useGetMyWalletQuery,
  useRedeemWalletLoyaltyPointsMutation,
} from "@/redux/features/payment/transactionsApi";

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const errorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (typeof data === "object" && data !== null && "message" in data) {
      return String(data.message);
    }
  }
  return "The request could not be completed. Please try again.";
};

export default function CustomerWallet() {
  const [amount, setAmount] = useState("500");
  const [points, setPoints] = useState("");
  const [error, setError] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const confirmedSession = useRef("");
  const pendingRedemption = useRef<{ points: string; requestId: string } | null>(null);
  const walletQuery = useGetMyWalletQuery({ page: 1, limit: 50 });
  const [startRecharge, rechargeState] = useCreateWalletRechargeCheckoutMutation();
  const [redeemPoints, redeemState] = useRedeemWalletLoyaltyPointsMutation();
  const [confirmPayment] = useConfirmStripeBookingPaymentMutation();
  const refetchWallet = walletQuery.refetch;
  const wallet = walletQuery.currentData;
  const sessionId = searchParams.get("session_id");

  useEffect(() => {
    if (!sessionId || confirmedSession.current === sessionId) return;
    confirmedSession.current = sessionId;
    void (async () => {
      try {
        await confirmPayment({ sessionId }).unwrap();
        await refetchWallet();
        toast.success("Wallet recharge confirmed.");
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        const next = new URLSearchParams(searchParams);
        next.delete("session_id");
        next.delete("payment");
        setSearchParams(next, { replace: true });
      }
    })();
  }, [confirmPayment, searchParams, setSearchParams, refetchWallet, sessionId]);

  const recharge = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const rechargeAmount = Number(amount);
    if (
      !Number.isInteger(rechargeAmount) ||
      rechargeAmount < 100 ||
      rechargeAmount > 50_000
    ) {
      setError("Enter a whole-number recharge amount from ₹100 to ₹50,000.");
      return;
    }
    try {
      const result = await startRecharge({ amount: rechargeAmount }).unwrap();
      if (result.alreadyPaid) {
        await refetchWallet();
        setError("This wallet recharge is already complete.");
        return;
      }
      if (!result.url) {
        throw new Error("Checkout URL is unavailable.");
      }
      window.location.assign(result.url);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  };

  const redeem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const requestId =
      pendingRedemption.current?.points === points
        ? pendingRedemption.current.requestId
        : crypto.randomUUID();
    pendingRedemption.current = { points, requestId };
    try {
      await redeemPoints({
        points: Number(points),
        requestId,
      }).unwrap();
      setPoints("");
      pendingRedemption.current = null;
      toast.success("Points converted to wallet credit.");
    } catch (cause) {
      setError(errorMessage(cause));
    }
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">My Wallet</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Recharge securely, use wallet balance for eligible bookings, and convert loyalty points to wallet credit.
        </p>
      </header>

      {error ? (
        <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {searchParams.get("payment") === "cancelled" ? (
        <p className="rounded-md border bg-white p-3 text-sm text-muted-foreground">
          Recharge checkout was cancelled; your wallet was not charged.
        </p>
      ) : null}

      {walletQuery.isError ? (
        <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
          Wallet details could not be loaded.
        </p>
      ) : null}
      <section className="counter-card-grid">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <WalletIcon className="h-5 w-5" aria-hidden="true" />
              Available balance
            </CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-bold">
            {wallet ? money(wallet.balance) : "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Loyalty points</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{wallet?.loyaltyPoints ?? "—"}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Earn 1 point per ₹100 actually paid. 1 point converts to ₹1 wallet credit.
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recharge wallet</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(event) => void recharge(event)} className="space-y-3">
              <label className="grid gap-1 text-sm font-medium">
                Amount (₹100–₹50,000)
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  required
                  value={amount}
                  onChange={(event) => {
                    if (/^\d*$/.test(event.target.value)) {
                      setAmount(event.target.value);
                    }
                  }}
                  className="h-10 rounded-md border px-3"
                />
              </label>
              <Button type="submit" disabled={rechargeState.isLoading}>
                {rechargeState.isLoading ? "Opening secure checkout…" : "Recharge with Stripe"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Convert loyalty points</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(event) => void redeem(event)} className="space-y-3">
              <label className="grid gap-1 text-sm font-medium">
                Points to convert
                <input
                  type="number"
                  min="1"
                  max={wallet?.loyaltyPoints || undefined}
                  step="1"
                  required
                  value={points}
                  onChange={(event) => setPoints(event.target.value)}
                  className="h-10 rounded-md border px-3"
                />
              </label>
              <Button
                type="submit"
                variant="outline"
                disabled={redeemState.isLoading || !wallet?.loyaltyPoints}
              >
                {redeemState.isLoading ? "Converting…" : "Convert to wallet credit"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-3">
            <span>Wallet activity</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => refetchWallet()}
              disabled={walletQuery.isFetching}
            >
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {walletQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading wallet activity…</p>
          ) : wallet?.transactions.length ? (
            <div className="divide-y">
              {wallet.transactions.map((transaction) => (
                <article key={transaction._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{transaction.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(transaction.createdAt).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className={transaction.balanceChange >= 0 ? "font-semibold text-emerald-700" : "font-semibold text-slate-900"}>
                      {transaction.balanceChange >= 0 ? "+" : "−"}
                      {money(Math.abs(transaction.balanceChange))}
                    </p>
                    {transaction.pointsChange ? (
                      <p className="text-xs text-muted-foreground">
                        {transaction.pointsChange > 0 ? "+" : ""}
                        {transaction.pointsChange} points
                      </p>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">No wallet activity yet.</p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
