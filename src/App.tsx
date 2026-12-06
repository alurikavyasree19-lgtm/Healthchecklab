/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AppProvider, useApp } from './context/AppContext';
import { AboutPage } from './pages/AboutPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage, LoginPage, RegisterPage } from './pages/AuthPages';
import { BookingConfirmationPage } from './pages/BookingConfirmationPage';
import { BookingFlowPage } from './pages/BookingFlowPage';
import { DoctorLoginPage, DoctorPortalPage } from './pages/DoctorPortalPage';
import { HomePage } from './pages/HomePage';
import { PackagesPage } from './pages/PackagesPage';
import { PaymentPage } from './pages/PaymentPage';
import { TestDetailsPage } from './pages/TestDetailsPage';
import { TestResultsPage } from './pages/TestResultsPage';
import { TestsPage } from './pages/TestsPage';
import {
  BookingHistoryPage,
  MyPackagesPage,
  MyTestsPage,
  NotificationsPage,
  ProfileSettingsPage,
  ReportDetailPage,
  TestReportsPage,
  UserDashboardPage,
} from './pages/UserDashboardPages';

function AppRouter() {
  const { route } = useApp();
  const cleanPath = route.split('?')[0];

  const renderPage = () => {
    if (cleanPath === '/' || cleanPath === '' || cleanPath === '/home') return <HomePage />;
    if (cleanPath === '/tests') return <TestsPage />;
    if (cleanPath.startsWith('/tests/')) {
      const slug = cleanPath.slice('/tests/'.length);
      return <TestDetailsPage slug={slug} />;
    }
    if (cleanPath === '/packages') return <PackagesPage />;
    if (cleanPath === '/about') return <AboutPage />;
    if (cleanPath === '/login') return <LoginPage />;
    if (cleanPath === '/register') return <RegisterPage />;
    if (cleanPath === '/book' || cleanPath === '/cart') return <BookingFlowPage />;
    if (cleanPath.startsWith('/payment/')) {
      const bookingId = cleanPath.slice('/payment/'.length);
      return <PaymentPage bookingId={bookingId} />;
    }
    if (cleanPath.startsWith('/booking-confirmation/')) {
      const code = cleanPath.slice('/booking-confirmation/'.length);
      return <BookingConfirmationPage bookingCode={code} />;
    }
    if (cleanPath === '/dashboard') return <UserDashboardPage />;
    if (cleanPath === '/my-tests') return <MyTestsPage />;
    if (cleanPath === '/my-packages') return <MyPackagesPage />;
    if (cleanPath === '/bookings') return <BookingHistoryPage />;
    if (cleanPath === '/reports') return <TestReportsPage />;
    if (cleanPath.startsWith('/reports/')) {
      const id = cleanPath.slice('/reports/'.length);
      return <ReportDetailPage reportId={id} />;
    }
    if (cleanPath === '/notifications') return <NotificationsPage />;
    if (cleanPath === '/profile') return <ProfileSettingsPage />;
    if (cleanPath === '/results') return <TestResultsPage />;
    if (cleanPath === '/doctor/login') return <DoctorLoginPage />;
    if (cleanPath === '/doctor') return <DoctorPortalPage />;
    if (cleanPath === '/admin/login') return <AdminLoginPage />;
    if (cleanPath === '/admin') return <AdminDashboardPage />;

    return <HomePage />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <Navbar />
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={cleanPath}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
      <CartDrawer />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </MotionConfig>
  );
}
