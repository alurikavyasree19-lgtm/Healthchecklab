import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Mail,
  Search,
  ShieldCheck,
  Stethoscope,
  User,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { BookingStatusLabel } from '../components/StatusBadge';
import { ASSET_PATHS, useApp } from '../context/AppContext';
import {
  apiRequest,
  downloadBookingReceiptPdf,
  downloadReportPdf,
  downloadVerifiedReportPdf,
} from '../lib/api';
import type { Booking, DiagnosticReport } from '../types';

type ResultStatus = 'viewed' | 'ready_unviewed' | 'pending';
type CompletionStatus = 'completed' | 'pending';
type ClinicalStatus = 'normal' | 'attention' | 'pending';

interface LookupMatch {
  booking: Booking;
  report: DiagnosticReport | null;
  accessToken: string | null;
  receiptToken?: string | null;
  resultStatus: ResultStatus;
  completionStatus?: CompletionStatus;
  clinicalStatus?: ClinicalStatus;
}

interface LookupResponse {
  matches?: LookupMatch[];
  booking: Booking;
  report: DiagnosticReport | null;
  accessToken: string | null;
  receiptToken?: string | null;
  resultStatus?: ResultStatus;
  completionStatus?: CompletionStatus;
  clinicalStatus?: ClinicalStatus;
}

function getClinicalStatus(match: LookupMatch): ClinicalStatus {
  if (match.clinicalStatus) return match.clinicalStatus;
  if (!match.report) {
    return match.booking.status === 'report_ready' || match.booking.status === 'completed'
      ? 'normal'
      : 'pending';
  }
  const hasAbnormal = (match.report.biomarkers || []).some(
    (bm) => bm.flag && bm.flag !== 'Normal'
  );
  return hasAbnormal ? 'attention' : 'normal';
}

function getClinicalStatusFromReport(report: DiagnosticReport): ClinicalStatus {
  const hasAbnormal = (report.biomarkers || []).some(
    (bm) => bm.flag && bm.flag !== 'Normal'
  );
  return hasAbnormal ? 'attention' : 'normal';
}

function BiomarkerFlagBadge({ flag }: { flag?: string }) {
  const f = flag || 'Normal';
  if (f === 'High' || f === 'Low') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded bg-red-50 text-[#E53935] border border-red-200">
        {f}
      </span>
    );
  }
  if (f === 'Borderline') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200">
        {f}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-50 text-[#16A34A] border border-emerald-200">
      Normal
    </span>
  );
}

