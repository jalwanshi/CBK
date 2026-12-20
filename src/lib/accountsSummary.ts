import { bookingTotal } from './customerBalance';
import { toISTDateInput } from './format';
import type { BookingWithRelations, Expense, Vehicle } from '../types/database';

export interface VehicleMonthlyRow {
  vehicle: Vehicle;
  receivedIncome: number;
  bookedFare: number;
  expense: number;
  profit: number;
}

export interface MonthlyAccountsSummary {
  monthYm: string;
  rows: VehicleMonthlyRow[];
  totalReceivedIncome: number;
  totalBookedFare: number;
  totalExpense: number;
  totalProfit: number;
}

const roundMoney = (n: number) => Math.round(n * 100) / 100;

export function buildMonthlyAccountsSummary(
  vehicles: Vehicle[],
  bookings: BookingWithRelations[],
  expenses: Expense[],
  monthYm: string,
): MonthlyAccountsSummary {
  const receivedByVehicle = new Map<string, number>();
  const bookedByVehicle = new Map<string, number>();
  const expenseByVehicle = new Map<string, number>();

  for (const b of bookings) {
    if (b.status !== 'cancelled' && b.status !== 'enquiry') {
      const bookingMonth = toISTDateInput(b.start_at).slice(0, 7);
      if (bookingMonth === monthYm) {
        const prev = bookedByVehicle.get(b.vehicle_id) ?? 0;
        bookedByVehicle.set(b.vehicle_id, prev + bookingTotal(b));
      }
    }

    for (const p of b.payments ?? []) {
      if (p.paid_on?.slice(0, 7) === monthYm) {
        const prev = receivedByVehicle.get(b.vehicle_id) ?? 0;
        receivedByVehicle.set(b.vehicle_id, prev + Number(p.amount ?? 0));
      }
    }
  }

  for (const e of expenses) {
    if (e.spent_on?.slice(0, 7) === monthYm) {
      const prev = expenseByVehicle.get(e.vehicle_id) ?? 0;
      expenseByVehicle.set(e.vehicle_id, prev + Number(e.amount ?? 0));
    }
  }

  const rows: VehicleMonthlyRow[] = [];
  for (const v of vehicles) {
    const receivedIncome = roundMoney(receivedByVehicle.get(v.id) ?? 0);
    const bookedFare = roundMoney(bookedByVehicle.get(v.id) ?? 0);
    const expense = roundMoney(expenseByVehicle.get(v.id) ?? 0);
    if (!v.active && receivedIncome === 0 && bookedFare === 0 && expense === 0) {
      continue;
    }
    rows.push({
      vehicle: v,
      receivedIncome,
      bookedFare,
      expense,
      profit: roundMoney(receivedIncome - expense),
    });
  }

  const totalReceivedIncome = roundMoney(
    rows.reduce((s, r) => s + r.receivedIncome, 0),
  );
  const totalBookedFare = roundMoney(rows.reduce((s, r) => s + r.bookedFare, 0));
  const totalExpense = roundMoney(rows.reduce((s, r) => s + r.expense, 0));
  const totalProfit = roundMoney(totalReceivedIncome - totalExpense);

  return {
    monthYm,
    rows,
    totalReceivedIncome,
    totalBookedFare,
    totalExpense,
    totalProfit,
  };
}

