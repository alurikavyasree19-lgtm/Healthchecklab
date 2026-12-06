import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Home,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { FallbackImage } from '../components/FallbackImage';
import { ASSET_PATHS, useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { BloodTest, HealthPackage } from '../types';

const DUMMY_REVIEWS = [
  {
    name: 'Priya Nair',
    city: 'Bengaluru',
    testBooked: 'Complete Health Checkup',
    quote: 'The phlebotomist arrived right inside my 7:30 AM slot with sealed barcoded tubes, and my PDF report was ready before dinner.',
  },
  {
    name: 'Arjun Deshmukh',
    city: 'Pune',
    testBooked: 'HbA1c & Lipid Profile',
    quote: 'Comparing test prices against MRP and tracking every sample stage from collection to lab processing made the process transparent.',
  },
  {
    name: 'Meenakshi Iyer',
    city: 'Chennai',
    testBooked: "Women's Health Package",
    quote: 'Clean digital report table showing exact reference ranges along with an easy PDF download for my doctor consultation.',
  },
];

const FAQS = [
  {
    q: 'How does home blood sample collection work?',
    a: 'Select Home Sample Collection during booking, choose an available morning or evening slot, and enter your address. A trained phlebotomist collects the sample using sterile single-use vacutainers.',
  },
  {
    q: 'Do I need to fast before my blood test?',
    a: 'Tests such as Fasting Blood Sugar (8–10 hours) and Lipid Profile (10–12 hours) require overnight fasting with plain water permitted. Always verify preparation instructions with a qualified diagnostic provider.',
  },
  {
    q: 'How soon will my diagnostic reports be available?',
    a: 'Most routine blood panels are processed within 6 to 12 hours. You will receive an in-portal notification as soon as your PDF report is published.',
  },
  {
    q: 'Are real payments processed in this environment?',
    a: 'No. Checkout uses Razorpay Test Mode or the built-in Development Demo Payment simulator. No real funds are charged.',
  },
];

export function HomePage() {
  const { navigate, addToCart, isInCart, setCartOpen } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [tests, setTests] = useState<BloodTest[]>([]);
  const [packages, setPackages] = useState<HealthPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ tests: BloodTest[] }>('/api/tests?limit=6'),
      apiRequest<{ packages: HealthPackage[] }>('/api/packages'),
    ])
      .then(([tRes, pRes]) => {
        if (!active) return;
        setTests(Array.isArray(tRes?.tests) ? tRes.tests.slice(0, 6) : []);
        setPackages(Array.isArray(pRes?.packages) ? pRes.packages.slice(0, 3) : []);
      })
      .catch(() => {
        if (!active) return;
        setTests([]);
        setPackages([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/tests?q=${encodeURIComponent(q)}` : '/tests');
  };

  return (
    <div className="bg-[#F8FAFC]">
      {/* Hero Section */}
      <section className="relative bg-white border-b border-slate-200 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:24px_24px] opacity-35"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-12 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
            >
              <p className="text-base font-bold text-[#E53935] tracking-wide shrink-0">
                Clinical Precision Diagnostics · Home &amp; Lab Care
              </p>

              <form onSubmit={handleHeroSearch} className="flex flex-col sm:flex-row gap-3 w-full md:max-w-xl">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search CBC, HbA1c, Thyroid, Vitamin D..."
                    aria-label="Search blood tests"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg shadow-xs focus:outline-none focus:border-[#263238]"
                  />
                </div>
                <motion.button
                  type="submit"
                  whileHover={{ y: -1.5, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  className="btn-elevated btn-fluctuate px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg whitespace-nowrap shrink-0"
                >
                  Book Test
                </motion.button>
              </form>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45, delay: 0.06 }}
              className="lg:col-span-12 w-full"
            >
              <div className="relative w-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-slate-200 bg-[#0F172A] shadow-sm">
                <FallbackImage
                  src={ASSET_PATHS.heroBanner}
                  alt="HealthCheck Labs specialist preparing digital blood diagnostic reports in a sunlit laboratory"
                  fallbackTitle="HealthCheck Labs Precision Diagnostics"
                  className="absolute inset-0 w-full h-full object-cover object-right block"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/95 via-[#1E293B]/78 to-[#0F172A]/20"
                />
                <div className="relative z-10 h-full min-h-[280px] sm:min-h-[360px] flex flex-col justify-center px-6 sm:px-10 py-8 max-w-2xl text-white space-y-4">
                  <h1 className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight">
                    Fast, Precise Blood Testing &amp; Doctor-Guided Care
                  </h1>
                  <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
                    Book doorstep sample collection in two minutes, consult certified lab physicians, and view verified digital biomarker results online.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <motion.button
                      type="button"
                      whileHover={{ y: -1.5, scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => navigate('/tests')}
                      className="btn-elevated inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg whitespace-nowrap shrink-0"
                    >
                      <span>Explore Blood Tests</span>
                      <ArrowRight className="w-4 h-4" />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ y: -1.5, scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => navigate('/results')}
                      className="btn-outline-elevated inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-white/10 border border-white/30 hover:bg-white/20 rounded-lg backdrop-blur-xs whitespace-nowrap shrink-0"
                    >
                      <span>View Test Results</span>
                    </motion.button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Why Choose Us Strip */}
          <div id="about" className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-200 pt-5">
            <div className="flex items-start gap-3">
              <Home className="w-5 h-5 text-[#E53935] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-[#263238]">Safe Home Collection</h2>
                <p className="text-xs text-slate-600 mt-0.5">Free doorstep pickup on bookings ₹999+</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-[#263238]">Barcoded Cold-Chain</h2>
                <p className="text-xs text-slate-600 mt-0.5">Temperature-controlled sample integrity</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-[#E53935] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-[#263238]">Fast Digital Reports</h2>
                <p className="text-xs text-slate-600 mt-0.5">Verified PDF results within 4–12 hours</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Stethoscope className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-[#263238]">Pathologist Reviewed</h2>
                <p className="text-xs text-slate-600 mt-0.5">Clinical sign-off before online release</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Blood Tests */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-52 rounded-xl border border-slate-200 bg-white animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tests.map((test, idx) => {
              const added = isInCart('test', test.id);
              const discountPct = Math.round(((test.mrp - test.price) / test.mrp) * 100);
              return (
                <motion.div
                  key={test.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.32, delay: (idx % 3) * 0.06 }}
                  whileHover={{ y: -4 }}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white shadow-xs hover:shadow-md transition-shadow overflow-hidden"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => navigate(`/tests/${test.slug}`)}
                      className="block w-full aspect-[16/9] bg-slate-100 border-b border-slate-200 overflow-hidden"
                      aria-label={`View ${test.name} details`}
                    >
                      <FallbackImage
                        src={test.image_url || ASSET_PATHS.bloodVials}
                        alt={test.name}
                        fallbackTitle={test.category_name || test.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </button>
                    <div className="px-6 pt-5">
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <span>{test.category_name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{test.parameters_count} {test.parameters_count === 1 ? 'parameter' : 'parameters'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/tests/${test.slug}`)}
                        className="text-left text-base font-bold text-[#263238] hover:text-[#E53935] mt-2 block transition-colors"
                      >
                        {test.name}
                      </button>
                      <p className="text-sm text-slate-600 mt-2 line-clamp-2">{test.short_description}</p>
                      <div className="mt-3 text-xs text-slate-500 flex items-center gap-2">
                        <span>Report: {test.report_time}</span>
                        <span aria-hidden="true">·</span>
                        <span>{test.fasting_required ? `${test.fasting_hours}h fasting` : 'No fasting'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="px-6 pb-6 pt-4 mt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-lg font-bold text-[#263238] font-mono tabular-nums">₹{test.price}</span>
                        {test.mrp > test.price && (
                          <span className="text-xs text-slate-400 line-through font-mono tabular-nums">₹{test.mrp}</span>
                        )}
                      </div>
                      {discountPct > 0 && (
                        <span className="text-xs font-medium text-[#16A34A] tabular-nums">{discountPct}% off MRP</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <motion.button
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => navigate(`/tests/${test.slug}`)}
                        className="btn-outline-elevated px-3 py-2 text-xs font-medium text-[#263238] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                      >
                        Details
                      </motion.button>
                      <motion.button
                        type="button"
                        whileHover={{ y: -1.5, scale: 1.03 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => {
                          if (added) {
                            setCartOpen(true);
                          } else {
                            addToCart({
                              itemType: 'test',
                              itemId: test.id,
                              name: test.name,
                              slug: test.slug,
                              price: test.price,
                              mrp: test.mrp,
                              meta: `${test.parameters_count} parameters`,
                              fastingRequired: Boolean(test.fasting_required),
                            });
                          }
                        }}
                        className={`btn-elevated px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap ${
                          added
                            ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                            : 'bg-gradient-to-r from-[#E53935] to-[#C62828] text-white'
                        }`}
                      >
                        {added ? 'In Cart' : 'Add to Cart'}
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Health Packages with Wellness Lounge Backdrop */}
      <section className="relative border-y border-slate-200 py-8 overflow-hidden bg-[#0F172A]">
        <img
          src={ASSET_PATHS.packagesBackdrop}
          alt="Preventive healthcare suite and wellness consultation lounge"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0F172A]/88 via-[#1E293B]/82 to-[#0F172A]/90"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 mb-5 text-white">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Preventive Health Packages</h2>
              <p className="text-sm text-slate-200 mt-1">Comprehensive diagnostic checkups bundled for maximum savings.</p>
            </div>
            <motion.button
              type="button"
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('/packages')}
              className="btn-outline-elevated inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/10 border border-white/25 hover:bg-white/20 rounded-lg whitespace-nowrap shrink-0"
            >
              <span>All packages</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </motion.button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {packages.map((pkg, idx) => {
              const added = isInCart('package', pkg.id);
              return (
                <motion.div
                  key={pkg.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.32, delay: idx * 0.07 }}
                  whileHover={{ y: -4 }}
                  className="bg-[#F8FAFC] rounded-xl border border-slate-200 p-6 flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#16A34A]">
                      {pkg.tests_included_count} Parameters · Report in {pkg.report_time}
                    </div>
                    <h3 className="text-lg font-bold text-[#263238] mt-2">{pkg.name}</h3>
                    <p className="text-sm text-slate-600 mt-2">{pkg.tagline}</p>

                    <ul className="mt-4 space-y-2">
                      {(pkg.highlights || []).slice(0, 4).map((hl) => (
                        <li key={hl} className="flex items-center gap-2 text-xs text-slate-700">
                          <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                          <span>{hl}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-5 mt-6 border-t border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-bold text-[#263238] font-mono tabular-nums">₹{pkg.price}</span>
                        <span className="text-xs text-slate-400 line-through font-mono tabular-nums">₹{pkg.mrp}</span>
                      </div>
                      <span className="text-xs text-slate-500">Free home pickup eligible</span>
                    </div>
                    <motion.button
                      type="button"
                      whileHover={{ y: -1.5, scale: 1.03 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        if (added) {
                          setCartOpen(true);
                        } else {
                          addToCart({
                            itemType: 'package',
                            itemId: pkg.id,
                            name: pkg.name,
                            slug: pkg.slug,
                            price: pkg.price,
                            mrp: pkg.mrp,
                            meta: `${pkg.tests_included_count} parameters`,
                            fastingRequired: Boolean(pkg.fasting_required),
                          });
                        }
                      }}
                      className={`btn-elevated px-4 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                        added
                          ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                          : 'bg-gradient-to-r from-[#E53935] to-[#C62828] text-white'
                      }`}
                    >
                      {added ? 'In Cart' : 'Book Package'}
                    </motion.button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Home Sample Collection & How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-white">
            <FallbackImage
              src={ASSET_PATHS.homeCollection}
              alt="Certified phlebotomist arriving with sterile sample collection kit"
              fallbackTitle="Doorstep Sample Collection"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-7 space-y-5">
            <h2 className="text-2xl font-bold text-[#263238] tracking-tight">
              Home Sample Collection &amp; How It Works
            </h2>
            <p className="text-base text-slate-600 leading-relaxed">
              Book online in under two minutes. Our certified phlebotomist visits your doorstep during your selected slot, barcodes every vacutainer in front of you, and uploads your PDF report directly to your dashboard.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-slate-200 bg-white">
                <span className="text-xs font-mono font-bold text-[#E53935]">01</span>
                <h3 className="text-sm font-bold text-[#263238] mt-1">Select Tests &amp; Slot</h3>
                <p className="text-xs text-slate-600 mt-1">Pick individual blood tests or packages and choose home or lab collection.</p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 bg-white">
                <span className="text-xs font-mono font-bold text-[#E53935]">02</span>
                <h3 className="text-sm font-bold text-[#263238] mt-1">Safe Collection</h3>
                <p className="text-xs text-slate-600 mt-1">Sterile single-use kit with temperature-controlled transport to our lab.</p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 bg-white">
                <span className="text-xs font-mono font-bold text-[#E53935]">03</span>
                <h3 className="text-sm font-bold text-[#263238] mt-1">Download Report</h3>
                <p className="text-xs text-slate-600 mt-1">Track progress live and download your verified clinical PDF online.</p>
              </div>
            </div>
            <div className="flex items-center gap-4 pt-2">
              <img
                src={ASSET_PATHS.specialist}
                alt="Dr. Sunita Sharma, Chief Clinical Pathologist"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
              />
              <div>
                <p className="text-sm font-semibold text-[#263238]">Dr. Sunita Sharma, MD (Pathology)</p>
                <p className="text-xs text-slate-600">Chief Laboratory Director · Quality Verification Lead</p>
              </div>
            </div>
          </div>
        </div>

        {/* Dummy Customer Reviews */}
        <div className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-[#263238] tracking-tight">Customer Reviews</h2>
            <p className="text-xs text-slate-500 mt-1">
              Sample patient testimonials (dummy demonstration reviews for platform preview).
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {DUMMY_REVIEWS.map((rev) => (
              <div key={rev.name} className="p-6 rounded-xl border border-slate-200 bg-white space-y-3">
                <p className="text-sm text-slate-700 leading-relaxed">“{rev.quote}”</p>
                <div className="pt-2 border-t border-slate-100 text-xs">
                  <p className="font-bold text-[#263238]">{rev.name} · {rev.city}</p>
                  <p className="text-slate-500">{rev.testBooked} · Sample Review</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ & Contact */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-2xl font-bold text-[#263238] tracking-tight">Frequently Asked Questions</h2>
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="p-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-[#263238]"
                    >
                      <span>{item.q}</span>
                      {isOpen ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.p
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.18 }}
                          className="text-sm text-slate-600 mt-2.5 leading-relaxed"
                        >
                          {item.a}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>

          <div id="contact" className="lg:col-span-5 p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h2 className="text-xl font-bold text-[#263238]">Contact HealthCheck Labs</h2>
            <p className="text-sm text-slate-600">
              Questions about fasting, home sample pickup slots, or diagnostic reports? Reach our support desk.
            </p>
            <div className="space-y-3 text-sm text-slate-700 pt-1">
              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-[#E53935] mt-1 shrink-0" />
                <div>
                  <p className="font-semibold text-[#263238]">Patient Helpline</p>
                  <p className="text-xs text-slate-600 font-mono">+91 80 4568 9100 (6:00 AM – 9:00 PM)</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[#E53935] mt-1 shrink-0" />
                <div>
                  <p className="font-semibold text-[#263238]">Support Email</p>
                  <p className="text-xs text-slate-600 font-mono">care@healthchecklabs.test</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#E53935] mt-1 shrink-0" />
                <div>
                  <p className="font-semibold text-[#263238]">Central Reference Lab</p>
                  <p className="text-xs text-slate-600">100 Feet Road, Indiranagar, Bengaluru 560038</p>
                </div>
              </div>
            </div>
            <div className="pt-2">
              <motion.button
                type="button"
                whileHover={{ y: -1.5, scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => navigate('/book')}
                className="btn-elevated w-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#263238] to-[#37474F] rounded-lg"
              >
                Schedule Sample Collection
              </motion.button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
