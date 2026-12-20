import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, CircleDollarSign, Printer, Save } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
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
  useGetAdminLeaveHistoryQuery,
  useGetAdminPendingLeavesQuery,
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

type PayrollAdjustment = {
  incentiveAmount: string;
  incentiveNote: string;
  additionalDeductionAmount: string;
  deductionNote: string;
};

export default function LeavePayroll() {
  const leaveTable = useServerTable("startDate");
  const payrollTable = useServerTable("periodStart");
  const location = useLocation();
  const navigate = useNavigate();
  const isPauseTaskPage = location.pathname.endsWith("/pause-tasks");
  const activeSection = location.pathname.endsWith("/payroll")
    ? "payroll"
    : "leave";
  const payrollPath = "/dashboard/leave-payroll/payroll";
  const [periodStart, setPeriodStart] = useState(monthStart);
  const [periodEnd, setPeriodEnd] = useState(monthEnd);
  const [replacementWorkers, setReplacementWorkers] = useState<Record<string, string>>({});
  const [taskResolution, setTaskResolution] = useState<Record<string, "Reassign" | "Reschedule">>({});
  const [taskReschedules, setTaskReschedules] = useState<
    Record<string, { bookingDate: string; bookingTime: string }>
  >({});
  const [leaveError, setLeaveError] = useState("");
  const [payrollError, setPayrollError] = useState("");
  const [paymentReference, setPaymentReference] = useState<Record<string, string>>({});
  const [payrollAdjustments, setPayrollAdjustments] = useState<
    Record<string, PayrollAdjustment>
  >({});
  const [reviewTypes, setReviewTypes] = useState<Record<string, "Paid" | "Unpaid">>({});
  useEffect(() => {
    leaveTable.setPage(1);
  }, [location.pathname, leaveTable.setPage]);
  const pendingLeavesQuery = useGetAdminPendingLeavesQuery(
    isPauseTaskPage ? { requestType: "TaskPause" } : undefined,
    {
    skip: activeSection === "payroll",
    },
  );
  const leaveHistoryQuery = useGetAdminLeaveHistoryQuery(
    {
      page: leaveTable.page,
      limit: leaveTable.pageSize,
      sortBy: leaveTable.sortBy,
      sortOrder: leaveTable.sortOrder,
      ...(isPauseTaskPage ? { requestType: "TaskPause" as const } : {}),
    },
    { skip: activeSection === "payroll" },
  );
  const payrollQuery = useGetPayrollQuery({
    page: payrollTable.page,
    limit: payrollTable.pageSize,
    sortBy: payrollTable.sortBy,
    sortOrder: payrollTable.sortOrder,
  }, {
    skip: activeSection !== "payroll",
  });
  const workersQuery = useGetWorkersQuery(
    { status: "ACTIVE", limit: 1000 },
    { skip: activeSection === "payroll" },
  );
  const [reviewLeave, reviewState] = useReviewLeaveMutation();
  const [generatePayroll, generateState] = useGeneratePayrollMutation();
  const [updatePayroll, updateState] = useUpdatePayrollMutation();
  const pendingLeaves = useMemo(
    () => pendingLeavesQuery.data ?? [],
    [pendingLeavesQuery.data],
  );
  const reviewedLeaves = leaveHistoryQuery.data?.data ?? [];
  const payrollResponse = Array.isArray(payrollQuery.data)
    ? undefined
    : payrollQuery.data;
  const payroll = Array.isArray(payrollQuery.data)
    ? payrollQuery.data
    : payrollResponse?.data ?? [];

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
    const taskPause = leave.requestType === "TaskPause";
    const rescheduling =
      taskPause &&
      (leave.affectedBookings ?? []).length > 0 &&
      taskResolution[leave._id] === "Reschedule";
    const assignments = rescheduling
      ? []
      : (leave.affectedBookings ?? []).map((booking) => ({
          bookingId: booking._id,
          workerId: replacementWorkers[booking._id] ?? "",
        }));
    const reschedules = rescheduling
      ? (leave.affectedBookings ?? []).map((booking) => ({
          bookingId: booking._id,
          bookingDate:
            taskReschedules[booking._id]?.bookingDate ??
            booking.bookingDate.slice(0, 10),
          bookingTime:
            taskReschedules[booking._id]?.bookingTime ??
            booking.bookingTime ??
            "09:00",
        }))
      : [];
    if (
      decision === "Approved" &&
      assignments.some((assignment) => !assignment.workerId)
    ) {
      setLeaveError(
        rescheduling
          ? "Choose a reschedule date and time for every affected task."
          : "Select an active replacement worker for every affected booking before approval.",
      );
      return;
    }
    try {
      await reviewLeave({
        id: leave._id,
        decision,
        leaveType: reviewTypes[leave._id] ?? leave.leaveType,
        reassignments: decision === "Approved" ? assignments : [],
        reschedules: decision === "Approved" ? reschedules : [],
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

  const setPayrollAdjustment = (
    record: (typeof payroll)[number],
    key: keyof PayrollAdjustment,
    value: string,
  ) => {
    setPayrollAdjustments((current) => ({
      ...current,
      [record._id]: {
        incentiveAmount:
          current[record._id]?.incentiveAmount ??
          String(record.incentiveAmount || 0),
        incentiveNote:
          current[record._id]?.incentiveNote ?? record.incentiveNote ?? "",
        additionalDeductionAmount:
          current[record._id]?.additionalDeductionAmount ??
          String(record.additionalDeductionAmount || 0),
        deductionNote:
          current[record._id]?.deductionNote ?? record.deductionNote ?? "",
        [key]: value,
      },
    }));
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">
          {isPauseTaskPage
            ? "Pause Task Requests"
            : activeSection === "payroll"
              ? "Payroll"
              : "Leave Requests"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {isPauseTaskPage
            ? "Review worker pause requests and reassign or reschedule the affected customer tasks."
            : activeSection === "payroll"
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
        {!isPauseTaskPage ? (
          <TabsList className="grid h-auto w-full max-w-sm grid-cols-2">
            <TabsTrigger value="leave">Leave Requests</TabsTrigger>
            <TabsTrigger value="payroll">Payroll</TabsTrigger>
          </TabsList>
        ) : null}

        <TabsContent value="leave" className="space-y-4">
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold">
            {isPauseTaskPage ? "Pause task requests" : "Leave approvals"}
          </h2>
          <p className="text-sm text-slate-500">
            {isPauseTaskPage
              ? "Assign each paused task to another active worker or reschedule it for the customer."
              : "Approved leave is reflected in payroll. All active bookings during leave must be reassigned."}
          </p>
        </div>
        {leaveError ? <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{leaveError}</p> : null}
        {pendingLeavesQuery.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading leave requests…</p> : null}
        {pendingLeavesQuery.isError ? <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">Could not load leave requests.</p> : null}
        {!pendingLeaves.length && !pendingLeavesQuery.isLoading && !pendingLeavesQuery.isError ? <p className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground">No pending leave requests.</p> : null}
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
                <p className="text-sm font-semibold">
                  {leave.requestType === "TaskPause"
                    ? "Task pause resolution"
                    : "Bookings that need reassignment"}
                </p>
                {leave.requestType === "TaskPause" ? (
                  <div className="flex flex-wrap gap-2 rounded-md bg-slate-50 p-3">
                    <Button
                      type="button"
                      size="sm"
                      variant={taskResolution[leave._id] === "Reassign" ? "default" : "outline"}
                      onClick={() => setTaskResolution((old) => ({ ...old, [leave._id]: "Reassign" }))}
                    >
                      Reassign to another worker
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={taskResolution[leave._id] === "Reschedule" ? "default" : "outline"}
                      onClick={() => setTaskResolution((old) => ({ ...old, [leave._id]: "Reschedule" }))}
                    >
                      Reschedule customer
                    </Button>
                  </div>
                ) : null}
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
                    {leave.requestType === "TaskPause" &&
                    taskResolution[leave._id] === "Reschedule" ? (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          aria-label={`Reschedule date for ${booking.bookingDate}`}
                          className="h-10 rounded-md border bg-white px-3 text-sm"
                          value={taskReschedules[booking._id]?.bookingDate ?? booking.bookingDate.slice(0, 10)}
                          onChange={(event) =>
                            setTaskReschedules((old) => ({
                              ...old,
                              [booking._id]: {
                                bookingDate: event.target.value,
                                bookingTime:
                                  old[booking._id]?.bookingTime ??
                                  booking.bookingTime ??
                                  "09:00",
                              },
                            }))
                          }
                        />
                        <input
                          type="time"
                          aria-label={`Reschedule time for ${booking.bookingDate}`}
                          className="h-10 rounded-md border bg-white px-3 text-sm"
                          value={taskReschedules[booking._id]?.bookingTime ?? booking.bookingTime ?? "09:00"}
                          onChange={(event) =>
                            setTaskReschedules((old) => ({
                              ...old,
                              [booking._id]: {
                                bookingDate:
                                  old[booking._id]?.bookingDate ??
                                  booking.bookingDate.slice(0, 10),
                                bookingTime: event.target.value,
                              },
                            }))
                          }
                        />
                      </div>
                    ) : (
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
                    )}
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
          <h3 className="mb-3 font-semibold">
            {isPauseTaskPage ? "Reviewed pause task requests" : "Recent requests"}
          </h3>
            {leaveHistoryQuery.isLoading ? (
              <p role="status" className="py-4 text-sm text-muted-foreground">Loading reviewed requests…</p>
            ) : leaveHistoryQuery.isError ? (
              <p role="alert" className="py-4 text-sm text-destructive">
                Could not load {isPauseTaskPage ? "reviewed pause task" : "reviewed leave"} requests.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table className="w-full min-w-max">
                    <TableHeader>
                      <TableRow>
                        {isPauseTaskPage ? (
                          <>
                            <SortableTableHead label="Worker" sortKey="workerName" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                            <TableHead>Task</TableHead>
                            <SortableTableHead label="Date" sortKey="startDate" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                            <TableHead>Reason</TableHead>
                            <SortableTableHead label="Status" sortKey="status" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                            <SortableTableHead label="Review note" sortKey="reviewNote" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                          </>
                        ) : (
                          <>
                            <SortableTableHead label="Worker" sortKey="workerName" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                            <SortableTableHead label="Start date" sortKey="startDate" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                            <SortableTableHead label="End date" sortKey="endDate" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                            <SortableTableHead label="Type" sortKey="leaveType" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                            <SortableTableHead label="Half day" sortKey="halfDay" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                            <SortableTableHead label="Status" sortKey="status" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                            <SortableTableHead label="Review note" sortKey="reviewNote" activeSortKey={leaveTable.sortBy} sortDirection={leaveTable.sortOrder} onSort={leaveTable.sortByColumn} />
                          </>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reviewedLeaves.map((leave) => (
                        <TableRow key={leave._id}>
                          {isPauseTaskPage ? (
                            <>
                              <TableCell>{relatedName(leave.workerId)}</TableCell>
                              <TableCell>
                                {leave.bookingId &&
                                typeof leave.bookingId === "object"
                                  ? leave.bookingId.serviceNameSnapshot
                                  : "Task"}
                              </TableCell>
                              <TableCell>
                                {leave.bookingId &&
                                typeof leave.bookingId === "object"
                                  ? `${leave.bookingId.bookingDate.slice(0, 10)} ${leave.bookingId.bookingTime}`
                                  : leave.startDate}
                              </TableCell>
                              <TableCell>{leave.reason}</TableCell>
                              <TableCell>{leave.status}</TableCell>
                              <TableCell>{leave.reviewNote || "—"}</TableCell>
                            </>
                          ) : (
                            <>
                              <TableCell>{relatedName(leave.workerId)}</TableCell>
                              <TableCell>{leave.startDate}</TableCell>
                              <TableCell>{leave.endDate}</TableCell>
                              <TableCell>{leave.leaveType}</TableCell>
                              <TableCell>{leave.halfDay ? "Yes" : "No"}</TableCell>
                              <TableCell>{leave.status}</TableCell>
                              <TableCell>{leave.reviewNote || "—"}</TableCell>
                            </>
                          )}
                        </TableRow>
                      ))}
                      {!reviewedLeaves.length ? (
                        <TableRow>
                          <TableCell className="text-center text-muted-foreground" colSpan={isPauseTaskPage ? 6 : 7}>
                            {isPauseTaskPage
                              ? "No reviewed pause task requests yet."
                              : "No reviewed leave requests yet."}
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </TableBody>
                  </Table>
                </div>
                <ListPagination
                  page={leaveTable.page}
                  totalPages={Math.max(1, leaveHistoryQuery.data?.meta.totalPages ?? 1)}
                  totalItems={leaveHistoryQuery.data?.meta.total ?? 0}
                  pageSize={leaveTable.pageSize}
                  isLoading={leaveHistoryQuery.isFetching}
                  itemLabel={isPauseTaskPage ? "reviewed pause task requests" : "reviewed leave requests"}
                  onPageChange={leaveTable.setPage}
                />
              </>
            )}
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
        <div className="overflow-x-auto">
          <Table className="w-full min-w-max">
            <TableHeader>
              <TableRow>
                <SortableTableHead label="Worker" sortKey="workerName" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Period start" sortKey="periodStart" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Period end" sortKey="periodEnd" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Monthly salary" sortKey="monthlySalary" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Base pay" sortKey="basePay" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Absent days" sortKey="absentDays" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Paid leave days" sortKey="paidLeaveDays" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Unpaid leave days" sortKey="unpaidLeaveDays" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="OT hours" sortKey="overtimeHours" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="OT pay" sortKey="overtimePay" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Base deductions" sortKey="deductions" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Extra deductions" sortKey="additionalDeductionAmount" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Incentive" sortKey="incentiveAmount" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Incentive note" sortKey="incentiveNote" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Deduction note" sortKey="deductionNote" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Gross pay" sortKey="grossPay" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Net pay" sortKey="netPay" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Status" sortKey="status" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Payment reference" sortKey="paymentReference" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <SortableTableHead label="Paid at" sortKey="paidAt" activeSortKey={payrollTable.sortBy} sortDirection={payrollTable.sortOrder} onSort={payrollTable.sortByColumn} />
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payroll.map((record) => (
                <TableRow key={record._id}>
                  <TableCell className="font-medium">{relatedName(record.workerId)}</TableCell>
                  <TableCell>{record.periodStart}</TableCell>
                  <TableCell>{record.periodEnd}</TableCell>
                  <TableCell>{money(record.monthlySalary)}</TableCell>
                  <TableCell>{money(record.basePay)}</TableCell>
                  <TableCell>{record.absentDays}</TableCell>
                  <TableCell>{record.paidLeaveDays}</TableCell>
                  <TableCell>{record.unpaidLeaveDays}</TableCell>
                  <TableCell>{record.overtimeHours}</TableCell>
                  <TableCell>{money(record.overtimePay)}</TableCell>
                  <TableCell>{money(record.deductions)}</TableCell>
                  <TableCell>
                    {record.status === "Draft" ? (
                      <input
                        aria-label={`Extra deductions for ${relatedName(record.workerId)}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={payrollAdjustments[record._id]?.additionalDeductionAmount ?? String(record.additionalDeductionAmount || 0)}
                        onChange={(event) => setPayrollAdjustment(record, "additionalDeductionAmount", event.target.value)}
                        className="h-8 w-28 rounded-md border border-input bg-background px-2"
                      />
                    ) : money(record.additionalDeductionAmount || 0)}
                  </TableCell>
                  <TableCell>
                    {record.status === "Draft" ? (
                      <input
                        aria-label={`Incentive amount for ${relatedName(record.workerId)}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={payrollAdjustments[record._id]?.incentiveAmount ?? String(record.incentiveAmount || 0)}
                        onChange={(event) => setPayrollAdjustment(record, "incentiveAmount", event.target.value)}
                        className="h-8 w-28 rounded-md border border-input bg-background px-2"
                      />
                    ) : money(record.incentiveAmount || 0)}
                  </TableCell>
                  <TableCell>
                    {record.status === "Draft" ? (
                      <input
                        aria-label={`Incentive note for ${relatedName(record.workerId)}`}
                        placeholder="Optional reason"
                        value={payrollAdjustments[record._id]?.incentiveNote ?? record.incentiveNote ?? ""}
                        onChange={(event) => setPayrollAdjustment(record, "incentiveNote", event.target.value)}
                        className="h-8 w-40 rounded-md border border-input bg-background px-2 text-xs"
                      />
                    ) : record.incentiveNote || "—"}
                  </TableCell>
                  <TableCell>
                    {record.status === "Draft" ? (
                      <input
                        aria-label={`Deduction note for ${relatedName(record.workerId)}`}
                        placeholder="Optional reason"
                        value={payrollAdjustments[record._id]?.deductionNote ?? record.deductionNote ?? ""}
                        onChange={(event) => setPayrollAdjustment(record, "deductionNote", event.target.value)}
                        className="h-8 w-40 rounded-md border border-input bg-background px-2 text-xs"
                      />
                    ) : record.deductionNote || "—"}
                  </TableCell>
                  <TableCell>{money(record.grossPay)}</TableCell>
                  <TableCell className="font-semibold">{money(record.netPay)}</TableCell>
                  <TableCell>{record.status}</TableCell>
                  <TableCell>
                    {record.status === "Approved" ? (
                      <input
                        aria-label={`Payment reference for ${relatedName(record.workerId)}`}
                        value={paymentReference[record._id] ?? ""}
                        onChange={(event) => setPaymentReference((old) => ({ ...old, [record._id]: event.target.value }))}
                        placeholder="Payment reference"
                        className="h-8 w-36 rounded-md border border-input bg-background px-2 text-xs"
                      />
                    ) : record.paymentReference || "—"}
                  </TableCell>
                  <TableCell>{record.paidAt ? new Date(record.paidAt).toLocaleDateString("en-IN") : "—"}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <SupportWriteAction>
                        {record.status === "Draft" ? (
                          <>
                            <IconActionButton
                              label={`Save adjustments for ${relatedName(record.workerId)}`}
                              disabled={updateState.isLoading}
                              onClick={() => void changePayroll(record._id, "adjust")}
                            >
                              <Save className="h-4 w-4" />
                            </IconActionButton>
                            <IconActionButton
                              label={`Approve payroll for ${relatedName(record.workerId)}`}
                              disabled={updateState.isLoading}
                              onClick={() => void changePayroll(record._id, "approve")}
                            >
                              <BadgeCheck className="h-4 w-4" />
                            </IconActionButton>
                          </>
                        ) : null}
                        {record.status === "Approved" ? (
                          <IconActionButton
                            label={`Mark payroll paid for ${relatedName(record.workerId)}`}
                            disabled={updateState.isLoading}
                            onClick={() => void changePayroll(record._id, "pay")}
                          >
                            <CircleDollarSign className="h-4 w-4" />
                          </IconActionButton>
                        ) : null}
                      </SupportWriteAction>
                      {record.status === "Paid" ? (
                        <IconActionButton label={`Print payslip for ${relatedName(record.workerId)}`} onClick={() => window.print()}>
                          <Printer className="h-4 w-4" />
                        </IconActionButton>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!payroll.length && !payrollQuery.isLoading && !payrollQuery.isError ? (
                <TableRow>
                  <TableCell className="text-center text-muted-foreground" colSpan={21}>
                    No payroll records yet. Generate a date range to create payslips.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
        <ListPagination
          page={payrollTable.page}
          totalPages={Math.max(1, payrollResponse?.meta.totalPages ?? 1)}
          totalItems={payrollResponse?.meta.total ?? payroll.length}
          pageSize={payrollTable.pageSize}
          isLoading={payrollQuery.isFetching}
          itemLabel="payroll records"
          onPageChange={payrollTable.setPage}
        />
      </section>
        </TabsContent>
      </Tabs>
    </main>
  );
}
