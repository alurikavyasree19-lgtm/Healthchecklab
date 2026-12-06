import { Building2, Calendar, Clock, Home, Minus, Plus, Stethoscope, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { Booking, Doctor, SavedAddress, TimeSlot } from '../types';
import { LoginPage } from './AuthPages';

const LAB_CENTERS = [
  'HealthCheck Central Lab — Indiranagar 100ft Rd, Bengaluru',
  'HealthCheck Diagnostic Hub — Koramangala 4th Block, Bengaluru',
  'HealthCheck Express Clinic — Jayanagar 3rd Block, Bengaluru',
  'HealthCheck Clinical Center — Whitefield ITPL Main Rd, Bengaluru',
];

export function BookingFlowPage() {
  const {
    user,
    cart,
    updateCartQuantity,
    removeFromCart,
    cartSubtotal,
    cartSavings,
    navigate,
    showToast,
  } = useApp();

  const [collectionType, setCollectionType] = useState<'home' | 'lab'>('home');
  const [appointmentDate, setAppointmentDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 86400000);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);

  const [patientName, setPatientName] = useState(user?.name || '');
  const [patientAge, setPatientAge] = useState(String(user?.age || '29'));
  const [patientGender, setPatientGender] = useState<'Male' | 'Female' | 'Other'>(
    user?.gender === 'Male' || user?.gender === 'Other' ? user.gender : 'Female'
  );
  const [patientPhone, setPatientPhone] = useState(user?.phone || '');
  const [patientEmail, setPatientEmail] = useState(user?.email || '');
  const [address, setAddress] = useState(user?.address || '');
  const [city, setCity] = useState(user?.city || 'Bengaluru');
  const [pincode, setPincode] = useState(user?.pincode || '');
  const [landmark, setLandmark] = useState('');
  const [labCenter, setLabCenter] = useState(LAB_CENTERS[0]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [suggestedDoctorName, setSuggestedDoctorName] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ doctors: Doctor[] }>('/api/doctors')
      .then((res) => {
        setDoctors(res.doctors);
        if (res.doctors.length > 0) {
          setSelectedDoctorId((prev) => prev || String(res.doctors[0].id));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      setPatientName((prev) => prev || user.name);
      setPatientAge((prev) => prev || String(user.age || 29));
      setPatientPhone((prev) => prev || user.phone || '');
      setPatientEmail((prev) => prev || user.email || '');
      setAddress((prev) => prev || user.address || '');
      setCity((prev) => prev || user.city || 'Bengaluru');
      setPincode((prev) => prev || user.pincode || '');

      apiRequest<{ addresses: SavedAddress[] }>('/api/addresses')
        .then((res) => setSavedAddresses(res.addresses))
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    setSlotsLoading(true);
    apiRequest<{ slots: TimeSlot[] }>(
      `/api/slots?date=${encodeURIComponent(appointmentDate)}&type=${collectionType}`
    )
      .then((res) => {
        if (!active) return;
        setSlots(res.slots);
        const firstAvailable = res.slots.find((s) => s.is_available);
        setSelectedSlotId((prev) => {
          if (prev && res.slots.some((s) => s.id === prev && s.is_available)) return prev;
          return firstAvailable ? firstAvailable.id : null;
        });
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [appointmentDate, collectionType]);

  const dateChoices = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(Date.now() + i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
      return { iso, label };
    });
  }, []);

  if (!user) {
    return (
      <div>
        <div className="max-w-md mx-auto px-4 pt-8 text-center">
          <p className="text-sm font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
            Sign in or use the instant demo customer option to schedule your diagnostic appointment.
          </p>
        </div>
        <LoginPage redirectAfter="/book" />
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#263238]">Your booking cart is empty</h1>
        <p className="text-sm text-slate-600">
          Select blood tests or a preventive health package first to pick a date and time slot.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/tests')}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#E53935] hover:bg-[#C62828] rounded-lg"
          >
            Browse Blood Tests
          </button>
          <button
            type="button"
            onClick={() => navigate('/packages')}
            className="px-5 py-2.5 text-sm font-semibold text-[#263238] border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            View Packages
          </button>
        </div>
      </div>
    );
  }

  const homeFee = collectionType === 'home' && cartSubtotal < 999 ? 149 : 0;
  const totalPayable = cartSubtotal + homeFee;
  const hasFastingTest = cart.some((c) => c.fastingRequired);

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedSlotId) {
      setError('Please choose an available time slot.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((c) => ({ itemType: c.itemType, itemId: c.itemId, quantity: c.quantity })),
          patientName,
          patientAge: Number(patientAge),
          patientGender,
          patientPhone,
          patientEmail,
          collectionType,
          address: collectionType === 'home' ? address : '',
          city: collectionType === 'home' ? city : '',
          pincode: collectionType === 'home' ? pincode : '',
          landmark: collectionType === 'home' ? landmark : '',
          labCenter: collectionType === 'lab' ? labCenter : '',
          appointmentDate,
          timeSlotId: selectedSlotId,
          doctorId:
            selectedDoctorId && selectedDoctorId !== 'custom' ? Number(selectedDoctorId) : null,
          suggestedDoctorName:
            selectedDoctorId === 'custom' ? suggestedDoctorName.trim() : '',
          notes,
        }),
      });
      showToast(`Appointment ${res.booking.booking_code} reserved. Proceed to payment.`, 'success');
      navigate(`/payment/${res.booking.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="border-b border-slate-200 pb-4 mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#263238] tracking-tight">Schedule Diagnostic Appointment</h1>
        <p className="text-sm text-slate-600 mt-1">
          Choose Home Sample Collection or Visit Laboratory, pick an open slot, and verify patient details.
        </p>
      </div>

      <form onSubmit={handleSubmitBooking} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {error && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm font-medium text-red-800">
              {error}
            </div>
          )}

          {/* 1. Collection Method */}
          <section className="p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h2 className="text-lg font-bold text-[#263238]">1. Collection Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setCollectionType('home')}
                className={`p-4 rounded-xl border text-left transition-colors ${
                  collectionType === 'home'
                    ? 'border-[#E53935] bg-[#E53935]/5'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 font-semibold text-[#263238] text-sm">
                  <Home className="w-4 h-4 text-[#E53935]" />
                  <span>Home Sample Collection</span>
                </div>
                <p className="text-xs text-slate-600 mt-1.5">
                  Certified phlebotomist visits your doorstep. {cartSubtotal >= 999 ? 'Free on this order.' : '₹149 fee.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setCollectionType('lab')}
                className={`p-4 rounded-xl border text-left transition-colors ${
                  collectionType === 'lab'
                    ? 'border-[#E53935] bg-[#E53935]/5'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 font-semibold text-[#263238] text-sm">
                  <Building2 className="w-4 h-4 text-[#16A34A]" />
                  <span>Visit Laboratory</span>
                </div>
                <p className="text-xs text-slate-600 mt-1.5">
                  Walk into a nearby HealthCheck Labs center with zero collection fee.
                </p>
              </button>
            </div>

            {collectionType === 'home' ? (
              <div className="space-y-4 pt-2">
                {savedAddresses.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-600">Use a Saved Address</p>
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.map((sa) => (
                        <button
                          key={sa.id}
                          type="button"
                          onClick={() => {
                            setAddress(sa.address);
                            setCity(sa.city);
                            setPincode(sa.pincode);
                            setLandmark(sa.landmark || '');
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-[#F8FAFC] hover:border-[#263238]"
                        >
                          {sa.label}: {sa.address.slice(0, 28)}...
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Address *</label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House/Flat No, Building, Street"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">City *</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pincode *</label>
                    <input
                      type="text"
                      required
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="560038"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238] font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Landmark</label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Near Metro Pillar / Park"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="pt-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Select Laboratory Center *</label>
                <select
                  value={labCenter}
                  onChange={(e) => setLabCenter(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238] bg-white"
                >
                  {LAB_CENTERS.map((center) => (
                    <option key={center} value={center}>
                      {center}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          {/* 2. Date & Time Slot */}
          <section className="p-6 rounded-xl border border-slate-200 bg-white space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#263238] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#E53935]" />
                <span>2. Select Date &amp; Time Slot</span>
              </h2>
              <input
                type="date"
                value={appointmentDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setAppointmentDate(e.target.value)}
                aria-label="Choose appointment date"
                className="px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {dateChoices.map((dc) => (
                <button
                  key={dc.iso}
                  type="button"
                  onClick={() => setAppointmentDate(dc.iso)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    appointmentDate === dc.iso
                      ? 'bg-[#263238] text-white border-[#263238]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {dc.label}
                </button>
              ))}
            </div>

            {hasFastingTest && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                Your selection includes a fasting test. Early morning slots (6:30 AM – 9:30 AM) are recommended. Verify fasting guidance with your diagnostic provider.
              </p>
            )}

            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 mb-3">
                <Clock className="w-3.5 h-3.5" />
                <span>Available Time Slots</span>
              </div>
              {slotsLoading ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="h-14 rounded-lg bg-slate-50 border border-slate-200 animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  {slots.map((slot) => {
                    const selected = selectedSlotId === slot.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={!slot.is_available}
                        onClick={() => setSelectedSlotId(slot.id)}
                        className={`p-3 rounded-lg border text-left transition-colors ${
                          !slot.is_available
                            ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                            : selected
                            ? 'bg-[#E53935]/10 border-[#E53935] text-[#263238]'
                            : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                        }`}
                      >
                        <div className="text-xs font-semibold font-mono tabular-nums">{slot.slot_label}</div>
                        <div className="text-[11px] mt-1 text-slate-500 tabular-nums">
                          {slot.is_available ? `${slot.remaining_capacity} slots open` : 'Unavailable'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 3. Patient Details */}
          <section className="p-6 rounded-xl border border-slate-200 bg-white space-y-4">
            <h2 className="text-lg font-bold text-[#263238]">3. Patient Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Patient Full Name *</label>
                <input
                  type="text"
                  required
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Patient Email *</label>
                <input
                  type="email"
                  required
                  value={patientEmail}
                  onChange={(e) => setPatientEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Contact Phone *</label>
                <input
                  type="tel"
                  required
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238] font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Age (Years) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={120}
                    value={patientAge}
                    onChange={(e) => setPatientAge(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Gender *</label>
                  <select
                    value={patientGender}
                    onChange={(e) => setPatientGender(e.target.value as 'Male' | 'Female' | 'Other')}
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238] bg-white"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5" htmlFor="suggested-doctor-select">
                  <Stethoscope className="w-3.5 h-3.5 text-[#E53935]" />
                  <span>Suggested Doctor for Blood Sample Collection</span>
                </label>
                <select
                  id="suggested-doctor-select"
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238] bg-white"
                >
                  <option value="">Auto-assign Available Lab Doctor</option>
                  {doctors.map((doc) => (
                    <option key={doc.id} value={String(doc.id)}>
                      {doc.name} — {doc.specialty} ({doc.hub_city})
                    </option>
                  ))}
                  <option value="custom">Suggest another referring doctor...</option>
                </select>
                {selectedDoctorId === 'custom' && (
                  <input
                    type="text"
                    value={suggestedDoctorName}
                    onChange={(e) => setSuggestedDoctorName(e.target.value)}
                    placeholder="Enter referring doctor name (e.g. Dr. Kavitha Rao)"
                    className="mt-2.5 w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                  />
                )}
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Once payment is completed, your patient profile, slot, and sample details are automatically dispatched to this doctor and tracked in the Lab Admin Console.
                </p>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Special Instructions (Optional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Gate code, senior citizen priority, or physician note"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#263238]"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Booking Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <h2 className="text-lg font-bold text-[#263238]">Booking Summary</h2>

          <ul className="divide-y divide-slate-100">
            {cart.map((item) => (
              <li key={`${item.itemType}-${item.itemId}`} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#263238] truncate">{item.name}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(item.itemType, item.itemId, -1)}
                      className="p-1 border border-slate-200 rounded text-slate-600"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-mono tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(item.itemType, item.itemId, 1)}
                      className="p-1 border border-slate-200 rounded text-slate-600"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-semibold text-[#263238] font-mono tabular-nums">
                    ₹{item.price * item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.itemType, item.itemId)}
                    className="text-slate-400 hover:text-[#E53935] p-1"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="border-t border-slate-200 pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">₹{cartSubtotal}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>{collectionType === 'home' ? 'Home Sample Collection' : 'Lab Visit Fee'}</span>
              <span className="font-mono tabular-nums">{homeFee === 0 ? 'Free' : `₹${homeFee}`}</span>
            </div>
            {cartSavings > 0 && (
              <div className="flex justify-between text-[#16A34A] text-xs font-medium">
                <span>Discount Savings</span>
                <span className="font-mono tabular-nums">-₹{cartSavings}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-[#263238] pt-2 border-t border-slate-200">
              <span>Total Payable</span>
              <span className="font-mono tabular-nums">₹{totalPayable}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedSlotId}
            className="btn-elevated btn-fluctuate w-full py-3 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#E53935] to-[#C62828] disabled:opacity-60 rounded-lg"
          >
            {submitting ? 'Reserving Slot...' : 'Proceed to Payment'}
          </button>
        </aside>
      </form>
    </div>
  );
}
