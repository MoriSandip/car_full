import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import {
  buildPayrollListFilter,
  buildTaskPauseBookingFilter,
  calculatePayrollAdjustmentTotals,
  calculatePayrollAmounts,
} from "./leavePayroll.utils";

test("payroll amounts include weekday absence deductions and overtime", () => {
  const totals = calculatePayrollAmounts({
    monthlySalary: 3100,
    periodStart: "2025-01-01",
    periodEnd: "2025-01-02",
    employmentStart: "2025-01-01",
    attendanceByDay: new Map([
      [
        "2025-01-01",
        {
          punchInAt: new Date("2025-01-01T08:00:00.000Z"),
          punchOutAt: new Date("2025-01-01T17:00:00.000Z"),
        },
      ],
    ]),
    leaveByDay: new Map(),
  });

  assert.equal(totals.basePay, 200);
  assert.equal(totals.absentDays, 1);
  assert.equal(totals.deductions, 100);
  assert.equal(totals.overtimeHours, 1);
  assert.equal(totals.overtimePay, 18.75);
  assert.equal(totals.grossPay, 218.75);
  assert.equal(totals.netPay, 118.75);
});

test("paid leave is paid and unpaid half-day leave is deducted proportionally", () => {
  const totals = calculatePayrollAmounts({
    monthlySalary: 3100,
    periodStart: "2025-01-01",
    periodEnd: "2025-01-02",
    employmentStart: "2025-01-01",
    attendanceByDay: new Map(),
    leaveByDay: new Map([
      ["2025-01-01", { type: "Paid", fraction: 1 }],
      ["2025-01-02", { type: "Unpaid", fraction: 0.5 }],
    ]),
  });

  assert.equal(totals.paidLeaveDays, 1);
  assert.equal(totals.unpaidLeaveDays, 0.5);
  assert.equal(totals.absentDays, 0);
  assert.equal(totals.deductions, 50);
  assert.equal(totals.netPay, 150);
});

test("payroll adjustments recalculate gross and clamp net pay at zero", () => {
  assert.deepEqual(
    calculatePayrollAdjustmentTotals({
      basePay: 1000,
      overtimePay: 50,
      deductions: 100,
      incentiveAmount: 200,
      additionalDeductionAmount: 50,
    }),
    { grossPay: 1250, netPay: 1100 },
  );
  assert.deepEqual(
    calculatePayrollAdjustmentTotals({
      basePay: 100,
      overtimePay: 0,
      deductions: 80,
      incentiveAmount: 0,
      additionalDeductionAmount: 50,
    }),
    { grossPay: 100, netPay: 0 },
  );
});

test("worker payslips exclude drafts while admin payroll lists include them", () => {
  const workerId = new Types.ObjectId();
  const workerFilter = buildPayrollListFilter([workerId], true);
  const adminFilter = buildPayrollListFilter([workerId], false);

  assert.deepEqual(workerFilter, {
    workerId: { $in: [workerId] },
    status: { $in: ["Approved", "Paid"] },
  });
  assert.deepEqual(adminFilter, { workerId: { $in: [workerId] } });
});

test("task pause affects only its requested booking, not all tasks that day", () => {
  const bookingId = new Types.ObjectId();

  assert.deepEqual(buildTaskPauseBookingFilter(bookingId), {
    _id: bookingId,
    status: { $in: ["Pending", "Confirmed", "InProgress"] },
    isDeleted: { $ne: true },
  });
  assert.equal(buildTaskPauseBookingFilter(null)._id, null);
});
