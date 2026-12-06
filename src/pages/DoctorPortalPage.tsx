import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  LogOut,
  RefreshCw,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { BookingStatusLabel, PaymentStatusLabel } from '../components/StatusBadge';
import { ASSET_PATHS, useApp } from '../context/AppContext';
import { apiRequest, downloadReportPdf } from '../lib/api';
import type { BiomarkerResult, Booking, DiagnosticReport, Doctor, User } from '../types';

type DoctorPortalTab = 'dispatches' | 'reports';

interface DoctorBookingWithReport extends Booking {
  report: DiagnosticReport | null;
}

function DispatchPill({ status }: { status?: string }) {
  const s = status || 'pending';
  if (s === 'sample_collected') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-50 text-[#16A34A] border border-emerald-200">
        Sample Collected
      </span>
    );
  }
  if (s === 'accepted_by_doctor') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded bg-sky-50 text-sky-700 border border-sky-200">
        Accepted by Doctor
      </span>
    );
  }
  if (s === 'sent_to_doctor') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-50 text-[#16A34A] border border-emerald-200">
        Sent to Doctor
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200">
      Pending Dispatch
    </span>
  );
}

function FlagBadge({ flag }: { flag?: string }) {
  const f = flag || 'Normal';
  if (f === 'High' || f === 'Low') {
    return (
      <span className="inline-flex px-2 py-0.5 text-[11px] font-semibold rounded bg-red-50 text-[#E53935] border border-red-200">
        {f}
      </span>
    );
  }
  if (f === 'Borderline') {
    return (
      <span className="inline-flex px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200">
        {f}
      </span>
    );
  }
  return (
    <span className="inline-flex px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-50 text-[#16A34A] border border-emerald-200">
      Normal
    </span>
  );
}

