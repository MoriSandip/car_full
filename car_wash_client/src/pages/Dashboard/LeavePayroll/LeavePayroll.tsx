import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import {
  useGeneratePayrollMutation,
  useGetAdminLeavesQuery,
  useGetPayrollQuery,
  useGetWorkersQuery,
  useReviewLeaveMutation,
  useUpdatePayrollMutation,
  type WorkerLeaveRequest,
} from "@/redux/features/worker/workerApi";

const today = new Date();
const dateInputValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const monthStart = dateInputValue(new Date(today.getFullYear(), today.getMonth() - 1, 1));
const monthEnd = dateInputValue(new Date(today.getFullYear(), today.getMonth(), 0));
const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const relatedName = (
  value: string | { name?: string; registrationNumber?: string } | undefined,
) =>
  typeof value === "string"
    ? value
    : value?.name ?? value?.registrationNumber ?? "—";

export default function LeavePayroll() {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = location.pathname.endsWith("/payroll")
    ? "payroll"
    : "leave";
  const payrollPath = "/dashboard/leave-payroll/payroll";
  const [periodStart, setPeriodStart] = useState(monthStart);
  const [periodEnd, setPeriodEnd] = useState(monthEnd);
  const [replacementWorkers, setReplacementWorkers] = useState<Record<string, string>>({});
  const [leaveError, setLeaveError] = useState("");
  const [payrollError, setPayrollError] = useState("");
  const [paymentReference, setPaymentReference] = useState<Record<string, string>>({});
  const [payrollAdjustments, setPayrollAdjustments] = useState<Record<string, {
    incentiveAmount: string;
    incentiveNote: string;
    additionalDeductionAmount: string;
    deductionNote: string;
  }>>({});
  const [reviewTypes, setReviewTypes] = useState<Record<string, "Paid" | "Unpaid">>({});
  const leavesQuery = useGetAdminLeavesQuery(undefined, {
    skip: activeSection === "payroll",
  });
  const payrollQuery = useGetPayrollQuery(undefined, {
    skip: activeSection !== "payroll",
  });
  const workersQuery = useGetWorkersQuery(
    { status: "ACTIVE", limit: 1000 },
    { skip: activeSection === "payroll" },
  );
  const [reviewLeave, reviewState] = useReviewLeaveMutation();
  const [generatePayroll, generateState] = useGeneratePayrollMutation();
  const [updatePayroll, updateState] = useUpdatePayrollMutation();
  const leaves = useMemo(() => leavesQuery.data ?? [], [leavesQuery.data]);
  const payroll = payrollQuery.data ?? [];
  const pendingLeaves = useMemo(
    () => leaves.filter((leave) => leave.status === "Pending"),
    [leaves],
  );
  const reviewedLeaves = useMemo(
    () => leaves.filter((leave) => leave.status !== "Pending"),
    [leaves],
  );

  const changePeriodStart = (value: string) => {
    setPeriodStart(value);
    if (value && value > periodEnd) setPeriodEnd(value);
    setPayrollError("");
  };

  const changePeriodEnd = (value: string) => {
    setPeriodEnd(value);
    setPayrollError("");
  };

  const decideLeave = async (
    leave: WorkerLeaveRequest,
    decision: "Approved" | "Rejected",
  ) => {
    setLeaveError("");
    const assignments = (leave.affectedBookings ?? []).map((booking) => ({
      bookingId: booking._id,
      workerId: replacementWorkers[booking._id] ?? "",
    }));
    if (decision === "Approved" && assignments.some((assignment) => !assignment.workerId)) {
      setLeaveError("Select an active replacement worker for every affected booking before approval.");
      return;
    }
    try {
      await reviewLeave({
        id: leave._id,
        decision,
        leaveType: reviewTypes[leave._id] ?? leave.leaveType,
        reassignments: decision === "Approved" ? assignments : [],
      }).unwrap();
    } catch (error) {
      const response = error as { data?: { message?: string } };
      setLeaveError(response.data?.message || "Leave request could not be reviewed.");
    }
  };

  const createPayroll = async () => {
    setPayrollError("");
    if (!periodStart || !periodEnd || periodStart > periodEnd) {
      setPayrollError("Choose a valid payroll date range.");
      return;
    }
    try {
      await generatePayroll({ periodStart, periodEnd }).unwrap();
    } catch (error) {
      const response = error as { data?: { message?: string } };
      setPayrollError(response.data?.message || "Payroll could not be generated.");
    }
  };

  const changePayroll = async (
    id: string,
    action: "adjust" | "approve" | "pay",
  ) => {
    setPayrollError("");
    try {
      await updatePayroll({
        id,
        action,
        ...(action === "adjust"
          ? {
              incentiveAmount: Number(
                payrollAdjustments[id]?.incentiveAmount ?? 0,
              ),
              incentiveNote: payrollAdjustments[id]?.incentiveNote ?? "",
              additionalDeductionAmount: Number(
                payrollAdjustments[id]?.additionalDeductionAmount ?? 0,
              ),
              deductionNote: payrollAdjustments[id]?.deductionNote ?? "",
            }
          : {}),
        ...(action === "pay" && paymentReference[id]
          ? { paymentReference: paymentReference[id].trim() }
          : {}),
      }).unwrap();
    } catch (error) {
      const response = error as { data?: { message?: string } };
      setPayrollError(response.data?.message || "Payroll status could not be updated.");
    }
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">
          {activeSection === "payroll" ? "Payroll" : "Leave Requests"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {activeSection === "payroll"
            ? "Generate payroll, review adjustments, and record worker payouts."
            : "Review leave requests and reassign affected bookings before approval."}
        </p>
      </header>

      <Tabs
        value={activeSection}
        onValueChange={(value) =>
          navigate(value === "payroll" ? payrollPath : "/dashboard/leave-payroll")
        }
        className="space-y-4"
      >
        <TabsList className="grid h-auto w-full max-w-sm grid-cols-2">
          <TabsTrigger value="leave">Leave Requests</TabsTrigger>
          <TabsTrigger value="payroll">Payroll</TabsTrigger>
        </TabsList>

        <TabsContent value="leave" className="space-y-4">
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold">Leave approvals</h2>
          <p className="text-sm text-slate-500">Approved leave is reflected in payroll. All active bookings during leave must be reassigned.</p>
        </div>
        {leaveError ? <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{leaveError}</p> : null}
        {leavesQuery.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading leave requests…</p> : null}
        {leavesQuery.isError ? <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">Could not load leave requests.</p> : null}
        {!pendingLeaves.length && !leavesQuery.isLoading && !leavesQuery.isError ? <p className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground">No pending leave requests.</p> : null}
        {pendingLeaves.map((leave) => (
          <article key={leave._id} className="space-y-4 rounded-lg border p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{relatedName(leave.workerId)}</h3>
                <p className="text-sm text-slate-600">
                  {leave.startDate} – {leave.endDate}
                  {leave.halfDay ? " · Half day" : " · Full day"} · {leave.leaveType} leave
                </p>
                <p className="mt-1 text-sm">{leave.reason}</p>
              </div>
              <label className="grid max-w-xs gap-1 text-sm font-medium">
                Approved leave treatment
                <select
                  value={reviewTypes[leave._id] ?? leave.leaveType}
                  onChange={(event) => setReviewTypes((old) => ({
                    ...old,
                    [leave._id]: event.target.value as "Paid" | "Unpaid",
                  }))}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="Paid">Paid leave</option>
                  <option value="Unpaid">Unpaid leave</option>
                </select>
              </label>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Pending</span>
            </div>
            {(leave.affectedBookings ?? []).length ? (
              <div className="space-y-2 border-t pt-3">
                <p className="text-sm font-semibold">Bookings that need reassignment</p>
                {workersQuery.isError ? (
                  <p role="alert" className="text-sm text-destructive">
                    Active replacement workers could not be loaded.
                  </p>
                ) : null}
                {!workersQuery.isLoading &&
                !workersQuery.isError &&
                !workersQuery.data?.data.length ? (
                  <p className="text-sm text-muted-foreground">
                    No active replacement workers are available.
                  </p>
                ) : null}
                {leave.affectedBookings?.map((booking) => (
                  <div key={booking._id} className="grid gap-2 rounded-md bg-slate-50 p-3 sm:grid-cols-[1fr_1fr] sm:items-center">
                    <p className="text-sm">
                      {booking.bookingDate.slice(0, 10)} {booking.bookingTime} · {booking.serviceNameSnapshot}
                      {" · "}{relatedName(booking.societyId)} · {relatedName(booking.carId)}
                    </p>
                    <select
                      aria-label={`Replacement worker for ${booking.bookingDate}`}
                      className="h-10 rounded-md border bg-white px-3 text-sm"
                      value={replacementWorkers[booking._id] ?? ""}
                      onChange={(event) => setReplacementWorkers((old) => ({ ...old, [booking._id]: event.target.value }))}
                    >
                      <option value="">Select replacement worker</option>
                      {(workersQuery.data?.data ?? [])
                        .filter((worker) => worker._id !== (typeof leave.workerId === "string" ? leave.workerId : leave.workerId._id))
                        .map((worker) => <option key={worker._id} value={worker._id}>{worker.name}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            ) : <p className="border-t pt-3 text-sm text-emerald-700">No active bookings conflict with this leave.</p>}
            <div className="flex justify-end gap-2 border-t pt-3">
              <SupportWriteAction>
              <Button type="button" variant="outline" size="sm" disabled={reviewState.isLoading} onClick={() => void decideLeave(leave, "Rejected")}>Reject</Button>
              <Button
                type="button"
                size="sm"
                disabled={
                  reviewState.isLoading ||
                  workersQuery.isLoading ||
                  (workersQuery.isError &&
                    (leave.affectedBookings ?? []).length > 0)
                }
                onClick={() => void decideLeave(leave, "Approved")}
              >
                Approve & reassign
              </Button>
              </SupportWriteAction>
            </div>
          </article>
        ))}
        <div className="border-t pt-4">
          <h3 className="mb-3 font-semibold">Recent requests</h3>
            <Table className="min-w-[640px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Worker</TableHead>
                  <TableHead>Dates</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Review note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reviewedLeaves.map((leave) => (
                  <TableRow key={leave._id}>
                    <TableCell>{relatedName(leave.workerId)}</TableCell>
                    <TableCell>{leave.startDate} – {leave.endDate}</TableCell>
                    <TableCell>{leave.leaveType}{leave.halfDay ? " · Half day" : ""}</TableCell>
                    <TableCell>{leave.status}</TableCell>
                    <TableCell>{leave.reviewNote || "—"}</TableCell>
                  </TableRow>
                ))}
                {!reviewedLeaves.length && !leavesQuery.isLoading && !leavesQuery.isError ? (
                  <TableRow>
                    <TableCell className="text-center text-muted-foreground" colSpan={5}>
                      No reviewed leave requests yet.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
        </div>
      </section>

        </TabsContent>
        <TabsContent value="payroll" className="space-y-4">
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold">Payroll runs & payslips</h2>
          <p className="text-sm text-slate-500">Base pay is monthly salary prorated by actual calendar days. Weekday absences and unpaid leave are deducted; overtime above 8h/day is paid at 1.5×.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">Period start<input type="date" value={periodStart} onChange={(event) => changePeriodStart(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3" /></label>
          <label className="grid gap-1 text-sm">Period end<input type="date" value={periodEnd} min={periodStart || undefined} onChange={(event) => changePeriodEnd(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3" /></label>
          <SupportWriteAction>
            <Button type="button" onClick={() => void createPayroll()} disabled={generateState.isLoading}>{generateState.isLoading ? "Generating…" : "Generate payroll"}</Button>
          </SupportWriteAction>
        </div>
        {payrollError ? <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{payrollError}</p> : null}
        {payrollQuery.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading payroll…</p> : null}
        {payrollQuery.isError ? <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">Could not load payroll records.</p> : null}
        <Table className="min-w-[1050px]">
            <TableHeader>
              <TableRow>
                <TableHead>Worker</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Base</TableHead>
                <TableHead>Absent</TableHead>
                <TableHead>Leave</TableHead>
                <TableHead>OT pay</TableHead>
                <TableHead>Deductions</TableHead>
                <TableHead>Net pay</TableHead>
                <TableHead>Status / action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payroll.map((record) => (
                <TableRow key={record._id}>
                  <TableCell className="font-medium">{relatedName(record.workerId)}</TableCell>
                  <TableCell>{record.periodStart} – {record.periodEnd}</TableCell>
                  <TableCell>{money(record.basePay)}</TableCell>
                  <TableCell>{record.absentDays} days</TableCell>
                  <TableCell>{record.paidLeaveDays} paid / {record.unpaidLeaveDays} unpaid</TableCell>
                  <TableCell>{record.overtimeHours}h · {money(record.overtimePay)}</TableCell>
                  <TableCell>{money(record.deductions + (record.additionalDeductionAmount || 0))}</TableCell>
                  <TableCell className="font-semibold">{money(record.netPay)}</TableCell>
                  <TableCell className="min-w-60 space-y-2 align-top">
                    <span className="block">{record.status}</span>
                    {record.status === "Draft" ? (
                      <div className="min-w-60 space-y-2">
                        <label className="grid gap-1 text-xs">
                          Incentive amount
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={payrollAdjustments[record._id]?.incentiveAmount ?? String(record.incentiveAmount || 0)}
                            onChange={(event) => setPayrollAdjustments((old) => ({
                              ...old,
                              [record._id]: {
                                incentiveAmount: event.target.value,
                                incentiveNote: old[record._id]?.incentiveNote ?? record.incentiveNote ?? "",
                                additionalDeductionAmount: old[record._id]?.additionalDeductionAmount ?? String(record.additionalDeductionAmount || 0),
                                deductionNote: old[record._id]?.deductionNote ?? record.deductionNote ?? "",
                              },
                            }))}
                            className="h-8 rounded-md border border-input bg-background px-2"
                          />
                        </label>
                        <input
                          aria-label={`Incentive note for ${relatedName(record.workerId)}`}
                          placeholder="Incentive reason (optional)"
                          value={payrollAdjustments[record._id]?.incentiveNote ?? record.incentiveNote ?? ""}
                          onChange={(event) => setPayrollAdjustments((old) => ({
                            ...old,
                            [record._id]: {
                              incentiveAmount: old[record._id]?.incentiveAmount ?? String(record.incentiveAmount || 0),
                              incentiveNote: event.target.value,
                              additionalDeductionAmount: old[record._id]?.additionalDeductionAmount ?? String(record.additionalDeductionAmount || 0),
                              deductionNote: old[record._id]?.deductionNote ?? record.deductionNote ?? "",
                            },
                          }))}
                          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                        />
                        <label className="grid gap-1 text-xs">
                          Extra deduction amount
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={payrollAdjustments[record._id]?.additionalDeductionAmount ?? String(record.additionalDeductionAmount || 0)}
                            onChange={(event) => setPayrollAdjustments((old) => ({
                              ...old,
                              [record._id]: {
                                incentiveAmount: old[record._id]?.incentiveAmount ?? String(record.incentiveAmount || 0),
                                incentiveNote: old[record._id]?.incentiveNote ?? record.incentiveNote ?? "",
                                additionalDeductionAmount: event.target.value,
                                deductionNote: old[record._id]?.deductionNote ?? record.deductionNote ?? "",
                              },
                            }))}
                            className="h-8 rounded-md border border-input bg-background px-2"
                          />
                        </label>
                        <input
                          aria-label={`Deduction note for ${relatedName(record.workerId)}`}
                          placeholder="Deduction reason (optional)"
                          value={payrollAdjustments[record._id]?.deductionNote ?? record.deductionNote ?? ""}
                          onChange={(event) => setPayrollAdjustments((old) => ({
                            ...old,
                            [record._id]: {
                              incentiveAmount: old[record._id]?.incentiveAmount ?? String(record.incentiveAmount || 0),
                              incentiveNote: old[record._id]?.incentiveNote ?? record.incentiveNote ?? "",
                              additionalDeductionAmount: old[record._id]?.additionalDeductionAmount ?? String(record.additionalDeductionAmount || 0),
                              deductionNote: event.target.value,
                            },
                          }))}
                          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                        />
                        <SupportWriteAction>
                          <Button type="button" variant="outline" size="sm" disabled={updateState.isLoading} onClick={() => void changePayroll(record._id, "adjust")}>Save adjustments</Button>
                          <Button type="button" size="sm" disabled={updateState.isLoading} onClick={() => void changePayroll(record._id, "approve")}>Approve</Button>
                        </SupportWriteAction>
                      </div>
                    ) : null}
                    {record.status === "Approved" ? (
                      <div className="flex gap-1">
                        <input aria-label="Payment reference" value={paymentReference[record._id] ?? ""} onChange={(event) => setPaymentReference((old) => ({ ...old, [record._id]: event.target.value }))} placeholder="Payment ref" className="h-8 w-28 rounded-md border border-input bg-background px-2 text-xs" />
                        <SupportWriteAction>
                          <Button type="button" size="sm" disabled={updateState.isLoading} onClick={() => void changePayroll(record._id, "pay")}>Mark paid</Button>
                        </SupportWriteAction>
                      </div>
                    ) : null}
                    {record.status === "Paid" ? <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>Print payslips</Button> : null}
                  </TableCell>
                </TableRow>
              ))}
              {!payroll.length && !payrollQuery.isLoading && !payrollQuery.isError ? <TableRow><TableCell className="text-center text-muted-foreground" colSpan={9}>No payroll records yet. Generate a date range to create payslips.</TableCell></TableRow> : null}
            </TableBody>
        </Table>
      </section>
        </TabsContent>
      </Tabs>
    </main>
  );
}
