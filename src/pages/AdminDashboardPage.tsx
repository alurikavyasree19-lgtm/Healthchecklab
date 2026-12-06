import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Title,
  Tooltip,
} from 'chart.js';
import {
  Bell,
  CalendarCheck,
  CalendarClock,
  Check,
  Copy,
  CreditCard,
  Download,
  Eye,
  FileText,
  FileUp,
  FlaskConical,
  FolderTree,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Package,
  Plus,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Bar, Doughnut } from 'react-chartjs-2';
import { BookingStatusLabel, PaymentStatusLabel } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { apiRequest, downloadReportPdf } from '../lib/api';
import type {
  AppNotification,
  BiomarkerResult,
  BloodTest,
  Booking,
  BookingStatus,
  Category,
  DiagnosticReport,
  Doctor,
  HealthPackage,
} from '../types';
import { AdminLoginPage } from './AuthPages';
import { DoctorPortalPage } from './DoctorPortalPage';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

type AdminTab =
  | 'overview'
  | 'tests'
  | 'categories'
  | 'packages'
  | 'appointments'
  | 'bookings'
  | 'doctors'
  | 'users'
  | 'reports'
  | 'payments'
  | 'notifications'
  | 'settings';

interface ProvisionedCredential {
  id: number;
  name: string;
  email: string;
  specialty: string;
  password: string;
}

interface AdminStats {
  usersCount: number;
  bookingsCount: number;
  upcomingCount: number;
  completedCount: number;
  cancelledCount: number;
  activeTests: number;
  activePackages: number;
  revenue: number;
  homeCollectionsPending: number;
  reportsPublished: number;
}

interface StatusBreakdownRow {
  status: string;
  count: number;
  amount: number;
}

interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  city: string;
  role: string;
  is_active: number;
  created_at: string;
  booking_count: number;
  total_spent: number;
}

interface AdminPaymentRow {
  id: number;
  booking_id: number;
  booking_code: string;
  patient_name: string;
  user_email: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  amount: number;
  method: string;
  status: string;
  created_at: string;
}

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  sample_collected: 'Collected',
  processing: 'Processing',
  report_ready: 'Report Ready',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