export function DoctorLoginPage() {
  const { navigate, loginSession, showToast } = useApp();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ doctors: Doctor[] }>('/api/doctors')
      .then((res) => setDoctors(res.doctors || []))
      .catch(() => setDoctors([]));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: User; doctor: Doctor | null }>('/api/auth/doctor/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, rememberMe }),
      });
      loginSession(res.token, res.user);
      showToast(`Signed in to Doctor Portal as ${res.doctor?.name || res.user.name}.`, 'success');
      navigate('/doctor');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Doctor sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="relative min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-4 py-8 overflow-hidden bg-[#0F172A]">
      <img
        src={ASSET_PATHS.adminBackdrop}
        alt="HealthCheck Labs physician workstation and diagnostic laboratory"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#0F172A]/85 via-[#1E293B]/75 to-[#0F172A]/82 backdrop-blur-[2px]"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-lg rounded-2xl border border-white/60 bg-white/95 backdrop-blur-md p-6 sm:p-7 space-y-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-[#E53935] text-white shrink-0">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#263238]">Doctor Portal Sign In</h1>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Dedicated portal for HealthCheck Labs physicians to review consulted patient bookings, verify blood test results, and update collection dispatches.
            </p>
          </div>
        </div>

        {doctors.length > 0 && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#263238]">Select Your Doctor Email (Click to fill)</p>
              <span className="text-[11px] font-mono text-slate-600">
                Default Password: <strong className="text-[#263238]">Doctor@123</strong>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {doctors.map((doc) => {
                const selected = email.toLowerCase() === doc.email.toLowerCase();
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setEmail(doc.email)}
                    className={`text-left px-2.5 py-2 rounded-lg border text-xs transition-colors ${
                      selected
                        ? 'bg-[#263238] text-white border-[#263238]'
                        : 'bg-white text-[#263238] border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <p className="font-semibold truncate">{doc.name}</p>
                    <p className={`font-mono text-[11px] truncate ${selected ? 'text-slate-200' : 'text-slate-500'}`}>
                      {doc.email}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="doctor-email">
              Doctor Email Address *
            </label>
            <input
              id="doctor-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rajesh.rao@healthcheck.com"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="doctor-password">
              Password *
            </label>
            <div className="relative">
              <input
                id="doctor-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your doctor password"
                className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Keep me signed in (30 days)</span>
          </label>

          <motion.button
            type="submit"
            disabled={submitting}
            whileHover={{ y: -1.5, scale: 1.015 }}
            whileTap={{ scale: 0.97 }}
            className="btn-elevated btn-fluctuate w-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] disabled:opacity-60 rounded-lg"
          >
            {submitting ? 'Signing in...' : 'Sign In to Doctor Portal'}
          </motion.button>
        </form>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => navigate('/admin/login')}
            className="font-medium text-slate-600 hover:text-[#263238] underline"
          >
            Admin Lab Portal
          </button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="font-medium text-slate-600 hover:text-[#263238] underline"
          >
            Patient Login
          </button>
        </div>
      </motion.div>
    </section>
  );
}

export function DoctorPortalPage() {
  const { user, logout, showToast, navigate } = useApp();
  const [tab, setTab] = useState<DoctorPortalTab>('reports');
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [bookings, setBookings] = useState<DoctorBookingWithReport[]>([]);
  const [reports, setReports] = useState<DiagnosticReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [viewingReport, setViewingReport] = useState<DiagnosticReport | null>(null);
  const [publishBooking, setPublishBooking] = useState<DoctorBookingWithReport | null>(null);
  const [reportTitle, setReportTitle] = useState('');
  const [reportSummary, setReportSummary] = useState(
    'Clinical diagnostic report reviewed and verified by consulting physician.'
  );
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [biomarkers, setBiomarkers] = useState<BiomarkerResult[]>([
    { name: 'Hemoglobin (Hb)', value: '13.8', unit: 'g/dL', referenceRange: '12.0 - 15.5', flag: 'Normal' },
    { name: 'Fasting Blood Glucose', value: '91', unit: 'mg/dL', referenceRange: '70 - 99', flag: 'Normal' },
  ]);
  const [publishing, setPublishing] = useState(false);

  const loadDoctorWorkspace = useCallback(async () => {
    if (!user || (user.role !== 'doctor' && user.role !== 'admin')) return;
    setLoading(true);
    try {
      const res = await apiRequest<{
        doctor: Doctor | null;
        bookings: DoctorBookingWithReport[];
        reports: DiagnosticReport[];
      }>('/api/doctor/reports');
      setDoctor(res.doctor);
      setBookings(res.bookings || []);
      setReports(res.reports || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load Doctor Portal.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    void loadDoctorWorkspace();
  }, [loadDoctorWorkspace]);

  if (!user || (user.role !== 'doctor' && user.role !== 'admin')) {
    return <DoctorLoginPage />;
  }

  const handleDispatchUpdate = async (
    bookingId: number,
    dispatchStatus: 'accepted_by_doctor' | 'sample_collected'
  ) => {
    setBusyId(bookingId);
    try {
      await apiRequest(`/api/doctor/dispatches/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ dispatchStatus }),
      });
      showToast(
        dispatchStatus === 'sample_collected'
          ? 'Sample marked as collected and patient notified.'
          : 'Patient consultation accepted.',
        'success'
      );
      await loadDoctorWorkspace();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openPublishModal = (b: DoctorBookingWithReport) => {
    setPublishBooking(b);
    const defaultTitle =
      b.items && b.items.length > 0
        ? `${b.items.map((i) => i.item_name).slice(0, 2).join(' & ')} Report`
        : `Diagnostic Lab Report (${b.booking_code})`;
    setReportTitle(defaultTitle);
    setReportSummary('Sample processed and verified by consulting doctor.');
    setReportFile(null);
  };

  const handlePublishReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishBooking || !reportTitle.trim()) return;
    setPublishing(true);
    try {
      const fd = new FormData();
      fd.append('bookingId', String(publishBooking.id));
      fd.append('title', reportTitle.trim());
      fd.append('summaryNotes', reportSummary.trim());
      fd.append('biomarkers', JSON.stringify(biomarkers.filter((bm) => bm.name.trim())));
      if (reportFile) {
        fd.append('file', reportFile);
      }
      await apiRequest('/api/doctor/reports', {
        method: 'POST',
        body: fd,
      });
      showToast(`Test result published for ${publishBooking.patient_name}.`, 'success');
      setPublishBooking(null);
      await loadDoctorWorkspace();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to publish report.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const awaitingCollectionCount = bookings.filter((b) => b.doctor_dispatch_status !== 'sample_collected').length;
  const completedReportsCount = reports.length;

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-3.5rem)] py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        {/* Doctor Header */}
        <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-[#E53935] text-white shrink-0 shadow-xs">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#E53935]">HealthCheck Labs · Dedicated Doctor Portal</p>
              <h1 className="text-xl sm:text-2xl font-bold text-[#263238]">{doctor?.name || user.name}</h1>
              <p className="text-xs text-slate-600 mt-0.5">
                {doctor ? `${doctor.specialty} · ${doctor.hub_city} · ` : ''}
                <span className="font-mono text-[#263238]">{user.email}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="px-3.5 py-2 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                Admin Console
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadDoctorWorkspace()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#E53935] border border-red-200 hover:bg-red-50 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
            <p className="text-xs text-slate-500">Consulted Patient Bookings</p>
            <p className="text-2xl font-bold text-[#263238] font-mono tabular-nums mt-1">{bookings.length}</p>
          </div>
          <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
            <p className="text-xs text-slate-500">Samples Pending Collection</p>
            <p className="text-2xl font-bold text-[#E53935] font-mono tabular-nums mt-1">{awaitingCollectionCount}</p>
          </div>
          <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
            <p className="text-xs text-slate-500">Reports Published &amp; Available</p>
            <p className="text-2xl font-bold text-[#16A34A] font-mono tabular-nums mt-1">{completedReportsCount}</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors ${
              tab === 'reports'
                ? 'bg-[#263238] text-white border-[#263238]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Patient Reports &amp; Consultations ({bookings.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('dispatches')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors ${
              tab === 'dispatches'
                ? 'bg-[#263238] text-white border-[#263238]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Sample Dispatch Queue ({awaitingCollectionCount} pending)</span>
          </button>
        </div>

        {loading ? (
          <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ) : bookings.length === 0 ? (
          <div className="p-10 text-center rounded-xl border border-slate-200 bg-white space-y-2">
            <p className="text-base font-bold text-[#263238]">No patient bookings consulted yet</p>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              When a patient selects you during blood test checkout and completes payment, their tests, slot, and reports appear automatically here.
            </p>
          </div>
        ) : tab === 'reports' ? (
          <div className="space-y-4">
            {bookings.map((b) => (
              <div key={b.id} className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-[#263238]">{b.booking_code}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#263238]">{b.patient_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {b.patient_age} yrs, {b.patient_gender}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{b.patient_phone}</span>
                    </div>
                    <p className="text-sm font-bold text-[#263238]">
                      Tests Booked:{' '}
                      {b.items && b.items.length > 0
                        ? b.items.map((i) => (i.quantity > 1 ? `${i.item_name} (x${i.quantity})` : i.item_name)).join(', ')
                        : 'Blood Diagnostic Panel'}
                    </p>
                    <p className="text-xs text-slate-600">
                      Scheduled: <span className="font-mono font-semibold">{b.appointment_date} · {b.time_slot_label}</span> ·{' '}
                      {b.collection_type === 'home'
                        ? `Home Visit: ${b.address}, ${b.city} - ${b.pincode}`
                        : `Lab Visit: ${b.lab_center}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <PaymentStatusLabel status={b.payment_status} />
                    <BookingStatusLabel status={b.status} />
                    <DispatchPill status={b.doctor_dispatch_status} />
                  </div>
                </div>

                {b.report ? (
                  <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#16A34A]">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Report Available · {(b.report.uploaded_at || '').slice(0, 10)}</span>
                      </div>
                      <p className="text-sm font-bold text-[#263238]">{b.report.title}</p>
                      <p className="text-xs text-slate-600">
                        {b.report.biomarkers?.length || 0} biomarkers recorded · Verified by {b.report.verified_by}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingReport(b.report)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#263238] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Biomarkers</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadReportPdf(b.report!.id, `${b.booking_code}-report.pdf`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-amber-900 font-medium">
                      No diagnostic report uploaded yet for this booked test.
                    </p>
                    <button
                      type="button"
                      onClick={() => openPublishModal(b)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg shrink-0"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      <span>Upload &amp; Publish Test Result</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => (
              <div key={b.id} className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-bold text-[#263238]">{b.booking_code}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#263238]">{b.patient_name}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{b.patient_phone}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#263238]">
                    {b.items?.map((i) => (i.quantity > 1 ? `${i.item_name} (x${i.quantity})` : i.item_name)).join(', ')}
                  </p>
                  <p className="text-xs text-slate-600">
                    {b.appointment_date} · <span className="font-mono">{b.time_slot_label}</span> ·{' '}
                    {b.collection_type === 'home' ? `Home: ${b.address}, ${b.city}` : `Lab: ${b.lab_center}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <DispatchPill status={b.doctor_dispatch_status} />
                  {b.doctor_dispatch_status !== 'accepted_by_doctor' &&
                    b.doctor_dispatch_status !== 'sample_collected' && (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void handleDispatchUpdate(b.id, 'accepted_by_doctor')}
                        className="px-3 py-1.5 text-xs font-semibold text-[#263238] border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-60"
                      >
                        Accept Assignment
                      </button>
                    )}
                  {b.doctor_dispatch_status !== 'sample_collected' && (
                    <button
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() => void handleDispatchUpdate(b.id, 'sample_collected')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-emerald-700 rounded-lg disabled:opacity-60"
                    >
                      Mark Sample Collected
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inline Biomarker Report Viewer Modal */}
      {viewingReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-mono text-slate-500">
                  {viewingReport.booking_code} · {viewingReport.patient_name}
                </p>
                <h2 className="text-lg font-bold text-[#263238] mt-0.5">{viewingReport.title}</h2>
                <p className="text-xs text-slate-600 mt-0.5">Verified by {viewingReport.verified_by}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void downloadReportPdf(viewingReport.id, `${viewingReport.booking_code}-report.pdf`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#263238] rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingReport(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
                  aria-label="Close report viewer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {viewingReport.summary_notes && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <span className="font-bold text-[#263238]">Clinical Notes: </span>
                {viewingReport.summary_notes}
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Biomarker</th>
                    <th className="px-4 py-2.5">Observed Value</th>
                    <th className="px-4 py-2.5">Reference Range</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {viewingReport.biomarkers.map((bm, i) => (
                    <tr key={`${bm.name}-${i}`}>
                      <td className="px-4 py-2.5 font-semibold text-[#263238]">{bm.name}</td>
                      <td className="px-4 py-2.5 font-mono font-bold text-[#263238]">
                        {bm.value} {bm.unit}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{bm.referenceRange}</td>
                      <td className="px-4 py-2.5">
                        <FlagBadge flag={bm.flag} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Doctor Report Publish Modal */}
      {publishBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={handlePublishReport}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-mono text-[#E53935] font-semibold">{publishBooking.booking_code}</p>
                <h2 className="text-lg font-bold text-[#263238]">
                  Publish Diagnostic Results for {publishBooking.patient_name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPublishBooking(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label="Close publish modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Report Title *</label>
                <input
                  type="text"
                  required
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Summary Notes</label>
                <input
                  type="text"
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Attach Report File (PDF/PNG/JPG, Optional — auto-PDF generated otherwise)
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Biomarker Results</span>
                <button
                  type="button"
                  onClick={() =>
                    setBiomarkers((prev) => [...prev, { name: '', value: '', unit: '', referenceRange: '', flag: 'Normal' }])
                  }
                  className="text-xs font-semibold text-[#E53935] hover:underline"
                >
                  + Add Row
                </button>
              </div>
              {biomarkers.map((row, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Parameter"
                    value={row.name}
                    onChange={(e) =>
                      setBiomarkers((prev) => prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))
                    }
                    className="sm:col-span-4 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Value"
                    value={row.value}
                    onChange={(e) =>
                      setBiomarkers((prev) => prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)))
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Unit"
                    value={row.unit}
                    onChange={(e) =>
                      setBiomarkers((prev) => prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)))
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Ref. Range"
                    value={row.referenceRange}
                    onChange={(e) =>
                      setBiomarkers((prev) => prev.map((r, i) => (i === idx ? { ...r, referenceRange: e.target.value } : r)))
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                  />
                  <select
                    value={row.flag || 'Normal'}
                    onChange={(e) =>
                      setBiomarkers((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, flag: e.target.value as BiomarkerResult['flag'] } : r))
                      )
                    }
                    className="sm:col-span-1 px-1.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Low">Low</option>
                    <option value="Borderline">Borderline</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setBiomarkers((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 p-1.5 text-slate-400 hover:text-[#E53935]"
                    aria-label="Remove row"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPublishBooking(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={publishing}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] disabled:opacity-60 rounded-lg"
              >
                {publishing ? 'Publishing...' : 'Publish Test Results'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
