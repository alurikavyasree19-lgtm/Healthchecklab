import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  Clock,
  FlaskConical,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
  Truck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { FallbackImage } from '../components/FallbackImage';
import { ASSET_PATHS, useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { Doctor } from '../types';

const BENCHMARKS = [
  { value: '4–12 hrs', label: 'Same-Day Digital PDF Turnaround' },
  { value: '100%', label: 'Barcoded Cold-Chain Sample Tracking' },
  { value: '99.9%', label: 'Dual-Calibrated Analyzer Precision' },
  { value: '24/7', label: 'Online Patient & Doctor Dispatch Sync' },
];

const WORKFLOW_STEPS = [
  {
    id: 'book',
    code: '01',
    title: 'Select Tests & Suggest Doctor',
    headline: 'Instant booking with doctor-assigned phlebotomy dispatch',
    detail:
      'Choose individual blood panels or preventive packages, pick an open home or lab slot, and select your preferred doctor for sample collection. Upon payment, your patient details dispatch immediately.',
    metric: 'Under 90 sec checkout',
  },
  {
    id: 'collect',
    code: '02',
    title: 'Sterile Doorstep / Hub Draw',
    headline: 'Single-use vacutainers sealed & barcoded in front of you',
    detail:
      'Our certified phlebotomy team opens fresh sterile vacutainer kits at your doorstep or lab center and links each barcode directly to your booking ID before cold-chain transport.',
    metric: '2°C – 8°C cold-chain transit',
  },
  {
    id: 'analyze',
    code: '03',
    title: 'Automated Analyzer QC',
    headline: 'Multi-point internal quality checks on every batch',
    detail:
      'Samples are routed to automated hematology, biochemistry, and chemiluminescence immunoassay analyzers with daily Westgard QC validation to eliminate manual variance.',
    metric: 'Zero manual transcription',
  },
  {
    id: 'report',
    code: '04',
    title: 'Pathologist Sign-Off & PDF',
    headline: 'Clinical review & instant online release',
    detail:
      'Before publication, our MD pathologists audit reference intervals and flagged biomarkers, then release a verified digital PDF directly to your personal HealthCheck Labs portal.',
    metric: 'Verified PDF + live alerts',
  },
];

const PILLARS = [
  {
    icon: FlaskConical,
    accent: 'text-[#E53935]',
    bg: 'bg-red-50',
    title: 'Automated Analyzers',
    desc: 'Calibrated hematology, clinical chemistry, and chemiluminescence immunoassay platforms minimize manual variance.',
  },
  {
    icon: Truck,
    accent: 'text-[#16A34A]',
    bg: 'bg-emerald-50',
    title: 'Cold-Chain Transport',
    desc: 'Temperature-monitored sample carriers preserve biomarker stability from doorstep collection to central processing.',
  },
  {
    icon: ShieldCheck,
    accent: 'text-[#E53935]',
    bg: 'bg-red-50',
    title: '100% Barcoded Tracking',
    desc: 'Every single-use vacutainer tube is barcoded at pickup so you can follow sample milestones live in your portal.',
  },
  {
    icon: Clock,
    accent: 'text-[#16A34A]',
    bg: 'bg-emerald-50',
    title: 'Same-Day PDF Reports',
    desc: 'Most routine blood tests are released within 4 to 12 hours with clear reference intervals and downloadable PDFs.',
  },
];

export function AboutPage() {
  const { navigate } = useApp();
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [doctors, setDoctors] = useState<Doctor[]>([]);

  useEffect(() => {
    apiRequest<{ doctors: Doctor[] }>('/api/doctors')
      .then((res) => setDoctors(res.doctors))
      .catch(() => {});
  }, []);

  const currentStep = WORKFLOW_STEPS[activeStepIdx];

  const contactDesks = [
    {
      title: '24/7 Patient Helpline',
      detail: '+91 80 4568 9100',
      sub: 'Appointments, slot rescheduling & preparation guidance',
      email: 'care@healthchecklabs.test',
      hours: '6:00 AM – 10:00 PM Daily',
    },
    {
      title: 'Home Sample Collection Desk',
      detail: '+91 80 4568 9120',
      sub: 'Live phlebotomist coordination & urgent morning slots',
      email: 'homecollection@healthchecklabs.test',
      hours: '6:00 AM – 8:00 PM Daily',
    },
    {
      title: 'Pathology & Doctor Dispatch Desk',
      detail: '+91 80 4568 9150',
      sub: 'Doctor sample assignment verification & clinical PDF audits',
      email: 'pathology@healthchecklabs.test',
      hours: '8:00 AM – 9:00 PM Daily',
    },
  ];

  const labCenters = [
    {
      name: 'HealthCheck Central Reference Lab',
      address: '100 Feet Road, Indiranagar, Bengaluru 560038',
      phone: '+91 80 4568 9101',
      hours: '6:30 AM – 9:00 PM',
    },
    {
      name: 'HealthCheck Diagnostic Hub — Koramangala',
      address: '80 Feet Road, 4th Block, Koramangala, Bengaluru 560034',
      phone: '+91 80 4568 9102',
      hours: '6:30 AM – 8:30 PM',
    },
    {
      name: 'HealthCheck Express Clinic — Jayanagar',
      address: '11th Main, 3rd Block, Jayanagar, Bengaluru 560011',
      phone: '+91 80 4568 9103',
      hours: '7:00 AM – 8:00 PM',
    },
    {
      name: 'HealthCheck Clinical Center — Whitefield',
      address: 'ITPL Main Road, Brookefield, Whitefield, Bengaluru 560066',
      phone: '+91 80 4568 9104',
      hours: '7:00 AM – 8:30 PM',
    },
  ];

  return (
    <div className="bg-[#F8FAFC] overflow-x-hidden">
      {/* Architectural Full-Bleed Hospital Lab Hero Banner */}
      <section className="relative bg-[#0F172A] border-b border-slate-200 overflow-hidden">
        <img
          src={ASSET_PATHS.aboutLab}
          alt="Clinical pathologists inside HealthCheck Labs diagnostic center"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0F172A]/92 via-[#1E293B]/82 to-[#0F172A]/62"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 lg:py-11 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 space-y-4 text-white"
          >
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#EF5350]">
              About HealthCheck Labs
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.12]">
              Precision Diagnostic Pathology, Engineered Around Patient Trust.
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
              HealthCheck Labs combines automated blood analyzers, barcoded cold-chain doorstep collection, direct doctor dispatch, and pathologist-verified digital PDF reports in one seamless clinical platform.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <motion.button
                type="button"
                whileHover={{ y: -1.5, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => navigate('/tests')}
                className="btn-elevated btn-fluctuate inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg"
              >
                <span>Explore Blood Tests</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => navigate('/packages')}
                className="btn-outline-elevated px-5 py-2.5 text-sm font-semibold text-white bg-white/10 border border-white/25 hover:bg-white/20 backdrop-blur-xs rounded-lg"
              >
                View Health Packages
              </motion.button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <div className="rounded-2xl overflow-hidden border border-white/20 bg-white/10 shadow-xl aspect-[16/9] group">
              <FallbackImage
                src={ASSET_PATHS.heroLab}
                alt="Automated clinical diagnostic laboratory workspace"
                fallbackTitle="HealthCheck Labs Accredited Diagnostic Center"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </div>
          </motion.div>
        </div>

        {/* Clinical Benchmark KPI Strip */}
        <div className="relative z-10 border-t border-white/10 bg-[#0F172A]/85 backdrop-blur-xs text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-2 lg:grid-cols-4 gap-5">
            {BENCHMARKS.map((stat, idx) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                className="space-y-0.5"
              >
                <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
                  {stat.value}
                </p>
                <p className="text-xs text-slate-300">{stat.label}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive 4-Step Clinical Workflow */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-[#E53935]">End-to-End Lab Workflow</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#263238] tracking-tight mt-1">
            From Sample Draw to Verified Report
          </h2>
          <p className="text-sm text-slate-600 mt-1.5">
            Select a stage below to inspect how every blood sample is tracked, dispatched, and validated.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 space-y-2.5">
            {WORKFLOW_STEPS.map((step, idx) => {
              const active = activeStepIdx === idx;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStepIdx(idx)}
                  className={`relative w-full text-left p-4 rounded-xl border transition-colors ${
                    active
                      ? 'border-[#263238] bg-white shadow-xs'
                      : 'border-slate-200 bg-white/70 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="about-workflow-bar"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute left-0 top-3 bottom-3 w-1 rounded-r bg-[#E53935]"
                    />
                  )}
                  <div className="flex items-center justify-between gap-3 pl-2">
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xs font-mono font-bold tabular-nums ${
                          active ? 'text-[#E53935]' : 'text-slate-400'
                        }`}
                      >
                        {step.code}
                      </span>
                      <span className="text-sm font-bold text-[#263238]">{step.title}</span>
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        active ? 'text-[#E53935] translate-x-0.5' : 'text-slate-300'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="h-full rounded-2xl border border-slate-200 bg-white p-7 sm:p-8 shadow-xs flex flex-col justify-between space-y-6"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#E53935]">
                      Stage {currentStep.code}
                    </span>
                    <span className="text-xs font-mono font-semibold text-[#16A34A]">
                      {currentStep.metric}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-[#263238] leading-snug">
                    {currentStep.headline}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {currentStep.detail}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-500">
                    Real-time milestone updates visible in your Patient Dashboard
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/book')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E53935] hover:underline"
                  >
                    <span>Schedule a test</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Quality & Operational Pillars */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 space-y-7">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold text-[#263238] tracking-tight">How We Maintain Clinical Accuracy</h2>
          <p className="text-sm text-slate-600 mt-1.5">
            Every blood and urine sample passes through strict calibration checks, barcoded chain-of-custody verification, and dual clinical review before online publication.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <motion.div
                key={pillar.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                whileHover={{ y: -4 }}
                className="p-6 rounded-xl border border-slate-200 bg-white space-y-3 shadow-xs hover:shadow-md transition-shadow"
              >
                <div className={`w-10 h-10 rounded-lg ${pillar.bg} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${pillar.accent}`} />
                </div>
                <h3 className="text-base font-bold text-[#263238]">{pillar.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{pillar.desc}</p>
              </motion.div>
            );
          })}
        </div>

        {/* Clinical Leadership */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.4 }}
          className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-xs"
        >
          <div className="lg:col-span-5 aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group">
            <FallbackImage
              src={ASSET_PATHS.specialist}
              alt="Dr. Sunita Sharma, Chief Clinical Pathologist at HealthCheck Labs"
              fallbackTitle="Chief Clinical Pathologist"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          </div>
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#16A34A]">
              <Award className="w-4 h-4" />
              <span>Quality &amp; Clinical Governance</span>
            </div>
            <h2 className="text-2xl font-bold text-[#263238]">Led by Experienced Pathologists</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Under the direction of <strong className="text-[#263238]">Dr. Sunita Sharma, MD (Pathology)</strong>, our laboratory team oversees daily internal quality controls, reference-range audits, and digital report sign-off.
            </p>
            <ul className="space-y-2 text-xs text-slate-700 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span>Sterile, single-use phlebotomy kits opened in front of every patient</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span>Transparent MRP comparison with zero hidden diagnostic surcharges</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span>Private patient portal containing only your bookings, reports, and notifications</span>
              </li>
            </ul>
          </div>
        </motion.div>

        {/* HealthCheck Labs Medical & Sample Collection Doctors */}
        {doctors.length > 0 && (
          <div className="space-y-5 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#E53935]">Clinical Panel</p>
                <h2 className="text-2xl font-bold text-[#263238] tracking-tight mt-1">
                  Sample Collection &amp; Diagnostic Doctors
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  You can suggest any of these physicians during checkout for sample collection and clinical dispatch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/tests')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#E53935] hover:underline whitespace-nowrap shrink-0"
              >
                <span>Book a test with our team</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {doctors.map((doc, idx) => (
                <motion.div
                  key={doc.id}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: idx * 0.05 }}
                  whileHover={{ y: -3 }}
                  className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="p-2 rounded-lg bg-slate-100 text-[#263238] shrink-0">
                        <Stethoscope className="w-4 h-4 text-[#E53935]" />
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {doc.hub_city}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#263238]">{doc.name}</h3>
                      <p className="text-xs font-medium text-[#16A34A] mt-0.5">{doc.specialty}</p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-500 truncate">{doc.email}</span>
                    <button
                      type="button"
                      onClick={() => navigate('/tests')}
                      className="font-semibold text-[#E53935] hover:underline whitespace-nowrap shrink-0"
                    >
                      Book →
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* Contact Directory & Diagnostic Lab Locations List */}
        <section id="contact-directory" className="pt-2 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#E53935]">Contact Directory</p>
              <h2 className="text-2xl font-bold text-[#263238] tracking-tight mt-1">
                Support Desks &amp; Diagnostic Lab Locations
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Reach our patient helpline, home sample dispatch coordinators, or visit any HealthCheck Labs center directly.
              </p>
            </div>
            <motion.button
              type="button"
              whileHover={{ y: -1.5, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('/book')}
              className="btn-elevated btn-fluctuate inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] rounded-lg whitespace-nowrap shrink-0"
            >
              <span>Schedule Sample Collection</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </motion.button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {contactDesks.map((desk) => (
              <div
                key={desk.title}
                className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2.5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#E53935]">
                  <Phone className="w-3.5 h-3.5" />
                  <span>{desk.hours}</span>
                </div>
                <h3 className="text-base font-bold text-[#263238]">{desk.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{desk.sub}</p>
                <div className="pt-2 border-t border-slate-100 space-y-1 text-xs">
                  <p className="font-mono font-bold text-[#263238]">{desk.detail}</p>
                  <p className="inline-flex items-center gap-1.5 font-mono text-slate-500">
                    <Mail className="w-3.5 h-3.5 text-[#E53935]" />
                    <span>{desk.email}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-xs divide-y divide-slate-200">
            {labCenters.map((center) => (
              <div
                key={center.name}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#E53935] shrink-0" />
                    <h3 className="text-sm font-bold text-[#263238]">{center.name}</h3>
                  </div>
                  <p className="text-xs text-slate-600 pl-6">{center.address}</p>
                </div>
                <div className="flex flex-wrap items-center gap-4 pl-6 sm:pl-0 shrink-0 text-xs">
                  <span className="font-mono text-slate-700">{center.phone}</span>
                  <span className="text-slate-500">{center.hours}</span>
                  <button
                    type="button"
                    onClick={() => navigate('/book')}
                    className="btn-outline-elevated px-3 py-1.5 text-xs font-semibold text-[#263238] border border-slate-200 bg-white hover:bg-slate-50 rounded-lg"
                  >
                    Book Visit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </section>
    </div>
  );
}
