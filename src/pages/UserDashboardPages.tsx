import {
  Bell,
  Calendar,
  Download,
  FileText,
  FlaskConical,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Plus,
  Receipt,
  ShoppingBag,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { BookingStatusLabel, PaymentStatusLabel } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { apiRequest, downloadBookingReceiptPdf, downloadReportPdf } from '../lib/api';
import type { Booking, DiagnosticReport, SavedAddress } from '../types';
import { LoginPage } from './AuthPages';

function UserPortalShell({
  activeTab,
  title,
  subtitle,
  action,
  children,
}: {
  activeTab: 'dashboard' | 'my-tests' | 'my-packages' | 'bookings' | 'reports' | 'notifications' | 'profile';
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, navigate, logout, unreadCount, cartCount, setCartOpen } = useApp();

  if (!user) {
    return <LoginPage redirectAfter={`/${activeTab}`} />;
  }

  const navItems: Array<{
    id: string;
    label: string;
    icon: typeof LayoutDashboard;
    onClick: () => void;
    active?: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, onClick: () => navigate('/dashboard'), active: activeTab === 'dashboard' },
    { id: 'my-tests', label: 'My Tests', icon: FlaskConical, onClick: () => navigate('/my-tests'), active: activeTab === 'my-tests' },
    { id: 'my-packages', label: 'My Packages', icon: Package, onClick: () => navigate('/my-packages'), active: activeTab === 'my-packages' },
    {
      id: 'cart',
      label: `My Cart${cartCount > 0 ? ` (${cartCount})` : ''}`,
      icon: ShoppingBag,
      onClick: () => setCartOpen(true),
    },
    { id: 'bookings', label: 'My Bookings', icon: Calendar, onClick: () => navigate('/bookings'), active: activeTab === 'bookings' },
    { id: 'reports', label: 'My Reports', icon: FileText, onClick: () => navigate('/reports'), active: activeTab === 'reports' },
    {
      id: 'notifications',
      label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`,
      icon: Bell,
      onClick: () => navigate('/notifications'),
      active: activeTab === 'notifications',
    },
    { id: 'profile', label: 'My Profile', icon: UserIcon, onClick: () => navigate('/profile'), active: activeTab === 'profile' },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-3.5rem)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-4 space-y-4 shadow-xs">
            <div className="px-2 py-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#263238] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {(user.name || user.email || 'PT').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#263238] truncate">{user.name}</p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
              </div>
            </div>

            <nav className="space-y-1" aria-label="Patient portal navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      item.active
                        ? 'bg-[#263238] text-white'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-[#263238]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-[#E53935] hover:bg-red-50 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          </aside>

          <main className="lg:col-span-9 space-y-6">
            <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-[#263238] tracking-tight">{title}</h1>
                <p className="text-sm text-slate-600 mt-1">{subtitle}</p>
              </div>
              {action && <div className="shrink-0">{action}</div>}
            </div>
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

export function UserDashboardPage() {
  const { user, navigate, notifications, showToast } = useApp();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reports, setReports] = useState<DiagnosticReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError('');
    Promise.all([
      apiRequest<{ bookings: Booking[] }>('/api/bookings/my'),
      apiRequest<{ reports: DiagnosticReport[] }>('/api/reports/my'),
    ])
      .then(([bRes, rRes]) => {
        setBookings(bRes.bookings);
        setReports(rRes.reports);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard data.'))
      .finally(() => setLoading(false));
  }, [user]);

  const upcomingBookings = bookings.filter((b) =>
    ['pending', 'confirmed', 'sample_collected', 'processing'].includes(b.status)
  );
  const completedBookings = bookings.filter((b) =>
    ['report_ready', 'completed'].includes(b.status)
  );
  const myBookedTests = bookings.flatMap((b) =>
    (b.items || [])
      .filter((item) => item.item_type === 'test')
      .map((item) => ({ ...item, booking: b }))
  );
  const myBookedPackages = bookings.flatMap((b) =>
    (b.items || [])
      .filter((item) => item.item_type === 'package')
      .map((item) => ({ ...item, booking: b }))
  );

  return (
    <UserPortalShell
      activeTab="dashboard"
      title={`Welcome back, ${user?.name?.split(' ')[0] || 'Patient'}`}
      subtitle="View only your booked tests, health packages, upcoming appointments, and verified reports."
      action={
        <button
          type="button"
          onClick={() => navigate('/tests')}
          className="btn-elevated btn-fluctuate inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Quick Book Test</span>
        </button>
      }
    >
      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
          <div className="h-44 rounded-xl bg-white border border-slate-200 animate-pulse" />
        </div>
      ) : error ? (
        <div className="p-6 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800">{error}</div>
      ) : (
        <div className="space-y-6">
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
              <p className="text-xs font-medium text-slate-500">Total Bookings</p>
              <p className="text-2xl font-bold text-[#263238] font-mono tabular-nums mt-1">{bookings.length}</p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
              <p className="text-xs font-medium text-slate-500">Upcoming Appointments</p>
              <p className="text-2xl font-bold text-[#F59E0B] font-mono tabular-nums mt-1">{upcomingBookings.length}</p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
              <p className="text-xs font-medium text-slate-500">Completed Tests</p>
              <p className="text-2xl font-bold text-[#16A34A] font-mono tabular-nums mt-1">{completedBookings.length}</p>
            </div>
            <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
              <p className="text-xs font-medium text-slate-500">Available Reports</p>
              <p className="text-2xl font-bold text-[#263238] font-mono tabular-nums mt-1">{reports.length}</p>
            </div>
          </div>

          {/* My Tests & My Health Packages */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#263238]">My Booked Tests</h2>
                <button type="button" onClick={() => navigate('/my-tests')} className="text-xs font-semibold text-[#E53935] hover:underline">
                  View all ({myBookedTests.length})
                </button>
              </div>
              {myBookedTests.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-200 bg-white space-y-3">
                  <p className="text-sm font-semibold text-[#263238]">You have not booked any blood tests yet</p>
                  <button
                    type="button"
                    onClick={() => navigate('/tests')}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg"
                  >
                    Book a Test
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
                  {myBookedTests.slice(0, 4).map(({ booking, ...item }, idx) => (
                    <div key={`${booking.id}-${item.id}-${idx}`} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-mono text-slate-500">
                          {booking.booking_code} · {booking.appointment_date}
                        </p>
                        <p className="text-sm font-semibold text-[#263238] truncate mt-0.5">
                          {item.item_name}
                          {item.quantity > 1 ? ` (x${item.quantity})` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-[#263238] tabular-nums">
                          ₹{item.unit_price * item.quantity}
                        </span>
                        <BookingStatusLabel status={booking.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#263238]">My Health Packages</h2>
                <button type="button" onClick={() => navigate('/my-packages')} className="text-xs font-semibold text-[#E53935] hover:underline">
                  View all ({myBookedPackages.length})
                </button>
              </div>
              {myBookedPackages.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-200 bg-white space-y-3">
                  <p className="text-sm font-semibold text-[#263238]">You have not booked any health packages yet</p>
                  <button
                    type="button"
                    onClick={() => navigate('/packages')}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg"
                  >
                    Explore Health Packages
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
                  {myBookedPackages.slice(0, 4).map(({ booking, ...item }, idx) => (
                    <div key={`${booking.id}-${item.id}-${idx}`} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-mono text-slate-500">
                          {booking.booking_code} · {booking.appointment_date}
                        </p>
                        <p className="text-sm font-semibold text-[#263238] truncate mt-0.5">
                          {item.item_name}
                          {item.quantity > 1 ? ` (x${item.quantity})` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-[#263238] tabular-nums">
                          ₹{item.unit_price * item.quantity}
                        </span>
                        <BookingStatusLabel status={booking.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Upcoming Appointments */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#263238]">Upcoming Appointments</h2>
              <button type="button" onClick={() => navigate('/bookings')} className="text-xs font-semibold text-[#E53935] hover:underline">
                View all bookings
              </button>
            </div>

            {upcomingBookings.length === 0 ? (
              <div className="p-6 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#263238]">No upcoming sample collections scheduled</p>
                  <p className="text-xs text-slate-600 mt-0.5">Schedule an individual blood test or preventive health package whenever you need one.</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/tests')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg whitespace-nowrap"
                >
                  Book a Test
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {upcomingBookings.slice(0, 4).map((b) => (
                  <div key={b.id} className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-[#263238]">{b.booking_code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{b.appointment_date}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{b.time_slot_label}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#263238]">
                        {b.items?.map((i) => (i.quantity > 1 ? `${i.item_name} (x${i.quantity})` : i.item_name)).join(', ')}
                      </p>
                      <p className="text-xs text-slate-600">
                        {b.collection_type === 'home' ? `Home Visit: ${b.address}, ${b.city}` : `Lab Visit: ${b.lab_center}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <BookingStatusLabel status={b.status} />
                      {b.payment_status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => navigate(`/payment/${b.id}`)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg whitespace-nowrap"
                        >
                          Pay Now
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Booking History & Available Reports */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#263238]">Recent Booking History</h2>
                <button type="button" onClick={() => navigate('/bookings')} className="text-xs font-semibold text-slate-700 hover:underline">
                  Full history
                </button>
              </div>
              {bookings.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-200 bg-white text-sm text-slate-600">
                  Your past and active bookings will appear here.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
                  {bookings.slice(0, 4).map((b) => (
                    <div key={b.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-mono text-slate-500">{b.booking_code} · {b.appointment_date}</p>
                        <p className="text-sm font-semibold text-[#263238] truncate mt-0.5">
                          {b.items?.map((i) => i.item_name).join(', ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-[#263238] tabular-nums">₹{b.total_amount}</span>
                        <BookingStatusLabel status={b.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#263238]">Recent Diagnostic Reports</h2>
                <button type="button" onClick={() => navigate('/reports')} className="text-xs font-semibold text-slate-700 hover:underline">
                  View all reports
                </button>
              </div>
              {reports.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-200 bg-white text-sm text-slate-600">
                  Your digital lab reports will appear here once verified by our pathologist.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
                  {reports.slice(0, 4).map((rep) => (
                    <div key={rep.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-mono text-slate-500">{rep.booking_code} · {(rep.uploaded_at || '').slice(0, 10)}</p>
                        <p className="text-sm font-semibold text-[#263238] truncate mt-0.5">{rep.title}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => navigate(`/reports/${rep.id}`)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await downloadReportPdf(rep.id, `${rep.booking_code}-report.pdf`);
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'Download failed', 'error');
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Recent Notifications */}
          {notifications.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#263238]">Recent Notifications</h2>
                <button type="button" onClick={() => navigate('/notifications')} className="text-xs font-semibold text-slate-700 hover:underline">
                  All notifications
                </button>
              </div>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
                {notifications.slice(0, 3).map((n) => (
                  <div key={n.id} className="p-4 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-[#263238]">{n.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">{(n.created_at || '').slice(0, 10)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </UserPortalShell>
  );
}

const TIMELINE_STEPS = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'sample_collected', label: 'Sample Collected' },
  { key: 'processing', label: 'Processing' },
  { key: 'report_ready', label: 'Report Ready' },
];

export function BookingHistoryPage() {
  const { user, navigate, showToast } = useApp();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'upcoming' | 'completed' | 'cancelled'>('all');
  const [confirmCancelBooking, setConfirmCancelBooking] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(() => {
    setLoading(true);
    setError('');
    apiRequest<{ bookings: Booking[] }>('/api/bookings/my')
      .then((res) => setBookings(res.bookings))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to fetch booking history.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (user) loadBookings();
  }, [user, loadBookings]);

  const executeCancel = async () => {
    if (!confirmCancelBooking) return;
    setCancelling(true);
    try {
      await apiRequest(`/api/bookings/${confirmCancelBooking.id}/cancel`, { method: 'PATCH' });
      showToast(`Appointment ${confirmCancelBooking.booking_code} cancelled.`, 'info');
      setConfirmCancelBooking(null);
      loadBookings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to cancel booking.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const filtered = bookings.filter((b) => {
    if (filter === 'upcoming') return ['pending', 'confirmed', 'sample_collected', 'processing'].includes(b.status);
    if (filter === 'completed') return ['report_ready', 'completed'].includes(b.status);
    if (filter === 'cancelled') return b.status === 'cancelled';
    return true;
  });

  return (
    <UserPortalShell
      activeTab="bookings"
      title="Booking History & Appointment Tracking"
      subtitle="Track live sample collection milestones, download receipts, or open verified lab reports."
    >
      <div className="flex flex-wrap gap-2">
        {(['all', 'upcoming', 'completed', 'cancelled'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border capitalize transition-colors ${
              filter === tab
                ? 'bg-[#263238] text-white border-[#263238]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-36 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center rounded-xl border border-slate-200 bg-white space-y-3">
          <p className="text-sm font-semibold text-[#263238]">No bookings found in this view</p>
          <button
            type="button"
            onClick={() => navigate('/tests')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg"
          >
            Book a Blood Test
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => {
            const stepIndex = TIMELINE_STEPS.findIndex((s) => s.key === b.status);
            const activeStep = b.status === 'completed' ? 3 : stepIndex;

            return (
              <div key={b.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-[#263238]">{b.booking_code}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Patient: {b.patient_name} ({b.patient_age}y, {b.patient_gender})
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-[#263238]">
                      {b.items?.map((i) => (i.quantity > 1 ? `${i.item_name} (x${i.quantity})` : i.item_name)).join(', ')}
                    </h2>
                    <p className="text-xs text-slate-600">
                      {b.appointment_date} · <span className="font-mono">{b.time_slot_label}</span> ·{' '}
                      {b.collection_type === 'home'
                        ? `Home Collection (${b.address}, ${b.city} - ${b.pincode})`
                        : `Lab Visit (${b.lab_center})`}
                    </p>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 shrink-0">
                    <div className="text-lg font-bold text-[#263238] font-mono tabular-nums">₹{b.total_amount}</div>
                    <div className="flex items-center gap-2">
                      <BookingStatusLabel status={b.status} />
                      <PaymentStatusLabel status={b.payment_status} />
                    </div>
                  </div>
                </div>

                {b.status !== 'cancelled' && (
                  <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100">
                    {TIMELINE_STEPS.map((step, idx) => {
                      const reached = activeStep >= idx;
                      return (
                        <div key={step.key} className="space-y-1">
                          <div className={`h-1.5 rounded-full ${reached ? 'bg-[#16A34A]' : 'bg-slate-200'}`} />
                          <p className={`text-[11px] font-medium ${reached ? 'text-[#263238]' : 'text-slate-400'}`}>
                            {step.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        if (b.report_id) {
                          await downloadReportPdf(b.report_id, `${b.booking_code}-report.pdf`);
                        } else {
                          await downloadBookingReceiptPdf(b.id, `${b.booking_code}-receipt.pdf`);
                        }
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'Unable to download PDF.', 'error');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                  {b.payment_status !== 'paid' && b.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => navigate(`/payment/${b.id}`)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg whitespace-nowrap"
                    >
                      Complete Payment
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => (b.report_id ? navigate(`/reports/${b.report_id}`) : navigate('/results'))}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg whitespace-nowrap"
                  >
                    Result Status
                  </button>
                  {['pending', 'confirmed'].includes(b.status) && (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelBooking(b)}
                      className="px-3.5 py-2 text-xs font-medium text-[#E53935] border border-red-200 hover:bg-red-50 rounded-lg whitespace-nowrap"
                    >
                      Cancel Booking
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmCancelBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-[#263238]">Cancel Appointment?</h3>
            <p className="text-sm text-slate-600">
              Are you sure you want to cancel booking <span className="font-mono font-semibold text-[#263238]">{confirmCancelBooking.booking_code}</span> scheduled for{' '}
              <span className="font-semibold">{confirmCancelBooking.appointment_date}</span> ({confirmCancelBooking.time_slot_label})?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setConfirmCancelBooking(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                Keep Appointment
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void executeCancel()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] disabled:opacity-60 rounded-lg"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </UserPortalShell>
  );
}

export function TestReportsPage() {
  const { user, navigate, showToast } = useApp();
  const [reports, setReports] = useState<DiagnosticReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError('');
    apiRequest<{ reports: DiagnosticReport[] }>('/api/reports/my')
      .then((res) => setReports(res.reports))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load reports.'))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <UserPortalShell
      activeTab="reports"
      title="Test Reports & PDF Downloads"
      subtitle="View structured biomarker parameters online and download verified HealthCheck Labs PDF reports."
    >
      {loading ? (
        <div className="h-44 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : error ? (
        <div className="p-6 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800">{error}</div>
      ) : reports.length === 0 ? (
        <div className="p-10 text-center rounded-xl border border-slate-200 bg-white space-y-3">
          <p className="text-sm font-semibold text-[#263238]">No diagnostic reports published yet</p>
          <p className="text-xs text-slate-600">
            Once your blood sample is analyzed and verified by our pathologist, your PDF report will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((rep) => (
            <div key={rep.id} className="p-6 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-[#263238]">{rep.booking_code}</span>
                  <span aria-hidden="true">·</span>
                  <span>Patient: {rep.patient_name}</span>
                  <span aria-hidden="true">·</span>
                  <span>Published {(rep.uploaded_at || '').slice(0, 10)}</span>
                </div>
                <h2 className="text-base font-bold text-[#263238]">{rep.title}</h2>
                <p className="text-xs text-slate-600">Verified by {rep.verified_by}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate(`/reports/${rep.id}`)}
                  className="px-4 py-2 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                >
                  Open Details
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadReportPdf(rep.id, `${rep.booking_code}-report.pdf`);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Download failed', 'error');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </UserPortalShell>
  );
}

export function ReportDetailPage({ reportId }: { reportId: string }) {
  const { user, navigate, showToast } = useApp();
  const [report, setReport] = useState<DiagnosticReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError('');
    apiRequest<{ report: DiagnosticReport }>(`/api/reports/${encodeURIComponent(reportId)}`)
      .then((res) => setReport(res.report))
      .catch((err) => setError(err instanceof Error ? err.message : 'Report unavailable'))
      .finally(() => setLoading(false));
  }, [reportId, user]);

  return (
    <UserPortalShell
      activeTab="reports"
      title={report?.title || 'Diagnostic Report'}
      subtitle={report ? `Booking ${report.booking_code} · Verified by ${report.verified_by}` : 'Detailed clinical parameters'}
    >
      {loading ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : error || !report ? (
        <div className="p-8 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800 space-y-3">
          <p>{error || 'Report not found.'}</p>
          <button type="button" onClick={() => navigate('/reports')} className="px-4 py-2 text-xs font-semibold bg-[#263238] text-white rounded-lg">
            Back to Reports
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="p-6 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 text-xs text-slate-600">
              <p className="text-sm font-bold text-[#263238]">
                Patient: {report.patient_name} ({report.patient_age} Yrs · {report.patient_gender})
              </p>
              <p>
                Sample Date: <span className="font-mono">{report.appointment_date}</span> · Published:{' '}
                <span className="font-mono">{(report.uploaded_at || '').slice(0, 10)}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  await downloadReportPdf(report.id, `${report.booking_code}-report.pdf`);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'PDF download failed', 'error');
                }
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg shrink-0 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Download Official PDF</span>
            </button>
          </div>

          {report.biomarkers.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Parameter</th>
                    <th className="px-4 py-3">Observed Value</th>
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3">Reference Range</th>
                    <th className="px-4 py-3">Interpretation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.biomarkers.map((row, idx) => {
                    const isAbnormal = row.flag && row.flag !== 'Normal';
                    return (
                      <tr key={idx}>
                        <td className="px-4 py-3 font-medium text-[#263238]">{row.name}</td>
                        <td className={`px-4 py-3 font-mono font-bold tabular-nums ${isAbnormal ? 'text-[#E53935]' : 'text-[#263238]'}`}>
                          {row.value}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 font-mono">{row.unit || '-'}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 font-mono tabular-nums">{row.referenceRange || '-'}</td>
                        <td className="px-4 py-3">
                          <span className={`text-xs font-semibold ${isAbnormal ? 'text-[#E53935]' : 'text-[#16A34A]'}`}>
                            {row.flag || 'Normal'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {report.summary_notes && (
            <div className="p-6 rounded-xl border border-slate-200 bg-white space-y-2 shadow-xs">
              <h2 className="text-sm font-bold text-[#263238]">Pathologist Remarks</h2>
              <p className="text-sm text-slate-700 leading-relaxed">{report.summary_notes}</p>
            </div>
          )}

          <p className="text-xs text-slate-500">
            Clinical reference ranges and sample diagnostic results are provided for demonstration purposes and must be interpreted by a qualified physician.
          </p>
        </div>
      )}
    </UserPortalShell>
  );
}

export function NotificationsPage() {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useApp();

  return (
    <UserPortalShell
      activeTab="notifications"
      title="Notifications"
      subtitle="Booking confirmations, sample collection updates, and published report alerts."
    >
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void markAllNotificationsRead()}
          className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg"
        >
          Mark All as Read
        </button>
      </div>

      {notifications.length === 0 ? (
        <div className="p-10 text-center rounded-xl border border-slate-200 bg-white text-sm text-slate-600">
          You have no notifications yet.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
          {notifications.map((n) => (
            <div key={n.id} className={`p-5 flex items-start justify-between gap-4 ${n.is_read ? 'bg-white' : 'bg-red-50/30'}`}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-500 capitalize">{n.type}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-xs font-mono text-slate-400">{(n.created_at || '').slice(0, 16)}</span>
                  {!n.is_read && <span className="text-xs font-semibold text-[#E53935]">· Unread</span>}
                </div>
                <p className="text-sm font-bold text-[#263238]">{n.title}</p>
                <p className="text-sm text-slate-600">{n.message}</p>
              </div>
              {!n.is_read && n.user_id !== null && (
                <button
                  type="button"
                  onClick={() => void markNotificationRead(n.id)}
                  className="text-xs font-semibold text-slate-700 hover:text-[#263238] shrink-0 underline"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </UserPortalShell>
  );
}

export function ProfileSettingsPage() {
  const { user, refreshUser, showToast } = useApp();
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    age: user?.age ? String(user.age) : '',
    gender: user?.gender || 'Female',
    address: user?.address || '',
    city: user?.city || '',
    pincode: user?.pincode || '',
  });
  const [saving, setSaving] = useState(false);

  // Saved addresses
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    address: '',
    city: user?.city || 'Bengaluru',
    pincode: '',
    landmark: '',
    isDefault: false,
  });
  const [addingAddress, setAddingAddress] = useState(false);

  // Password change
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [updatingPw, setUpdatingPw] = useState(false);

  const loadAddresses = useCallback(async () => {
    setLoadingAddresses(true);
    try {
      const res = await apiRequest<{ addresses: SavedAddress[] }>('/api/addresses');
      setAddresses(res.addresses);
    } catch {
      // ignore
    } finally {
      setLoadingAddresses(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name,
        phone: user.phone || '',
        age: user.age ? String(user.age) : '',
        gender: user.gender || 'Female',
        address: user.address || '',
        city: user.city || '',
        pincode: user.pincode || '',
      });
      void loadAddresses();
    }
  }, [user, loadAddresses]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          ...form,
          age: form.age ? Number(form.age) : null,
        }),
      });
      await refreshUser();
      showToast('Profile and default collection address updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingAddress(true);
    try {
      await apiRequest('/api/addresses', {
        method: 'POST',
        body: JSON.stringify(addrForm),
      });
      showToast('Saved collection address added.', 'success');
      setAddrForm({ label: 'Home', address: '', city: user?.city || 'Bengaluru', pincode: '', landmark: '', isDefault: false });
      await loadAddresses();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add address.', 'error');
    } finally {
      setAddingAddress(false);
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      await apiRequest(`/api/addresses/${id}`, { method: 'DELETE' });
      showToast('Saved address removed.', 'info');
      await loadAddresses();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove address.', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.newPassword.length < 6) {
      showToast('New password must be at least 6 characters.', 'error');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast('New password and confirmation do not match.', 'error');
      return;
    }
    setUpdatingPw(true);
    try {
      await apiRequest('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        }),
      });
      showToast('Account password updated securely.', 'success');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update password.', 'error');
    } finally {
      setUpdatingPw(false);
    }
  };

  return (
    <UserPortalShell
      activeTab="profile"
      title="My Profile & Settings"
      subtitle="Manage your personal information, saved home sample collection addresses, and password."
    >
      <div className="space-y-8">
        {/* Personal Info */}
        <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <UserIcon className="w-5 h-5 text-[#E53935]" />
            <div>
              <p className="text-sm font-semibold text-[#263238]">{user?.email}</p>
              <p className="text-xs text-slate-500">Registered HealthCheck Labs Account</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone Number</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Age</label>
              <input
                type="number"
                min={1}
                max={120}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Default Home Collection Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pincode</label>
              <input
                type="text"
                value={form.pincode}
                onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#263238] hover:bg-slate-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Saving Changes...' : 'Save Profile Settings'}
            </button>
          </div>
        </form>

        {/* Saved Addresses */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <MapPin className="w-5 h-5 text-[#E53935]" />
            <div>
              <h2 className="text-base font-bold text-[#263238]">Saved Collection Addresses</h2>
              <p className="text-xs text-slate-500">Quick-select addresses during home sample collection checkout.</p>
            </div>
          </div>

          {loadingAddresses ? (
            <div className="h-20 rounded-lg bg-slate-50 animate-pulse" />
          ) : addresses.length === 0 ? (
            <p className="text-xs text-slate-600">No saved addresses yet. Add one below for faster checkout.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {addresses.map((addr) => (
                <div key={addr.id} className="p-4 rounded-lg border border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#263238]">{addr.label}</span>
                      {Boolean(addr.is_default) && (
                        <span className="text-[11px] font-semibold text-[#16A34A]">· Default</span>
                      )}
                    </div>
                    <p className="text-slate-700">{addr.address}</p>
                    <p className="text-slate-500">
                      {addr.city} - <span className="font-mono">{addr.pincode}</span>
                      {addr.landmark ? ` (${addr.landmark})` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAddress(addr.id)}
                    aria-label={`Delete ${addr.label} address`}
                    className="p-1.5 text-slate-400 hover:text-[#E53935] rounded-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddAddress} className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Label *</label>
              <input
                type="text"
                required
                value={addrForm.label}
                onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                placeholder="Home / Parents / Office"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Street Address *</label>
              <input
                type="text"
                required
                value={addrForm.address}
                onChange={(e) => setAddrForm({ ...addrForm, address: e.target.value })}
                placeholder="House no., street, apartment"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
              <input
                type="text"
                required
                value={addrForm.city}
                onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pincode *</label>
              <input
                type="text"
                required
                value={addrForm.pincode}
                onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })}
                placeholder="560038"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-6">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Landmark (Optional)</label>
              <input
                type="text"
                value={addrForm.landmark}
                onChange={(e) => setAddrForm({ ...addrForm, landmark: e.target.value })}
                placeholder="Near metro station or park"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-3 flex items-center pb-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={addrForm.isDefault}
                  onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })}
                />
                <span>Set as default</span>
              </label>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={addingAddress}
                className="w-full px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                {addingAddress ? 'Adding...' : '+ Add Address'}
              </button>
            </div>
          </form>
        </div>

        {/* Change Password */}
        <form onSubmit={handleChangePassword} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <KeyRound className="w-5 h-5 text-[#E53935]" />
            <div>
              <h2 className="text-base font-bold text-[#263238]">Change Account Password</h2>
              <p className="text-xs text-slate-500">Update your password to keep diagnostic records protected.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password *</label>
              <input
                type="password"
                required
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">New Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={updatingPw}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 disabled:opacity-60 rounded-lg"
            >
              {updatingPw ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </UserPortalShell>
  );
}

function MyBookedItemsPage({ itemType }: { itemType: 'test' | 'package' }) {
  const { user, navigate, showToast } = useApp();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError('');
    apiRequest<{ bookings: Booking[] }>('/api/bookings/my')
      .then((res) => setBookings(res.bookings))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load your items.'))
      .finally(() => setLoading(false));
  }, [user]);

  const items = bookings.flatMap((b) =>
    (b.items || [])
      .filter((item) => item.item_type === itemType)
      .map((item) => ({ ...item, booking: b }))
  );

  const isTests = itemType === 'test';

  return (
    <UserPortalShell
      activeTab={isTests ? 'my-tests' : 'my-packages'}
      title={isTests ? 'My Booked Blood Tests' : 'My Booked Health Packages'}
      subtitle={
        isTests
          ? 'Only the individual blood tests you have booked under your account.'
          : 'Only the preventive health packages you have booked under your account.'
      }
      action={
        <button
          type="button"
          onClick={() => navigate(isTests ? '/tests' : '/packages')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{isTests ? 'Book New Test' : 'Book New Package'}</span>
        </button>
      }
    >
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800">{error}</div>
      ) : items.length === 0 ? (
        <div className="p-10 text-center rounded-xl border border-slate-200 bg-white space-y-3">
          <p className="text-base font-bold text-[#263238]">
            {isTests ? 'No blood tests booked yet' : 'No health packages booked yet'}
          </p>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            {isTests
              ? 'Only tests booked with your signed-in account appear here. Schedule your first test whenever you are ready.'
              : 'Only preventive health packages booked with your signed-in account appear here.'}
          </p>
          <button
            type="button"
            onClick={() => navigate(isTests ? '/tests' : '/packages')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg"
          >
            {isTests ? 'Explore Blood Tests' : 'Explore Health Packages'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map(({ booking, ...item }, idx) => (
            <div
              key={`${booking.id}-${item.id}-${idx}`}
              className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-bold text-[#263238]">{booking.booking_code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{booking.appointment_date}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{booking.time_slot_label}</span>
                  <span aria-hidden="true">·</span>
                  <span>Patient: {booking.patient_name}</span>
                </div>
                <h2 className="text-base font-bold text-[#263238]">
                  {item.item_name}
                  {item.quantity > 1 ? ` (x${item.quantity})` : ''}
                </h2>
                <p className="text-xs text-slate-600">
                  {booking.collection_type === 'home'
                    ? `Home Visit: ${booking.address}, ${booking.city}`
                    : `Lab Visit: ${booking.lab_center}`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <span className="text-sm font-bold text-[#263238] font-mono tabular-nums">
                  ₹{item.unit_price * item.quantity}
                </span>
                <BookingStatusLabel status={booking.status} />
                <PaymentStatusLabel status={booking.payment_status} />
                {booking.payment_status !== 'paid' && booking.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => navigate(`/payment/${booking.id}`)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg whitespace-nowrap"
                  >
                    Pay Now
                  </button>
                )}
                {booking.report_id && (
                  <button
                    type="button"
                    onClick={() => navigate(`/reports/${booking.report_id}`)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg whitespace-nowrap"
                  >
                    View Report
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadBookingReceiptPdf(booking.id, `${booking.booking_code}-receipt.pdf`);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Unable to download receipt.', 'error');
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Receipt</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </UserPortalShell>
  );
}

export function MyTestsPage() {
  return <MyBookedItemsPage itemType="test" />;
}

export function MyPackagesPage() {
  return <MyBookedItemsPage itemType="package" />;
}
