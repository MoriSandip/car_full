import { useState } from "react";
import { CalendarDays, RefreshCw, UserRoundCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import {
  useAssignWorkerToBookingMutation,
  useGetBookingWorkerRosterQuery,
  useGetBookingsForAssignmentQuery,
  type TAssignmentBooking,
  type TAssignmentReference,
  type TAssignmentWorkerAvailability,
} from "@/redux/features/bookingNew/bookingAssignmentApi";
import { useReviewTrialEligibilityMutation } from "@/redux/features/bookingNew/bookingNewApi";

const referenceName = (
  value:
    | TAssignmentReference
    | TAssignmentWorkerAvailability
    | null
    | undefined,
  field: string,
) => {
  if (!value || typeof value !== "object") return "—";
  const record = value as Record<string, unknown>;
  const label =
    record[field] ??
    record.name ??
    record.registrationNumber ??
    record.flatNumber;
  return typeof label === "string" ? label : "—";
};

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const getErrorMessage = (error: unknown) => {
  if (!error || typeof error !== "object") {
    return "Action failed. Please try again.";
  }
  const value = error as {
    data?: { message?: string };
    message?: string;
  };
  return value.data?.message || value.message || "Action failed. Please try again.";
};

const TrialBookingRow = ({ booking }: { booking: TAssignmentBooking }) => {
  const [workerId, setWorkerId] = useState("");
  const [message, setMessage] = useState("");
  const [assignWorker, { isLoading: isAssigning }] =
    useAssignWorkerToBookingMutation();
  const [reviewTrial, { isLoading: isReviewing }] =
    useReviewTrialEligibilityMutation();
  const {
    data: roster = [],
    isLoading: isLoadingRoster,
    isError: isRosterError,
  } = useGetBookingWorkerRosterQuery(
    { bookingId: booking._id },
    {
      skip:
        Boolean(booking.workerId) ||
        !["Pending", "Confirmed"].includes(booking.status),
    },
  );
  const prioritizedWorkers = [...roster]
    .filter((worker: TAssignmentWorkerAvailability) => worker.isAvailable)
    .sort(
      (left, right) =>
        Number(Boolean(right.isTrialWorker)) -
        Number(Boolean(left.isTrialWorker)),
    );

  const handleAssign = async () => {
    if (!workerId) return;
    setMessage("");
    try {
      await assignWorker({ bookingId: booking._id, workerId }).unwrap();
      setMessage("Worker assigned.");
    } catch (error) {
      setMessage(getErrorMessage(error));
    }
  };

  const handleReview = async (
    decision: "allowRetry" | "consume",
  ) => {
    const confirmed = window.confirm(
      decision === "allowRetry"
        ? "Release this one-time trial reservation so the customer may retry?"
        : "Consume the customer's trial eligibility? They will not be able to book another trial.",
    );
    if (!confirmed) return;
    const note =
      decision === "allowRetry"
        ? "Trial eligibility released after admin review."
        : "Trial eligibility consumed after admin review.";
    setMessage("");
    try {
      await reviewTrial({ id: booking._id, body: { decision, note } }).unwrap();
      setMessage(
        decision === "allowRetry"
          ? "Trial eligibility released; customer may book again."
          : "Trial eligibility consumed; no further trial is allowed.",
      );
    } catch (error) {
      setMessage(getErrorMessage(error));
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">
              {referenceName(booking.customerId, "name")} ·{" "}
              {referenceName(booking.carId, "registrationNumber")}
            </CardTitle>
            <CardDescription className="mt-1">
              {referenceName(booking.societyId, "name")} · Flat{" "}
              {referenceName(booking.flatId, "flatNumber")}
            </CardDescription>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
            Introductory trial
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <p>
            <span className="text-muted-foreground">Service: </span>
            {booking.serviceNameSnapshot}
          </p>
          <p>
            <span className="text-muted-foreground">Schedule: </span>
            {formatDate(booking.bookingDate)} at {booking.bookingTime}
          </p>
          <p>
            <span className="text-muted-foreground">Wash: </span>Free
          </p>
          <p>
            <span className="text-muted-foreground">Travel fee: </span>₹
            {booking.trialTravelFeeSnapshot ?? booking.amountPayable} · Cash
          </p>
          <p>
            <span className="text-muted-foreground">Status: </span>
            {booking.status}
          </p>
          <p>
            <span className="text-muted-foreground">Worker: </span>
            {referenceName(booking.workerId, "name")}
          </p>
        </div>

        {!booking.workerId && booking.status !== "Cancelled" ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            {isLoadingRoster ? (
              <p role="status" className="text-sm text-muted-foreground">
                Checking available workers…
              </p>
            ) : isRosterError ? (
              <p role="alert" className="text-sm text-destructive">
                Worker availability could not be loaded.
              </p>
            ) : prioritizedWorkers.length === 0 ? (
              <p role="status" className="text-sm text-muted-foreground">
                No worker is available for this time. Update the shift or
                choose another time before assigning.
              </p>
            ) : (
              <>
                <select
                  aria-label="Select worker"
                  className="h-10 min-w-64 rounded-md border bg-background px-3 text-sm"
                  value={workerId}
                  onChange={(event) => setWorkerId(event.target.value)}
                >
                  <option value="">Select an available worker</option>
                  {prioritizedWorkers.map((worker) => (
                    <option key={worker._id} value={worker._id}>
                      {worker.name}
                      {worker.isTrialWorker ? " · Trial worker (priority)" : ""}
                    </option>
                  ))}
                </select>
                <SupportWriteAction>
                  <Button
                    onClick={() => void handleAssign()}
                    disabled={!workerId || isAssigning}
                  >
                    <UserRoundCheck className="mr-2 h-4 w-4" />
                    {isAssigning ? "Assigning…" : "Assign worker"}
                  </Button>
                </SupportWriteAction>
              </>
            )}
          </div>
        ) : null}

        {booking.trialReviewStatus === "Pending" ? (
          <div className="flex flex-wrap gap-2 border-t pt-3">
            <p className="w-full text-sm text-muted-foreground">
              Review whether the customer may retry this trial or whether the
              one-time eligibility is consumed.
            </p>
            <SupportWriteAction>
              <Button
                variant="outline"
                onClick={() => void handleReview("allowRetry")}
                disabled={isReviewing}
              >
                Allow one retry
              </Button>
              <Button
                variant="destructive"
                onClick={() => void handleReview("consume")}
                disabled={isReviewing}
              >
                Consume eligibility
              </Button>
            </SupportWriteAction>
          </div>
        ) : null}

        {message ? (
          <p role="status" className="text-sm text-muted-foreground">
            {message}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
};

const FreeTrialBookings = () => {
  const {
    data: response,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetBookingsForAssignmentQuery({
    page: 1,
    limit: 500,
    bookingKind: "Trial",
    sortBy: "bookingDate",
    sortOrder: "asc",
  });
  const bookings = response?.data ?? [];

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Free Trial Bookings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review trial requests, prioritize trial workers when assigning,
            and decide retry eligibility after cancellations or no-shows.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RefreshCw
            className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <CalendarDays className="h-4 w-4" />
        {bookings.length} trial booking{bookings.length === 1 ? "" : "s"}
      </div>

      {isLoading ? (
        <p role="status">Loading trial bookings…</p>
      ) : isError ? (
        <p role="alert" className="text-sm text-destructive">
          Trial bookings could not be loaded. Please refresh and try again.
        </p>
      ) : bookings.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No introductory trial bookings yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {bookings.map((booking) => (
            <TrialBookingRow key={booking._id} booking={booking} />
          ))}
        </div>
      )}
    </div>
  );
};

export default FreeTrialBookings;
