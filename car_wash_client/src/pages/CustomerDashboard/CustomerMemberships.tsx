import { Fragment, useEffect, useMemo, useState } from "react";
import { BadgeCheck, CreditCard, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  useGetCustomerMembershipsPageQuery,
  useGetCustomerPlansQuery,
  useGetMembershipOffersQuery,
  usePurchaseCustomerMembershipMutation,
  useStartStripeMembershipCheckoutMutation,
  useConfirmStripeMembershipPaymentMutation,
  type TMembership,
} from "@/redux/features/membership/membershipApi";
import { useGetMyCarsQuery } from "@/redux/features/car/carApi";
import { useGetMyReferralQuery } from "@/redux/features/offer/offerApi";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import ListPagination from "@/components/ListPagination";
import IconActionButton from "@/components/IconActionButton";

type Related =
  | string
  | {
      _id?: string;
      id?: string;
      name?: string;
      registrationNumber?: string;
    };

const nameOf = (value: Related | undefined) =>
  typeof value === "string"
    ? value
    : (value?.registrationNumber ?? value?.name ?? "Car");

const listOf = <T,>(value: unknown): T[] => {
  if (Array.isArray(value)) return value as T[];
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  for (const candidate of [
    record.data,
    record.result,
    record.results,
    record.docs,
  ]) {
    if (Array.isArray(candidate)) return candidate as T[];
    if (candidate && typeof candidate === "object") {
      const nested = candidate as Record<string, unknown>;
      for (const item of [
        nested.data,
        nested.result,
        nested.results,
        nested.docs,
      ]) {
        if (Array.isArray(item)) return item as T[];
      }
    }
  }
  return [];
};

