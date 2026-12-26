import { useMemo, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import IconActionButton from "@/components/IconActionButton";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import RequestSoftDeleteAction from "@/components/layout/RequestSoftDeleteAction";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isDecimalInput, parsePriceInput } from "@/utils/decimalInput";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGetPlansQuery, type TPlan } from "@/redux/features/plan/planApi";
import {
  useCreateOfferMutation,
  useDeleteOfferMutation,
  useGetOffersQuery,
  useGetReferralsQuery,
  useUpdateOfferMutation,
  type TOffer,
  type TOfferDiscountType,
  type TOfferPayload,
  type TReferral,
  type TReferralCustomer,
} from "@/redux/features/offer/offerApi";

type TMode = "add" | "edit";
type TOfferForm = Omit<
  TOfferPayload,
  "startDate" | "endDate" | "discountValue" | "discountType" | "planId"
> & {
  planId: string;
  discountType: TOfferDiscountType;
  discountValue: string;
  startDate: string;
  endDate: string;
};

const blankOffer: TOfferForm = {
  planId: "",
  title: "",
  description: "",
  discountType: "Percentage",
  discountValue: "10",
  startDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  status: "Active",
  couponCode: "",
  usageLimit: undefined,
  perCustomerLimit: 1,
  imageUrl: "",
  kind: "Offer",
};

const getPlans = (response: unknown): TPlan[] => {
  if (!response || typeof response !== "object") return [];
  const data = (response as { data?: unknown }).data;
  if (Array.isArray(data)) return data as TPlan[];
  if (data && typeof data === "object") {
    const result = (data as { result?: unknown }).result;
    if (Array.isArray(result)) return result as TPlan[];
  }
  return [];
};

const getOffers = (response: unknown): TOffer[] => {
  if (!response || typeof response !== "object") return [];
  const data = (response as { data?: unknown }).data;
  if (Array.isArray(data)) return data as TOffer[];
  if (data && typeof data === "object") {
    const result = (data as { result?: unknown }).result;
    if (Array.isArray(result)) return result as TOffer[];
  }
  return [];
};

const planInfo = (offer: TOffer) =>
  typeof offer.planId === "object" ? offer.planId : undefined;

const referralCustomerName = (customer: TReferralCustomer) =>
  typeof customer === "string"
    ? customer
    : customer.name || customer.email || customer.phone || "Customer";

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const formatDiscount = (offer: Pick<TOffer, "discountType" | "discountValue">) =>
  offer.discountType && offer.discountValue !== undefined
    ? offer.discountType === "Percentage"
      ? `${offer.discountValue}%`
      : `₹${Number(offer.discountValue).toLocaleString("en-IN")}`
    : "—";

const errorMessage = (error: unknown) => {
  if (error && typeof error === "object" && "data" in error) {
    const data = (error as { data?: { message?: string } }).data;
    if (data?.message) return data.message;
  }
  return error instanceof Error ? error.message : "Something went wrong.";
};

