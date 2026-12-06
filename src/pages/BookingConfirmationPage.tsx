import { Calendar, CheckCircle2, Clock, Download, MapPin, Stethoscope } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BookingStatusLabel, PaymentStatusLabel } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { apiRequest, downloadBookingReceiptPdf } from '../lib/api';
import type { Booking } from '../types';

export function BookingConfirmationPage({ bookingCode }: { bookingCode: string }) {
  const { navigate, user, showToast } = useApp();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(bookingCode)}`)
      .then((res) => setBooking(res.booking))
      .finally(() => setLoading(false));
  }, [bookingCode, user]);

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="h-64 rounded-xl bg-slate-50 border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-[#263238]">Confirmation unavailable</h1>
        <button type="button" onClick={() => navigate('/bookings')} className="px-4 py-2 text-sm font-semibold text-white bg-[#263238] rounded-lg">
          Go to Booking History
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs">
        <div className="flex items-start gap-4 border-b border-slate-200 pb-6">
          <CheckCircle2 className="w-10 h-10 text-[#16A34A] shrink-0" />
          <div>
            <p className="text-xs font-semibold text-[#16A34A]">Booking Confirmed</p>
            <h1 className="text-2xl font-bold text-[#263238] mt-1">
              Booking ID: <span className="font-mono">{booking.booking_code}</span>
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Patient: {booking.patient_name}. Your appointment slot is confirmed and saved to your dashboard.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500">Selected Tests &amp; Packages</p>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-[#F8FAFC] px-4">
            {booking.items?.map((item) => (
              <li key={item.id} className="py-2.5 flex justify-between text-xs">
                <span className="font-medium text-[#263238]">
                  {item.item_name} {item.quantity > 1 ? `×${item.quantity}` : ''}
                </span>
                <span className="font-mono font-semibold tabular-nums">₹{item.unit_price * (item.quantity || 1)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Calendar className="w-3.5 h-3.5" />
              <span>Appointment Date</span>
            </div>
            <p className="font-mono font-semibold text-[#263238]">{booking.appointment_date}</p>
          </div>
          <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="w-3.5 h-3.5" />
              <span>Appointment Time</span>
            </div>
            <p className="font-mono font-semibold text-[#263238]">{booking.time_slot_label}</p>
          </div>
          <div className="sm:col-span-2 p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <MapPin className="w-3.5 h-3.5" />
              <span>{booking.collection_type === 'home' ? 'Home Sample Collection' : 'Visit Laboratory'}</span>
            </div>
            <p className="font-medium text-[#263238]">
              {booking.collection_type === 'home'
                ? `${booking.address}${booking.landmark ? `, ${booking.landmark}` : ''}, ${booking.city} - ${booking.pincode}`
                : booking.lab_center}
            </p>
          </div>
          {booking.doctor_name && (
            <div className="sm:col-span-2 p-4 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#16A34A]">
                  <Stethoscope className="w-3.5 h-3.5" />
                  <span>Assigned Sample Collection Doctor</span>
                </span>
                <span className="font-mono text-[11px] font-semibold text-emerald-800">
                  {booking.doctor_dispatch_status === 'sample_collected'
                    ? 'Sample Collected'
                    : booking.doctor_dispatch_status === 'accepted_by_doctor'
                    ? 'Accepted by Doctor'
                    : booking.doctor_dispatch_status === 'sent_to_doctor'
                    ? 'Details Sent to Doctor'
                    : 'Scheduled'}
                </span>
              </div>
              <p className="font-semibold text-[#263238]">
                {booking.doctor_name}
                {booking.doctor_email ? (
                  <span className="font-mono text-xs font-normal text-slate-600"> ({booking.doctor_email})</span>
                ) : null}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2">
            <BookingStatusLabel status={booking.status} />
            <PaymentStatusLabel status={booking.payment_status} />
          </div>
          <div className="text-base font-bold text-[#263238] font-mono tabular-nums">
            Total Paid: ₹{booking.total_amount}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => navigate('/results')}
            className="btn-outline-elevated py-2.5 px-3 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            Result Status
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await downloadBookingReceiptPdf(booking.id, `${booking.booking_code}-receipt.pdf`);
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'PDF download failed', 'error');
              }
            }}
            className="btn-elevated btn-fluctuate inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="btn-elevated py-2.5 px-3 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
