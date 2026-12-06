import { CreditCard, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { Booking } from '../types';

interface OrderResponse {
  orderId: string;
  amount: number;
  amountPaise: number;
  currency: string;
  bookingCode: string;
  keyId: string;
  mode: 'razorpay_sandbox' | 'demo_simulator';
}

export function PaymentPage({ bookingId }: { bookingId: string }) {
  const { user, navigate, clearCart, refreshNotifications, showToast } = useApp();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<'demo_test_upi' | 'demo_test_card' | 'demo_test_netbanking'>('demo_test_upi');
  const [upiId, setUpiId] = useState('success@razorpay');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    apiRequest<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(bookingId)}`)
      .then(async (res) => {
        if (!active) return;
        setBooking(res.booking);
        if (res.booking.payment_status === 'paid') {
          navigate(`/booking-confirmation/${res.booking.booking_code}`);
          return;
        }
        const orderRes = await apiRequest<OrderResponse>('/api/payments/create-order', {
          method: 'POST',
          body: JSON.stringify({ bookingId: res.booking.id }),
        });
        if (active) setOrder(orderRes);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not initialize payment.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId, user, navigate]);

  const handleCompleteTestPayment = async (outcome: 'success' | 'failed') => {
    if (!booking || !order) return;
    setProcessing(true);
    setError('');
    try {
      const res = await apiRequest<{ success: boolean; bookingCode: string }>('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: booking.id,
          orderId: order.orderId,
          method: paymentMethod,
          outcome,
        }),
      });
      if (res.success) {
        clearCart();
        await refreshNotifications();
        showToast('Payment verified in test mode. Booking confirmed.', 'success');
        navigate(`/booking-confirmation/${res.bookingCode}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment declined.');
    } finally {
      setProcessing(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-sm text-slate-600">Sign in to complete payment for this booking.</p>
        <button type="button" onClick={() => navigate('/login')} className="px-5 py-2.5 text-sm font-semibold text-white bg-[#263238] rounded-lg">
          Sign In
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="h-72 rounded-xl bg-slate-50 border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-xl font-bold text-[#263238]">Booking not found</h1>
        <p className="text-sm text-red-700">{error}</p>
        <button type="button" onClick={() => navigate('/bookings')} className="px-4 py-2 text-sm font-semibold text-white bg-[#263238] rounded-lg">
          View Booking History
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#263238]">
            {order?.mode === 'razorpay_sandbox' ? 'Razorpay Test Mode Checkout' : 'Development Demo Payment Checkout'}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Booking Reference: <span className="font-mono font-semibold text-[#263238]">{booking.booking_code}</span> · No real charges are processed
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#16A34A]">
          <Lock className="w-3.5 h-3.5" />
          <span>{order?.mode === 'razorpay_sandbox' ? 'Razorpay Test Sandbox' : 'Simulated Test Mode'}</span>
        </div>
      </div>

      {order?.mode !== 'razorpay_sandbox' && (
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Development / Demo Payment Mode active: Razorpay sandbox keys are not configured in environment secrets, so payments are simulated locally with server-side HMAC verification.
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="bg-[#263238] text-white px-6 py-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-bold">HealthCheck Labs Checkout</div>
              <div className="text-xs text-slate-300 font-mono">Order: {order?.orderId || 'initializing...'}</div>
            </div>
            <div className="text-right">
              <div className="text-lg font-bold font-mono tabular-nums">₹{booking.total_amount}</div>
              <div className="text-[11px] text-slate-300">TEST / DEMO MODE</div>
            </div>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('demo_test_upi')}
                className={`p-3 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1.5 ${
                  paymentMethod === 'demo_test_upi'
                    ? 'border-[#E53935] bg-[#E53935]/5 text-[#263238]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>Test UPI</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('demo_test_card')}
                className={`p-3 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1.5 ${
                  paymentMethod === 'demo_test_card'
                    ? 'border-[#E53935] bg-[#E53935]/5 text-[#263238]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>Test Card</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('demo_test_netbanking')}
                className={`p-3 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1.5 ${
                  paymentMethod === 'demo_test_netbanking'
                    ? 'border-[#E53935] bg-[#E53935]/5 text-[#263238]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Netbanking</span>
              </button>
            </div>

            {paymentMethod === 'demo_test_upi' && (
              <div className="space-y-2 p-4 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <label className="block text-xs font-semibold text-slate-700">Test UPI ID</label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                />
                <p className="text-[11px] text-slate-500">Simulated test UPI identifier (<span className="font-mono">success@razorpay</span>).</p>
              </div>
            )}

            {paymentMethod === 'demo_test_card' && (
              <div className="space-y-2 p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs text-slate-700">
                <div className="flex justify-between">
                  <span>Test Visa Card</span>
                  <span className="font-mono font-semibold">4111 1111 1111 1111</span>
                </div>
                <div className="flex justify-between">
                  <span>Expiry / CVV</span>
                  <span className="font-mono">12/29 · 123</span>
                </div>
              </div>
            )}

            {paymentMethod === 'demo_test_netbanking' && (
              <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs text-slate-700">
                Simulated test bank authorization — click below to verify signature and confirm your appointment.
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={processing || !order}
                onClick={() => handleCompleteTestPayment('success')}
                className="btn-elevated btn-fluctuate w-full py-3 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] disabled:opacity-60 rounded-lg"
              >
                {processing ? 'Verifying Payment...' : `Complete Demo Payment (₹${booking.total_amount})`}
              </button>
              <button
                type="button"
                disabled={processing || !order}
                onClick={() => handleCompleteTestPayment('failed')}
                className="w-full py-2 px-4 text-xs font-medium text-slate-600 hover:text-red-700 border border-slate-200 hover:border-red-200 rounded-lg transition-colors"
              >
                Simulate Payment Failure (Test Retry State)
              </button>
            </div>
          </div>
        </div>

        <div className="md:col-span-5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-6 space-y-4">
          <h2 className="text-base font-bold text-[#263238]">Appointment Details</h2>
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Patient</dt>
              <dd className="font-semibold text-[#263238]">{booking.patient_name}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Collection Mode</dt>
              <dd className="font-semibold text-[#263238]">
                {booking.collection_type === 'home' ? 'Home Sample Collection' : 'Visit Laboratory'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Appointment Date</dt>
              <dd className="font-mono font-semibold text-[#263238]">{booking.appointment_date}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Time Slot</dt>
              <dd className="font-mono font-semibold text-[#263238]">{booking.time_slot_label}</dd>
            </div>
          </dl>

          <div className="border-t border-slate-200 pt-3">
            <p className="text-xs font-semibold text-slate-700 mb-2">Selected Tests</p>
            <ul className="space-y-1.5 text-xs text-slate-600">
              {booking.items?.map((item) => (
                <li key={item.id} className="flex justify-between">
                  <span className="truncate pr-2">
                    {item.item_name} {item.quantity > 1 ? `×${item.quantity}` : ''}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">₹{item.unit_price * (item.quantity || 1)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
