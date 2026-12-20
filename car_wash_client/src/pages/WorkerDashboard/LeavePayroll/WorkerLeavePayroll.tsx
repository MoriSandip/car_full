import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCancelLeaveMutation,
  useGetMyLeavesQuery,
  useGetMyPayrollQuery,
  useRequestLeaveMutation,
} from "@/redux/features/worker/workerApi";

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default function WorkerLeavePayroll() {
  const location = useLocation();
  const navigate = useNavigate();
  const isPauseTasksPage = location.pathname === "/worker/pause-tasks";
  const activeSection = location.pathname.endsWith("/payslips")
    ? "payslips"
    : "leave";
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [leaveType, setLeaveType] = useState<"Paid" | "Unpaid">("Paid");
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [printId, setPrintId] = useState("");
  const leavesQuery = useGetMyLeavesQuery(undefined, {
    skip: activeSection === "payslips",
  });
  const pauseTasks = (leavesQuery.data ?? []).filter(
    (leave) => leave.requestType === "TaskPause",
  );
  const payrollQuery = useGetMyPayrollQuery(undefined, {
    skip: activeSection !== "payslips",
  });
  const [requestLeave, requestState] = useRequestLeaveMutation();
  const [cancelLeave, cancelState] = useCancelLeaveMutation();

  const changeStartDate = (value: string) => {
    setStartDate(value);
    if (value && value > endDate) setEndDate(value);
    if (value !== endDate) setHalfDay(false);
    setError("");
  };

  const changeEndDate = (value: string) => {
    setEndDate(value);
    if (value !== startDate) setHalfDay(false);
    setError("");
  };

  const submitLeave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (startDate > endDate) {
      setError("The end date must be on or after the start date.");
      return;
    }
    if (halfDay && startDate !== endDate) {
      setError("Half-day leave can only be requested for one date.");
      return;
    }
    try {
      await requestLeave({ startDate, endDate, leaveType, halfDay, reason: reason.trim() }).unwrap();
      setReason("");
      setHalfDay(false);
    } catch (cause) {
      const response = cause as { data?: { message?: string } };
      setError(response.data?.message || "Leave request could not be submitted.");
    }
  };
  const cancel = async (id: string) => {
    setError("");
    try {
      await cancelLeave(id).unwrap();
    } catch (cause) {
      const response = cause as { data?: { message?: string } };
      setError(response.data?.message || "Leave request could not be cancelled.");
    }
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">
          {isPauseTasksPage
            ? "Pause Task Requests"
            : activeSection === "payslips"
              ? "My Payslips"
              : "Leave Requests"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {isPauseTasksPage
            ? "Track task pause requests and the administrator’s reassignment or rescheduling decision."
            : activeSection === "payslips"
              ? "Review and print your available payroll payslips."
              : "Request single- or multi-day leave and track approval status."}
        </p>
      </header>
      {activeSection === "leave" && error ? <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}
      {isPauseTasksPage ? (
        <section className="space-y-3 rounded-xl border bg-card p-5 shadow-sm">
          <div>
            <h2 className="text-lg font-semibold">My pause task requests</h2>
            <p className="text-sm text-muted-foreground">
              Requests remain here after Admin reviews them.
            </p>
          </div>
          {leavesQuery.isLoading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Loading pause task requests…
            </p>
          ) : null}
          {leavesQuery.isError ? (
            <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              Could not load pause task requests.
            </p>
          ) : null}
          {pauseTasks.map((task) => {
            const booking =
              task.bookingId && typeof task.bookingId === "object"
                ? task.bookingId
                : undefined;
            return (
              <article
                key={task._id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-4"
              >
                <div>
                  <p className="font-medium">
                    {booking?.serviceNameSnapshot || "Paused task"}
                  </p>
                  <p className="text-sm text-slate-600">
                    {booking
                      ? `${booking.bookingDate.slice(0, 10)} · ${booking.bookingTime}`
                      : task.startDate}
                  </p>
                  <p className="mt-1 text-sm">{task.reason}</p>
                  {task.reviewNote ? (
                    <p className="mt-1 text-sm text-slate-500">
                      Admin: {task.reviewNote}
                    </p>
                  ) : null}
                </div>
                <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">
                  {task.status}
                </span>
              </article>
            );
          })}
          {!leavesQuery.isLoading &&
          !leavesQuery.isError &&
          !pauseTasks.length ? (
            <p className="text-sm text-muted-foreground">
              No pause task requests yet.
            </p>
          ) : null}
        </section>
      ) : (
      <Tabs
        value={activeSection}
        onValueChange={(value) =>
          navigate(
            value === "payslips"
              ? "/worker/leave-payroll/payslips"
              : "/worker/leave-payroll",
          )
        }
        className="space-y-4"
      >
        <TabsList className="grid h-auto w-full max-w-sm grid-cols-2">
          <TabsTrigger value="leave">Leave Requests</TabsTrigger>
          <TabsTrigger value="payslips">Payslips</TabsTrigger>
        </TabsList>

        <TabsContent value="leave" className="space-y-4">
      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Apply for leave</h2>
        <form onSubmit={(event) => void submitLeave(event)} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">From<input type="date" min={today} value={startDate} onChange={(event) => changeStartDate(event.target.value)} required className="h-10 rounded-md border border-input bg-background px-3" /></label>
          <label className="grid gap-1 text-sm">To<input type="date" min={startDate || today} value={endDate} onChange={(event) => changeEndDate(event.target.value)} required className="h-10 rounded-md border border-input bg-background px-3" /></label>
          <label className="grid gap-1 text-sm">Leave type<select value={leaveType} onChange={(event) => setLeaveType(event.target.value as "Paid" | "Unpaid")} className="h-10 rounded-md border border-input bg-background px-3"><option value="Paid">Paid</option><option value="Unpaid">Unpaid</option></select></label>
          <label className={`flex items-center gap-2 self-end pb-2 text-sm ${startDate !== endDate ? "text-muted-foreground" : ""}`}><input type="checkbox" checked={halfDay} disabled={startDate !== endDate} onChange={(event) => setHalfDay(event.target.checked)} />Half-day (single date only)</label>
          <label className="grid gap-1 text-sm sm:col-span-2">Reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} rows={3} required className="rounded-md border border-input bg-background p-3" /></label>
          <div className="sm:col-span-2"><Button type="submit" disabled={requestState.isLoading}>{requestState.isLoading ? "Submitting…" : "Submit leave request"}</Button></div>
        </form>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-semibold">My leave requests</h2>
        {leavesQuery.isLoading ? <p role="status" className="mt-3 text-sm text-muted-foreground">Loading leave requests…</p> : null}
        {leavesQuery.isError ? <p role="alert" className="mt-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">Could not load leave requests.</p> : null}
        <div className="mt-3 space-y-3">
          {(leavesQuery.data ?? []).map((leave) => (
            <div key={leave._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
              <div><p className="font-medium">{leave.startDate} – {leave.endDate} · {leave.leaveType}{leave.halfDay ? " · Half day" : ""}</p><p className="text-sm text-slate-600">{leave.reason}</p>{leave.reviewNote ? <p className="text-sm text-slate-500">Admin: {leave.reviewNote}</p> : null}</div>
              <div className="flex items-center gap-2"><span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{leave.status}</span>{leave.status === "Pending" ? <Button type="button" variant="outline" size="sm" disabled={cancelState.isLoading} onClick={() => void cancel(leave._id)}>Cancel</Button> : null}</div>
            </div>
          ))}
          {!leavesQuery.isLoading && !leavesQuery.isError && !leavesQuery.data?.length ? <p className="text-sm text-muted-foreground">No leave requests yet.</p> : null}
        </div>
      </section>

        </TabsContent>
        <TabsContent value="payslips" className="space-y-4">
      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Payslips</h2>
        <p className="mt-1 text-sm text-slate-500">Only approved and paid payroll records are available as payslips.</p>
        {payrollQuery.isLoading ? <p role="status" className="mt-3 text-sm text-muted-foreground">Loading payslips…</p> : null}
        {payrollQuery.isError ? <p role="alert" className="mt-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">Could not load payroll records.</p> : null}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {(payrollQuery.data ?? []).map((payroll) => (
            <article key={payroll._id} className={`payslip-card rounded-lg border p-4 ${printId === payroll._id ? "print-active" : ""}`}>
              <div className="flex items-start justify-between gap-3 border-b pb-3">
                <div><h3 className="font-semibold">Payslip · {payroll.periodStart} – {payroll.periodEnd}</h3><p className="text-sm text-slate-500">{payroll.status}{payroll.paidAt ? ` · Paid ${new Date(payroll.paidAt).toLocaleDateString("en-IN")}` : ""}</p></div>
                {payroll.status === "Paid" ? <Button type="button" variant="outline" size="sm" onClick={() => { setPrintId(payroll._id); window.setTimeout(() => window.print(), 0); }} className="print:hidden">Print</Button> : null}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-slate-500">Monthly salary</dt><dd>{money(payroll.monthlySalary)}</dd></div>
                <div><dt className="text-slate-500">Base pay</dt><dd>{money(payroll.basePay)}</dd></div>
                <div><dt className="text-slate-500">Absent days</dt><dd>{payroll.absentDays}</dd></div>
                <div><dt className="text-slate-500">Paid / unpaid leave</dt><dd>{payroll.paidLeaveDays} / {payroll.unpaidLeaveDays} days</dd></div>
                <div><dt className="text-slate-500">Overtime</dt><dd>{payroll.overtimeHours}h · {money(payroll.overtimePay)}</dd></div>
                <div><dt className="text-slate-500">Incentive</dt><dd>{money(payroll.incentiveAmount || 0)}{payroll.incentiveNote ? ` · ${payroll.incentiveNote}` : ""}</dd></div>
                <div><dt className="text-slate-500">Deductions</dt><dd>{money(payroll.deductions)}</dd></div>
                <div><dt className="text-slate-500">Extra deduction</dt><dd>{money(payroll.additionalDeductionAmount || 0)}{payroll.deductionNote ? ` · ${payroll.deductionNote}` : ""}</dd></div>
              </dl>
              <p className="mt-4 flex justify-between border-t pt-3 font-bold"><span>Net pay</span><span>{money(payroll.netPay)}</span></p>
              {payroll.paymentReference ? <p className="mt-2 text-xs text-slate-500">Payment reference: {payroll.paymentReference}</p> : null}
            </article>
          ))}
          {!payrollQuery.isLoading && !payrollQuery.isError && !payrollQuery.data?.length ? <p className="text-sm text-muted-foreground">No payslips available yet.</p> : null}
        </div>
      </section>
        </TabsContent>
      </Tabs>
      )}
      <style>{`@media print { body * { visibility: hidden !important; } .payslip-card.print-active, .payslip-card.print-active * { visibility: visible !important; } .payslip-card.print-active { position: absolute; inset: 0 auto auto 0; width: 100%; border: 0; } }`}</style>
    </main>
  );
}
