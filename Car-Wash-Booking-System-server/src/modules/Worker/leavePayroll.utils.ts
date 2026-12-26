import { Types } from "mongoose";

type TAttendanceDay = {
  punchInAt?: Date | null;
  punchOutAt?: Date | null;
};

type TLeaveDay = {
  type: "Paid" | "Unpaid";
  fraction: number;
};

export const roundPayrollMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const isWeekday = (date: Date) => {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6;
};

export const calculatePayrollAmounts = ({
  monthlySalary,
  periodStart,
  periodEnd,
  employmentStart,
  attendanceByDay,
  leaveByDay,
}: {
  monthlySalary: number;
  periodStart: string;
  periodEnd: string;
  employmentStart: string;
  attendanceByDay: ReadonlyMap<string, TAttendanceDay>;
  leaveByDay: ReadonlyMap<string, TLeaveDay>;
}) => {
  const start = new Date(`${periodStart}T00:00:00.000Z`);
  const end = new Date(`${periodEnd}T00:00:00.000Z`);
  let basePay = 0;
  let absentDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let overtimeHours = 0;
  let absenceDeductions = 0;
  let leaveDeductions = 0;
  let overtimePay = 0;

  for (let date = start; date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    const key = date.toISOString().slice(0, 10);
    if (key < employmentStart) continue;
    const monthDays = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const dailyRate = monthlySalary / monthDays;
    basePay += dailyRate;
    const leave = leaveByDay.get(key);
    if (leave) {
      if (leave.type === "Paid") paidLeaveDays += leave.fraction;
      else {
        unpaidLeaveDays += leave.fraction;
        leaveDeductions += dailyRate * leave.fraction;
      }
    } else if (isWeekday(date) && !attendanceByDay.has(key)) {
      absentDays += 1;
      absenceDeductions += dailyRate;
    }

    const record = attendanceByDay.get(key);
    if (record?.punchInAt && record.punchOutAt) {
      const hours = Math.max(
        0,
        (record.punchOutAt.getTime() - record.punchInAt.getTime()) / 3_600_000,
      );
      const dailyOvertime = Math.max(0, hours - 8);
      overtimeHours += dailyOvertime;
      overtimePay += dailyOvertime * (dailyRate / 8) * 1.5;
    }
  }

  const deductions = leaveDeductions + absenceDeductions;
  return {
    basePay: roundPayrollMoney(basePay),
    absentDays,
    paidLeaveDays,
    unpaidLeaveDays,
    overtimeHours: roundPayrollMoney(overtimeHours),
    overtimePay: roundPayrollMoney(overtimePay),
    deductions: roundPayrollMoney(deductions),
    grossPay: roundPayrollMoney(basePay + overtimePay),
    netPay: roundPayrollMoney(Math.max(0, basePay - deductions + overtimePay)),
  };
};

export const calculatePayrollAdjustmentTotals = ({
  basePay,
  overtimePay,
  deductions,
  incentiveAmount,
  additionalDeductionAmount,
}: {
  basePay: number;
  overtimePay: number;
  deductions: number;
  incentiveAmount: number;
  additionalDeductionAmount: number;
}) => {
  const grossPay = roundPayrollMoney(basePay + overtimePay + incentiveAmount);
  return {
    grossPay,
    netPay: Math.max(
      0,
      roundPayrollMoney(grossPay - deductions - additionalDeductionAmount),
    ),
  };
};

export const buildPayrollListFilter = (
  workerIds: Types.ObjectId[],
  workerView: boolean,
) => ({
  workerId: { $in: workerIds },
  ...(workerView ? { status: { $in: ["Approved", "Paid"] } } : {}),
});

export const buildTaskPauseBookingFilter = (
  bookingId: Types.ObjectId | string | null | undefined,
) => ({
  _id: bookingId ?? null,
  status: { $in: ["Pending", "Confirmed", "InProgress"] },
  isDeleted: { $ne: true },
});