export default function Offers() {
  const [search, setSearch] = useState("");
  const [activeKind, setActiveKind] = useState<"Offer" | "Advertisement">("Offer");
  const offerTable = useServerTable("title");
  const referralTable = useServerTable("createdAt");
  const [formOpen, setFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TOffer | null>(null);
  const [selected, setSelected] = useState<TOffer | null>(null);
  const [mode, setMode] = useState<TMode>("add");
  const [form, setForm] = useState<TOfferForm>(blankOffer);
  const [formError, setFormError] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const offersSummaryQuery = useGetOffersQuery();
  const offersQuery = useGetOffersQuery({
    page: offerTable.page,
    limit: offerTable.pageSize,
    sortBy: offerTable.sortBy,
    sortOrder: offerTable.sortOrder,
    kind: activeKind,
    search: search.trim() || undefined,
  });
  const referralsQuery = useGetReferralsQuery({
    page: referralTable.page,
    limit: referralTable.pageSize,
    sortBy: referralTable.sortBy,
    sortOrder: referralTable.sortOrder,
  });
  const plansQuery = useGetPlansQuery();
  const [createOffer, createState] = useCreateOfferMutation();
  const [updateOffer, updateState] = useUpdateOfferMutation();
  const [deleteOffer, deleteState] = useDeleteOfferMutation();
  const offers = useMemo(() => getOffers(offersSummaryQuery.data), [offersSummaryQuery.data]);
  const listedOffers = useMemo(() => getOffers(offersQuery.data), [offersQuery.data]);
  const referrals = referralsQuery.data?.data ?? [];
  const plans = useMemo(() => getPlans(plansQuery.data), [plansQuery.data]);
  const offerTotal = offersQuery.data?.meta?.total ??
    (offersQuery.data?.data && "total" in offersQuery.data.data
      ? offersQuery.data.data.total
      : listedOffers.length);
  const offerTotalPages = Math.max(1, Math.ceil(offerTotal / offerTable.pageSize));
  const referralTotal = referralsQuery.data?.meta?.total ?? referrals.length;
  const referralTotalPages = Math.max(1, Math.ceil(referralTotal / referralTable.pageSize));

  const openForm = (
    nextMode: TMode,
    offer?: TOffer,
    kind: "Offer" | "Advertisement" = activeKind,
  ) => {
    setMode(nextMode);
    setSelected(offer ?? null);
    setFormError("");
    setForm(
      offer
        ? {
            planId:
              typeof offer.planId === "string"
                ? offer.planId
                : offer.planId?._id ?? "",
            title: offer.title,
            description: offer.description ?? "",
            discountType: offer.discountType ?? "Percentage",
            discountValue: String(offer.discountValue ?? 10),
            startDate: offer.startDate.slice(0, 10),
            endDate: offer.endDate.slice(0, 10),
            status: offer.status,
            couponCode: offer.couponCode ?? "",
            usageLimit: offer.usageLimit,
            perCustomerLimit: offer.perCustomerLimit ?? 1,
            imageUrl: offer.imageUrl ?? "",
            kind: offer.kind ?? "Offer",
          }
        : {
            ...blankOffer,
            kind,
            discountValue: kind === "Advertisement" ? "" : blankOffer.discountValue,
          },
    );
    setFormOpen(true);
  };

  const setField = <K extends keyof TOfferForm>(key: K, value: TOfferForm[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const submitForm = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (form.kind !== "Advertisement" && !form.planId) {
      return setFormError("Select a plan for this offer.");
    }
    if (form.endDate < form.startDate) {
      return setFormError("End date must be on or after the start date.");
    }
    const discountValue = parsePriceInput(form.discountValue);
    if (form.kind !== "Advertisement" && discountValue === null) {
      return setFormError("Enter a valid discount amount.");
    }
    if (
      form.kind !== "Advertisement" &&
      form.discountType === "Percentage" &&
      (discountValue === null || discountValue <= 0 || discountValue > 100)
    ) {
      return setFormError("Percentage discount must be between 1 and 100.");
    }
    if (
      form.kind !== "Advertisement" &&
      (discountValue === null || discountValue <= 0)
    ) {
      return setFormError("Discount value must be greater than zero.");
    }

    const payload: TOfferPayload = {
      ...form,
      planId: form.kind === "Advertisement" ? undefined : form.planId,
      discountType:
        form.kind === "Advertisement" ? undefined : form.discountType,
      discountValue:
        form.kind === "Advertisement" ? undefined : discountValue ?? undefined,
      title: form.title.trim(),
      description: form.description?.trim() ?? "",
      couponCode:
        form.kind === "Advertisement"
          ? undefined
          : form.couponCode?.trim().toUpperCase() || undefined,
      usageLimit:
        form.kind === "Advertisement" ? undefined : form.usageLimit || undefined,
      perCustomerLimit:
        form.kind === "Advertisement" ? undefined : form.perCustomerLimit || 1,
      startDate: `${form.startDate}T00:00:00.000Z`,
      endDate: `${form.endDate}T23:59:59.999Z`,
    };
    try {
      if (mode === "edit" && selected) {
        await updateOffer({ id: selected._id, data: payload }).unwrap();
      } else {
        await createOffer(payload).unwrap();
      }
      setFormOpen(false);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError("");
    try {
      await deleteOffer(deleteTarget._id).unwrap();
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(errorMessage(error));
    }
  };

  const sectionOffers = offers.filter((offer) =>
    activeKind === "Advertisement"
      ? offer.kind === "Advertisement"
      : offer.kind !== "Advertisement",
  );
  const activeCount = sectionOffers.filter((offer) => offer.status === "Active").length;
  const currentCount = sectionOffers.filter(
    (offer) =>
      offer.status === "Active" &&
      new Date(offer.startDate) <= new Date() &&
      new Date(offer.endDate) >= new Date(),
  ).length;

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          
          <h1 className="text-2xl font-bold tracking-tight">Offers & Ads</h1>
          <p className="text-sm text-muted-foreground">
            Create promotions and advertisements for customers.
          </p>
        </div>
        <SupportWriteAction>
          <Button onClick={() => openForm("add", undefined, activeKind)}>
            <Plus className="mr-2 h-4 w-4" />
            {activeKind === "Advertisement" ? "Add Advertisement" : "Add Offer"}
          </Button>
        </SupportWriteAction>
      </div>

      <div className="counter-card-grid">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Total {activeKind === "Advertisement" ? "advertisements" : "offers"}</CardTitle></CardHeader><CardContent className="text-2xl font-bold">{sectionOffers.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Active {activeKind === "Advertisement" ? "advertisements" : "offers"}</CardTitle></CardHeader><CardContent className="text-2xl font-bold text-green-600">{activeCount}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Currently available</CardTitle></CardHeader><CardContent className="text-2xl font-bold text-blue-600">{currentCount}</CardContent></Card>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <Tabs
            value={activeKind}
            onValueChange={(value) => {
              setActiveKind(value as "Offer" | "Advertisement");
              offerTable.setPage(1);
              setSearch("");
            }}
          >
            <TabsList className="grid h-auto w-full max-w-md grid-cols-2">
              <TabsTrigger value="Offer">Offers</TabsTrigger>
              <TabsTrigger value="Advertisement">Advertisements</TabsTrigger>
            </TabsList>
            <TabsContent value={activeKind} className="space-y-4">
          <CollapsibleFilterPanel
            className="max-w-none"
            title={
              <CardTitle>
                {activeKind === "Advertisement" ? "Advertisements" : "Offers"}
              </CardTitle>
            }
            hasActiveFilters={Boolean(search.trim())}
          >
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder={
                  activeKind === "Advertisement"
                    ? "Search advertisements..."
                    : "Search offers or plans..."
                }
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  offerTable.setPage(1);
                }}
              />
            </div>
          </CollapsibleFilterPanel>
          {offersQuery.isLoading ? (
            <p className="py-10 text-center text-muted-foreground">Loading offers…</p>
          ) : offersQuery.isError ? (
            <div className="space-y-3 py-10 text-center">
              <p className="text-sm text-destructive">Offers could not be loaded.</p>
              <Button variant="outline" onClick={() => void offersQuery.refetch()}>Retry</Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table className={activeKind === "Advertisement" ? "min-w-[900px]" : "min-w-[1100px]"}>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label={activeKind === "Advertisement" ? "Advertisement" : "Offer"} sortKey="title" activeSortKey={offerTable.sortBy} sortDirection={offerTable.sortOrder} onSort={offerTable.sortByColumn} />
                    <SortableTableHead label="Description" sortKey="description" activeSortKey={offerTable.sortBy} sortDirection={offerTable.sortOrder} onSort={offerTable.sortByColumn} />
                    {activeKind === "Offer" ? (
                      <>
                        <SortableTableHead label="Plan" sortKey="planId" activeSortKey={offerTable.sortBy} sortDirection={offerTable.sortOrder} onSort={offerTable.sortByColumn} />
                        <SortableTableHead label="Discount type" sortKey="discountType" activeSortKey={offerTable.sortBy} sortDirection={offerTable.sortOrder} onSort={offerTable.sortByColumn} />
                        <SortableTableHead label="Discount value" sortKey="discountValue" activeSortKey={offerTable.sortBy} sortDirection={offerTable.sortOrder} onSort={offerTable.sortByColumn} />
                      </>
                    ) : (
                      <TableHead>Promotional image</TableHead>
                    )}
                    <SortableTableHead label="Starts" sortKey="startDate" activeSortKey={offerTable.sortBy} sortDirection={offerTable.sortOrder} onSort={offerTable.sortByColumn} />
                    <SortableTableHead label="Ends" sortKey="endDate" activeSortKey={offerTable.sortBy} sortDirection={offerTable.sortOrder} onSort={offerTable.sortByColumn} />
                    <SortableTableHead label="Status" sortKey="status" activeSortKey={offerTable.sortBy} sortDirection={offerTable.sortOrder} onSort={offerTable.sortByColumn} />
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listedOffers.length === 0 ? (
                    <TableRow><TableCell colSpan={activeKind === "Advertisement" ? 7 : 9} className="h-24 text-center text-muted-foreground">No {activeKind === "Advertisement" ? "advertisements" : "offers"} found.</TableCell></TableRow>
                  ) : listedOffers.map((offer) => (
                    <TableRow key={offer._id}>
                    <TableCell className="font-medium">{offer.title}</TableCell>
                    <TableCell>{offer.description || "—"}</TableCell>
                    {activeKind === "Offer" ? (
                      <>
                        <TableCell>{planInfo(offer)?.name ?? "—"}</TableCell>
                        <TableCell>{offer.discountType ?? "—"}</TableCell>
                        <TableCell className="font-semibold">{formatDiscount(offer)}</TableCell>
                      </>
                    ) : (
                      <TableCell>
                        {offer.imageUrl ? (
                          <a
                            href={offer.imageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary underline-offset-4 hover:underline"
                          >
                            View image
                          </a>
                        ) : "—"}
                      </TableCell>
                    )}
                    <TableCell>{formatDate(offer.startDate)}</TableCell>
                    <TableCell>{formatDate(offer.endDate)}</TableCell>
                      <TableCell>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${offer.status === "Active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>
                          {offer.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <SupportWriteAction>
                            <IconActionButton label={`Edit ${offer.title}`} onClick={() => openForm("edit", offer)}><Pencil className="h-4 w-4" /></IconActionButton>
                            <RequestSoftDeleteAction
                              targetType="offer"
                              targetId={offer._id}
                              recordLabel={offer.title}
                            />
                          </SupportWriteAction>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <ListPagination
                page={offerTable.page}
                totalPages={offerTotalPages}
                totalItems={offerTotal}
                pageSize={offerTable.pageSize}
                itemLabel={activeKind === "Advertisement" ? "advertisements" : "offers"}
                onPageChange={offerTable.setPage}
              />
            </div>
          )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Referral activity</CardTitle>
        </CardHeader>
        <CardContent>
          {referralsQuery.isLoading ? (
            <p className="py-8 text-center text-muted-foreground">Loading referrals…</p>
          ) : referralsQuery.isError ? (
            <div className="space-y-3 py-8 text-center">
              <p role="alert" className="text-sm text-destructive">
                Referral activity could not be loaded.
              </p>
              <Button variant="outline" onClick={() => void referralsQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Referrer" sortKey="referrerId" activeSortKey={referralTable.sortBy} sortDirection={referralTable.sortOrder} onSort={referralTable.sortByColumn} />
                    <SortableTableHead label="Referred customer" sortKey="referredId" activeSortKey={referralTable.sortBy} sortDirection={referralTable.sortOrder} onSort={referralTable.sortByColumn} />
                    <SortableTableHead label="Code" sortKey="code" activeSortKey={referralTable.sortBy} sortDirection={referralTable.sortOrder} onSort={referralTable.sortByColumn} />
                    <SortableTableHead label="Reward" sortKey="rewardAmount" activeSortKey={referralTable.sortBy} sortDirection={referralTable.sortOrder} onSort={referralTable.sortByColumn} />
                    <SortableTableHead label="Status" sortKey="status" activeSortKey={referralTable.sortBy} sortDirection={referralTable.sortOrder} onSort={referralTable.sortByColumn} />
                    <SortableTableHead label="Date" sortKey="createdAt" activeSortKey={referralTable.sortBy} sortDirection={referralTable.sortOrder} onSort={referralTable.sortByColumn} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {referrals.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                        No referrals yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    referrals.map((referral: TReferral) => (
                      <TableRow key={referral._id}>
                        <TableCell>{referralCustomerName(referral.referrerId)}</TableCell>
                        <TableCell>{referralCustomerName(referral.referredId)}</TableCell>
                        <TableCell className="font-mono">{referral.code}</TableCell>
                        <TableCell>₹{Number(referral.rewardAmount || 0).toLocaleString("en-IN")}</TableCell>
                        <TableCell>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            referral.status === "Completed"
                              ? "bg-green-100 text-green-700"
                              : referral.status === "Pending"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-muted text-muted-foreground"
                          }`}>
                            {referral.status}
                          </span>
                        </TableCell>
                        <TableCell>
                          {formatDate(referral.completedAt ?? referral.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              <ListPagination
                page={referralTable.page}
                totalPages={referralTotalPages}
                totalItems={referralTotal}
                pageSize={referralTable.pageSize}
                itemLabel="referrals"
                onPageChange={referralTable.setPage}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {mode === "add"
                ? form.kind === "Advertisement" ? "Add Advertisement" : "Add Offer"
                : form.kind === "Advertisement" ? "Edit Advertisement" : "Edit Offer"}
            </DialogTitle>
            <DialogDescription>
              {form.kind === "Advertisement"
                ? "Publish a customer-facing advertisement with an optional image and validity period."
                : "Apply a discount to the selected plan when customers create a membership."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitForm} className="space-y-4">
            <div className="form-fields-grid grid gap-4 sm:grid-cols-2">
              <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
                {form.kind === "Advertisement" ? "Advertisement details" : "Offer details"}
              </h3>
                {form.kind !== "Advertisement" ? (
              <div className="space-y-2 sm:col-span-2 xl:col-span-3">
                <Label>Plan *</Label>
                <Select value={form.planId} onValueChange={(value) => setField("planId", value)} disabled={plansQuery.isLoading || plansQuery.isError}>
                  <SelectTrigger><SelectValue placeholder={plansQuery.isLoading ? "Loading plans…" : "Select plan"} /></SelectTrigger>
                  <SelectContent>
                    {plans.filter((plan) => plan.status === "Active" || plan._id === form.planId).map((plan) => (
                      <SelectItem key={plan._id} value={plan._id}>
                        {plan.name}{plan.status === "Inactive" ? " (Inactive)" : ""} — ₹{Number(plan.price).toLocaleString("en-IN")}
                      </SelectItem>
                    ))}
                    {selected && !plans.some((plan) => plan._id === form.planId) && (
                      <SelectItem value={form.planId}>{planInfo(selected)?.name ?? "Selected plan"}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
                {plansQuery.isError && (
                  <p role="alert" className="text-sm text-destructive">
                    Plans could not be loaded. Close this form and retry the page.
                  </p>
                )}
              </div>
              ) : null}
              <div className="space-y-2 sm:col-span-2 xl:col-span-3">
                <Label htmlFor="offer-title">Title *</Label>
                <Input id="offer-title" value={form.title} maxLength={100} onChange={(event) => setField("title", event.target.value)} required />
              </div>
              {form.kind !== "Advertisement" ? (
              <>
              <div className="space-y-2">
                <Label>Discount type *</Label>
                <Select value={form.discountType} onValueChange={(value) => setField("discountType", value as TOfferForm["discountType"])}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Percentage">Percentage</SelectItem>
                    <SelectItem value="Fixed">Fixed amount</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="discount-value">Discount {form.discountType === "Percentage" ? "(%)" : "(₹)"} *</Label>
                <Input
                  id="discount-value"
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*([.][0-9]{0,2})?"
                  value={form.discountValue}
                  onChange={(event) => {
                    if (isDecimalInput(event.target.value)) {
                      setField("discountValue", event.target.value);
                    }
                  }}
                  required
                />
              </div>
              </>
              ) : null}
              <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
                Offer period and status
              </h3>
              <div className="space-y-2">
                <Label htmlFor="offer-start">Start date *</Label>
                <Input id="offer-start" type="date" value={form.startDate} onChange={(event) => setField("startDate", event.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="offer-end">End date *</Label>
                <Input id="offer-end" type="date" min={form.startDate} value={form.endDate} onChange={(event) => setField("endDate", event.target.value)} required />
              </div>
              <div className="space-y-2 sm:col-span-2 xl:col-span-3">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(value) => setField("status", value as TOfferForm["status"])}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="Active">Active</SelectItem><SelectItem value="Inactive">Inactive</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="offer-image-url">Promotional Image URL</Label>
                <Input id="offer-image-url" value={form.imageUrl ?? ""} placeholder="https://..." onChange={(event) => setField("imageUrl", event.target.value)} />
              </div>
              {form.kind !== "Advertisement" ? (
              <>
              <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
                Coupon settings
              </h3>
              <div className="space-y-2">
                <Label htmlFor="coupon-code">Coupon code (optional)</Label>
                <Input
                  id="coupon-code"
                  value={form.couponCode ?? ""}
                  maxLength={30}
                  placeholder="SAVE100"
                  onChange={(event) => setField("couponCode", event.target.value.toUpperCase())}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="usage-limit">Total usage limit</Label>
                <Input
                  id="usage-limit"
                  type="number"
                  min="1"
                  value={form.usageLimit ?? ""}
                  placeholder="Unlimited"
                  onChange={(event) => setField("usageLimit", event.target.value ? Number(event.target.value) : undefined)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="per-customer-limit">Uses per customer</Label>
                <Input
                  id="per-customer-limit"
                  type="number"
                  min="1"
                  value={form.perCustomerLimit ?? 1}
                  onChange={(event) => setField("perCustomerLimit", Number(event.target.value) || 1)}
                />
              </div>
              </>
              ) : null}
              <div className="space-y-2 sm:col-span-2 xl:col-span-3">
                <Label htmlFor="offer-description">Description</Label>
                <Textarea id="offer-description" value={form.description} maxLength={1000} rows={3} onChange={(event) => setField("description", event.target.value)} />
              </div>
            </div>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createState.isLoading || updateState.isLoading || (form.kind !== "Advertisement" && plansQuery.isLoading)}>
                {createState.isLoading || updateState.isLoading ? "Saving…" : mode === "add" ? "Create offer" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete offer?</DialogTitle>
            <DialogDescription>This will deactivate and remove “{deleteTarget?.title}” from the active offers list.</DialogDescription>
          </DialogHeader>
          {deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleteState.isLoading}>Cancel</Button>
            <Button variant="destructive" onClick={() => void confirmDelete()} disabled={deleteState.isLoading}>
              {deleteState.isLoading ? "Deleting…" : "Delete offer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
