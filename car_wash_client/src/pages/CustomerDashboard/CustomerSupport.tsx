import { FormEvent, useState } from "react";
import { ArrowLeft, LifeBuoy, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import ImagePreview from "@/components/ImagePreview";
import { resolveImageUrl } from "@/utils/imageUrl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { Textarea } from "@/components/ui/textarea";
import {
  complaintCategories,
  type ComplaintCategory,
  type ComplaintTicket,
  useCreateCustomerComplaintMutation,
  useGetCustomerComplaintQuery,
  useGetCustomerComplaintsQuery,
  useMarkCustomerComplaintViewedMutation,
  useReplyToCustomerComplaintMutation,
} from "@/redux/features/complaint/complaintApi";
import { useGetBookingsQuery } from "@/redux/features/bookingNew/bookingNewApi";
import { useGetPublicAppSettingsQuery } from "@/redux/features/settings/settingsApi";

const dateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

const statusClass: Record<ComplaintTicket["status"], string> = {
  Open: "bg-sky-100 text-sky-800",
  InProgress: "bg-amber-100 text-amber-800",
  Resolved: "bg-emerald-100 text-emerald-800",
  Closed: "bg-slate-100 text-slate-700",
};

const errorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (typeof data === "object" && data !== null && "message" in data) {
      if (typeof data.message === "string") return data.message;
    }
  }
  return error instanceof Error ? error.message : "Support request failed.";
};

const bookingOf = (ticket?: ComplaintTicket) =>
  !ticket?.bookingId || typeof ticket.bookingId === "string"
    ? undefined
    : ticket.bookingId;