const CustomerMemberships = () => {
  const { page, setPage, sortBy, sortOrder, sortByColumn, pageSize } =
    useServerTable("startDate");
  const [searchParams] = useSearchParams();
  const [carId, setCarId] = useState("");
  const [planId, setPlanId] = useState("");
  const [offerId, setOfferId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [paymentChoice, setPaymentChoice] = useState<
    "UPI" | "Stripe" | "Offline"
  >("UPI");
  const referralQuery = useGetMyReferralQuery();
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const carsQuery = useGetMyCarsQuery();
  const membershipsQuery = useGetCustomerMembershipsPageQuery({
    page,
    limit: pageSize,
    sortBy,
    sortOrder,
  }, {
    pollingInterval: 30_000,
  });
  const offersQuery = useGetMembershipOffersQuery(planId, { skip: !planId });
  const [purchase, purchaseState] = usePurchaseCustomerMembershipMutation();
  const [startCheckout, checkoutState] =
    useStartStripeMembershipCheckoutMutation();
  const [confirmCheckout] = useConfirmStripeMembershipPaymentMutation();
  const cars = useMemo(
    () =>
      listOf<{
        _id: string;
        societyId: Related;
        registrationNumber: string;
        make?: string;
        model?: string;
        status: string;
        verificationStatus?: string;
      }>(carsQuery.data).filter(
        (car) =>
          car.status === "Active" && car.verificationStatus === "VERIFIED",
      ),
    [carsQuery.data],
  );
  const offers = useMemo(
    () =>
      listOf<{
        _id: string;
        title: string;
        discountType: "Percentage" | "Fixed";
        discountValue: number;
      }>(offersQuery.data),
    [offersQuery.data],
  );
  const plansQuery = useGetCustomerPlansQuery({ carId }, { skip: !carId });
  const plans = useMemo(
    () =>
      listOf<{
        _id: string;
        name: string;
        description?: string;
        societyId: Related;
        price: number;
        includedWashes: number;
        validityDays: number;
        services: string[];
        billingCycle: string;
        dailyWashServiceId?: Related;
      }>(plansQuery.data),
    [plansQuery.data],
  );
  const societyPlans = plans;
  const selectedPlan = societyPlans.find((plan) => plan._id === planId);

  useEffect(() => {
    if (planId && !societyPlans.some((plan) => plan._id === planId)) {
      setPlanId("");
      setOfferId("");
    }
  }, [planId, societyPlans]);

  const paymentSessionId = searchParams.get("session_id");
  useEffect(() => {
    if (!paymentSessionId) return;
    confirmCheckout({ sessionId: paymentSessionId })
      .unwrap()
      .then(() => {
        toast.success("Membership payment confirmed.");
        membershipsQuery.refetch();
      })
      .catch(() => {
        toast.error(
          "Payment is not confirmed yet. Refresh your memberships shortly.",
        );
      })
      .finally(() => {
        window.history.replaceState({}, "", window.location.pathname);
      });
  }, [paymentSessionId, confirmCheckout, membershipsQuery]);

  const payForMembership = async (
    membership: TMembership,
    checkoutMethod: "UPI" | "Stripe",
  ) => {
    if (
      membership.paymentMethod === "Cash" &&
      membership.status === "Pending" &&
      membership.paymentStatus !== "Paid"
    ) {
      toast.error(
        "This membership is waiting for Admin to confirm the offline cash payment.",
      );
      return;
    }
    try {
      const checkout = await startCheckout({
        membershipId: membership._id,
        checkoutMethod,
      }).unwrap();
      if (checkout.alreadyPaid) {
        toast.success("This membership is already paid.");
        await membershipsQuery.refetch();
        return;
      }
      if (!checkout.url) {
        throw new Error("Checkout URL is unavailable.");
      }
      window.location.assign(checkout.url);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(
        response.data?.message || "Unable to start membership payment.",
      );
    }
  };

  const purchaseMembership = async () => {
    if (!carId || !planId) {
      toast.error("Choose a verified car and an available plan.");
      return;
    }
    try {
      const membership = await purchase({
        carId,
        planId,
        paymentMethod: paymentChoice === "Offline" ? "Cash" : paymentChoice,
        ...(offerId ? { offerId } : {}),
        ...(couponCode ? { couponCode: couponCode.trim().toUpperCase() } : {}),
        ...(referralCode ? { referralCode: referralCode.trim().toUpperCase() } : {}),
        startDate,
      }).unwrap();
      if (membership.paymentStatus === "Paid") {
        toast.success("Your free membership plan is active.");
        await membershipsQuery.refetch();
      } else if (paymentChoice === "Offline") {
        toast.success(
          "Cash payment request submitted. The membership will activate after an admin records the payment.",
        );
        await membershipsQuery.refetch();
      } else {
        await payForMembership(
          membership,
          paymentChoice === "UPI" ? "UPI" : "Stripe",
        );
      }
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(
        response.data?.message || "Membership purchase could not be started.",
      );
    }
  };

  const shareReferralCode = async () => {
    const code = referralQuery.data?.data?.code;
    if (!code) {
      toast.error("Your referral code is not available yet.");
      return;
    }
    const message = `Use my CarWash referral code ${code} when you purchase a membership.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "CarWash referral", text: message });
      } else {
        await navigator.clipboard.writeText(code);
        toast.success("Referral code copied.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error("Referral code could not be shared.");
    }
  };

  const memberships = membershipsQuery.data?.data ?? [];
  const membershipTotal = membershipsQuery.data?.meta?.total ?? memberships.length;
  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Membership Plans</h1>
        <p className="mt-1 text-sm text-slate-600">
          Buy a plan with a set number of washes and a validity period for your
          verified car. For a one-time wash, use Book a Wash.
        </p>
        <Button className="mt-3" variant="outline" asChild>
          <Link to="/customer/book-service">Book a one-time wash</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Offers & Referral Rewards</CardTitle>
          <CardDescription>
            Share your referral code. When a referred member completes their first paid membership, you receive ₹100 wallet credit; the member also receives up to ₹100 off.
          </CardDescription>
        </CardHeader>
        <CardContent className="counter-card-grid">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-slate-500">Your referral code</p>
            <p className="mt-1 font-mono text-lg font-bold">
              {referralQuery.data?.data?.code ?? "Loading..."}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-slate-500">Total referrals</p>
            <p className="mt-1 text-lg font-bold">{referralQuery.data?.data?.totalReferrals ?? 0}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-slate-500">Completed referrals</p>
            <p className="mt-1 text-lg font-bold">{referralQuery.data?.data?.completedReferrals ?? 0}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-slate-500">Earned rewards</p>
            <p className="mt-1 text-lg font-bold text-emerald-700">
              ₹{referralQuery.data?.data?.earnedAmount ?? 0}
            </p>
          </div>
        </CardContent>
        <div className="px-6 pb-6">
          {referralQuery.isError ? (
            <p role="alert" className="mb-3 text-sm text-destructive">
              Referral details could not be loaded.
            </p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            disabled={referralQuery.isLoading}
            onClick={() => void shareReferralCode()}
          >
            Share referral code
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Buy a membership plan
          </CardTitle>
          <CardDescription>
            Plans and eligible offers are based on your car&apos;s society.
            Choose a wash service and pay per visit from Book a Wash if you do
            not want a plan.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <label className="space-y-2 text-sm font-medium">
            Verified car
            <select
              value={carId}
              onChange={(event) => {
                setCarId(event.target.value);
                setPlanId("");
                setOfferId("");
              }}
              className="h-10 w-full rounded-md border bg-background px-3"
            >
              <option value="">Select a car</option>
              {cars.map((car) => (
                <option key={car._id} value={car._id}>
                  {car.registrationNumber} ·{" "}
                  {[car.make, car.model].filter(Boolean).join(" ")}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium">
            Membership plan
            <select
              value={planId}
              onChange={(event) => {
                setPlanId(event.target.value);
                setOfferId("");
              }}
              disabled={!carId || plansQuery.isLoading || plansQuery.isError}
              className="h-10 w-full rounded-md border bg-background px-3 disabled:opacity-50"
            >
              <option value="">
                {plansQuery.isLoading
                  ? "Loading plans..."
                  : plansQuery.isError
                    ? "Plans could not be loaded"
                    : !carId
                      ? "Select a car first"
                      : "Select a plan"}
              </option>
              {societyPlans.map((plan) => (
                <option key={plan._id} value={plan._id}>
                  {plan.name} · ₹{plan.price} · {plan.validityDays} days
                </option>
              ))}
            </select>
            {plansQuery.isError && carId && (
              <span className="text-xs text-red-600">
                Plans could not be loaded. Please refresh and try again.
              </span>
            )}
            {!plansQuery.isLoading &&
              !plansQuery.isError &&
              carId &&
              societyPlans.length === 0 && (
                <span className="text-xs text-slate-500">
                  No active plans are available for this car&apos;s society.
                </span>
              )}
          </label>
          {selectedPlan && (
            <div className="rounded-md border bg-slate-50 p-4 text-sm md:col-span-2">
              <p className="font-semibold text-slate-900">
                {selectedPlan.name}
              </p>
              {selectedPlan.description && (
                <p className="mt-1 text-slate-600">
                  {selectedPlan.description}
                </p>
              )}
              <p className="mt-2 text-slate-700">
                ₹{selectedPlan.price} · {selectedPlan.includedWashes} washes ·{" "}
                {selectedPlan.validityDays} days · {selectedPlan.billingCycle}
              </p>
              <p className="mt-1 text-slate-700">
                Services:{" "}
                {selectedPlan.services?.join(", ") || "No services listed"}
              </p>
              {selectedPlan.billingCycle === "Monthly" && (
                <p className="mt-1 text-slate-700">
                  Daily wash:{" "}
                  {typeof selectedPlan.dailyWashServiceId === "string"
                    ? selectedPlan.dailyWashServiceId
                    : selectedPlan.dailyWashServiceId?.name || "Plan service"}
                  . After payment, bookings are created for the validity
                  period. Worker assignment is handled separately and does not
                  block your membership.
                </p>
              )}
            </div>
          )}
          {offers.length > 0 && (
            <label className="space-y-2 text-sm font-medium">
              Offer (optional)
              <select
                value={offerId}
                onChange={(event) => setOfferId(event.target.value)}
                className="h-10 w-full rounded-md border bg-background px-3"
              >
                <option value="">No offer</option>
                {offers.map((offer) => (
                  <option key={offer._id} value={offer._id}>
                    {offer.title} · {offer.discountValue}
                    {offer.discountType === "Percentage" ? "%" : " off"}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="space-y-2 text-sm font-medium">
            Coupon code (optional)
            <input
              value={couponCode}
              maxLength={30}
              placeholder="Enter coupon"
              onChange={(event) => setCouponCode(event.target.value.toUpperCase())}
              className="h-10 w-full rounded-md border bg-background px-3 uppercase"
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Referral code (optional)
            <input
              value={referralCode}
              maxLength={30}
              placeholder="Enter friend's referral code"
              onChange={(event) => setReferralCode(event.target.value.toUpperCase())}
              className="h-10 w-full rounded-md border bg-background px-3 uppercase"
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            Membership start date
            <input
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="h-10 w-full rounded-md border bg-background px-3"
            />
            <span className="block text-xs font-normal text-slate-500">
              This starts the membership&apos;s service schedule. Plan washes
              are scheduled automatically; you do not need to book each day
              separately.
            </span>
          </label>
          <label className="space-y-2 text-sm font-medium">
            Payment method
            <select
              value={paymentChoice}
              onChange={(event) =>
                setPaymentChoice(
                  event.target.value as "UPI" | "Stripe" | "Offline",
                )
              }
              className="h-10 w-full rounded-md border bg-background px-3"
            >
              <option value="UPI">Online UPI</option>
              <option value="Stripe">Online card</option>
              <option value="Offline">Cash payment (Admin confirms)</option>
            </select>
            {paymentChoice === "Offline" && (
              <span className="block text-xs font-normal text-slate-500">
                The membership stays pending until an admin records the cash payment.
              </span>
            )}
          </label>
          <div className="md:col-span-2">
            <Button
              onClick={purchaseMembership}
              disabled={
                !carId ||
                !planId ||
                purchaseState.isLoading ||
                checkoutState.isLoading
              }
            >
              <CreditCard className="mr-2 h-4 w-4" />
              {purchaseState.isLoading || checkoutState.isLoading
                ? "Processing..."
                : paymentChoice === "Offline"
                  ? "Request offline payment"
                  : "Continue to payment"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold">Your purchased memberships</h2>
          <p className="text-sm text-slate-500">
            {membershipTotal} membership{membershipTotal === 1 ? "" : "s"}
          </p>
        </div>
        {membershipsQuery.isLoading ? (
          <p className="text-sm text-slate-500">Loading memberships...</p>
        ) : membershipsQuery.isError ? (
          <p className="text-sm text-red-600">
            Memberships could not be loaded.
          </p>
        ) : memberships.length === 0 ? (
          <p className="text-sm text-slate-500">No purchased memberships yet. Buy a plan above to get started.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <Table className="min-w-[1500px]">
              <TableHeader>
                <TableRow>
                  <SortableTableHead label="Purchased Plan" sortKey="plan" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Vehicle" sortKey="car" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Services" sortKey="services" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Start date" sortKey="startDate" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="End date" sortKey="endDate" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Renewal date" sortKey="endDate" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Completed" sortKey="completedWashes" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Scheduled" sortKey="scheduledWashes" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Available" sortKey="remainingWashes" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Status" sortKey="status" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Payment" sortKey="paymentStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Days remaining" sortKey="daysRemaining" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Amount" sortKey="amount" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {memberships.map((membership) => {
                  const completed =
                    membership.completedWashes ?? membership.usedWashes ?? 0;
                  const offlinePaymentPending =
                    membership.paymentMethod === "Cash" &&
                    membership.status === "Pending" &&
                    membership.paymentStatus !== "Paid";
                  const reserved = membership.reservedWashes ?? 0;
                  const available =
                    membership.remainingWashes ??
                    Math.max(
                      0,
                      (membership.includedWashes ?? 0) -
                        (membership.usedWashes ?? 0) -
                        reserved,
                    );

                  return (
                    <Fragment key={membership._id}>
                      <TableRow>
                        <TableCell className="font-semibold">{membership.planNameSnapshot || nameOf(membership.planId)}</TableCell>
                        <TableCell>{nameOf(membership.carId)}</TableCell>
                        <TableCell className="max-w-[260px] whitespace-normal">{membership.planServicesSnapshot?.join(", ") || "Plan services"}</TableCell>
                        <TableCell className="whitespace-nowrap">{new Date(membership.startDate).toLocaleDateString()}</TableCell>
                        <TableCell className="whitespace-nowrap">{new Date(membership.endDate).toLocaleDateString()}</TableCell>
                        <TableCell className="whitespace-nowrap">{new Date(membership.renewalDueDate || membership.endDate).toLocaleDateString()}{membership.renewalDueSoon ? " · Due soon" : ""}</TableCell>
                        <TableCell>{completed}</TableCell>
                        <TableCell>{reserved}</TableCell>
                        <TableCell>{available} / {membership.includedWashes ?? 0}</TableCell>
                        <TableCell className="font-medium">{membership.status}</TableCell>
                        <TableCell>
                          {membership.paymentStatus}
                          {membership.paymentMethod === "Cash" &&
                          membership.status === "Pending" &&
                          membership.paymentStatus !== "Paid" ? (
                            <p className="mt-1 text-xs text-amber-700">
                              Cash awaiting Admin confirmation
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>{membership.status === "Active" ? membership.daysRemaining ?? 0 : "—"}</TableCell>
                        <TableCell className="whitespace-nowrap font-semibold">
                          ₹{membership.totalAmount}
                        </TableCell>
                        <TableCell className="text-right">
                          {membership.paymentStatus !== "Paid" &&
                          membership.status === "Pending" ? (
                            <IconActionButton
                              label={offlinePaymentPending ? "Offline payment pending" : "Pay now"}
                              onClick={() =>
                                void payForMembership(
                                  membership,
                                  membership.paymentMethod === "UPI" ||
                                    (!membership.paymentMethod &&
                                      paymentChoice === "UPI")
                                    ? "UPI"
                                    : "Stripe",
                                )
                              }
                              disabled={
                                checkoutState.isLoading ||
                                offlinePaymentPending
                              }
                            ><CreditCard className="h-4 w-4" /></IconActionButton>
                          ) : membership.paymentStatus === "Paid" &&
                            membership.status === "Active" ? (
                            <BadgeCheck
                              aria-label="Active and paid"
                              className="ml-auto h-5 w-5 text-emerald-600"
                            />
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={14} className="bg-slate-50/60">
                          <details className="group">
                            <summary className="cursor-pointer text-sm font-medium text-slate-700 marker:text-slate-400">
                              Daily wash history ({membership.washHistory?.length ?? 0})
                            </summary>
                            {membership.washHistory?.length ? (
                              <div className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white px-3">
                                {membership.washHistory.map((wash) => (
                                  <div
                                    key={wash._id}
                                    className="flex flex-col justify-between gap-1 py-2 text-sm sm:flex-row"
                                  >
                                    <span>
                                      {new Date(wash.bookingDate).toLocaleDateString()} at{" "}
                                      {wash.bookingTime} · {wash.serviceNameSnapshot}
                                    </span>
                                    <span className="text-slate-500">
                                      {wash.status} / {wash.workStatus || "Not started"}
                                      {wash.workCompletedAt
                                        ? ` · Completed ${new Date(wash.workCompletedAt).toLocaleString()}`
                                        : ""}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-2 text-sm text-slate-500">
                                No daily washes scheduled yet.
                              </p>
                            )}
                          </details>
                        </TableCell>
                      </TableRow>
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {!membershipsQuery.isLoading && !membershipsQuery.isError && (
          <ListPagination
            page={page}
            totalPages={membershipsQuery.data?.meta?.totalPages ?? 1}
            totalItems={membershipTotal}
            pageSize={pageSize}
            isLoading={membershipsQuery.isFetching}
            itemLabel="memberships"
            onPageChange={setPage}
          />
        )}
      </section>
    </div>
  );
};

export default CustomerMemberships;
