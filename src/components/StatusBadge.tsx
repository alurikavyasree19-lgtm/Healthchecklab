import { AlertCircle, CheckCircle2, Clock, FileCheck2, FlaskConical, XCircle } from 'lucide-react';
import type { BookingStatus } from '../types';

const STATUS_CONFIG: Record<BookingStatus, { label: string; tone: string; Icon: typeof Clock }> = {
  pending: { label: 'Payment Pending', tone: 'text-amber-800 bg-amber-50 border-amber-200', Icon: Clock },
  confirmed: { label: 'Confirmed', tone: 'text-emerald-800 bg-emerald-50 border-emerald-200', Icon: CheckCircle2 },
  sample_collected: { label: 'Sample Collected', tone: 'text-sky-800 bg-sky-50 border-sky-200', Icon: FlaskConical },
  processing: { label: 'Lab Processing', tone: 'text-indigo-800 bg-indigo-50 border-indigo-200', Icon: Clock },
  report_ready: { label: 'Report Ready', tone: 'text-[#16A34A] bg-emerald-50 border-emerald-200', Icon: FileCheck2 },
  completed: { label: 'Completed', tone: 'text-[#263238] bg-slate-100 border-slate-200', Icon: CheckCircle2 },
  cancelled: { label: 'Cancelled', tone: 'text-[#E53935] bg-red-50 border-red-200', Icon: XCircle },
};

export function BookingStatusLabel({ status }: { status: BookingStatus }) {
  const cfg = STATUS_CONFIG[status] || {
    label: status,
    tone: 'text-slate-700 bg-slate-100 border-slate-200',
    Icon: AlertCircle,
  };
  const Icon = cfg.Icon;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap ${cfg.tone}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function PaymentStatusLabel({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    paid: { label: 'Paid', cls: 'text-[#16A34A] bg-emerald-50 border-emerald-200' },
    captured: { label: 'Captured', cls: 'text-[#16A34A] bg-emerald-50 border-emerald-200' },
    pending: { label: 'Pending', cls: 'text-[#F59E0B] bg-amber-50 border-amber-200' },
    created: { label: 'Initiated', cls: 'text-[#F59E0B] bg-amber-50 border-amber-200' },
    failed: { label: 'Failed', cls: 'text-[#E53935] bg-red-50 border-red-200' },
    refunded: { label: 'Refunded', cls: 'text-slate-700 bg-slate-100 border-slate-200' },
  };
  const item = map[status] || { label: status, cls: 'text-slate-700 bg-slate-100 border-slate-200' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap ${item.cls}`}>
      {item.label}
    </span>
  );
}
