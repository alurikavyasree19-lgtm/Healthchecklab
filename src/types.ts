export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  age: number | null;
  gender: string;
  address: string;
  city: string;
  pincode: string;
  role: 'user' | 'doctor' | 'admin';
  is_active?: number;
  created_at: string;
}

export interface Doctor {
  id: number;
  user_id?: number | null;
  name: string;
  email: string;
  specialty: string;
  hub_city: string;
  phone: string;
  is_active: number;
  has_login?: number;
  login_active?: number;
  dispatched_count?: number;
  consulted_bookings_count?: number;
  reports_count?: number;
}

export interface SavedAddress {
  id: number;
  user_id: number;
  label: string;
  address: string;
  city: string;
  pincode: string;
  landmark: string;
  is_default: number;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  test_count?: number;
}

export interface TestParameter {
  name: string;
  unit: string;
  referenceRange: string;
}

export interface BloodTest {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  name: string;
  slug: string;
  code: string;
  short_description: string;
  description: string;
  sample_type: string;
  fasting_required: number;
  fasting_hours: number;
  report_time: string;
  parameters_count: number;
  parameters: TestParameter[];
  preparation_instructions: string;
  price: number;
  mrp: number;
  image_url?: string;
  is_active: number;
}

export interface HealthPackage {
  id: number;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  tests_included_count: number;
  test_ids: number[];
  highlights: string[];
  included_tests?: Array<{
    id: number;
    name: string;
    slug: string;
    parameters_count: number;
    price: number;
  }>;
  sample_type: string;
  fasting_required: number;
  report_time: string;
  price: number;
  mrp: number;
  is_active: number;
}

export interface TimeSlot {
  id: number;
  slot_label: string;
  start_hour: number;
  max_capacity: number;
  booked_count: number;
  remaining_capacity: number;
  is_available: boolean;
}

export interface CartItem {
  itemType: 'test' | 'package';
  itemId: number;
  name: string;
  slug: string;
  price: number;
  mrp: number;
  quantity: number;
  meta: string;
  fastingRequired: boolean;
}

export interface BookingItem {
  id: number;
  booking_id: number;
  item_type: 'test' | 'package';
  item_id: number;
  item_name: string;
  quantity: number;
  unit_price: number;
  mrp: number;
}

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'sample_collected'
  | 'processing'
  | 'report_ready'
  | 'completed'
  | 'cancelled';

export interface Booking {
  id: number;
  booking_code: string;
  user_id: number;
  patient_name: string;
  patient_age: number;
  patient_gender: string;
  patient_phone: string;
  patient_email?: string;
  collection_type: 'home' | 'lab';
  address: string;
  city: string;
  pincode: string;
  landmark?: string;
  lab_center: string;
  appointment_date: string;
  time_slot_id: number;
  time_slot_label: string;
  subtotal: number;
  home_collection_fee: number;
  discount_amount: number;
  total_amount: number;
  status: BookingStatus;
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded';
  doctor_id?: number | null;
  doctor_name?: string;
  doctor_email?: string;
  doctor_dispatch_status?: 'pending' | 'sent_to_doctor' | 'accepted_by_doctor' | 'sample_collected';
  doctor_dispatched_at?: string;
  notes: string;
  created_at: string;
  updated_at: string;
  items?: BookingItem[];
  report_id?: number | null;
  report_title?: string | null;
  account_name?: string;
  account_email?: string;
}

export interface BiomarkerResult {
  name: string;
  value: string;
  unit: string;
  referenceRange: string;
  flag?: 'Normal' | 'Borderline' | 'High' | 'Low';
}

export interface DiagnosticReport {
  id: number;
  booking_id: number;
  user_id: number;
  booking_code: string;
  patient_name: string;
  patient_age?: number;
  patient_gender?: string;
  appointment_date?: string;
  collection_type?: string;
  title: string;
  summary_notes: string;
  file_path: string;
  cloudinary_url?: string;
  original_filename: string;
  biomarkers: BiomarkerResult[];
  report_status?: string;
  verified_by: string;
  is_available: number;
  uploaded_at: string;
  patient_viewed_at?: string;
  user_email?: string;
  doctor_name?: string;
  doctor_email?: string;
}

export interface AppNotification {
  id: number;
  user_id: number | null;
  title: string;
  message: string;
  type: 'booking' | 'payment' | 'report' | 'system';
  is_read: number;
  created_at: string;
  user_name?: string;
  user_email?: string;
}
