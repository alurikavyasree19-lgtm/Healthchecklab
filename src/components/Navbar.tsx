import { Menu, Shield, ShoppingBag, Stethoscope, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';

export function Navbar() {
  const { route, navigate, user, cartCount, setCartOpen, unreadCount } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { label: 'Home', path: '/' },
    { label: 'Blood Tests', path: '/tests' },
    { label: 'Packages', path: '/packages' },
    { label: 'Test Results', path: '/results' },
    { label: 'About', path: '/about' },
    { label: 'Contact', path: '/about#contact-directory' },
  ];

  const isActive = (path: string) => {
    if (path === '/') return route === '/' || route === '/home';
    if (path === '/tests') return route === '/tests' || route.startsWith('/tests/');
    if (path === '/packages') return route === '/packages';
    if (path === '/results') return route === '/results' || route === '/reports' || route.startsWith('/reports/');
    if (path === '/about') return route === '/about';
    return false;
  };

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.04)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4 lg:gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.015 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => navigate('/')}
          className="inline-flex items-center whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E53935]"
        >
          <BrandLogo variant="light" />
        </motion.button>

        {/* Zone 2: Concise single-line navigation links with animated underline */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600" aria-label="Primary">
          {navLinks.map((link) => {
            const active = isActive(link.path);
            return (
              <button
                key={link.label}
                type="button"
                onClick={() => navigate(link.path)}
                className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                  active ? 'text-[#263238] font-semibold' : 'hover:text-[#263238]'
                }`}
              >
                <span>{link.label}</span>
                {active && (
                  <motion.span
                    layoutId="main-nav-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute left-0 right-0 -bottom-[1px] h-0.5 rounded-full bg-[#E53935]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Cart, Doctor Portal, Lab Portal & Account Action */}
        <div className="flex items-center gap-2 shrink-0">
          <motion.button
            type="button"
            whileHover={{ y: -1, scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setCartOpen(true)}
            className="btn-outline-elevated inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#263238] bg-white border border-slate-200 hover:border-slate-300 rounded-lg whitespace-nowrap shrink-0"
            aria-label="Open booking cart"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#E53935]" />
            <span>Cart</span>
            <motion.span
              key={cartCount}
              initial={{ scale: 1.3 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.2 }}
              className="font-mono text-xs font-bold text-[#E53935] tabular-nums"
            >
              ({cartCount})
            </motion.span>
          </motion.button>

          {(!user || user.role === 'user') && (
            <>
              <motion.button
                type="button"
                whileHover={{ y: -1, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => navigate('/doctor/login')}
                className={`btn-outline-elevated hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 ${
                  route === '/doctor/login' || route === '/doctor'
                    ? 'bg-[#E53935] text-white border-[#E53935] shadow-sm'
                    : 'text-[#263238] bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Doctor Portal</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -1, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => navigate('/admin/login')}
                className={`btn-outline-elevated hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 ${
                  route === '/admin/login'
                    ? 'bg-[#263238] text-white border-[#263238] shadow-sm'
                    : 'text-[#263238] bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Admin Portal</span>
              </motion.button>
            </>
          )}

          {user ? (
            <motion.button
              type="button"
              whileHover={{ y: -1, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() =>
                navigate(user.role === 'admin' ? '/admin' : user.role === 'doctor' ? '/doctor' : '/dashboard')
              }
              className="btn-elevated hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#263238] to-[#37474F] rounded-lg whitespace-nowrap shrink-0 max-w-[190px] truncate shadow-xs"
            >
              <span>
                {user.role === 'admin'
                  ? 'Admin Console'
                  : user.role === 'doctor'
                  ? `Dr. ${user.name.replace(/^Dr\.\s*/i, '').split(' ')[0]}`
                  : user.name.split(' ')[0]}
              </span>
              {unreadCount > 0 && (
                <span className="font-mono text-xs text-red-300 tabular-nums">({unreadCount})</span>
              )}
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileHover={{ y: -1.5, scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => navigate('/login')}
              className="btn-elevated btn-fluctuate hidden sm:inline-flex items-center px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg whitespace-nowrap shrink-0"
            >
              Login / Register
            </motion.button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1.5">
          {navLinks.map((link) => (
            <button
              key={link.label}
              type="button"
              onClick={() => {
                navigate(link.path);
                setMobileMenuOpen(false);
              }}
              className={`block w-full text-left px-3 py-2 rounded-lg text-sm font-medium ${
                isActive(link.path) ? 'bg-slate-100 text-[#263238] font-semibold' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {link.label}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            {(!user || user.role === 'user') && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigate('/doctor/login');
                    setMobileMenuOpen(false);
                  }}
                  className="btn-outline-elevated inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  <Stethoscope className="w-3.5 h-3.5 text-[#E53935]" />
                  <span>Doctor Portal</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/admin/login');
                    setMobileMenuOpen(false);
                  }}
                  className="btn-outline-elevated inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Admin Portal</span>
                </button>
              </div>
            )}
            {user ? (
              <button
                type="button"
                onClick={() => {
                  navigate(user.role === 'admin' ? '/admin' : user.role === 'doctor' ? '/doctor' : '/dashboard');
                  setMobileMenuOpen(false);
                }}
                className="btn-elevated w-full px-4 py-2 text-sm font-semibold text-white bg-[#263238] rounded-lg"
              >
                {user.role === 'admin'
                  ? 'Admin Console'
                  : user.role === 'doctor'
                  ? 'Doctor Portal'
                  : `Dashboard (${user.name})`}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  navigate('/login');
                  setMobileMenuOpen(false);
                }}
                className="btn-elevated w-full px-4 py-2 text-sm font-semibold text-white bg-[#E53935] rounded-lg"
              >
                Login / Register
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
