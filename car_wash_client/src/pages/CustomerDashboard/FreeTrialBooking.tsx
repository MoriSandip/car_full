import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, Droplets } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  useCreateFreeTrialBookingMutation,
  useGetFreeTrialAvailabilityQuery,
  useGetFreeTrialOptionsQuery,
  useGetFreeTrialStatusQuery,
  type CustomerAvailableSlot,
  type FreeTrialSocietyOption,
} from "@/redux/features/bookingNew/bookingNewApi";

const getMinimumBookingDate = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const date = new Date(
    `${value("year")}-${value("month")}-${value("day")}T00:00:00.000Z`,
  );
  date.setUTCDate(date.getUTCDate() + 4);
  return date.toISOString().slice(0, 10);
};

const FreeTrialBooking = () => {
  const [societyId, setSocietyId] = useState("");
  const [carId, setCarId] = useState("");
  const [bookingDate, setBookingDate] = useState("");
  const [bookingTime, setBookingTime] = useState("");
  const { data: optionsResponse, isLoading, isError, refetch } =
    useGetFreeTrialOptionsQuery();
  const {
    data: trialStatusResponse,
    isLoading: isLoadingTrialStatus,
    isError: isTrialStatusError,
    refetch: refetchTrialStatus,
  } = useGetFreeTrialStatusQuery(undefined, {
    pollingInterval: 30_000,
    refetchOnMountOrArgChange: true,
  });
  const [createBooking, { isLoading: isCreating }] =
    useCreateFreeTrialBookingMutation();
  const societies = optionsResponse?.data ?? [];
  const selectedSociety = societies.find(
    (society) => society.societyId === societyId,
  );
  const selectedCar = selectedSociety?.cars.find((car) => car._id === carId);
  const {
    data: availabilityResponse,
    isFetching: isLoadingSlots,
    isError: isSlotsError,
  } = useGetFreeTrialAvailabilityQuery(
    { carId, date: bookingDate },
    { skip: !carId || !bookingDate },
  );
  const slots = useMemo(
    () => availabilityResponse?.data ?? [],
    [availabilityResponse],
  );

  if (isLoadingTrialStatus) {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Checking trial eligibility…
      </p>
    );
  }
  if (isTrialStatusError) {
    return (
      <div className="space-y-3 p-6">
        <p role="alert" className="text-sm text-destructive">
          Trial eligibility could not be confirmed.
        </p>
        <Button variant="outline" onClick={() => void refetchTrialStatus()}>
          Try again
        </Button>
      </div>
    );
  }
  if (trialStatusResponse?.data.trialUsed) {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        This one-time introductory trial has already been used.
      </p>
    );
  }

  const handleSocietyChange = (nextSocietyId: string) => {
    setSocietyId(nextSocietyId);
    setCarId("");
    setBookingDate("");
    setBookingTime("");
  };

  const handleSubmit = async () => {
    if (!selectedSociety?.trialAvailable || !selectedCar?.eligible) return;
    try {
      await createBooking({ carId, bookingDate, bookingTime }).unwrap();
      toast.success(
        `Trial wash requested. The wash is free; ₹${selectedSociety.travelFee ?? 0} travel fee is payable in cash after service.`,
      );
      setCarId("");
      setBookingDate("");
      setBookingTime("");
      await refetch();
    } catch (error) {
      const message =
        (error as { data?: { message?: string } })?.data?.message ??
        "Could not book the introductory wash.";
      toast.error(message);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Introductory wash
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Available to eligible customers in societies without an active
          membership plan. Each registered phone number and vehicle can use one
          trial.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Droplets className="h-5 w-5" />
            Book your one-time trial
          </CardTitle>
          <CardDescription>
            Choose a society, eligible vehicle, date, and available time.
            Booking must be made at least 4 days in advance.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {isLoading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Checking trial eligibility…
            </p>
          ) : isError ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">
                Trial availability could not be loaded.
              </p>
              <Button variant="outline" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          ) : societies.length === 0 ? (
            <p role="status" className="text-sm text-muted-foreground">
              Add a society, flat, and vehicle to your account to check trial
              availability.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="trial-society">Society</Label>
                <select
                  id="trial-society"
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={societyId}
                  onChange={(event) => handleSocietyChange(event.target.value)}
                >
                  <option value="">Select a society</option>
                  {societies.map((society: FreeTrialSocietyOption) => (
                    <option key={society.societyId} value={society.societyId}>
                      {society.societyName}
                    </option>
                  ))}
                </select>
              </div>

              {selectedSociety && !selectedSociety.trialAvailable ? (
                <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                  {selectedSociety.unavailableReason ??
                    "A free trial is not currently available in this society."}
                </p>
              ) : null}

              {selectedSociety?.trialAvailable ? (
                <>
                  <div className="rounded-md bg-slate-50 p-3 text-sm">
                    <p className="font-medium">
                      {selectedSociety.trialWashService?.name ?? "Trial wash"}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      Wash: Free · Travel fee: ₹
                      {selectedSociety.travelFee ?? 0} (cash after service)
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="trial-car">Eligible vehicle</Label>
                    <select
                      id="trial-car"
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={carId}
                      onChange={(event) => {
                        setCarId(event.target.value);
                        setBookingTime("");
                      }}
                    >
                      <option value="">Select a vehicle</option>
                      {selectedSociety.cars.map((car) => (
                        <option
                          key={car._id}
                          value={car._id}
                          disabled={!car.eligible}
                        >
                          {car.registrationNumber}
                          {car.make || car.model
                            ? ` — ${[car.make, car.model].filter(Boolean).join(" ")}`
                            : ""}
                          {!car.eligible
                            ? ` — ${car.unavailableReason ?? "Not eligible"}`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedCar?.eligible ? (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="trial-date">Service date</Label>
                        <input
                          id="trial-date"
                          type="date"
                          min={getMinimumBookingDate()}
                          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                          value={bookingDate}
                          onChange={(event) => {
                            setBookingDate(event.target.value);
                            setBookingTime("");
                          }}
                        />
                      </div>

                      {bookingDate ? (
                        <div className="space-y-2">
                          <Label>Available time</Label>
                          {isLoadingSlots ? (
                            <p role="status" className="text-sm text-muted-foreground">
                              Checking available times…
                            </p>
                          ) : isSlotsError ? (
                            <p role="alert" className="text-sm text-destructive">
                              Available times could not be loaded. Change the
                              date or try again.
                            </p>
                          ) : slots.length === 0 ? (
                            <p role="status" className="text-sm text-muted-foreground">
                              No available time slots for this date.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {(slots as CustomerAvailableSlot[]).map((slot) => (
                                <Button
                                  key={`${slot._id}-${slot.startTime}`}
                                  type="button"
                                  variant={
                                    bookingTime === slot.startTime
                                      ? "default"
                                      : "outline"
                                  }
                                  onClick={() => setBookingTime(slot.startTime)}
                                >
                                  {slot.startTime}
                                </Button>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </>
              ) : null}
            </>
          )}

          <Button
            onClick={() => void handleSubmit()}
            disabled={
              isCreating ||
              !selectedSociety?.trialAvailable ||
              !selectedCar?.eligible ||
              !bookingDate ||
              !bookingTime
            }
          >
            <CalendarDays className="mr-2 h-4 w-4" />
            {isCreating ? "Booking…" : "Request trial wash"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default FreeTrialBooking;