function ReportCard({
  report,
  onDownload,
}: {
  report: DiagnosticReport;
  onDownload: () => void;
}) {
  const clinical = getClinicalStatusFromReport(report);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/70">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-[#16A34A]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>It&apos;s completed</span>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            {clinical === 'normal' ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#16A34A]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Status: Normal</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-[#E53935]">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Status: Needs Doctor Review</span>
              </span>
            )}
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono font-bold text-[#263238]">{report.booking_code}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono text-slate-500">{(report.uploaded_at || '').slice(0, 10)}</span>
            {report.patient_viewed_at ? (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Viewed by Patient</span>
                </span>
              </>
            ) : null}
          </div>
          <h2 className="text-lg font-bold text-[#263238]">{report.title}</h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span>
              Patient: <strong className="text-[#263238]">{report.patient_name}</strong> ({report.patient_age} yrs, {report.patient_gender})
            </span>
            {report.doctor_name && (
              <span className="inline-flex items-center gap-1 text-[#263238]">
                <Stethoscope className="w-3.5 h-3.5 text-[#E53935]" />
                <span>Consulted: <strong>{report.doctor_name}</strong></span>
              </span>
            )}
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ y: -1.5, scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          onClick={onDownload}
          className="btn-elevated inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#263238] to-[#37474F] rounded-lg shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download PDF</span>
        </motion.button>
      </div>

      {report.summary_notes && (
        <div className="px-5 sm:px-6 py-3 bg-white border-b border-slate-100 text-xs text-slate-700">
          <span className="font-bold text-[#263238]">Pathologist / Doctor Notes: </span>
          {report.summary_notes}
        </div>
      )}

      {report.biomarkers && report.biomarkers.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Test Parameter</th>
                <th className="px-5 py-3">Observed Value</th>
                <th className="px-5 py-3">Reference Range</th>
                <th className="px-5 py-3">Clinical Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {report.biomarkers.map((bm, i) => (
                <tr key={`${bm.name}-${i}`}>
                  <td className="px-5 py-3 font-semibold text-[#263238]">{bm.name}</td>
                  <td className="px-5 py-3 font-mono font-bold text-[#263238]">
                    {bm.value} <span className="font-normal text-slate-500">{bm.unit}</span>
                  </td>
                  <td className="px-5 py-3 font-mono text-slate-600">{bm.referenceRange}</td>
                  <td className="px-5 py-3">
                    <BiomarkerFlagBadge flag={bm.flag} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-5 text-xs text-slate-600">
          Diagnostic file uploaded ({report.original_filename || 'Verified PDF'}). Use Download PDF above to open the complete report.
        </div>
      )}

      <div className="px-5 sm:px-6 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>Signed &amp; Verified by: {report.verified_by}</span>
        <span>Barcoded Laboratory Quality Assurance</span>
      </div>
    </div>
  );
}

function ResultMatchCard({
  match,
  onDownloadPdf,
}: {
  match: LookupMatch;
  onDownloadPdf: () => void;
}) {
  const { booking, report } = match;
  const clinical = getClinicalStatus(match);
  const testsLabel = booking.items?.map((i) => i.item_name).join(', ') || 'Diagnostic Panel';

  if (report) {
    return <ReportCard report={report} onDownload={onDownloadPdf} />;
  }

  return (
    <div className="p-5 rounded-2xl border border-amber-200 bg-amber-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 text-xs font-bold border border-amber-300">
            <Clock className="w-3.5 h-3.5" />
            <span>{clinical === 'pending' ? 'Pending' : "It's completed"}</span>
          </span>
          <span className="font-mono text-xs font-bold text-[#263238]">{booking.booking_code}</span>
        </div>
        <p className="text-sm font-bold text-[#263238]">
          {booking.patient_name} — {testsLabel}
        </p>
        <p className="text-xs text-slate-600">
          {booking.doctor_name ? `Consulted: ${booking.doctor_name} · ` : ''}
          Appointment: {booking.appointment_date} ({booking.time_slot_label})
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <BookingStatusLabel status={booking.status} />
        <motion.button
          type="button"
          whileHover={{ y: -1, scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={onDownloadPdf}
          className="btn-elevated inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download PDF</span>
        </motion.button>
      </div>
    </div>
  );
}

export function TestResultsPage() {
  const { user, navigate, showToast } = useApp();
  const [myReports, setMyReports] = useState<DiagnosticReport[]>([]);
  const [pendingBookings, setPendingBookings] = useState<Booking[]>([]);
  const [loadingMy, setLoadingMy] = useState(false);

  const [patientName, setPatientName] = useState(user?.role === 'user' ? user.name : '');
  const [patientEmail, setPatientEmail] = useState(user?.role === 'user' ? user.email : '');

  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupMatches, setLookupMatches] = useState<LookupMatch[]>([]);

  const executeLookup = useCallback(async (payload: { patientName: string; email: string }) => {
    setLookupError('');
    setLookupBusy(true);
    try {
      const res = await apiRequest<LookupResponse>('/api/reports/lookup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const list =
        res.matches && res.matches.length > 0
          ? res.matches
          : res.booking
            ? [
                {
                  booking: res.booking,
                  report: res.report,
                  accessToken: res.accessToken,
                  receiptToken: res.receiptToken,
                  resultStatus:
                    res.resultStatus ||
                    (res.report
                      ? res.report.patient_viewed_at
                        ? 'viewed'
                        : 'ready_unviewed'
                      : 'pending'),
                  completionStatus: res.completionStatus,
                  clinicalStatus: res.clinicalStatus,
                },
              ]
            : [];
      setLookupMatches(list);
    } catch (err) {
      setLookupMatches([]);
      setLookupError(err instanceof Error ? err.message : 'Unable to retrieve test results.');
    } finally {
      setLookupBusy(false);
    }
  }, []);

  // Sync defaults with logged-in user (e.g., Kavya Sri / kavya@gmail.com)
  useEffect(() => {
    if (user && user.role === 'user') {
      setPatientName(user.name);
      setPatientEmail(user.email);
      void executeLookup({ patientName: user.name, email: user.email });
    } else {
      setPatientName('');
      setPatientEmail('');
      setLookupMatches([]);
    }
  }, [user, executeLookup]);

  useEffect(() => {
    if (!user || user.role !== 'user') {
      setMyReports([]);
      setPendingBookings([]);
      return;
    }
    setLoadingMy(true);
    Promise.all([
      apiRequest<{ reports: DiagnosticReport[] }>('/api/reports/my'),
      apiRequest<{ bookings: Booking[] }>('/api/bookings/my'),
    ])
      .then(([rRes, bRes]) => {
        setMyReports(rRes.reports || []);
        const pending = (bRes.bookings || []).filter(
          (b) => b.status !== 'cancelled' && !b.report_id
        );
        setPendingBookings(pending);
      })
      .catch(() => {
        setMyReports([]);
        setPendingBookings([]);
      })
      .finally(() => setLoadingMy(false));
  }, [user]);

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeLookup({
      patientName: patientName.trim(),
      email: patientEmail.trim(),
    });
  };

  const handleMatchDownload = (match: LookupMatch) => {
    if (match.report && match.accessToken) {
      void downloadVerifiedReportPdf(
        match.report.id,
        match.accessToken,
        `${match.booking.booking_code}-report.pdf`
      ).catch((err) =>
        showToast(err instanceof Error ? err.message : 'Unable to download PDF.', 'error')
      );
      return;
    }
    void downloadBookingReceiptPdf(
      match.booking.id,
      `${match.booking.booking_code}-status.pdf`,
      match.receiptToken || undefined
    ).catch((err) =>
      showToast(err instanceof Error ? err.message : 'Unable to download PDF.', 'error')
    );
  };

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-3.5rem)] pb-12">
      {/* Header Banner */}
      <section className="relative bg-[#0F172A] text-white border-b border-slate-800 overflow-hidden">
        <img
          src={ASSET_PATHS.testsBackdrop}
          alt="Diagnostic test results verification laboratory"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/95 via-[#1E293B]/85 to-[#0F172A]/75"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              <span>Verified Digital Test Results</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Check Patient Blood Test Results</h1>
            <p className="text-sm text-slate-200">
              Enter your patient name and email ID to check if your test is completed or pending, open your full result status, and download your official PDF.
            </p>
          </div>

          {!user && (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="btn-elevated px-4 py-2.5 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg whitespace-nowrap shrink-0"
            >
              Sign In to View Account Results
            </button>
          )}
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-7 space-y-8">
        {/* Simple Patient Name + Email ID Result Checker */}
        <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#263238]">Check Test Result Status</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Provide the patient name and patient email ID below, then click <strong>Check Result Status</strong>.
            </p>
          </div>

          <form onSubmit={handleLookupSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="lookup-name">
                Patient Name *
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="lookup-name"
                  type="text"
                  required
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="Kavya Sri"
                  className="w-full pl-8 pr-3.5 py-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
              </div>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="lookup-email">
                Patient Email ID *
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="lookup-email"
                  type="email"
                  required
                  value={patientEmail}
                  onChange={(e) => setPatientEmail(e.target.value)}
                  placeholder="kavya@gmail.com"
                  className="w-full pl-8 pr-3.5 py-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
              </div>
            </div>

            <div className="sm:col-span-3">
              <motion.button
                type="submit"
                disabled={lookupBusy}
                whileHover={{ y: -1, scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                className="btn-elevated w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] disabled:opacity-60 rounded-lg"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{lookupBusy ? 'Checking...' : 'Check Result Status'}</span>
              </motion.button>
            </div>
          </form>

          {lookupError && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs font-medium text-amber-900">{lookupError}</p>
              <button
                type="button"
                onClick={() => navigate('/tests')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg shrink-0 self-start sm:self-auto"
              >
                Book a Blood Test
              </button>
            </div>
          )}

          {lookupMatches.length > 0 && (
            <div className="pt-2 space-y-5">
              {lookupMatches.map((match) => (
                <ResultMatchCard
                  key={match.booking.id}
                  match={match}
                  onDownloadPdf={() => handleMatchDownload(match)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Signed-in Patient's Own Results */}
        {user && user.role === 'user' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-[#263238]">Your Completed Test Results ({myReports.length})</h2>
                <p className="text-xs text-slate-600">
                  Signed in as <span className="font-semibold text-[#263238]">{user.name}</span> ({user.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/tests')}
                className="text-xs font-semibold text-[#E53935] hover:underline self-start sm:self-auto"
              >
                Book Another Blood Test →
              </button>
            </div>

            {loadingMy ? (
              <div className="h-48 rounded-2xl border border-slate-200 bg-white animate-pulse" />
            ) : myReports.length === 0 ? (
              <div className="p-8 rounded-2xl border border-slate-200 bg-white text-center space-y-3">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-base font-bold text-[#263238]">No completed test results in your account yet</p>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  Once your sample is collected and your consulted doctor or pathologist publishes your results, the full biomarker breakdown and downloadable PDF appear right here.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/tests')}
                  className="btn-elevated inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#E53935] rounded-lg"
                >
                  Browse Blood Tests
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {myReports.map((rep) => (
                  <ReportCard
                    key={rep.id}
                    report={rep}
                    onDownload={() =>
                      void downloadReportPdf(rep.id, `${rep.booking_code}-report.pdf`).catch((err) =>
                        showToast(err instanceof Error ? err.message : 'Unable to download PDF.', 'error')
                      )
                    }
                  />
                ))}
              </div>
            )}

            {pendingBookings.length > 0 && (
              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-bold text-[#263238]">Active Bookings Awaiting Test Results ({pendingBookings.length})</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pendingBookings.map((b) => (
                    <div key={b.id} className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-mono font-bold text-[#263238]">{b.booking_code}</p>
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-bold">
                            Pending
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#263238]">
                          {b.items?.map((i) => i.item_name).join(', ') || 'Booked Blood Test'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {b.appointment_date} · {b.time_slot_label}
                          {b.doctor_name ? ` · Consulted: ${b.doctor_name}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <BookingStatusLabel status={b.status} />
                        <button
                          type="button"
                          onClick={() =>
                            void downloadBookingReceiptPdf(b.id, `${b.booking_code}-status.pdf`).catch((err) =>
                              showToast(err instanceof Error ? err.message : 'Unable to download PDF.', 'error')
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