const CustomerSupport = () => {
  const [selectedId, setSelectedId] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [category, setCategory] = useState<ComplaintCategory>("Booking");
  const [subject, setSubject] = useState("");
  const [initialMessage, setInitialMessage] = useState("");
  const [relatedBookingId, setRelatedBookingId] = useState("");
  const [evidence, setEvidence] = useState<string[]>([]);
  const [reply, setReply] = useState("");
  const bookingsQuery = useGetBookingsQuery({ page: 1, limit: 100 });
  const bookings = bookingsQuery.data?.data?.data ?? [];
  const supportBookings = ["Damage claim", "Re-service"].includes(category)
    ? bookings.filter((booking) => booking.status === "Completed")
    : bookings;
  const ticketsQuery = useGetCustomerComplaintsQuery({ page: 1, limit: 100 });
  const publicSettingsQuery = useGetPublicAppSettingsQuery();
  const ticketQuery = useGetCustomerComplaintQuery(
    { id: selectedId },
    { skip: !selectedId },
  );
  const [createTicket, createState] = useCreateCustomerComplaintMutation();
  const [markViewed] = useMarkCustomerComplaintViewedMutation();
  const [replyToTicket, replyState] = useReplyToCustomerComplaintMutation();
  const tickets = ticketsQuery.data?.data?.data ?? [];
  const ticket = ticketQuery.data?.data;
  const linkedBooking = bookingOf(ticket);
  const linkedCar =
    linkedBooking?.carId && typeof linkedBooking.carId !== "string"
      ? linkedBooking.carId
      : undefined;
  const supportContact = publicSettingsQuery.data?.data?.general;
  const selectTicket = (id: string) => {
    setSelectedId(id);
    void markViewed({ id })
      .unwrap()
      .catch((error: unknown) => toast.error(errorMessage(error)));
  };

  const selectEvidence = async (files: FileList | null) => {
    if (!files?.length) return;
    if (evidence.length + files.length > 2) {
      toast.error("Attach no more than two damage photos.");
      return;
    }
    const dataUrls: string[] = [];
    for (const file of Array.from(files)) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        toast.error("Damage evidence must be a JPEG, PNG, or WebP image.");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Each damage photo must be 5 MB or smaller.");
        return;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === "string"
            ? resolve(reader.result)
            : reject(new Error("Could not read the selected photo."));
        reader.onerror = () => reject(new Error("Could not read the selected photo."));
        reader.readAsDataURL(file);
      }).catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : "Could not read the selected photo.");
        return "";
      });
      if (!dataUrl) return;
      dataUrls.push(dataUrl);
    }
    setEvidence((current) => [...current, ...dataUrls]);
  };

  const submitTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (["Damage claim", "Re-service"].includes(category) && !relatedBookingId) {
      toast.error("Choose the booking related to this request.");
      return;
    }
    try {
      const result = await createTicket({
        category,
        subject: subject.trim(),
        message: initialMessage.trim(),
        ...(relatedBookingId ? { bookingId: relatedBookingId } : {}),
        ...(evidence.length ? { evidence } : {}),
      }).unwrap();
      setSelectedId(result.data._id);
      setSubject("");
      setInitialMessage("");
      setRelatedBookingId("");
      setEvidence([]);
      setCreateOpen(false);
      toast.success("Your support ticket was submitted.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const submitReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedId || !reply.trim()) return;
    try {
      await replyToTicket({ id: selectedId, message: reply.trim() }).unwrap();
      setReply("");
      toast.success("Your reply was sent.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Complaints & Support</h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit a request and follow the conversation with our support team.
          </p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              New complaint
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={submitTicket} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Submit a support ticket</DialogTitle>
                <DialogDescription>
                  {category === "Add-on billing"
                    ? "Describe the extra work you want. Support will confirm the price and get your approval before it is added."
                    : category === "Location change"
                      ? "Request a change to the service location. It will not be changed until support confirms worker coverage and approves it."
                    : category === "Booking modification"
                      ? "Request a package or booking change. Your booking stays unchanged until support confirms it."
                      : category === "Damage claim"
                        ? "Link the booking and attach up to two photos showing the reported damage. The team will review the evidence before deciding next steps."
                        : category === "Re-service"
                          ? "Link the completed booking and explain what was missed. Support will review before scheduling a re-service."
                          : "Include enough detail for our team to help you."}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="complaint-category">Category</Label>
                <Select
                  value={category}
                  onValueChange={(value) => setCategory(value as ComplaintCategory)}
                >
                  <SelectTrigger id="complaint-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {complaintCategories.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="complaint-subject">Subject</Label>
                <Input
                  id="complaint-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  minLength={4}
                  maxLength={120}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="complaint-booking">
                  Related booking
                  {["Damage claim", "Re-service"].includes(category)
                    ? " (required)"
                    : " (optional)"}
                </Label>
                <Select
                  value={relatedBookingId || "none"}
                  onValueChange={(value) =>
                    setRelatedBookingId(value === "none" ? "" : value)
                  }
                >
                  <SelectTrigger id="complaint-booking">
                    <SelectValue placeholder="Choose a booking" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No related booking</SelectItem>
                    {supportBookings.map((booking) => (
                      <SelectItem key={booking._id} value={booking._id}>
                        {booking.serviceNameSnapshot} ·{" "}
                        {new Date(booking.bookingDate).toLocaleDateString()}{" "}
                        {booking.bookingTime}
                      </SelectItem>
                    ))}
                    {supportBookings.length === 0 ? (
                      <SelectItem value="no-completed-bookings" disabled>
                        No completed bookings available
                      </SelectItem>
                    ) : null}
                  </SelectContent>
                </Select>
                {bookingsQuery.isError ? (
                  <p className="text-xs text-amber-700">
                    Booking links are unavailable; you can still submit a request.
                  </p>
                ) : null}
              </div>
              {category === "Damage claim" ? (
                <div className="space-y-2">
                  <Label htmlFor="damage-evidence">Damage evidence photos</Label>
                  <Input
                    id="damage-evidence"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(event) => {
                      void selectEvidence(event.target.files);
                      event.currentTarget.value = "";
                    }}
                  />
                  <p className="text-xs text-slate-500">
                    Up to 2 JPEG, PNG, or WebP images; 5 MB each.
                  </p>
                  {evidence.map((image, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <ImagePreview src={image} alt={`Damage evidence ${index + 1}`} className="h-14 w-20 rounded object-cover" />
                      <Button type="button" size="sm" variant="outline" onClick={() => setEvidence((current) => current.filter((_, itemIndex) => itemIndex !== index))}>
                        Remove photo
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="space-y-2">
                <Label htmlFor="complaint-message">Message</Label>
                <Textarea
                  id="complaint-message"
                  value={initialMessage}
                  onChange={(event) => setInitialMessage(event.target.value)}
                  minLength={2}
                  maxLength={4000}
                  required
                />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={createState.isLoading}>
                  {createState.isLoading ? "Submitting..." : "Submit ticket"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {supportContact?.supportEmail || supportContact?.supportPhone ? (
        <p className="text-sm text-slate-600">
          Need urgent help?{" "}
          {supportContact.supportEmail ? (
            <a
              className="font-medium text-primary hover:underline"
              href={`mailto:${supportContact.supportEmail}`}
            >
              {supportContact.supportEmail}
            </a>
          ) : null}
          {supportContact.supportEmail && supportContact.supportPhone ? " · " : ""}
          {supportContact.supportPhone ? (
            <a
              className="font-medium text-primary hover:underline"
              href={`tel:${supportContact.supportPhone}`}
            >
              {supportContact.supportPhone}
            </a>
          ) : null}
        </p>
      ) : null}

      {selectedId ? ticketQuery.isLoading ? (
        <Card>
          <CardContent className="py-8 text-sm text-slate-500">
            Loading conversation...
          </CardContent>
        </Card>
      ) : ticketQuery.isError || !ticket ? (
        <Card>
          <CardContent className="space-y-4 py-8">
            <p className="text-sm text-red-600">
              Could not load this ticket. Please try again.
            </p>
            <Button variant="outline" onClick={() => setSelectedId("")}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              All tickets
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="space-y-3">
            <Button
              variant="ghost"
              className="w-fit px-0"
              onClick={() => setSelectedId("")}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              All tickets
            </Button>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>{ticket.subject}</CardTitle>
                <p className="mt-1 text-sm text-slate-500">
                  {ticket.ticketNo} · {ticket.category}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass[ticket.status]}`}>
                {ticket.status === "InProgress" ? "In progress" : ticket.status}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {linkedBooking ? (
              <div className="rounded-lg border bg-slate-50 p-4">
                <p className="font-medium">Related booking</p>
                <p className="mt-1 text-sm text-slate-600">
                  {linkedBooking.serviceNameSnapshot || "Wash"}
                  {linkedBooking.bookingDate
                    ? ` · ${new Date(linkedBooking.bookingDate).toLocaleDateString()}`
                    : ""}
                  {linkedBooking.bookingTime
                    ? ` at ${linkedBooking.bookingTime}`
                    : ""}
                  {linkedCar?.registrationNumber
                    ? ` · ${linkedCar.registrationNumber}`
                    : ""}
                </p>
                {linkedBooking.beforePhoto || linkedBooking.afterPhoto ? (
                  <div className="mt-3 flex flex-wrap gap-3 text-sm">
                    {linkedBooking.beforePhoto ? (
                      <a
                        href={resolveImageUrl(linkedBooking.beforePhoto)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline"
                      >
                        Before-service photo
                      </a>
                    ) : null}
                    {linkedBooking.afterPhoto ? (
                      <a
                        href={resolveImageUrl(linkedBooking.afterPhoto)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline"
                      >
                        After-service photo
                      </a>
                    ) : null}
                  </div>
                ) : null}
                {ticket.evidenceUrls?.length ? (
                  <div className="rounded-lg border bg-slate-50 p-4">
                    <p className="font-medium">Claim evidence</p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {ticket.evidenceUrls.map((url, index) => (
                        <a key={`${url}-${index}`} href={resolveImageUrl(url)} target="_blank" rel="noreferrer">
                          <ImagePreview src={url} alt={`Claim evidence ${index + 1}`} className="h-24 w-32 rounded object-cover" />
                        </a>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="space-y-3">
              {ticket.messages.map((item) => (
                <div
                  key={item._id}
                  className={`max-w-3xl rounded-xl p-4 ${
                    item.senderRole === "CUSTOMER"
                      ? "ml-auto bg-primary/5"
                      : "bg-slate-100"
                  }`}
                >
                  <div className="mb-2 flex justify-between gap-4 text-xs text-slate-500">
                    <span>{item.senderRole === "CUSTOMER" ? "You" : "Support team"}</span>
                    <time>{dateTime(item.createdAt)}</time>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-slate-800">{item.message}</p>
                </div>
              ))}
            </div>
            {ticket.status === "Closed" ? (
              <p className="text-sm text-slate-500">
                This ticket is closed. Contact support to open a new request.
              </p>
            ) : (
              <form onSubmit={submitReply} className="space-y-3 border-t pt-4">
                <Label htmlFor="customer-ticket-reply">Add a reply</Label>
                <Textarea
                  id="customer-ticket-reply"
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  maxLength={4000}
                  required
                />
                <Button type="submit" disabled={replyState.isLoading || !reply.trim()}>
                  <Send className="mr-2 h-4 w-4" />
                  {replyState.isLoading ? "Sending..." : "Send reply"}
                </Button>
                {ticket.status === "Resolved" ? (
                  <p className="text-xs text-slate-500">
                    Replying reopens this resolved ticket.
                  </p>
                ) : null}
              </form>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              Your tickets
              {(ticketsQuery.data?.data?.meta?.adminUpdates ?? 0) > 0 ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                  {ticketsQuery.data?.data?.meta?.adminUpdates} new support updates
                </span>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {ticketsQuery.isLoading ? (
              <p className="text-sm text-slate-500">Loading your tickets...</p>
            ) : ticketsQuery.isError ? (
              <p className="text-sm text-red-600">Could not load your tickets. Please refresh.</p>
            ) : tickets.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <LifeBuoy className="h-8 w-8 text-slate-400" />
                <p className="font-medium">No support tickets yet</p>
                <p className="text-sm text-slate-500">Create a ticket if you need help with a wash or your account.</p>
              </div>
            ) : (
              tickets.map((item) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => selectTicket(item._id)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 rounded-lg border p-4 text-left transition hover:bg-slate-50"
                >
                  <span>
                    <span className="block font-semibold text-slate-900">{item.subject}</span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {item.ticketNo} · {item.category} · Updated {dateTime(item.lastMessageAt)}
                    </span>
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass[item.status]}`}>
                    {item.status === "InProgress" ? "In progress" : item.status}
                  </span>
                  {item.adminLastViewedAt ? (
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                      Admin viewed
                    </span>
                  ) : null}
                  {item.lastAdminActivityAt &&
                  new Date(item.lastAdminActivityAt).getTime() >
                    new Date(item.customerLastViewedAt ?? 0).getTime() ? (
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                      New support update
                    </span>
                  ) : null}
                </button>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default CustomerSupport;