function DispatchStatusLabel({ status }: { status?: string }) {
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

export function AdminDashboardPage() {
  const { user, logout, showToast } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statusBreakdown, setStatusBreakdown] = useState<StatusBreakdownRow[]>([]);
  const [recentBookings, setRecentBookings] = useState<Booking[]>([]);
  const [tests, setTests] = useState<BloodTest[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [packages, setPackages] = useState<HealthPackage[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reports, setReports] = useState<DiagnosticReport[]>([]);
  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);
  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<AppNotification[]>([]);
  const [doctorsList, setDoctorsList] = useState<Doctor[]>([]);
  const [generatedCredentials, setGeneratedCredentials] = useState<ProvisionedCredential[]>([]);
  const [provisioningDoctors, setProvisioningDoctors] = useState(false);
  const [copiedCredKey, setCopiedCredKey] = useState<string | null>(null);
  const [dispatchDoctorMap, setDispatchDoctorMap] = useState<Record<number, string>>({});
  const [dispatchingBookingId, setDispatchingBookingId] = useState<number | null>(null);
  const [dispatchFilter, setDispatchFilter] = useState<'all' | 'sent' | 'pending' | 'collected'>('all');
  const [togglingDoctorId, setTogglingDoctorId] = useState<number | null>(null);
  const [doctorReportsModal, setDoctorReportsModal] = useState<{
    doctor: Doctor;
    bookings: Array<Booking & { report: DiagnosticReport | null }>;
    reports: DiagnosticReport[];
  } | null>(null);
  const [loadingDoctorReportsId, setLoadingDoctorReportsId] = useState<number | null>(null);
  const [newDocForm, setNewDocForm] = useState({
    name: '',
    email: '',
    specialty: '',
    hubCity: 'Bengaluru — Central Lab',
    phone: '',
  });

  // Bookings & Appointments Filters
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingDateFilter, setBookingDateFilter] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('all');
  const [bookingTypeFilter, setBookingTypeFilter] = useState('all');

  // Users Search & Detail Modal
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserDetail, setSelectedUserDetail] = useState<{
    user: AdminUserRow & { address?: string; pincode?: string };
    bookings: Booking[];
  } | null>(null);

  // Test modal/form state
  const [editingTest, setEditingTest] = useState<BloodTest | null>(null);
  const [showTestForm, setShowTestForm] = useState(false);
  const [testForm, setTestForm] = useState({
    categoryId: '',
    name: '',
    code: '',
    shortDescription: '',
    description: '',
    sampleType: 'Serum (3 mL)',
    fastingRequired: false,
    fastingHours: '0',
    reportTime: 'Within 8 hours',
    parametersCount: '1',
    preparationInstructions: 'No special preparation required.',
    price: '',
    mrp: '',
    imageUrl: '',
    isActive: true,
  });

  // Category form state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);

  // Package form state
  const [showPkgForm, setShowPkgForm] = useState(false);
  const [editingPkg, setEditingPkg] = useState<HealthPackage | null>(null);
  const [pkgForm, setPkgForm] = useState({
    name: '',
    tagline: '',
    description: '',
    testsIncludedCount: '40',
    sampleType: 'Blood & Urine',
    fastingRequired: true,
    reportTime: 'Within 12 hours',
    price: '',
    mrp: '',
    highlightsText: 'CBC, Lipid Profile, Liver Function, Kidney Function',
    isActive: true,
  });

  // Report upload state
  const [reportBookingId, setReportBookingId] = useState('');
  const [reportTitle, setReportTitle] = useState('');
  const [reportStatus, setReportStatus] = useState<'published' | 'verified' | 'draft'>('published');
  const [reportSummary, setReportSummary] = useState('All diagnostic biomarkers verified on calibrated automated analyzers.');
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [biomarkers, setBiomarkers] = useState<BiomarkerResult[]>([
    { name: 'Hemoglobin (Hb)', value: '13.9', unit: 'g/dL', referenceRange: '12.0 - 15.5', flag: 'Normal' },
    { name: 'Fasting Glucose', value: '92', unit: 'mg/dL', referenceRange: '70 - 99', flag: 'Normal' },
  ]);
  const [uploadingReport, setUploadingReport] = useState(false);

  // Notification broadcast state
  const [notifUserId, setNotifUserId] = useState('');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');

  const loadAll = useCallback(async () => {
    if (user?.role !== 'admin') return;
    setLoading(true);
    try {
      const [sRes, tRes, cRes, pRes, bRes, rRes, uRes, payRes, nRes, docRes] = await Promise.all([
        apiRequest<{ stats: AdminStats; statusBreakdown: StatusBreakdownRow[]; recentBookings: Booking[] }>('/api/admin/dashboard'),
        apiRequest<{ tests: BloodTest[] }>('/api/admin/tests'),
        apiRequest<{ categories: Category[] }>('/api/categories'),
        apiRequest<{ packages: HealthPackage[] }>('/api/admin/packages'),
        apiRequest<{ bookings: Booking[] }>('/api/admin/bookings'),
        apiRequest<{ reports: DiagnosticReport[] }>('/api/admin/reports'),
        apiRequest<{ users: AdminUserRow[] }>('/api/admin/users'),
        apiRequest<{ payments: AdminPaymentRow[] }>('/api/admin/payments'),
        apiRequest<{ notifications: AppNotification[] }>('/api/admin/notifications'),
        apiRequest<{ doctors: Doctor[] }>('/api/admin/doctors'),
      ]);
      setStats(sRes.stats);
      setStatusBreakdown(sRes.statusBreakdown || []);
      setRecentBookings(sRes.recentBookings);
      setTests(tRes.tests);
      setCategories(cRes.categories);
      setPackages(pRes.packages);
      setBookings(bRes.bookings);
      setReports(rRes.reports);
      setUsersList(uRes.users);
      setPayments(payRes.payments);
      setAdminNotifications(nRes.notifications);
      setDoctorsList(docRes.doctors);

      setDispatchDoctorMap((prev) => {
        const next = { ...prev };
        for (const b of bRes.bookings) {
          if (!next[b.id]) {
            next[b.id] = b.doctor_id
              ? String(b.doctor_id)
              : docRes.doctors[0]
              ? String(docRes.doctors[0].id)
              : '';
          }
        }
        return next;
      });

      if (!testForm.categoryId && cRes.categories.length > 0) {
        setTestForm((prev) => ({ ...prev, categoryId: String(cRes.categories[0].id) }));
      }
      if (!reportBookingId && bRes.bookings.length > 0) {
        setReportBookingId(String(bRes.bookings[0].id));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load admin console.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast, testForm.categoryId, reportBookingId]);

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAll();
    }
  }, [user, loadAll]);

  if (!user || (user.role !== 'admin' && user.role !== 'doctor')) {
    return <AdminLoginPage />;
  }

  if (user.role === 'doctor') {
    return <DoctorPortalPage />;
  }

  const runConfirm = async () => {
    if (!confirmDialog) return;
    setConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  // Blood Tests handlers
  const openNewTest = () => {
    setEditingTest(null);
    setTestForm({
      categoryId: categories[0] ? String(categories[0].id) : '',
      name: '',
      code: '',
      shortDescription: '',
      description: '',
      sampleType: 'Serum (3 mL)',
      fastingRequired: false,
      fastingHours: '0',
      reportTime: 'Within 8 hours',
      parametersCount: '1',
      preparationInstructions: 'No special preparation required.',
      price: '',
      mrp: '',
      imageUrl: '',
      isActive: true,
    });
    setShowTestForm(true);
  };

  const openEditTest = (t: BloodTest) => {
    setEditingTest(t);
    setTestForm({
      categoryId: String(t.category_id),
      name: t.name,
      code: t.code,
      shortDescription: t.short_description,
      description: t.description,
      sampleType: t.sample_type,
      fastingRequired: Boolean(t.fasting_required),
      fastingHours: String(t.fasting_hours),
      reportTime: t.report_time,
      parametersCount: String(t.parameters_count),
      preparationInstructions: t.preparation_instructions,
      price: String(t.price),
      mrp: String(t.mrp),
      imageUrl: t.image_url || '',
      isActive: Boolean(t.is_active),
    });
    setShowTestForm(true);
  };

  const handleSaveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        categoryId: Number(testForm.categoryId),
        name: testForm.name,
        code: testForm.code,
        shortDescription: testForm.shortDescription,
        description: testForm.description,
        sampleType: testForm.sampleType,
        fastingRequired: testForm.fastingRequired,
        fastingHours: Number(testForm.fastingHours) || 0,
        reportTime: testForm.reportTime,
        parametersCount: Number(testForm.parametersCount) || 1,
        preparationInstructions: testForm.preparationInstructions,
        price: Number(testForm.price),
        mrp: Number(testForm.mrp),
        imageUrl: testForm.imageUrl,
        isActive: testForm.isActive,
        parameters: editingTest?.parameters || [],
      };
      if (editingTest) {
        await apiRequest(`/api/admin/tests/${editingTest.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Blood test & pricing updated.', 'success');
      } else {
        await apiRequest('/api/admin/tests', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('New blood test added to catalog.', 'success');
      }
      setShowTestForm(false);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save blood test.', 'error');
    }
  };

  const requestDeleteTest = (t: BloodTest) => {
    setConfirmDialog({
      title: 'Delete Blood Test?',
      message: `Remove "${t.name}" (${t.code}) permanently from the catalog?`,
      confirmLabel: 'Delete Test',
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/tests/${t.id}`, { method: 'DELETE' });
          showToast('Blood test deleted.', 'info');
          await loadAll();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Unable to delete test.', 'error');
        }
      },
    });
  };

  // Category handlers
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCatId) {
        await apiRequest(`/api/admin/categories/${editingCatId}`, {
          method: 'PUT',
          body: JSON.stringify({ name: catName, description: catDesc, sortOrder: 0 }),
        });
        showToast('Category updated.', 'success');
      } else {
        await apiRequest('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify({ name: catName, description: catDesc, sortOrder: categories.length + 1 }),
        });
        showToast('Category created.', 'success');
      }
      setCatName('');
      setCatDesc('');
      setEditingCatId(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save category.', 'error');
    }
  };

  const requestDeleteCategory = (c: Category) => {
    setConfirmDialog({
      title: 'Delete Category?',
      message: `Delete category "${c.name}"? Categories with assigned blood tests cannot be deleted until tests are reassigned.`,
      confirmLabel: 'Delete Category',
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
          showToast('Category removed.', 'info');
          await loadAll();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Cannot delete category.', 'error');
        }
      },
    });
  };

  // Package handlers
  const openEditPkg = (p: HealthPackage) => {
    setEditingPkg(p);
    setPkgForm({
      name: p.name,
      tagline: p.tagline,
      description: p.description,
      testsIncludedCount: String(p.tests_included_count),
      sampleType: p.sample_type,
      fastingRequired: Boolean(p.fasting_required),
      reportTime: p.report_time,
      price: String(p.price),
      mrp: String(p.mrp),
      highlightsText: p.highlights.join(', '),
      isActive: Boolean(p.is_active),
    });
    setShowPkgForm(true);
  };

  const handleSavePkg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: pkgForm.name,
        tagline: pkgForm.tagline,
        description: pkgForm.description,
        testsIncludedCount: Number(pkgForm.testsIncludedCount) || 10,
        testIds: editingPkg?.test_ids || [],
        highlights: pkgForm.highlightsText.split(',').map((s) => s.trim()).filter(Boolean),
        sampleType: pkgForm.sampleType,
        fastingRequired: pkgForm.fastingRequired,
        reportTime: pkgForm.reportTime,
        price: Number(pkgForm.price),
        mrp: Number(pkgForm.mrp),
        isActive: pkgForm.isActive,
      };
      if (editingPkg) {
        await apiRequest(`/api/admin/packages/${editingPkg.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Health package updated.', 'success');
      } else {
        await apiRequest('/api/admin/packages', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Health package created.', 'success');
      }
      setShowPkgForm(false);
      setEditingPkg(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save package.', 'error');
    }
  };

  const requestDeletePkg = (p: HealthPackage) => {
    setConfirmDialog({
      title: 'Delete Health Package?',
      message: `Remove "${p.name}" from available health packages?`,
      confirmLabel: 'Delete Package',
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/packages/${p.id}`, { method: 'DELETE' });
          showToast('Health package deleted.', 'info');
          await loadAll();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Unable to delete package.', 'error');
        }
      },
    });
  };

  // Booking status updates
  const executeBookingStatusChange = async (bookingId: number, status: BookingStatus) => {
    try {
      await apiRequest(`/api/admin/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast('Booking status updated and customer notified.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update status.', 'error');
    }
  };

  const handleBookingStatusSelect = (b: Booking, nextStatus: BookingStatus) => {
    if (nextStatus === 'cancelled') {
      setConfirmDialog({
        title: 'Cancel Customer Booking?',
        message: `Cancel booking ${b.booking_code} for ${b.patient_name}? The customer will receive a cancellation notification.`,
        confirmLabel: 'Confirm Cancellation',
        onConfirm: () => executeBookingStatusChange(b.id, 'cancelled'),
      });
    } else {
      void executeBookingStatusChange(b.id, nextStatus);
    }
  };

  // Users handlers
  const handleViewUserDetail = async (userId: number) => {
    try {
      const res = await apiRequest<{ user: AdminUserRow & { address?: string; pincode?: string }; bookings: Booking[] }>(
        `/api/admin/users/${userId}`
      );
      setSelectedUserDetail(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load customer profile.', 'error');
    }
  };

  const handleToggleUserStatus = (u: AdminUserRow) => {
    const nextActive = !u.is_active;
    setConfirmDialog({
      title: nextActive ? 'Activate User Account?' : 'Deactivate User Account?',
      message: nextActive
        ? `Restore portal login access for ${u.name} (${u.email})?`
        : `Suspend portal access for ${u.name} (${u.email})? Existing booking records remain intact.`,
      confirmLabel: nextActive ? 'Activate Account' : 'Deactivate Account',
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/users/${u.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ isActive: nextActive }),
          });
          showToast(`Account ${nextActive ? 'activated' : 'deactivated'}.`, 'info');
          await loadAll();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Unable to update account status.', 'error');
        }
      },
    });
  };

  // Report handlers
  const handleUploadReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportBookingId || !reportTitle.trim()) {
      showToast('Select a booking and enter a report title.', 'error');
      return;
    }
    setUploadingReport(true);
    try {
      const fd = new FormData();
      fd.append('bookingId', reportBookingId);
      fd.append('title', reportTitle.trim());
      fd.append('summaryNotes', reportSummary.trim());
      fd.append('reportStatus', reportStatus);
      fd.append('biomarkers', JSON.stringify(biomarkers.filter((b) => b.name.trim())));
      if (reportFile) {
        fd.append('file', reportFile);
      }
      await apiRequest('/api/admin/reports', {
        method: 'POST',
        body: fd,
      });
      showToast('Diagnostic report uploaded & published to patient portal.', 'success');
      setReportTitle('');
      setReportFile(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload report.', 'error');
    } finally {
      setUploadingReport(false);
    }
  };

  const handleToggleReportAvailability = async (id: number, current: number) => {
    try {
      await apiRequest(`/api/admin/reports/${id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !current }),
      });
      showToast('Report visibility updated.', 'info');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const requestDeleteReport = (rep: DiagnosticReport) => {
    setConfirmDialog({
      title: 'Delete Diagnostic Report?',
      message: `Permanently delete "${rep.title}" for booking ${rep.booking_code}?`,
      confirmLabel: 'Delete Report',
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/reports/${rep.id}`, { method: 'DELETE' });
          showToast('Report deleted.', 'info');
          await loadAll();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Unable to delete report.', 'error');
        }
      },
    });
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({
          userId: notifUserId ? Number(notifUserId) : null,
          title: notifTitle,
          message: notifMessage,
          type: 'system',
        }),
      });
      showToast('Notification dispatched.', 'success');
      setNotifTitle('');
      setNotifMessage('');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send notification.', 'error');
    }
  };

  // Doctor Provisioning & Dispatch handlers
  const handleProvisionDoctorLogins = async (doctorId?: number) => {
    setProvisioningDoctors(true);
    try {
      const res = await apiRequest<{ credentials: ProvisionedCredential[] }>(
        '/api/admin/doctors/provision-logins',
        {
          method: 'POST',
          body: JSON.stringify(doctorId ? { doctorId } : {}),
        }
      );
      setGeneratedCredentials((prev) => {
        if (!doctorId) return res.credentials;
        const map = new Map(prev.map((c) => [c.id, c]));
        for (const c of res.credentials) map.set(c.id, c);
        return Array.from(map.values());
      });
      showToast(
        `Generated random login credentials for ${res.credentials.length} doctor${res.credentials.length === 1 ? '' : 's'}.`,
        'success'
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to provision doctor logins.', 'error');
    } finally {
      setProvisioningDoctors(false);
    }
  };

  const handleDispatchBookingToDoctor = async (bookingId: number) => {
    const selectedId = Number(dispatchDoctorMap[bookingId]);
    if (!selectedId) {
      showToast('Please select a doctor first.', 'error');
      return;
    }
    setDispatchingBookingId(bookingId);
    try {
      const res = await apiRequest<{ success: boolean; doctorName: string }>(
        `/api/admin/bookings/${bookingId}/dispatch`,
        {
          method: 'PATCH',
          body: JSON.stringify({ doctorId: selectedId }),
        }
      );
      showToast(`Patient details sent to ${res.doctorName}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send patient details to doctor.', 'error');
    } finally {
      setDispatchingBookingId(null);
    }
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/doctors', {
        method: 'POST',
        body: JSON.stringify(newDocForm),
      });
      showToast(`Doctor ${newDocForm.name} added to panel.`, 'success');
      setNewDocForm({ name: '', email: '', specialty: '', hubCity: 'Bengaluru — Central Lab', phone: '' });
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add doctor.', 'error');
    }
  };

  const handleToggleDoctorStatus = async (doc: Doctor) => {
    const nextActive = !doc.is_active;
    setTogglingDoctorId(doc.id);
    try {
      await apiRequest(`/api/admin/doctors/${doc.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      showToast(
        `${doc.name} ${nextActive ? 'activated' : 'deactivated'} for sample dispatches and portal login.`,
        'info'
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update doctor status.', 'error');
    } finally {
      setTogglingDoctorId(null);
    }
  };

  const handleViewDoctorReports = async (doc: Doctor) => {
    setLoadingDoctorReportsId(doc.id);
    try {
      const res = await apiRequest<{
        doctor: Doctor;
        bookings: Array<Booking & { report: DiagnosticReport | null }>;
        reports: DiagnosticReport[];
      }>(`/api/admin/doctors/${doc.id}/reports`);
      setDoctorReportsModal(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load doctor reports.', 'error');
    } finally {
      setLoadingDoctorReportsId(null);
    }
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCredKey(key);
    setTimeout(() => setCopiedCredKey((prev) => (prev === key ? null : prev)), 1500);
  };

  const filteredDispatchBookings = bookings.filter((b) => {
    const st = b.doctor_dispatch_status || 'pending';
    if (dispatchFilter === 'sent') return st === 'sent_to_doctor' || st === 'accepted_by_doctor';
    if (dispatchFilter === 'pending') return st === 'pending';
    if (dispatchFilter === 'collected') return st === 'sample_collected';
    return true;
  });

  const filteredBookings = bookings.filter((b) => {
    if (bookingStatusFilter !== 'all' && b.status !== bookingStatusFilter) return false;
    if (bookingTypeFilter !== 'all' && b.collection_type !== bookingTypeFilter) return false;
    if (bookingDateFilter && b.appointment_date !== bookingDateFilter) return false;
    if (bookingSearch.trim()) {
      const q = bookingSearch.trim().toLowerCase();
      const hit =
        b.booking_code.toLowerCase().includes(q) ||
        b.patient_name.toLowerCase().includes(q) ||
        (b.account_email || '').toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  const activeAppointments = bookings.filter((b) =>
    ['pending', 'confirmed', 'sample_collected', 'processing'].includes(b.status)
  );

  const filteredUsers = usersList.filter((u) => {
    if (!userSearch.trim()) return true;
    const q = userSearch.trim().toLowerCase();
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.phone.toLowerCase().includes(q);
  });

  // Chart.js Data
  const barChartData = {
    labels: statusBreakdown.length
      ? statusBreakdown.map((r) => STATUS_LABELS[r.status] || r.status)
      : ['Confirmed', 'Completed', 'Pending'],
    datasets: [
      {
        label: 'Bookings',
        data: statusBreakdown.length ? statusBreakdown.map((r) => r.count) : [0, 0, 0],
        backgroundColor: '#E53935',
        borderRadius: 6,
      },
    ],
  };

  const doughnutData = {
    labels: ['Upcoming', 'Completed', 'Cancelled'],
    datasets: [
      {
        data: [stats?.upcomingCount || 0, stats?.completedCount || 0, stats?.cancelledCount || 0],
        backgroundColor: ['#F59E0B', '#16A34A', '#E53935'],
        borderWidth: 0,
      },
    ],
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'tests', label: 'Blood Tests', icon: FlaskConical },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'packages', label: 'Health Packages', icon: Package },
    { id: 'appointments', label: 'Appointments', icon: CalendarClock },
    { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
    { id: 'doctors', label: 'Doctors & Dispatches', icon: Stethoscope },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'reports', label: 'Reports', icon: FileUp },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-3.5rem)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sidebar */}
          <aside className="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-4 space-y-4 shadow-xs">
            <div className="px-2 pb-3 border-b border-slate-100">
              <p className="text-xs font-semibold text-[#E53935]">HealthCheck Labs Admin</p>
              <p className="text-sm font-bold text-[#263238] mt-0.5 truncate">{user.name}</p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>

            <nav className="space-y-1" aria-label="Admin console navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors text-left whitespace-nowrap ${
                      tab === item.id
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
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#E53935] hover:bg-red-50 rounded-lg whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          </aside>

          {/* Main Workspace */}
          <main className="lg:col-span-9 space-y-6">
            {loading && !stats ? (
              <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ) : (
              <>
                {tab === 'overview' && stats && (
                  <div className="space-y-8">
                    <div>
                      <h1 className="text-2xl font-bold text-[#263238]">Laboratory Operations Overview</h1>
                      <p className="text-sm text-slate-600 mt-1">
                        Live diagnostic bookings, home sample collection queue, customer totals, and revenue analytics.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
                        <p className="text-xs text-slate-500">Total Revenue (Paid)</p>
                        <p className="text-2xl font-bold text-[#263238] font-mono tabular-nums mt-1">₹{stats.revenue}</p>
                      </div>
                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
                        <p className="text-xs text-slate-500">Total Bookings</p>
                        <p className="text-2xl font-bold text-[#263238] font-mono tabular-nums mt-1">{stats.bookingsCount}</p>
                      </div>
                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
                        <p className="text-xs text-slate-500">Total Customers</p>
                        <p className="text-2xl font-bold text-[#263238] font-mono tabular-nums mt-1">{stats.usersCount}</p>
                      </div>
                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
                        <p className="text-xs text-slate-500">Active Tests &amp; Packages</p>
                        <p className="text-2xl font-bold text-[#263238] font-mono tabular-nums mt-1">
                          {stats.activeTests} / {stats.activePackages}
                        </p>
                      </div>
                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
                        <p className="text-xs text-slate-500">Upcoming Appointments</p>
                        <p className="text-2xl font-bold text-[#F59E0B] font-mono tabular-nums mt-1">{stats.upcomingCount}</p>
                      </div>
                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
                        <p className="text-xs text-slate-500">Completed Tests</p>
                        <p className="text-2xl font-bold text-[#16A34A] font-mono tabular-nums mt-1">{stats.completedCount}</p>
                      </div>
                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
                        <p className="text-xs text-slate-500">Home Visits Pending</p>
                        <p className="text-2xl font-bold text-[#E53935] font-mono tabular-nums mt-1">{stats.homeCollectionsPending}</p>
                      </div>
                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs">
                        <p className="text-xs text-slate-500">Reports Published</p>
                        <p className="text-2xl font-bold text-[#263238] font-mono tabular-nums mt-1">{stats.reportsPublished}</p>
                      </div>
                    </div>

                    {/* Lab Doctors & Patient Dispatches Quick Summary */}
                    <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-lg bg-[#263238] text-white shrink-0">
                          <Stethoscope className="w-5 h-5" />
                        </div>
                        <div>
                          <h2 className="text-sm font-bold text-[#263238]">
                            Lab Doctors &amp; Patient Dispatch Readiness
                          </h2>
                          <p className="text-xs text-slate-600 mt-0.5">
                            <span className="font-mono font-semibold text-[#263238]">
                              {doctorsList.filter((d) => d.has_login).length}/{doctorsList.length}
                            </span>{' '}
                            doctors have portal logins ·{' '}
                            <span className="font-mono font-semibold text-[#16A34A]">
                              {bookings.filter((b) => b.doctor_dispatch_status && b.doctor_dispatch_status !== 'pending').length}/
                              {bookings.length}
                            </span>{' '}
                            patient bookings dispatched to doctors
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {doctorsList.some((d) => d.is_active && !d.has_login) && (
                          <button
                            type="button"
                            disabled={provisioningDoctors}
                            onClick={async () => {
                              await handleProvisionDoctorLogins();
                              setTab('doctors');
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] disabled:opacity-60 rounded-lg whitespace-nowrap"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Generate All Doctor Logins</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setTab('doctors')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                        >
                          <span>Open Doctors &amp; Dispatches</span>
                        </button>
                      </div>
                    </div>

                    {/* Chart.js Analytics */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      <div className="lg:col-span-7 p-5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
                        <h2 className="text-sm font-bold text-[#263238]">Bookings by Diagnostic Stage</h2>
                        <div className="h-60">
                          <Bar
                            data={barChartData}
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              plugins: { legend: { display: false } },
                              scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                            }}
                          />
                        </div>
                      </div>
                      <div className="lg:col-span-5 p-5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
                        <h2 className="text-sm font-bold text-[#263238]">Appointment Outcome Mix</h2>
                        <div className="h-60 flex items-center justify-center">
                          <Doughnut
                            data={doughnutData}
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              plugins: { legend: { position: 'bottom' } },
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-[#263238]">Recent Bookings</h2>
                        <button type="button" onClick={() => setTab('bookings')} className="text-xs font-semibold text-[#E53935] hover:underline">
                          View all bookings
                        </button>
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <tr>
                              <th className="px-4 py-3">Booking ID</th>
                              <th className="px-4 py-3">Patient</th>
                              <th className="px-4 py-3">Date &amp; Slot</th>
                              <th className="px-4 py-3">Doctor Dispatch</th>
                              <th className="px-4 py-3">Amount</th>
                              <th className="px-4 py-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {recentBookings.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                                  No customer bookings recorded yet.
                                </td>
                              </tr>
                            ) : (
                              recentBookings.map((b) => (
                                <tr key={b.id}>
                                  <td className="px-4 py-3 font-mono font-semibold text-[#263238]">{b.booking_code}</td>
                                  <td className="px-4 py-3">{b.patient_name}</td>
                                  <td className="px-4 py-3 font-mono">{b.appointment_date} · {b.time_slot_label}</td>
                                  <td className="px-4 py-3">
                                    <div className="space-y-1">
                                      <p className="font-medium text-[#263238]">{b.doctor_name || 'Unassigned'}</p>
                                      <DispatchStatusLabel status={b.doctor_dispatch_status} />
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 font-mono font-semibold tabular-nums">₹{b.total_amount}</td>
                                  <td className="px-4 py-3"><BookingStatusLabel status={b.status} /></td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'appointments' && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="text-2xl font-bold text-[#263238]">Active Appointments &amp; Home Collections</h1>
                      <p className="text-xs text-slate-600 mt-1">
                        Approve visits, assign sample collection stages, and track phlebotomist pickups.
                      </p>
                    </div>
                    {activeAppointments.length === 0 ? (
                      <div className="p-10 text-center rounded-xl border border-slate-200 bg-white text-sm text-slate-600">
                        No active upcoming appointments right now.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeAppointments.map((b) => (
                          <div key={b.id} className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="font-mono font-bold text-[#263238]">{b.booking_code}</span>
                                <span aria-hidden="true">·</span>
                                <span>{b.patient_name} ({b.patient_phone})</span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize font-medium text-[#263238]">{b.collection_type} visit</span>
                              </div>
                              <p className="text-sm font-semibold text-[#263238]">
                                {b.items?.map((i) => i.item_name).join(', ')}
                              </p>
                              <p className="text-xs text-slate-600">
                                {b.appointment_date} · <span className="font-mono">{b.time_slot_label}</span> ·{' '}
                                {b.collection_type === 'home' ? `${b.address}, ${b.city} - ${b.pincode}` : b.lab_center}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                                <span className="text-slate-500">Doctor:</span>
                                <span className="font-semibold text-[#263238]">{b.doctor_name || 'Not assigned'}</span>
                                <DispatchStatusLabel status={b.doctor_dispatch_status} />
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <BookingStatusLabel status={b.status} />
                              {b.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => handleBookingStatusSelect(b, 'confirmed')}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-emerald-700 rounded-lg"
                                >
                                  Approve
                                </button>
                              )}
                              {b.status === 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => handleBookingStatusSelect(b, 'sample_collected')}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg"
                                >
                                  Mark Collected
                                </button>
                              )}
                              {b.status === 'sample_collected' && (
                                <button
                                  type="button"
                                  onClick={() => handleBookingStatusSelect(b, 'processing')}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg"
                                >
                                  Start Lab Processing
                                </button>
                              )}
                              {['pending', 'confirmed'].includes(b.status) && (
                                <button
                                  type="button"
                                  onClick={() => handleBookingStatusSelect(b, 'cancelled')}
                                  className="px-3 py-1.5 text-xs font-semibold text-[#E53935] border border-red-200 hover:bg-red-50 rounded-lg"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'bookings' && (
                  <div className="space-y-5">
                    <div className="flex flex-col gap-4">
                      <div>
                        <h1 className="text-2xl font-bold text-[#263238]">All Customer Bookings</h1>
                        <p className="text-xs text-slate-600 mt-1">
                          Search by Booking ID, patient, or email, filter by date or collection mode, and update statuses.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-5 relative">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={bookingSearch}
                            onChange={(e) => setBookingSearch(e.target.value)}
                            placeholder="Search Booking ID (HCL-...), patient, or email..."
                            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <input
                            type="date"
                            value={bookingDateFilter}
                            onChange={(e) => setBookingDateFilter(e.target.value)}
                            aria-label="Filter by appointment date"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <select
                            value={bookingTypeFilter}
                            onChange={(e) => setBookingTypeFilter(e.target.value)}
                            className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="all">All Modes</option>
                            <option value="home">Home</option>
                            <option value="lab">Lab Visit</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <select
                            value={bookingStatusFilter}
                            onChange={(e) => setBookingStatusFilter(e.target.value)}
                            className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="all">All Statuses</option>
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="sample_collected">Collected</option>
                            <option value="processing">Processing</option>
                            <option value="report_ready">Report Ready</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {filteredBookings.length === 0 ? (
                      <div className="p-10 text-center rounded-xl border border-slate-200 bg-white text-sm text-slate-600">
                        No bookings match these search or filter criteria.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {filteredBookings.map((b) => (
                          <div key={b.id} className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                  <span className="font-mono font-bold text-[#263238]">{b.booking_code}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{b.patient_name} ({b.patient_phone})</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{b.account_email}</span>
                                </div>
                                <p className="text-sm font-semibold text-[#263238]">
                                  {b.items?.map((i) => (i.quantity > 1 ? `${i.item_name} (x${i.quantity})` : i.item_name)).join(', ')}
                                </p>
                                <p className="text-xs text-slate-600">
                                  {b.appointment_date} · <span className="font-mono">{b.time_slot_label}</span> ·{' '}
                                  {b.collection_type === 'home' ? `Home: ${b.address}, ${b.pincode}` : `Lab: ${b.lab_center}`}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                                  <span className="text-slate-500">Doctor:</span>
                                  <span className="font-semibold text-[#263238]">{b.doctor_name || 'Unassigned'}</span>
                                  <DispatchStatusLabel status={b.doctor_dispatch_status} />
                                  {b.doctor_dispatched_at && (
                                    <span className="font-mono text-[11px] text-slate-400">
                                      ({(b.doctor_dispatched_at || '').slice(0, 16).replace('T', ' ')})
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-bold font-mono tabular-nums text-[#263238]">₹{b.total_amount}</span>
                                  <PaymentStatusLabel status={b.payment_status} />
                                </div>
                                <div className="flex items-center gap-2">
                                  <BookingStatusLabel status={b.status} />
                                  <select
                                    value={b.status}
                                    onChange={(e) => handleBookingStatusSelect(b, e.target.value as BookingStatus)}
                                    aria-label={`Change status for ${b.booking_code}`}
                                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 font-medium"
                                  >
                                    <option value="pending">Pending</option>
                                    <option value="confirmed">Confirmed</option>
                                    <option value="sample_collected">Sample Collected</option>
                                    <option value="processing">Processing</option>
                                    <option value="report_ready">Report Ready</option>
                                    <option value="completed">Completed</option>
                                    <option value="cancelled">Cancelled</option>
                                  </select>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'doctors' && (
                  <div className="space-y-8">
                    <div>
                      <h1 className="text-2xl font-bold text-[#263238]">Doctors, Random Logins &amp; Patient Dispatches</h1>
                      <p className="text-xs text-slate-600 mt-1">
                        Verify whether patient sample details were sent to the suggested doctor after payment, and generate random email/password logins for lab doctors.
                      </p>
                    </div>

                    {/* Patient-to-Doctor Dispatch Verification */}
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <h2 className="text-base font-bold text-[#263238]">Patient-to-Doctor Dispatch Tracker</h2>
                          <span className="text-xs font-mono text-slate-500 tabular-nums">
                            {bookings.filter((b) => b.doctor_dispatch_status && b.doctor_dispatch_status !== 'pending').length} / {bookings.length} dispatched
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'all', label: 'All' },
                              { id: 'sent', label: 'Sent to Doctor' },
                              { id: 'pending', label: 'Pending Dispatch' },
                              { id: 'collected', label: 'Sample Collected' },
                            ] as const
                          ).map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => setDispatchFilter(chip.id)}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                                dispatchFilter === chip.id
                                  ? 'bg-[#263238] text-white border-[#263238]'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                            <tr>
                              <th className="px-4 py-3">Booking</th>
                              <th className="px-4 py-3">Patient &amp; Slot</th>
                              <th className="px-4 py-3">Payment</th>
                              <th className="px-4 py-3">Dispatch Status</th>
                              <th className="px-4 py-3">Assigned / Re-send Doctor</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {filteredDispatchBookings.length === 0 ? (
                              <tr>
                                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                                  {bookings.length === 0
                                    ? 'No bookings yet. Once a customer completes checkout, their dispatch verification row appears here.'
                                    : 'No patient bookings match the selected dispatch filter.'}
                                </td>
                              </tr>
                            ) : (
                              filteredDispatchBookings.map((b) => (
                                <tr key={b.id}>
                                  <td className="px-4 py-3 align-top">
                                    <p className="font-mono font-bold text-[#263238]">{b.booking_code}</p>
                                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                      {b.items?.map((i) => i.item_name).join(', ')}
                                    </p>
                                  </td>
                                  <td className="px-4 py-3 align-top">
                                    <p className="font-semibold text-[#263238]">
                                      {b.patient_name} <span className="font-mono font-normal text-slate-500">({b.patient_phone})</span>
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                      {b.appointment_date} · {b.time_slot_label}
                                    </p>
                                  </td>
                                  <td className="px-4 py-3 align-top">
                                    <PaymentStatusLabel status={b.payment_status} />
                                  </td>
                                    <td className="px-4 py-3 align-top space-y-1">
                                      <DispatchStatusLabel status={b.doctor_dispatch_status} />
                                      {b.doctor_name && (
                                        <p className="text-[11px] text-slate-600">
                                          {b.doctor_name}
                                          {b.doctor_dispatched_at
                                            ? ` · ${(b.doctor_dispatched_at || '').slice(0, 16).replace('T', ' ')}`
                                            : ''}
                                        </p>
                                      )}
                                      {b.report_id ? (
                                        <button
                                          type="button"
                                          onClick={() => void downloadReportPdf(b.report_id!, `${b.booking_code}-report.pdf`)}
                                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] hover:underline"
                                        >
                                          <Download className="w-3 h-3" />
                                          <span>Report PDF Ready</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setReportBookingId(String(b.id));
                                            setTab('reports');
                                          }}
                                          className="text-[11px] font-semibold text-[#E53935] hover:underline"
                                        >
                                          + Upload Test Report
                                        </button>
                                      )}
                                    </td>
                                    <td className="px-4 py-3 align-top">
                                      <div className="flex items-center gap-2">
                                        <select
                                          value={dispatchDoctorMap[b.id] || ''}
                                          onChange={(e) =>
                                            setDispatchDoctorMap((prev) => ({ ...prev, [b.id]: e.target.value }))
                                          }
                                          aria-label={`Select doctor for ${b.booking_code}`}
                                          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white max-w-[200px]"
                                        >
                                          {doctorsList
                                            .filter((doc) => doc.is_active)
                                            .map((doc) => (
                                              <option key={doc.id} value={String(doc.id)}>
                                                {doc.name}
                                              </option>
                                            ))}
                                        </select>
                                        <button
                                          type="button"
                                          disabled={dispatchingBookingId === b.id}
                                          onClick={() => void handleDispatchBookingToDoctor(b.id)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                                        >
                                          <Send className="w-3 h-3" />
                                          <span>{!b.doctor_dispatch_status || b.doctor_dispatch_status === 'pending' ? 'Send' : 'Re-send'}</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Lab Doctors & Random Passwords Generator */}
                      <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <h2 className="text-base font-bold text-[#263238]">
                              Lab Doctors Directory &amp; Reports ({doctorsList.length})
                            </h2>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Click <span className="font-semibold">View Reports</span> next to any doctor (e.g. Dr. Rajesh Rao) to inspect all consulted tests and reports. Doctors sign in at <span className="font-mono">/doctor/login</span> (default password <span className="font-mono font-semibold">Doctor@123</span> or reset below).
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={provisioningDoctors}
                            onClick={() => void handleProvisionDoctorLogins()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>
                              {provisioningDoctors ? 'Generating...' : 'Generate Random Passwords for All Doctors'}
                            </span>
                          </button>
                        </div>

                        {generatedCredentials.length > 0 && (
                          <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <h3 className="text-sm font-bold text-[#263238]">
                                  Freshly Generated Doctor Credentials (Shown Once — Copy &amp; Share Securely)
                                </h3>
                                <p className="text-xs text-slate-600">
                                  Doctors sign in using these emails and passwords in the separate Doctor Portal (<span className="font-mono">/doctor/login</span>).
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  copyText(
                                    'cred-all',
                                    generatedCredentials
                                      .map((c) => `${c.name} (${c.specialty})\nEmail: ${c.email}\nPassword: ${c.password}`)
                                      .join('\n\n')
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#263238] bg-white border border-emerald-200 hover:bg-emerald-50 rounded-lg shrink-0"
                              >
                                {copiedCredKey === 'cred-all' ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                                    <span>Copied All</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy All Credentials</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {generatedCredentials.map((cred) => (
                                <div
                                  key={cred.id}
                                  className="p-3.5 rounded-lg border border-emerald-200 bg-white flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-[#263238] truncate">{cred.name}</p>
                                    <p className="text-[11px] text-slate-500 truncate">{cred.specialty}</p>
                                    <p className="text-xs font-mono text-slate-700 mt-1 truncate">
                                      Email: <span className="font-semibold">{cred.email}</span>
                                    </p>
                                    <p className="text-xs font-mono text-[#E53935] mt-0.5">
                                      Password: <span className="font-bold">{cred.password}</span>
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyText(
                                        `cred-${cred.id}`,
                                        `Email: ${cred.email}\nPassword: ${cred.password}`
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg shrink-0"
                                  >
                                    {copiedCredKey === `cred-${cred.id}` ? (
                                      <>
                                        <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                                        <span>Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3.5 h-3.5" />
                                        <span>Copy</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                              <tr>
                                <th className="px-4 py-3">Doctor</th>
                                <th className="px-4 py-3">Email</th>
                                <th className="px-4 py-3">Lab Hub</th>
                                <th className="px-4 py-3">Consulted / Reports</th>
                                <th className="px-4 py-3">Portal Login</th>
                                <th className="px-4 py-3 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {doctorsList.map((doc) => (
                                <tr key={doc.id} className={!doc.is_active ? 'bg-slate-50/70 opacity-75' : ''}>
                                  <td className="px-4 py-3">
                                    <p className="font-semibold text-[#263238]">{doc.name}</p>
                                    <p className="text-[11px] text-slate-500">{doc.specialty}</p>
                                  </td>
                                  <td className="px-4 py-3 font-mono text-slate-700">{doc.email}</td>
                                  <td className="px-4 py-3 text-slate-600">{doc.hub_city}</td>
                                  <td className="px-4 py-3 font-mono tabular-nums">
                                    <span className="font-bold text-[#263238]">{doc.consulted_bookings_count ?? doc.dispatched_count ?? 0}</span>{' '}
                                    <span className="text-slate-500 font-sans">bookings</span> ·{' '}
                                    <span className="font-bold text-[#16A34A]">{doc.reports_count ?? 0}</span>{' '}
                                    <span className="text-slate-500 font-sans">reports</span>
                                  </td>
                                  <td className="px-4 py-3 space-y-0.5">
                                    <div>
                                      {!doc.is_active ? (
                                        <span className="font-semibold text-slate-500">Inactive</span>
                                      ) : doc.has_login ? (
                                        <span className="font-semibold text-[#16A34A]">Login Ready</span>
                                      ) : (
                                        <span className="text-amber-700 font-medium">Not Provisioned</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                                    <button
                                      type="button"
                                      disabled={loadingDoctorReportsId === doc.id}
                                      onClick={() => void handleViewDoctorReports(doc)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 disabled:opacity-50 rounded-lg"
                                    >
                                      <FileText className="w-3 h-3" />
                                      <span>
                                        {loadingDoctorReportsId === doc.id
                                          ? 'Loading...'
                                          : `View Reports (${doc.reports_count ?? 0})`}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={provisioningDoctors || !doc.is_active}
                                      onClick={() => void handleProvisionDoctorLogins(doc.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg"
                                    >
                                      <KeyRound className="w-3 h-3" />
                                      <span>{doc.has_login ? 'Reset Password' : 'Create Login'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={togglingDoctorId === doc.id}
                                      onClick={() => void handleToggleDoctorStatus(doc)}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border disabled:opacity-50 ${
                                        doc.is_active
                                          ? 'text-[#E53935] border-red-200 hover:bg-red-50'
                                          : 'text-[#16A34A] border-emerald-200 hover:bg-emerald-50'
                                      }`}
                                    >
                                      {doc.is_active ? <UserX className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                                      <span>{doc.is_active ? 'Deactivate' : 'Activate'}</span>
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                      {/* Add New Doctor Form */}
                      <form onSubmit={handleAddDoctor} className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-4">
                        <h3 className="text-sm font-bold text-[#263238]">Add New Lab Doctor</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                          <input
                            type="text"
                            required
                            value={newDocForm.name}
                            onChange={(e) => setNewDocForm({ ...newDocForm, name: e.target.value })}
                            placeholder="Dr. Full Name *"
                            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                          <input
                            type="email"
                            required
                            value={newDocForm.email}
                            onChange={(e) => setNewDocForm({ ...newDocForm, email: e.target.value })}
                            placeholder="doctor@healthcheck.com *"
                            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                          <input
                            type="text"
                            required
                            value={newDocForm.specialty}
                            onChange={(e) => setNewDocForm({ ...newDocForm, specialty: e.target.value })}
                            placeholder="Specialty *"
                            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                          <input
                            type="text"
                            value={newDocForm.hubCity}
                            onChange={(e) => setNewDocForm({ ...newDocForm, hubCity: e.target.value })}
                            placeholder="Hub City"
                            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg"
                          >
                            + Add Doctor
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {tab === 'tests' && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h1 className="text-2xl font-bold text-[#263238]">Manage Blood Tests &amp; Pricing</h1>
                        <p className="text-xs text-slate-600 mt-1">Add diagnostic tests, update pricing/MRP, and manage preparation instructions.</p>
                      </div>
                      <button
                        type="button"
                        onClick={openNewTest}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Blood Test</span>
                      </button>
                    </div>

                    {showTestForm && (
                      <form onSubmit={handleSaveTest} className="p-6 rounded-xl border border-slate-300 bg-white shadow-xs space-y-4">
                        <h2 className="text-base font-bold text-[#263238]">{editingTest ? 'Edit Blood Test' : 'Add New Blood Test'}</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                            <select
                              required
                              value={testForm.categoryId}
                              onChange={(e) => setTestForm({ ...testForm, categoryId: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                            >
                              {categories.map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Test Name *</label>
                            <input
                              type="text"
                              required
                              value={testForm.name}
                              onChange={(e) => setTestForm({ ...testForm, name: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Test Code *</label>
                            <input
                              type="text"
                              required
                              value={testForm.code}
                              onChange={(e) => setTestForm({ ...testForm, code: e.target.value })}
                              placeholder="HC-NEW-21"
                              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Selling Price (₹) *</label>
                            <input
                              type="number"
                              required
                              min={1}
                              value={testForm.price}
                              onChange={(e) => setTestForm({ ...testForm, price: e.target.value })}
                              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">MRP (₹) *</label>
                            <input
                              type="number"
                              required
                              min={1}
                              value={testForm.mrp}
                              onChange={(e) => setTestForm({ ...testForm, mrp: e.target.value })}
                              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Report Time *</label>
                            <input
                              type="text"
                              required
                              value={testForm.reportTime}
                              onChange={(e) => setTestForm({ ...testForm, reportTime: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Sample Type *</label>
                            <input
                              type="text"
                              required
                              value={testForm.sampleType}
                              onChange={(e) => setTestForm({ ...testForm, sampleType: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Parameters Count</label>
                            <input
                              type="number"
                              min={1}
                              value={testForm.parametersCount}
                              onChange={(e) => setTestForm({ ...testForm, parametersCount: e.target.value })}
                              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div className="flex items-center gap-4 pt-5">
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                              <input
                                type="checkbox"
                                checked={testForm.fastingRequired}
                                onChange={(e) =>
                                  setTestForm({
                                    ...testForm,
                                    fastingRequired: e.target.checked,
                                    fastingHours: e.target.checked ? '8' : '0',
                                  })
                                }
                              />
                              <span>Fasting Required</span>
                            </label>
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                              <input
                                type="checkbox"
                                checked={testForm.isActive}
                                onChange={(e) => setTestForm({ ...testForm, isActive: e.target.checked })}
                              />
                              <span>Active</span>
                            </label>
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Short Description *</label>
                            <input
                              type="text"
                              required
                              value={testForm.shortDescription}
                              onChange={(e) => setTestForm({ ...testForm, shortDescription: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Description *</label>
                            <textarea
                              rows={2}
                              required
                              value={testForm.description}
                              onChange={(e) => setTestForm({ ...testForm, description: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Preparation Instructions</label>
                            <input
                              type="text"
                              value={testForm.preparationInstructions}
                              onChange={(e) => setTestForm({ ...testForm, preparationInstructions: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Image URL (Optional)</label>
                            <input
                              type="text"
                              value={testForm.imageUrl}
                              onChange={(e) => setTestForm({ ...testForm, imageUrl: e.target.value })}
                              placeholder="/src/assets/images/cbc_hematology_test_1796031027434.jpg"
                              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setShowTestForm(false)} className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 bg-white rounded-lg">
                            Cancel
                          </button>
                          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#263238] rounded-lg">
                            {editingTest ? 'Save Updates' : 'Create Test'}
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                          <tr>
                            <th className="px-4 py-3">Code</th>
                            <th className="px-4 py-3">Test Name</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3">Price / MRP</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {tests.map((t) => (
                            <tr key={t.id}>
                              <td className="px-4 py-3 font-mono text-slate-500">{t.code}</td>
                              <td className="px-4 py-3 font-semibold text-[#263238]">{t.name}</td>
                              <td className="px-4 py-3 text-slate-600">{t.category_name}</td>
                              <td className="px-4 py-3 font-mono tabular-nums">
                                <span className="font-bold text-[#263238]">₹{t.price}</span>{' '}
                                <span className="text-slate-400 line-through">₹{t.mrp}</span>
                              </td>
                              <td className="px-4 py-3">
                                <span className={t.is_active ? 'text-[#16A34A] font-semibold' : 'text-slate-400'}>
                                  {t.is_active ? 'Active' : 'Hidden'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                                <button type="button" onClick={() => openEditTest(t)} className="text-[#263238] hover:underline font-semibold">
                                  Edit
                                </button>
                                <button type="button" onClick={() => requestDeleteTest(t)} className="text-[#E53935] hover:underline font-semibold">
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {tab === 'categories' && (
                  <div className="space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold text-[#263238]">Manage Test Categories</h1>
                      <p className="text-xs text-slate-600 mt-1">Organize blood tests into clinical departments and categories.</p>
                    </div>

                    <form onSubmit={handleSaveCategory} className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Category Name *</label>
                        <input
                          type="text"
                          required
                          value={catName}
                          onChange={(e) => setCatName(e.target.value)}
                          placeholder="e.g. Allergy & Immunology"
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                      <div className="sm:col-span-6">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                        <input
                          type="text"
                          value={catDesc}
                          onChange={(e) => setCatDesc(e.target.value)}
                          placeholder="Brief clinical scope"
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                      <div className="sm:col-span-2 flex gap-2">
                        <button type="submit" className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#263238] rounded-lg">
                          {editingCatId ? 'Update' : 'Add'}
                        </button>
                        {editingCatId && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(null);
                              setCatName('');
                              setCatDesc('');
                            }}
                            className="py-2 px-3 text-xs border border-slate-200 bg-white rounded-lg"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </form>

                    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
                      {categories.map((c) => (
                        <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-bold text-[#263238]">
                              {c.name}{' '}
                              <span className="font-mono text-xs text-slate-400 font-normal">({c.test_count ?? 0} tests)</span>
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">{c.description}</p>
                          </div>
                          <div className="flex items-center gap-3 text-xs shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCatId(c.id);
                                setCatName(c.name);
                                setCatDesc(c.description);
                              }}
                              className="font-semibold text-[#263238] hover:underline"
                            >
                              Edit
                            </button>
                            <button type="button" onClick={() => requestDeleteCategory(c)} className="font-semibold text-[#E53935] hover:underline">
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {tab === 'packages' && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h1 className="text-2xl font-bold text-[#263238]">Manage Health Packages</h1>
                        <p className="text-xs text-slate-600 mt-1">Configure bundled preventive blood checkups and package discounts.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPkg(null);
                          setPkgForm({
                            name: '',
                            tagline: '',
                            description: '',
                            testsIncludedCount: '40',
                            sampleType: 'Blood & Urine',
                            fastingRequired: true,
                            reportTime: 'Within 12 hours',
                            price: '',
                            mrp: '',
                            highlightsText: 'CBC, Lipid Profile, Liver Function',
                            isActive: true,
                          });
                          setShowPkgForm(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Health Package</span>
                      </button>
                    </div>

                    {showPkgForm && (
                      <form onSubmit={handleSavePkg} className="p-6 rounded-xl border border-slate-300 bg-white shadow-xs space-y-4">
                        <h2 className="text-base font-bold text-[#263238]">{editingPkg ? 'Edit Package' : 'New Health Package'}</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Package Name *</label>
                            <input
                              type="text"
                              required
                              value={pkgForm.name}
                              onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline *</label>
                            <input
                              type="text"
                              required
                              value={pkgForm.tagline}
                              onChange={(e) => setPkgForm({ ...pkgForm, tagline: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Package Price (₹) *</label>
                            <input
                              type="number"
                              required
                              min={1}
                              value={pkgForm.price}
                              onChange={(e) => setPkgForm({ ...pkgForm, price: e.target.value })}
                              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">MRP (₹) *</label>
                            <input
                              type="number"
                              required
                              min={1}
                              value={pkgForm.mrp}
                              onChange={(e) => setPkgForm({ ...pkgForm, mrp: e.target.value })}
                              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Parameters Included *</label>
                            <input
                              type="number"
                              required
                              min={1}
                              value={pkgForm.testsIncludedCount}
                              onChange={(e) => setPkgForm({ ...pkgForm, testsIncludedCount: e.target.value })}
                              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Report Time</label>
                            <input
                              type="text"
                              value={pkgForm.reportTime}
                              onChange={(e) => setPkgForm({ ...pkgForm, reportTime: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Highlights (comma-separated)</label>
                            <input
                              type="text"
                              value={pkgForm.highlightsText}
                              onChange={(e) => setPkgForm({ ...pkgForm, highlightsText: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
                            <textarea
                              rows={2}
                              required
                              value={pkgForm.description}
                              onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setShowPkgForm(false)} className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg">
                            Cancel
                          </button>
                          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#263238] rounded-lg">
                            Save Package
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
                      {packages.map((p) => (
                        <div key={p.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div>
                            <h2 className="text-sm font-bold text-[#263238]">{p.name}</h2>
                            <p className="text-xs text-slate-600 mt-0.5">{p.tagline}</p>
                            <p className="text-xs font-mono text-slate-500 mt-1">
                              {p.tests_included_count} parameters · ₹{p.price} (MRP ₹{p.mrp})
                            </p>
                          </div>
                          <div className="flex items-center gap-3 text-xs shrink-0">
                            <button type="button" onClick={() => openEditPkg(p)} className="font-semibold text-[#263238] hover:underline">
                              Edit
                            </button>
                            <button type="button" onClick={() => requestDeletePkg(p)} className="font-semibold text-[#E53935] hover:underline">
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {tab === 'reports' && (
                  <div className="space-y-8">
                    <div>
                      <h1 className="text-2xl font-bold text-[#263238]">Upload &amp; Manage Diagnostic Reports</h1>
                      <p className="text-xs text-slate-600 mt-1">
                        Attach an official PDF/image report or enter verified biomarker values to publish directly to the patient portal.
                      </p>
                    </div>

                    <form onSubmit={handleUploadReport} className="p-6 rounded-xl border border-slate-200 bg-white shadow-xs space-y-5">
                      <h2 className="text-base font-bold text-[#263238]">Publish New Patient Report</h2>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Target Booking *</label>
                          <select
                            required
                            value={reportBookingId}
                            onChange={(e) => setReportBookingId(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            {bookings.length === 0 && <option value="">No bookings available yet</option>}
                            {bookings.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.booking_code} — {b.patient_name} ({b.appointment_date})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Report Status</label>
                          <select
                            value={reportStatus}
                            onChange={(e) => setReportStatus(e.target.value as 'published' | 'verified' | 'draft')}
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="published">Published (Visible)</option>
                            <option value="verified">Verified</option>
                            <option value="draft">Draft</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Report Title *</label>
                          <input
                            type="text"
                            required
                            value={reportTitle}
                            onChange={(e) => setReportTitle(e.target.value)}
                            placeholder="e.g. Complete Blood Count & Lipid Panel Report"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Attach File (PDF/PNG/JPG, Optional)</label>
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg"
                            onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                            className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Pathologist Summary Notes</label>
                          <input
                            type="text"
                            value={reportSummary}
                            onChange={(e) => setReportSummary(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">Structured Biomarker Values (Used for Online Viewer &amp; Auto-PDF)</span>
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

                      <button
                        type="submit"
                        disabled={uploadingReport || bookings.length === 0}
                        className="px-5 py-2.5 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] disabled:opacity-60 rounded-lg"
                      >
                        {uploadingReport ? 'Publishing Report...' : 'Upload & Publish Report'}
                      </button>
                    </form>

                    <div className="space-y-3">
                      <h2 className="text-base font-bold text-[#263238]">Published Diagnostic Reports</h2>
                      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
                        {reports.length === 0 ? (
                          <p className="p-6 text-xs text-slate-500">No reports uploaded yet.</p>
                        ) : (
                          reports.map((rep) => (
                            <div key={rep.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div>
                                <p className="text-xs font-mono text-slate-500">
                                  {rep.booking_code} · {rep.patient_name} · {(rep.uploaded_at || '').slice(0, 10)} ·{' '}
                                  <span className="capitalize font-sans font-semibold text-[#263238]">{rep.report_status || 'published'}</span>
                                </p>
                                <p className="text-sm font-bold text-[#263238]">{rep.title}</p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleReportAvailability(rep.id, rep.is_available)}
                                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                                    rep.is_available
                                      ? 'border-emerald-200 text-[#16A34A] bg-emerald-50'
                                      : 'border-slate-200 text-slate-500 bg-slate-50'
                                  }`}
                                >
                                  {rep.is_available ? 'Visible to Patient' : 'Hidden'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void downloadReportPdf(rep.id, `${rep.booking_code}-report.pdf`)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#263238] rounded-lg"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => requestDeleteReport(rep)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#E53935] border border-red-200 hover:bg-red-50 rounded-lg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {tab === 'users' && (
                  <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h1 className="text-2xl font-bold text-[#263238]">Registered Users</h1>
                        <p className="text-xs text-slate-600 mt-1">
                          Inspect customer booking history, manage account access, and monitor platform adoption.
                        </p>
                      </div>
                      <div className="relative w-full sm:w-72">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Search name, email, or phone..."
                          className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                          <tr>
                            <th className="px-4 py-3">Name</th>
                            <th className="px-4 py-3">Email</th>
                            <th className="px-4 py-3">Phone</th>
                            <th className="px-4 py-3">Role</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Bookings</th>
                            <th className="px-4 py-3">Paid Spend</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredUsers.map((u) => (
                            <tr key={u.id}>
                              <td className="px-4 py-3 font-semibold text-[#263238]">{u.name}</td>
                              <td className="px-4 py-3">{u.email}</td>
                              <td className="px-4 py-3 font-mono">{u.phone || '-'}</td>
                              <td className="px-4 py-3 capitalize font-medium">{u.role}</td>
                              <td className="px-4 py-3">
                                <span className={`font-semibold ${u.is_active ? 'text-[#16A34A]' : 'text-[#E53935]'}`}>
                                  {u.is_active ? 'Active' : 'Deactivated'}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-mono tabular-nums">{u.booking_count}</td>
                              <td className="px-4 py-3 font-mono font-semibold tabular-nums">₹{u.total_spent}</td>
                              <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => void handleViewUserDetail(u.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-md"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>History</span>
                                </button>
                                {u.id !== user.id && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserStatus(u)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border ${
                                      u.is_active
                                        ? 'text-[#E53935] border-red-200 hover:bg-red-50'
                                        : 'text-[#16A34A] border-emerald-200 hover:bg-emerald-50'
                                    }`}
                                  >
                                    {u.is_active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                                    <span>{u.is_active ? 'Deactivate' : 'Activate'}</span>
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {tab === 'payments' && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="text-2xl font-bold text-[#263238]">Payment History (Razorpay Test Mode)</h1>
                      <p className="text-xs text-slate-600 mt-1">Order IDs, payment IDs, methods, and capture statuses across customer checkouts.</p>
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                          <tr>
                            <th className="px-4 py-3">Booking</th>
                            <th className="px-4 py-3">Customer</th>
                            <th className="px-4 py-3">Order ID</th>
                            <th className="px-4 py-3">Payment ID</th>
                            <th className="px-4 py-3">Method</th>
                            <th className="px-4 py-3">Amount</th>
                            <th className="px-4 py-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {payments.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                                No payment transactions recorded yet.
                              </td>
                            </tr>
                          ) : (
                            payments.map((p) => (
                              <tr key={p.id}>
                                <td className="px-4 py-3 font-mono font-semibold text-[#263238]">{p.booking_code}</td>
                                <td className="px-4 py-3">{p.patient_name}</td>
                                <td className="px-4 py-3 font-mono text-slate-500">{p.razorpay_order_id}</td>
                                <td className="px-4 py-3 font-mono text-slate-500">{p.razorpay_payment_id || '-'}</td>
                                <td className="px-4 py-3 uppercase">{p.method}</td>
                                <td className="px-4 py-3 font-mono font-semibold tabular-nums">₹{p.amount}</td>
                                <td className="px-4 py-3"><PaymentStatusLabel status={p.status} /></td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {tab === 'notifications' && (
                  <div className="space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold text-[#263238]">Manage Platform Notifications</h1>
                      <p className="text-xs text-slate-600 mt-1">Broadcast system announcements or message an individual customer account.</p>
                    </div>

                    <form onSubmit={handleSendNotification} className="p-6 rounded-xl border border-slate-200 bg-white shadow-xs space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient</label>
                          <select
                            value={notifUserId}
                            onChange={(e) => setNotifUserId(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="">All Users (Broadcast)</option>
                            {usersList
                              .filter((u) => u.role === 'user')
                              .map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name} ({u.email})
                                </option>
                              ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Title *</label>
                          <input
                            type="text"
                            required
                            value={notifTitle}
                            onChange={(e) => setNotifTitle(e.target.value)}
                            placeholder="e.g. Weekend Home Collection Slots Open"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
                          <textarea
                            rows={2}
                            required
                            value={notifMessage}
                            onChange={(e) => setNotifMessage(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                      </div>
                      <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#263238] rounded-lg">
                        Send Notification
                      </button>
                    </form>

                    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
                      {adminNotifications.map((n) => (
                        <div key={n.id} className="p-4 flex items-start justify-between gap-4">
                          <div>
                            <p className="text-xs font-mono text-slate-500">
                              {n.user_email ? `To: ${n.user_email}` : 'Broadcast to All Users'} · {(n.created_at || '').slice(0, 16)}
                            </p>
                            <p className="text-sm font-bold text-[#263238] mt-0.5">{n.title}</p>
                            <p className="text-xs text-slate-600">{n.message}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {tab === 'settings' && (
                  <div className="space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold text-[#263238]">Platform Settings &amp; Integrations</h1>
                      <p className="text-xs text-slate-600 mt-1">
                        Environment runtime configuration and administrator access summary.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#263238]">
                          <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                          <span>Administrator Session</span>
                        </div>
                        <p className="text-xs text-slate-600">Signed in as <span className="font-semibold text-[#263238]">{user.name}</span> ({user.email})</p>
                        <p className="text-xs text-slate-500">JWT role-based protection and auth rate-limiting are active.</p>
                      </div>

                      <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2">
                        <h2 className="text-sm font-bold text-[#263238]">Payment &amp; Storage Modes</h2>
                        <ul className="text-xs text-slate-600 space-y-1">
                          <li>• Payments: Razorpay Test Mode / Demo Payment Gateway Simulator</li>
                          <li>• Database: Persistent SQLite runtime (optional MongoDB Atlas via <span className="font-mono">MONGODB_URI</span>)</li>
                          <li>• Reports: Local disk + PDFKit generator (optional Cloudinary via <span className="font-mono">CLOUDINARY_*</span>)</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* Customer Booking History Modal */}
      {selectedUserDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#263238]">{selectedUserDetail.user.name}</h3>
                <p className="text-xs text-slate-500">
                  {selectedUserDetail.user.email} · {selectedUserDetail.user.phone || 'No phone'} · {selectedUserDetail.user.city || 'No city'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserDetail(null)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Customer Bookings ({selectedUserDetail.bookings.length})
              </h4>
              {selectedUserDetail.bookings.length === 0 ? (
                <p className="text-xs text-slate-600 py-4">This customer has not placed any bookings yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {selectedUserDetail.bookings.map((b) => (
                    <div key={b.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-mono font-bold text-[#263238]">{b.booking_code}</p>
                        <p className="text-slate-600 mt-0.5">
                          {b.appointment_date} · {b.time_slot_label} · <span className="capitalize">{b.collection_type}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-[#263238] tabular-nums">₹{b.total_amount}</span>
                        <BookingStatusLabel status={b.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Doctor Consultations & Reports Modal */}
      {doctorReportsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold text-[#E53935]">Doctor Consultation &amp; Report Check</p>
                <h3 className="text-xl font-bold text-[#263238] mt-0.5">{doctorReportsModal.doctor.name}</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {doctorReportsModal.doctor.specialty} · <span className="font-mono">{doctorReportsModal.doctor.email}</span> · {doctorReportsModal.doctor.hub_city}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDoctorReportsModal(null)}
                aria-label="Close doctor reports modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-slate-500">Consulted Bookings</p>
                <p className="text-lg font-bold text-[#263238] font-mono tabular-nums">{doctorReportsModal.bookings.length}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <p className="text-[11px] text-emerald-800">Reports Received / Ready</p>
                <p className="text-lg font-bold text-[#16A34A] font-mono tabular-nums">{doctorReportsModal.reports.length}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
                <p className="text-[11px] text-amber-900">Bookings Pending Report</p>
                <p className="text-lg font-bold text-amber-800 font-mono tabular-nums">
                  {doctorReportsModal.bookings.filter((b) => !b.report).length}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Tests Booked &amp; Doctor Report Status
              </h4>
              {doctorReportsModal.bookings.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600">
                  No patients have consulted {doctorReportsModal.doctor.name} yet. When a customer selects this doctor during checkout, their booked tests and report status appear here.
                </div>
              ) : (
                <div className="space-y-3">
                  {doctorReportsModal.bookings.map((b) => (
                    <div key={b.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-bold text-[#263238]">{b.booking_code}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#263238]">{b.patient_name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{b.patient_phone}</span>
                          </div>
                          <p className="text-sm font-bold text-[#263238]">
                            Booked Tests: {b.items?.map((i) => (i.quantity > 1 ? `${i.item_name} (x${i.quantity})` : i.item_name)).join(', ')}
                          </p>
                          <p className="text-xs text-slate-600">
                            Appointment: <span className="font-mono">{b.appointment_date} · {b.time_slot_label}</span>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <PaymentStatusLabel status={b.payment_status} />
                          <BookingStatusLabel status={b.status} />
                          <DispatchStatusLabel status={b.doctor_dispatch_status} />
                        </div>
                      </div>

                      {b.report ? (
                        <div className="p-3.5 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-[#263238]">{b.report.title}</p>
                              <p className="text-[11px] text-slate-600">
                                Uploaded {(b.report.uploaded_at || '').slice(0, 10)} · Verified by {b.report.verified_by}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void downloadReportPdf(b.report!.id, `${b.booking_code}-report.pdf`)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#263238] hover:bg-slate-800 rounded-lg shrink-0"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download PDF</span>
                            </button>
                          </div>
                          {b.report.biomarkers && b.report.biomarkers.length > 0 && (
                            <div className="overflow-x-auto rounded-lg border border-emerald-200/80 bg-white">
                              <table className="w-full text-left text-[11px]">
                                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                                  <tr>
                                    <th className="px-3 py-1.5">Parameter</th>
                                    <th className="px-3 py-1.5">Result</th>
                                    <th className="px-3 py-1.5">Ref. Range</th>
                                    <th className="px-3 py-1.5">Flag</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {b.report.biomarkers.map((bm, idx) => (
                                    <tr key={`${bm.name}-${idx}`}>
                                      <td className="px-3 py-1.5 font-medium text-[#263238]">{bm.name}</td>
                                      <td className="px-3 py-1.5 font-mono font-semibold text-[#263238]">
                                        {bm.value} {bm.unit}
                                      </td>
                                      <td className="px-3 py-1.5 font-mono text-slate-500">{bm.referenceRange}</td>
                                      <td className="px-3 py-1.5 font-semibold text-[#16A34A]">{bm.flag || 'Normal'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-xs text-amber-900 font-medium">
                            Report not uploaded yet for this booked test.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDoctorReportsModal(null);
                              setReportBookingId(String(b.id));
                              setTab('reports');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg shrink-0"
                          >
                            <FileUp className="w-3.5 h-3.5" />
                            <span>Upload Report Now</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-[#263238]">{confirmDialog.title}</h3>
            <p className="text-sm text-slate-600">{confirmDialog.message}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void runConfirm()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#E53935] hover:bg-[#C62828] disabled:opacity-60 rounded-lg"
              >
                {confirmBusy ? 'Processing...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
