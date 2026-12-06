import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const IS_VERCEL = Boolean(process.env.VERCEL);
const BASE_WRITABLE_DIR = IS_VERCEL ? '/tmp/healthcheck-labs' : process.cwd();
const DATA_DIR = path.resolve(BASE_WRITABLE_DIR, 'data');
export const UPLOADS_DIR = path.resolve(BASE_WRITABLE_DIR, 'uploads', 'reports');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'diagnostics.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

let databaseInitialized = false;

function ensureColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initDatabase() {
  if (databaseInitialized) return;
  databaseInitialized = true;
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT DEFAULT '',
      age INTEGER,
      gender TEXT DEFAULT '',
      address TEXT DEFAULT '',
      city TEXT DEFAULT '',
      pincode TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'doctor', 'admin')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS doctors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      specialty TEXT NOT NULL,
      hub_city TEXT NOT NULL DEFAULT 'Bengaluru',
      phone TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      label TEXT NOT NULL DEFAULT 'Home',
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      pincode TEXT NOT NULL,
      landmark TEXT NOT NULL DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      sample_type TEXT NOT NULL,
      fasting_required INTEGER NOT NULL DEFAULT 0,
      fasting_hours INTEGER NOT NULL DEFAULT 0,
      report_time TEXT NOT NULL,
      parameters_count INTEGER NOT NULL DEFAULT 1,
      parameters_json TEXT NOT NULL DEFAULT '[]',
      preparation_instructions TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL,
      mrp REAL NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS health_packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL,
      tests_included_count INTEGER NOT NULL DEFAULT 1,
      test_ids_json TEXT NOT NULL DEFAULT '[]',
      highlights_json TEXT NOT NULL DEFAULT '[]',
      sample_type TEXT NOT NULL,
      fasting_required INTEGER NOT NULL DEFAULT 1,
      report_time TEXT NOT NULL,
      price REAL NOT NULL,
      mrp REAL NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS time_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slot_label TEXT NOT NULL UNIQUE,
      start_hour INTEGER NOT NULL,
      max_capacity INTEGER NOT NULL DEFAULT 6,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      patient_name TEXT NOT NULL,
      patient_age INTEGER NOT NULL,
      patient_gender TEXT NOT NULL,
      patient_phone TEXT NOT NULL,
      patient_email TEXT NOT NULL DEFAULT '',
      collection_type TEXT NOT NULL CHECK(collection_type IN ('home', 'lab')),
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      pincode TEXT NOT NULL DEFAULT '',
      landmark TEXT NOT NULL DEFAULT '',
      lab_center TEXT NOT NULL DEFAULT '',
      appointment_date TEXT NOT NULL,
      time_slot_id INTEGER NOT NULL,
      time_slot_label TEXT NOT NULL,
      subtotal REAL NOT NULL,
      home_collection_fee REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed', 'sample_collected', 'processing', 'report_ready', 'completed', 'cancelled')),
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending', 'paid', 'failed', 'refunded')),
      doctor_id INTEGER,
      doctor_name TEXT NOT NULL DEFAULT '',
      doctor_email TEXT NOT NULL DEFAULT '',
      doctor_dispatch_status TEXT NOT NULL DEFAULT 'pending',
      doctor_dispatched_at TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (time_slot_id) REFERENCES time_slots(id)
    );

    CREATE TABLE IF NOT EXISTS booking_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL,
      item_type TEXT NOT NULL CHECK(item_type IN ('test', 'package')),
      item_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL,
      mrp REAL NOT NULL,
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      razorpay_order_id TEXT NOT NULL,
      razorpay_payment_id TEXT DEFAULT '',
      razorpay_signature TEXT DEFAULT '',
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      method TEXT NOT NULL DEFAULT 'razorpay_test',
      status TEXT NOT NULL DEFAULT 'created' CHECK(status IN ('created', 'captured', 'failed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      summary_notes TEXT NOT NULL DEFAULT '',
      file_path TEXT DEFAULT '',
      cloudinary_url TEXT DEFAULT '',
      original_filename TEXT DEFAULT '',
      biomarkers_json TEXT NOT NULL DEFAULT '[]',
      report_status TEXT NOT NULL DEFAULT 'published',
      verified_by TEXT NOT NULL DEFAULT 'Dr. Sunita Sharma, MD (Pathology)',
      is_available INTEGER NOT NULL DEFAULT 1,
      patient_viewed_at TEXT NOT NULL DEFAULT '',
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'system' CHECK(type IN ('booking', 'payment', 'report', 'system')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Safe schema upgrades for existing databases
  ensureColumn('users', 'is_active', 'INTEGER NOT NULL DEFAULT 1');

  const usersSqlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get() as { sql?: string } | undefined;
  if (usersSqlRow?.sql && !usersSqlRow.sql.includes("'doctor'")) {
    db.pragma('foreign_keys = OFF');
    const migrateUsers = db.transaction(() => {
      db.exec(`
        DROP TABLE IF EXISTS users_new;
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          phone TEXT DEFAULT '',
          age INTEGER,
          gender TEXT DEFAULT '',
          address TEXT DEFAULT '',
          city TEXT DEFAULT '',
          pincode TEXT DEFAULT '',
          role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'doctor', 'admin')),
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO users_new (id, name, email, password_hash, phone, age, gender, address, city, pincode, role, is_active, created_at)
        SELECT id, name, email, password_hash, phone, age, gender, address, city, pincode, role, COALESCE(is_active, 1), created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
    });
    migrateUsers();
    db.pragma('foreign_keys = ON');
  }

  ensureColumn('bookings', 'patient_email', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('bookings', 'landmark', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('bookings', 'doctor_id', 'INTEGER');
  ensureColumn('bookings', 'doctor_name', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('bookings', 'doctor_email', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('bookings', 'doctor_dispatch_status', "TEXT NOT NULL DEFAULT 'pending'");
  ensureColumn('bookings', 'doctor_dispatched_at', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('booking_items', 'quantity', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('reports', 'cloudinary_url', "TEXT DEFAULT ''");
  ensureColumn('reports', 'report_status', "TEXT NOT NULL DEFAULT 'published'");
  ensureColumn('reports', 'patient_viewed_at', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('tests', 'image_url', "TEXT NOT NULL DEFAULT ''");

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_doctor_id ON bookings(doctor_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_slot_lookup ON bookings(appointment_date, time_slot_id, collection_type, status);
    CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
    CREATE INDEX IF NOT EXISTS idx_booking_items_booking_id ON booking_items(booking_id);
    CREATE INDEX IF NOT EXISTS idx_payments_booking_order ON payments(booking_id, razorpay_order_id);
    CREATE INDEX IF NOT EXISTS idx_reports_booking_avail ON reports(booking_id, is_available);
    CREATE INDEX IF NOT EXISTS idx_reports_user_avail ON reports(user_id, is_available);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at);
    CREATE INDEX IF NOT EXISTS idx_addresses_user_id ON addresses(user_id);
  `);

  seedCatalogAndPackages();
  seedDoctorsCatalog();
  seedDemoCustomerAccounts();
  seedDefaultResultScenarios();
}

function seedCatalogAndPackages() {
  const categories = [
    ['Hematology & CBC', 'hematology-cbc', 'Complete blood counts, hemoglobin, platelet & infection markers.', 1],
    ['Diabetes & Metabolic', 'diabetes-metabolic', 'Glycemic monitoring, fasting glucose, HbA1c & insulin panels.', 2],
    ['Thyroid & Hormones', 'thyroid-hormones', 'Comprehensive thyroid function (T3, T4, TSH) & endocrine checks.', 3],
    ['Heart & Lipid Profile', 'heart-lipid', 'Cholesterol sub-fractions, triglycerides, and cardiac inflammation.', 4],
    ['Liver & Kidney Function', 'liver-kidney', 'Hepatic enzymes, bilirubin, renal filtration, and electrolytes.', 5],
    ['Vitamins & Immunity', 'vitamins-immunity', 'Essential micronutrients, Vitamin D, B12, iron stores & CRP.', 6],
  ];

  const insertCat = db.prepare(
    'INSERT OR IGNORE INTO categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?)'
  );
  const getCat = db.prepare('SELECT id FROM categories WHERE slug = ?');

  const testsData = [
    {
      cat: 'hematology-cbc',
      name: 'Complete Blood Count (CBC)',
      slug: 'complete-blood-count-cbc',
      code: 'HC-CBC-01',
      short: 'Evaluates red blood cells, white blood cells, hemoglobin, and platelets.',
      desc: 'Foundational hematology screen used to evaluate anemia, infection markers, immune cell balance, and platelet count through automated cell analysis.',
      sample: 'EDTA Whole Blood (3 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '6 hours',
      count: 8,
      params: [
        { name: 'Hemoglobin (Hb)', unit: 'g/dL', referenceRange: '12.0 - 15.5' },
        { name: 'Total RBC Count', unit: 'million/mcL', referenceRange: '4.1 - 5.5' },
        { name: 'Total Leukocyte Count (WBC)', unit: 'cells/mcL', referenceRange: '4,000 - 11,000' },
        { name: 'Platelet Count', unit: 'lakhs/mcL', referenceRange: '1.50 - 4.50' },
        { name: 'Hematocrit (PCV)', unit: '%', referenceRange: '36.0 - 46.0' },
        { name: 'MCV', unit: 'fL', referenceRange: '80.0 - 100.0' },
        { name: 'Neutrophils', unit: '%', referenceRange: '40 - 75' },
        { name: 'Lymphocytes', unit: '%', referenceRange: '20 - 45' },
      ],
      prep: 'No fasting required. Stay well-hydrated prior to sample collection. Preparation instructions must be verified with a qualified diagnostic provider.',
      price: 349,
      mrp: 550,
    },
    {
      cat: 'diabetes-metabolic',
      name: 'Blood Sugar Test (Random)',
      slug: 'blood-sugar-test-random',
      code: 'HC-RBS-02',
      short: 'Measures current blood glucose level at any time of the day without fasting.',
      desc: 'Quick capillary or venous plasma glucose measurement used for immediate blood sugar screening regardless of last meal timing.',
      sample: 'Fluoride Plasma (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '4 hours',
      count: 1,
      params: [{ name: 'Glucose - Random', unit: 'mg/dL', referenceRange: '70 - 140' }],
      prep: 'No fasting required. Note the time of your last meal for clinical context. Verify with your diagnostic provider.',
      price: 129,
      mrp: 220,
    },
    {
      cat: 'diabetes-metabolic',
      name: 'Fasting Blood Sugar (FBS)',
      slug: 'fasting-blood-sugar-fbs',
      code: 'HC-FBS-03',
      short: 'Checks baseline glucose concentration after an 8 to 10 hour overnight fast.',
      desc: 'Measures blood glucose following an overnight fast to screen for impaired fasting glucose, hypoglycemia, and diabetes.',
      sample: 'Fluoride Plasma (2 mL)',
      fasting: 1,
      fastingHours: 8,
      tat: '4 hours',
      count: 1,
      params: [{ name: 'Glucose - Fasting', unit: 'mg/dL', referenceRange: '70 - 99' }],
      prep: '8 to 10 hours overnight fasting required. Only plain water is permitted. Verify preparation instructions with a qualified diagnostic provider.',
      price: 149,
      mrp: 250,
    },
    {
      cat: 'diabetes-metabolic',
      name: 'HbA1c (Glycosylated Hemoglobin)',
      slug: 'hba1c-glycosylated-hemoglobin',
      code: 'HC-HBA-04',
      short: 'Measures average blood glucose levels over the past 2 to 3 months.',
      desc: 'HPLC diagnostic test for assessing prediabetes, diabetes, and long-term glycemic control without daily meal fluctuations.',
      sample: 'EDTA Whole Blood (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '8 hours',
      count: 2,
      params: [
        { name: 'HbA1c', unit: '%', referenceRange: '4.0 - 5.6' },
        { name: 'Estimated Average Glucose (eAG)', unit: 'mg/dL', referenceRange: '< 117' },
      ],
      prep: 'No fasting required. Verify with your healthcare provider if you have hemoglobin variants.',
      price: 399,
      mrp: 620,
    },
    {
      cat: 'thyroid-hormones',
      name: 'Thyroid Profile (T3, T4, TSH)',
      slug: 'thyroid-profile-total',
      code: 'HC-THY-05',
      short: 'Measures T3, T4, and Thyroid Stimulating Hormone for thyroid balance.',
      desc: 'Comprehensive endocrine screen evaluating hypothyroidism, hyperthyroidism, fatigue, and thyroid hormone dosage monitoring.',
      sample: 'Serum (3 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '8 hours',
      count: 3,
      params: [
        { name: 'Total Triiodothyronine (T3)', unit: 'ng/dL', referenceRange: '80 - 200' },
        { name: 'Total Thyroxine (T4)', unit: 'mcg/dL', referenceRange: '4.5 - 12.5' },
        { name: 'Ultrasensitive TSH', unit: 'uIU/mL', referenceRange: '0.40 - 4.20' },
      ],
      prep: 'No fasting required. Collect sample prior to morning thyroid dose if advised by your provider.',
      price: 499,
      mrp: 850,
    },
    {
      cat: 'vitamins-immunity',
      name: 'Vitamin D (25-Hydroxy)',
      slug: 'vitamin-d-25-hydroxy',
      code: 'HC-VITD-06',
      short: 'Quantifies serum 25(OH)D levels for bone strength and immune health.',
      desc: 'Immunoassay measuring Vitamin D2 and D3 stores to identify deficiency associated with fatigue, muscle weakness, and bone density loss.',
      sample: 'Serum (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '12 hours',
      count: 1,
      params: [{ name: '25-Hydroxy Vitamin D', unit: 'ng/mL', referenceRange: '30 - 100' }],
      prep: 'No fasting required. Verify supplement pause instructions with a qualified provider.',
      price: 899,
      mrp: 1599,
    },
    {
      cat: 'vitamins-immunity',
      name: 'Vitamin B12 (Cyanocobalamin)',
      slug: 'vitamin-b12',
      code: 'HC-B12-07',
      short: 'Evaluates Vitamin B12 stores essential for nerve function and RBC synthesis.',
      desc: 'Screens for Vitamin B12 deficiency linked to tingling sensations, fatigue, memory difficulty, and megaloblastic anemia.',
      sample: 'Serum (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '12 hours',
      count: 1,
      params: [{ name: 'Vitamin B12', unit: 'pg/mL', referenceRange: '211 - 911' }],
      prep: 'No fasting required. Inform the phlebotomist if taking recent B12 injections or oral supplements.',
      price: 749,
      mrp: 1299,
    },
    {
      cat: 'heart-lipid',
      name: 'Lipid Profile',
      slug: 'lipid-profile-comprehensive',
      code: 'HC-LIP-08',
      short: 'Complete cholesterol panel assessing Total, HDL, LDL, and Triglycerides.',
      desc: 'Evaluates cholesterol sub-fractions and atherogenic ratios to screen cardiovascular and metabolic lipid risk.',
      sample: 'Serum (3 mL)',
      fasting: 1,
      fastingHours: 10,
      tat: '10 hours',
      count: 6,
      params: [
        { name: 'Total Cholesterol', unit: 'mg/dL', referenceRange: '< 200' },
        { name: 'Triglycerides', unit: 'mg/dL', referenceRange: '< 150' },
        { name: 'HDL Cholesterol', unit: 'mg/dL', referenceRange: '> 40' },
        { name: 'LDL Cholesterol', unit: 'mg/dL', referenceRange: '< 100' },
        { name: 'VLDL Cholesterol', unit: 'mg/dL', referenceRange: '5 - 30' },
        { name: 'Total Chol / HDL Ratio', unit: 'Ratio', referenceRange: '< 4.5' },
      ],
      prep: '10 to 12 hours overnight fasting required. Avoid alcohol for 24 hours prior. Verify fasting needs with your provider.',
      price: 599,
      mrp: 980,
    },
    {
      cat: 'liver-kidney',
      name: 'Liver Function Test (LFT)',
      slug: 'liver-function-test-lft',
      code: 'HC-LFT-09',
      short: 'Assesses liver enzymes (SGOT, SGPT), bilirubin, and serum proteins.',
      desc: 'Measures hepatic enzymes, bilirubin fractions, alkaline phosphatase, albumin, and globulin to screen liver health.',
      sample: 'Serum (3 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '10 hours',
      count: 7,
      params: [
        { name: 'Bilirubin Total', unit: 'mg/dL', referenceRange: '0.2 - 1.2' },
        { name: 'Bilirubin Direct', unit: 'mg/dL', referenceRange: '0.0 - 0.3' },
        { name: 'SGOT (AST)', unit: 'U/L', referenceRange: '10 - 40' },
        { name: 'SGPT (ALT)', unit: 'U/L', referenceRange: '10 - 45' },
        { name: 'Alkaline Phosphatase', unit: 'U/L', referenceRange: '40 - 130' },
        { name: 'Total Protein', unit: 'g/dL', referenceRange: '6.4 - 8.3' },
        { name: 'Serum Albumin', unit: 'g/dL', referenceRange: '3.5 - 5.2' },
      ],
      prep: 'No strict fasting required; avoid heavy meals 4 hours prior. Verify with a diagnostic provider.',
      price: 649,
      mrp: 1100,
    },
    {
      cat: 'liver-kidney',
      name: 'Kidney Function Test (KFT)',
      slug: 'kidney-function-test-kft',
      code: 'HC-KFT-10',
      short: 'Measures creatinine, urea, uric acid, eGFR, and essential electrolytes.',
      desc: 'Evaluates renal filtration efficiency and electrolyte balance (Sodium, Potassium, Chloride) to monitor kidney function.',
      sample: 'Serum (3 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '10 hours',
      count: 7,
      params: [
        { name: 'Serum Creatinine', unit: 'mg/dL', referenceRange: '0.6 - 1.2' },
        { name: 'Blood Urea', unit: 'mg/dL', referenceRange: '15 - 40' },
        { name: 'Uric Acid', unit: 'mg/dL', referenceRange: '3.4 - 7.0' },
        { name: 'eGFR', unit: 'mL/min/1.73m2', referenceRange: '> 90' },
        { name: 'Sodium', unit: 'mmol/L', referenceRange: '136 - 145' },
        { name: 'Potassium', unit: 'mmol/L', referenceRange: '3.5 - 5.1' },
        { name: 'Chloride', unit: 'mmol/L', referenceRange: '98 - 107' },
      ],
      prep: 'No fasting required. Stay hydrated prior to sample collection.',
      price: 699,
      mrp: 1200,
    },
    {
      cat: 'liver-kidney',
      name: 'Complete Urine Examination',
      slug: 'complete-urine-examination',
      code: 'HC-CUE-11',
      short: 'Physical, chemical, and microscopic urine evaluation for UTIs and renal health.',
      desc: 'Screens for urinary tract infections, proteinuria, glucose in urine, crystals, and cellular sediments.',
      sample: 'Clean-Catch Midstream Urine (20 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '6 hours',
      count: 6,
      params: [
        { name: 'pH', unit: '', referenceRange: '4.5 - 8.0' },
        { name: 'Specific Gravity', unit: '', referenceRange: '1.005 - 1.030' },
        { name: 'Urine Protein', unit: '', referenceRange: 'Absent' },
        { name: 'Urine Glucose', unit: '', referenceRange: 'Absent' },
        { name: 'Pus Cells (WBC)', unit: '/hpf', referenceRange: '0 - 5' },
        { name: 'Red Blood Cells', unit: '/hpf', referenceRange: '0 - 2' },
      ],
      prep: 'Collect a clean midstream sample in the sterile container provided.',
      price: 199,
      mrp: 350,
    },
    {
      cat: 'vitamins-immunity',
      name: 'Iron Studies (Iron, TIBC, Ferritin)',
      slug: 'iron-studies-panel',
      code: 'HC-IRN-12',
      short: 'Assesses circulating iron, transferrin saturation, and ferritin reserves.',
      desc: 'Differentiates iron-deficiency anemia from chronic inflammatory anemia using serum iron transport and ferritin stores.',
      sample: 'Serum (3 mL)',
      fasting: 1,
      fastingHours: 8,
      tat: '12 hours',
      count: 4,
      params: [
        { name: 'Serum Iron', unit: 'mcg/dL', referenceRange: '60 - 170' },
        { name: 'TIBC', unit: 'mcg/dL', referenceRange: '240 - 450' },
        { name: 'Transferrin Saturation', unit: '%', referenceRange: '20 - 50' },
        { name: 'Serum Ferritin', unit: 'ng/mL', referenceRange: '20 - 250' },
      ],
      prep: '8 hours morning fasting recommended; pause iron supplements 24 hours prior if advised by your physician.',
      price: 849,
      mrp: 1450,
    },
    {
      cat: 'heart-lipid',
      name: 'CRP Quantitative (C-Reactive Protein)',
      slug: 'crp-quantitative',
      code: 'HC-CRP-13',
      short: 'Measures systemic inflammation and acute infection response.',
      desc: 'Quantitative immunoassay detecting elevated C-Reactive Protein associated with acute inflammation or tissue stress.',
      sample: 'Serum (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '8 hours',
      count: 1,
      params: [{ name: 'C-Reactive Protein (CRP)', unit: 'mg/L', referenceRange: '< 5.0' }],
      prep: 'No special preparation required.',
      price: 449,
      mrp: 750,
    },
    {
      cat: 'hematology-cbc',
      name: 'ESR (Erythrocyte Sedimentation Rate)',
      slug: 'esr-sedimentation-rate',
      code: 'HC-ESR-14',
      short: 'Non-specific screening marker for systemic inflammation and autoimmune activity.',
      desc: 'Measures the rate at which red blood cells settle in an hour to help assess inflammatory conditions alongside CBC.',
      sample: 'EDTA Whole Blood (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '6 hours',
      count: 1,
      params: [{ name: 'ESR (Westergren)', unit: 'mm/hr', referenceRange: '0 - 20' }],
      prep: 'No fasting required.',
      price: 179,
      mrp: 300,
    },
    {
      cat: 'diabetes-metabolic',
      name: 'Postprandial Blood Sugar (PPBS)',
      slug: 'postprandial-blood-sugar-ppbs',
      code: 'HC-PPBS-15',
      short: 'Measures blood glucose exactly 2 hours after starting a meal.',
      desc: 'Evaluates post-meal glucose spike handling to detect insulin resistance and adjust diabetes treatment.',
      sample: 'Fluoride Plasma (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '4 hours',
      count: 1,
      params: [{ name: 'Glucose - Postprandial (2 Hr)', unit: 'mg/dL', referenceRange: '< 140' }],
      prep: 'Sample must be collected exactly 2 hours after finishing your normal meal. Verify timing with your diagnostic provider.',
      price: 149,
      mrp: 250,
    },
    {
      cat: 'thyroid-hormones',
      name: 'Free Thyroid Profile (FT3, FT4, TSH)',
      slug: 'free-thyroid-profile',
      code: 'HC-FTHY-16',
      short: 'Measures unbound biologically active FT3, FT4, and TSH levels.',
      desc: 'Preferred thyroid assessment during pregnancy or hormone-binding protein variations.',
      sample: 'Serum (3 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '10 hours',
      count: 3,
      params: [
        { name: 'Free T3 (FT3)', unit: 'pg/mL', referenceRange: '2.3 - 4.2' },
        { name: 'Free T4 (FT4)', unit: 'ng/dL', referenceRange: '0.8 - 1.8' },
        { name: 'Ultrasensitive TSH', unit: 'uIU/mL', referenceRange: '0.40 - 4.20' },
      ],
      prep: 'No fasting required. Verify medication timing with your clinician.',
      price: 699,
      mrp: 1150,
    },
    {
      cat: 'liver-kidney',
      name: 'Serum Electrolytes (Na, K, Cl)',
      slug: 'serum-electrolytes',
      code: 'HC-ELEC-17',
      short: 'Measures Sodium, Potassium, and Chloride balance for hydration & nerve function.',
      desc: 'Essential fluid-balance profile for evaluating dehydration, blood pressure medications, and kidney health.',
      sample: 'Serum (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '6 hours',
      count: 3,
      params: [
        { name: 'Sodium', unit: 'mmol/L', referenceRange: '136 - 145' },
        { name: 'Potassium', unit: 'mmol/L', referenceRange: '3.5 - 5.1' },
        { name: 'Chloride', unit: 'mmol/L', referenceRange: '98 - 107' },
      ],
      prep: 'No special preparation required.',
      price: 399,
      mrp: 650,
    },
    {
      cat: 'vitamins-immunity',
      name: 'Serum Calcium Total',
      slug: 'serum-calcium-total',
      code: 'HC-CAL-18',
      short: 'Checks circulating calcium levels for bone metabolism and muscle signaling.',
      desc: 'Evaluates parathyroid balance, Vitamin D absorption, and bone mineral turnover.',
      sample: 'Serum (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '6 hours',
      count: 1,
      params: [{ name: 'Calcium Total', unit: 'mg/dL', referenceRange: '8.6 - 10.2' }],
      prep: 'No fasting required.',
      price: 229,
      mrp: 380,
    },
    {
      cat: 'liver-kidney',
      name: 'Serum Uric Acid',
      slug: 'serum-uric-acid',
      code: 'HC-URIC-19',
      short: 'Screens for elevated uric acid linked to gout and kidney stones.',
      desc: 'Measures purine metabolism end-product in blood to assess joint pain and metabolic risk.',
      sample: 'Serum (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '6 hours',
      count: 1,
      params: [{ name: 'Uric Acid', unit: 'mg/dL', referenceRange: '3.4 - 7.0' }],
      prep: 'Avoid high-purine meals or alcohol 24 hours prior if advised.',
      price: 249,
      mrp: 420,
    },
    {
      cat: 'heart-lipid',
      name: 'hs-CRP (High Sensitivity Cardiac CRP)',
      slug: 'hs-crp-cardiac',
      code: 'HC-HSCRP-20',
      short: 'High-sensitivity vascular inflammation marker for cardiac risk stratification.',
      desc: 'Detects low-grade chronic vascular inflammation used alongside Lipid Profile for preventive heart health assessment.',
      sample: 'Serum (2 mL)',
      fasting: 0,
      fastingHours: 0,
      tat: '10 hours',
      count: 1,
      params: [{ name: 'hs-CRP', unit: 'mg/L', referenceRange: '< 1.0 (Low Risk)' }],
      prep: 'No fasting required. Avoid testing during acute fever or active infection.',
      price: 649,
      mrp: 1050,
    },
  ];

  const TEST_IMAGES_BY_SLUG: Record<string, string> = {
    'complete-blood-count-cbc': '/src/assets/images/cbc_hematology_test_1796031027434.jpg',
    'blood-sugar-test-random': '/src/assets/images/random_blood_sugar_1796127057111.jpg',
    'hba1c-glycosylated-hemoglobin': '/src/assets/images/diabetes_glucose_test_1796031028451.jpg',
    'fasting-blood-sugar-fbs': '/src/assets/images/fasting_blood_sugar_1796127057332.jpg',
    'postprandial-blood-sugar-ppbs': '/src/assets/images/postprandial_glucose_1796127057646.jpg',
    'thyroid-profile-total': '/src/assets/images/thyroid_hormone_test_1796031027881.jpg',
    'free-thyroid-profile': '/src/assets/images/free_thyroid_profile_1796127082368.jpg',
    'lipid-profile-comprehensive': '/src/assets/images/lipid_heart_test_1796031029105.jpg',
    'hs-crp-cardiac': '/src/assets/images/hs_crp_cardiac_1796127083531.jpg',
    'liver-function-test-lft': '/src/assets/images/liver_kidney_test_1796031029144.jpg',
    'kidney-function-test-kft': '/src/assets/images/kidney_function_test_1796127059049.jpg',
    'complete-urine-examination': '/src/assets/images/complete_urine_exam_1796127058076.jpg',
    'urine-routine-microscopy': '/src/assets/images/urine_microscopy_1796127058320.jpg',
    'vitamin-d-25-hydroxy': '/src/assets/images/vitamin_immunity_test_1796031029928.jpg',
    'vitamin-b12': '/src/assets/images/vitamin_b12_test_1796127059677.jpg',
    'iron-studies-panel': '/src/assets/images/iron_studies_panel_1796127059749.jpg',
    'crp-quantitative': '/src/assets/images/crp_quantitative_1796127128060.jpg',
    'esr-sedimentation-rate': '/src/assets/images/blood_test_vials_1796013249800.jpg',
    'serum-electrolytes': '/src/assets/images/serum_electrolytes_1796127127051.jpg',
    'serum-calcium-total': '/src/assets/images/serum_calcium_total_1796127126983.jpg',
    'serum-uric-acid': '/src/assets/images/serum_uric_acid_1796127127052.jpg',
  };

  const insertTest = db.prepare(`
    INSERT OR IGNORE INTO tests (
      category_id, name, slug, code, short_description, description,
      sample_type, fasting_required, fasting_hours, report_time,
      parameters_count, parameters_json, preparation_instructions, price, mrp, image_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const updateTestImage = db.prepare('UPDATE tests SET image_url = ? WHERE slug = ?');

  const insertPkg = db.prepare(`
    INSERT OR IGNORE INTO health_packages (
      name, slug, tagline, description, tests_included_count, test_ids_json,
      highlights_json, sample_type, fasting_required, report_time, price, mrp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedTx = db.transaction(() => {
    const catIds: Record<string, number> = {};
    for (const [name, slug, desc, order] of categories) {
      insertCat.run(name, slug, desc, order);
      const row = getCat.get(slug) as { id: number };
      catIds[slug as string] = row.id;
    }

    const testIdsBySlug: Record<string, number> = {};
    for (const t of testsData) {
      const imgUrl =
        TEST_IMAGES_BY_SLUG[t.slug] || '/src/assets/images/cbc_hematology_test_1796031027434.jpg';

      insertTest.run(
        catIds[t.cat],
        t.name,
        t.slug,
        t.code,
        t.short,
        t.desc,
        t.sample,
        t.fasting,
        t.fastingHours,
        t.tat,
        t.count,
        JSON.stringify(t.params),
        t.prep,
        t.price,
        t.mrp,
        imgUrl
      );
      const row = db.prepare('SELECT id FROM tests WHERE slug = ?').get(t.slug) as { id: number } | undefined;
      if (row) testIdsBySlug[t.slug] = row.id;
    }

    for (const [slug, imgUrl] of Object.entries(TEST_IMAGES_BY_SLUG)) {
      updateTestImage.run(imgUrl, slug);
    }

    const missingImageRows = db
      .prepare("SELECT id FROM tests WHERE image_url IS NULL OR image_url = ''")
      .all() as Array<{ id: number }>;
    const backfillById = db.prepare('UPDATE tests SET image_url = ? WHERE id = ?');
    for (const r of missingImageRows) {
      backfillById.run('/src/assets/images/cbc_hematology_test_1796031027434.jpg', r.id);
    }

    const packages = [
      {
        name: 'Basic Health Checkup',
        slug: 'basic-health-checkup',
        tagline: '42 essential parameters for routine semi-annual preventive screening',
        desc: 'Foundational screening package covering Complete Blood Count, Fasting Blood Sugar, Lipid Profile, Liver Function, and Complete Urine Examination.',
        count: 42,
        testSlugs: ['complete-blood-count-cbc', 'fasting-blood-sugar-fbs', 'lipid-profile-comprehensive', 'liver-function-test-lft', 'complete-urine-examination'],
        highlights: ['Complete Blood Count (CBC)', 'Fasting Blood Sugar', 'Lipid Profile', 'Liver Function Test', 'Complete Urine Exam'],
        sample: 'Blood & Urine',
        fasting: 1,
        tat: '10 hours',
        price: 899,
        mrp: 1850,
      },
      {
        name: 'Complete Health Checkup',
        slug: 'complete-health-checkup',
        tagline: '78 biomarkers covering vital organs, metabolic health, thyroid & Vitamin D',
        desc: 'Flagship comprehensive preventive checkup combining CBC, Liver, Kidney, Lipid, HbA1c, Fasting Sugar, Thyroid Profile, Vitamin D, Vitamin B12, and Urine Exam.',
        count: 78,
        testSlugs: [
          'complete-blood-count-cbc',
          'hba1c-glycosylated-hemoglobin',
          'fasting-blood-sugar-fbs',
          'thyroid-profile-total',
          'lipid-profile-comprehensive',
          'liver-function-test-lft',
          'kidney-function-test-kft',
          'vitamin-d-25-hydroxy',
          'vitamin-b12',
          'complete-urine-examination',
        ],
        highlights: ['CBC & Immunity', 'Liver & Kidney Function', 'Cardiac Lipid Profile', 'HbA1c & Fasting Sugar', 'Thyroid, Vitamin D & B12'],
        sample: 'Blood & Urine',
        fasting: 1,
        tat: '12 hours',
        price: 1799,
        mrp: 4200,
      },
      {
        name: 'Diabetes Care Package',
        slug: 'diabetes-care-package',
        tagline: '38 targeted parameters for glycemic control and kidney protection',
        desc: 'Monitors 3-month average glucose (HbA1c), fasting & postprandial sugar, cholesterol fractions, kidney filtration, and urine screening.',
        count: 38,
        testSlugs: ['hba1c-glycosylated-hemoglobin', 'fasting-blood-sugar-fbs', 'postprandial-blood-sugar-ppbs', 'lipid-profile-comprehensive', 'kidney-function-test-kft', 'complete-urine-examination'],
        highlights: ['HbA1c + Average Glucose', 'Fasting & Postprandial Sugar', 'Kidney Function (KFT)', 'Lipid Profile', 'Complete Urine Exam'],
        sample: 'Blood & Urine',
        fasting: 1,
        tat: '10 hours',
        price: 1199,
        mrp: 2450,
      },
      {
        name: "Women's Health Package",
        slug: 'womens-health-package',
        tagline: '62 parameters focusing on thyroid balance, iron stores, Vitamin D & calcium',
        desc: 'Designed for women to screen fatigue, anemia, thyroid balance, calcium, Vitamin D, Vitamin B12, and liver/kidney wellness.',
        count: 62,
        testSlugs: ['complete-blood-count-cbc', 'thyroid-profile-total', 'iron-studies-panel', 'vitamin-d-25-hydroxy', 'vitamin-b12', 'serum-calcium-total'],
        highlights: ['Iron & Ferritin Stores', 'Thyroid Total Profile', 'Vitamin D & B12', 'Serum Calcium', 'Complete Blood Count'],
        sample: 'Blood',
        fasting: 1,
        tat: '12 hours',
        price: 1999,
        mrp: 4100,
      },
      {
        name: "Men's Health Package",
        slug: 'mens-health-package',
        tagline: '64 parameters for cardiac risk, liver/kidney health, metabolism & stamina',
        desc: 'Tailored preventive screening for men covering heart lipid markers, hs-CRP, HbA1c, liver enzymes, kidney uric acid, thyroid, and Vitamin D.',
        count: 64,
        testSlugs: ['complete-blood-count-cbc', 'lipid-profile-comprehensive', 'hs-crp-cardiac', 'hba1c-glycosylated-hemoglobin', 'liver-function-test-lft', 'kidney-function-test-kft', 'serum-uric-acid', 'vitamin-d-25-hydroxy'],
        highlights: ['Cardiac Lipid + hs-CRP', 'HbA1c Diabetes Screen', 'Liver & Kidney Function', 'Uric Acid & Vitamin D', 'Complete Blood Count'],
        sample: 'Blood',
        fasting: 1,
        tat: '12 hours',
        price: 2099,
        mrp: 4400,
      },
      {
        name: 'Senior Citizen Health Package',
        slug: 'senior-citizen-health-package',
        tagline: '86 comprehensive parameters covering heart, organs, bone & electrolytes',
        desc: 'Complete geriatric diagnostic screening covering cardiac risk, CRP inflammation, diabetes, liver, kidneys, electrolytes, thyroid, calcium, and Vitamin D/B12.',
        count: 86,
        testSlugs: [
          'complete-blood-count-cbc',
          'hba1c-glycosylated-hemoglobin',
          'fasting-blood-sugar-fbs',
          'lipid-profile-comprehensive',
          'crp-quantitative',
          'liver-function-test-lft',
          'kidney-function-test-kft',
          'serum-electrolytes',
          'thyroid-profile-total',
          'vitamin-d-25-hydroxy',
          'vitamin-b12',
          'serum-calcium-total',
        ],
        highlights: ['Cardiac Lipid + CRP', 'HbA1c & Fasting Sugar', 'Liver, Kidney & Electrolytes', 'Thyroid, Calcium & Vitamins'],
        sample: 'Blood',
        fasting: 1,
        tat: '12 hours',
        price: 2499,
        mrp: 5600,
      },
    ];

    for (const p of packages) {
      const ids = p.testSlugs.map((slug) => testIdsBySlug[slug]).filter(Boolean);
      insertPkg.run(
        p.name,
        p.slug,
        p.tagline,
        p.desc,
        p.count,
        JSON.stringify(ids),
        JSON.stringify(p.highlights),
        p.sample,
        p.fasting,
        p.tat,
        p.price,
        p.mrp
      );
    }

    const insertSlot = db.prepare(
      'INSERT OR IGNORE INTO time_slots (slot_label, start_hour, max_capacity, is_active) VALUES (?, ?, ?, 1)'
    );
    const slots: [string, number, number][] = [
      ['06:30 AM - 07:30 AM', 6, 6],
      ['07:30 AM - 08:30 AM', 7, 6],
      ['08:30 AM - 09:30 AM', 8, 6],
      ['09:30 AM - 10:30 AM', 9, 6],
      ['10:30 AM - 11:30 AM', 10, 6],
      ['11:30 AM - 12:30 PM', 11, 6],
      ['04:00 PM - 05:00 PM', 16, 6],
      ['05:00 PM - 06:00 PM', 17, 6],
    ];
    for (const [label, hour, cap] of slots) {
      insertSlot.run(label, hour, cap);
    }
  });

  seedTx();
}

export function seedSampleUserRecords(
  userId: number,
  name: string,
  phone: string,
  email: string,
  age: number,
  gender: string
) {
  const firstTest = db.prepare('SELECT id, name, price, mrp FROM tests WHERE slug = ?').get('complete-blood-count-cbc') as
    | { id: number; name: string; price: number; mrp: number }
    | undefined;
  const secondTest = db.prepare('SELECT id, name, price, mrp FROM tests WHERE slug = ?').get('thyroid-profile-total') as
    | { id: number; name: string; price: number; mrp: number }
    | undefined;
  const firstPkg = db.prepare('SELECT id, name, price, mrp FROM health_packages WHERE slug = ?').get('basic-health-checkup') as
    | { id: number; name: string; price: number; mrp: number }
    | undefined;
  const slot1 = db.prepare('SELECT id, slot_label FROM time_slots ORDER BY id ASC LIMIT 1').get() as
    | { id: number; slot_label: string }
    | undefined;
  const slot2 = db.prepare('SELECT id, slot_label FROM time_slots ORDER BY id ASC LIMIT 1 OFFSET 1').get() as
    | { id: number; slot_label: string }
    | undefined;

  if (!firstTest || !slot1 || !slot2) return;

  const pastDate = new Date(Date.now() - 4 * 86400000).toISOString().slice(0, 10);
  const futureDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

  const completedCode = `HCL-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
  const subtotal1 = firstTest.price + (secondTest?.price || 0);
  const mrp1 = firstTest.mrp + (secondTest?.mrp || 0);
  const b1 = db
    .prepare(
      `
    INSERT INTO bookings (
      booking_code, user_id, patient_name, patient_age, patient_gender, patient_phone, patient_email,
      collection_type, address, city, pincode, landmark, appointment_date, time_slot_id, time_slot_label,
      subtotal, home_collection_fee, discount_amount, total_amount, status, payment_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'home', '42 Indiranagar 100ft Road', 'Bengaluru', '560038', 'Near Metro Pillar 48', ?, ?, ?, ?, 0, ?, ?, 'report_ready', 'paid')
  `
    )
    .run(completedCode, userId, name, age, gender, phone, email, pastDate, slot1.id, slot1.slot_label, subtotal1, mrp1 - subtotal1, subtotal1);
  const b1Id = Number(b1.lastInsertRowid);

  db.prepare('INSERT INTO booking_items (booking_id, item_type, item_id, item_name, quantity, unit_price, mrp) VALUES (?, ?, ?, ?, 1, ?, ?)').run(
    b1Id,
    'test',
    firstTest.id,
    firstTest.name,
    firstTest.price,
    firstTest.mrp
  );
  if (secondTest) {
    db.prepare('INSERT INTO booking_items (booking_id, item_type, item_id, item_name, quantity, unit_price, mrp) VALUES (?, ?, ?, ?, 1, ?, ?)').run(
      b1Id,
      'test',
      secondTest.id,
      secondTest.name,
      secondTest.price,
      secondTest.mrp
    );
  }

  db.prepare(
    `
    INSERT INTO payments (booking_id, user_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, method, status)
    VALUES (?, ?, ?, ?, 'demo_verified_sig', ?, 'demo_test_upi', 'captured')
  `
  ).run(b1Id, userId, `order_demo_${b1Id}01`, `pay_demo_${b1Id}01`, subtotal1);

  const sampleBiomarkers = [
    { name: 'Hemoglobin (Hb)', value: '13.6', unit: 'g/dL', referenceRange: '12.0 - 15.5', flag: 'Normal' },
    { name: 'Total RBC Count', value: '4.62', unit: 'million/mcL', referenceRange: '4.1 - 5.5', flag: 'Normal' },
    { name: 'Total Leukocyte Count (WBC)', value: '6,800', unit: 'cells/mcL', referenceRange: '4,000 - 11,000', flag: 'Normal' },
    { name: 'Platelet Count', value: '2.45', unit: 'lakhs/mcL', referenceRange: '1.50 - 4.50', flag: 'Normal' },
    { name: 'Total Triiodothyronine (T3)', value: '124', unit: 'ng/dL', referenceRange: '80 - 200', flag: 'Normal' },
    { name: 'Total Thyroxine (T4)', value: '8.2', unit: 'mcg/dL', referenceRange: '4.5 - 12.5', flag: 'Normal' },
    { name: 'Ultrasensitive TSH', value: '2.38', unit: 'uIU/mL', referenceRange: '0.40 - 4.20', flag: 'Normal' },
  ];

  db.prepare(
    `
    INSERT INTO reports (booking_id, user_id, title, summary_notes, biomarkers_json, report_status, verified_by, is_available)
    VALUES (?, ?, ?, ?, ?, 'published', 'Dr. Sunita Sharma, MD (Pathology)', 1)
  `
  ).run(
    b1Id,
    userId,
    'Sample Report: Complete Blood Count & Thyroid Profile',
    'Dummy demonstration report. All hematology and thyroid markers fall within reference intervals. Consult a physician for clinical interpretation.',
    JSON.stringify(sampleBiomarkers)
  );

  db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
    userId,
    'Sample Diagnostic Report Ready',
    `Your sample report for booking ${completedCode} is available to view and download as PDF.`,
    'report'
  );

  if (firstPkg) {
    const upcomingCode = `HCL-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
    const b2 = db
      .prepare(
        `
      INSERT INTO bookings (
        booking_code, user_id, patient_name, patient_age, patient_gender, patient_phone, patient_email,
        collection_type, address, city, pincode, landmark, appointment_date, time_slot_id, time_slot_label,
        subtotal, home_collection_fee, discount_amount, total_amount, status, payment_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'home', '42 Indiranagar 100ft Road', 'Bengaluru', '560038', 'Near Metro Pillar 48', ?, ?, ?, ?, 0, ?, ?, 'confirmed', 'paid')
    `
      )
      .run(
        upcomingCode,
        userId,
        name,
        age,
        gender,
        phone,
        email,
        futureDate,
        slot2.id,
        slot2.slot_label,
        firstPkg.price,
        firstPkg.mrp - firstPkg.price,
        firstPkg.price
      );
    const b2Id = Number(b2.lastInsertRowid);
    db.prepare('INSERT INTO booking_items (booking_id, item_type, item_id, item_name, quantity, unit_price, mrp) VALUES (?, ?, ?, ?, 1, ?, ?)').run(
      b2Id,
      'package',
      firstPkg.id,
      firstPkg.name,
      firstPkg.price,
      firstPkg.mrp
    );
    db.prepare(
      `
      INSERT INTO payments (booking_id, user_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, method, status)
      VALUES (?, ?, ?, ?, 'demo_verified_sig', ?, 'demo_test_card', 'captured')
    `
    ).run(b2Id, userId, `order_demo_${b2Id}02`, `pay_demo_${b2Id}02`, firstPkg.price);

    db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
      userId,
      'Upcoming Home Sample Collection',
      `Phlebotomist visit for ${upcomingCode} is scheduled for ${futureDate} (${slot2.slot_label}).`,
      'booking'
    );
  }
}

function seedDemoCustomerAccounts() {
  const demoUsers = [
    { name: 'HealthCheck Patient', email: 'name@healthcheck.com', phone: '9876543210', age: 30, gender: 'Female' },
    { name: 'Ananya Verma', email: 'ananya@healthcheck.com', phone: '9876501122', age: 29, gender: 'Female' },
    { name: 'Rohan Mehta', email: 'rohan@healthcheck.com', phone: '9876503344', age: 34, gender: 'Male' },
    { name: 'Priya Nair', email: 'priya@healthcheck.com', phone: '9876505566', age: 31, gender: 'Female' },
  ];

  const defaultPass = process.env.DEMO_USER_PASSWORD?.trim() || 'Healthcheck@123';
  const passwordHash = bcrypt.hashSync(defaultPass, 10);

  for (const u of demoUsers) {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(u.email) as { id: number } | undefined;
    if (existing) {
      // Remove any previously auto-seeded dummy sample bookings/reports/notifications for clean per-user start
      const seededBookings = db
        .prepare(
          `SELECT DISTINCT b.id FROM bookings b
           JOIN payments p ON p.booking_id = b.id
           WHERE b.user_id = ? AND p.razorpay_signature = 'demo_verified_sig'`
        )
        .all(existing.id) as Array<{ id: number }>;
      for (const b of seededBookings) {
        db.prepare('DELETE FROM bookings WHERE id = ?').run(b.id);
      }
      db.prepare(
        "DELETE FROM notifications WHERE user_id = ? AND title IN ('Sample Diagnostic Report Ready', 'Upcoming Home Sample Collection')"
      ).run(existing.id);
      continue;
    }

    const ins = db
      .prepare(
        `
      INSERT INTO users (name, email, password_hash, phone, age, gender, address, city, pincode, role, is_active)
      VALUES (?, ?, ?, ?, ?, ?, '42 Indiranagar 100ft Road', 'Bengaluru', '560038', 'user', 1)
    `
      )
      .run(u.name, u.email, passwordHash, u.phone, u.age, u.gender);

    const userId = Number(ins.lastInsertRowid);
    db.prepare(
      'INSERT INTO addresses (user_id, label, address, city, pincode, landmark, is_default) VALUES (?, ?, ?, ?, ?, ?, 1)'
    ).run(userId, 'Home', '42 Indiranagar 100ft Road', 'Bengaluru', '560038', 'Near Metro Pillar 48');
  }
}

function seedDoctorsCatalog() {
  // Migrate legacy Dr. Rajeshwar Rao email/name to Dr. Rajesh Rao if present
  db.prepare(
    "UPDATE doctors SET name = 'Dr. Rajesh Rao', email = 'rajesh.rao@healthcheck.com' WHERE email = 'rajeshwar.rao@healthcheck.com'"
  ).run();
  db.prepare(
    "UPDATE users SET name = 'Dr. Rajesh Rao', email = 'rajesh.rao@healthcheck.com' WHERE email = 'rajeshwar.rao@healthcheck.com' AND role = 'doctor'"
  ).run();
  db.prepare(
    "UPDATE bookings SET doctor_name = 'Dr. Rajesh Rao', doctor_email = 'rajesh.rao@healthcheck.com' WHERE doctor_email = 'rajeshwar.rao@healthcheck.com'"
  ).run();

  const doctors: Array<[string, string, string, string, string]> = [
    [
      'Dr. Rajesh Rao',
      'rajesh.rao@healthcheck.com',
      'Senior Phlebotomy & Home Collection Physician',
      'Bengaluru — Indiranagar Hub',
      '9845011223',
    ],
    [
      'Dr. Sunita Sharma',
      'sunita.sharma@healthcheck.com',
      'Chief Clinical Pathologist (MD Pathology)',
      'Bengaluru — Central Lab',
      '9845022334',
    ],
    [
      'Dr. Meera Krishnan',
      'meera.krishnan@healthcheck.com',
      'Endocrinology & Diabetes Diagnostics',
      'Bengaluru — Koramangala Hub',
      '9845033445',
    ],
    [
      'Dr. Vikram Malhotra',
      'vikram.malhotra@healthcheck.com',
      'Cardiology & Lipid Panel Specialist',
      'Bengaluru — Jayanagar Hub',
      '9845044556',
    ],
    [
      'Dr. Ananya Deshmukh',
      'ananya.deshmukh@healthcheck.com',
      'Preventive Medicine & Renal Diagnostics',
      'Bengaluru — Whitefield Hub',
      '9845055667',
    ],
  ];

  const insertDoc = db.prepare(`
    INSERT OR IGNORE INTO doctors (name, email, specialty, hub_city, phone, is_active)
    VALUES (?, ?, ?, ?, ?, 1)
  `);
  for (const [name, email, specialty, hub, phone] of doctors) {
    insertDoc.run(name, email, specialty, hub, phone);
  }

  // Ensure every active doctor has a default login credential ready for the Doctor Portal
  const defaultDocPass = process.env.DEMO_DOCTOR_PASSWORD?.trim() || 'Doctor@123';
  const defaultHash = bcrypt.hashSync(defaultDocPass, 10);
  const allDocs = db
    .prepare('SELECT id, user_id, name, email, hub_city, phone FROM doctors WHERE is_active = 1')
    .all() as Array<{
    id: number;
    user_id: number | null;
    name: string;
    email: string;
    hub_city: string;
    phone: string;
  }>;

  for (const doc of allDocs) {
    const linked = doc.user_id
      ? (db.prepare('SELECT id FROM users WHERE id = ?').get(doc.user_id) as { id: number } | undefined)
      : undefined;
    if (linked) continue;

    const normalizedEmail = doc.email.toLowerCase();
    const existingUser = db.prepare('SELECT id, role FROM users WHERE email = ?').get(normalizedEmail) as
      | { id: number; role: string }
      | undefined;

    let userId: number;
    if (existingUser) {
      if (existingUser.role === 'admin') continue;
      db.prepare("UPDATE users SET name = ?, role = 'doctor', is_active = 1 WHERE id = ?").run(doc.name, existingUser.id);
      userId = existingUser.id;
    } else {
      const ins = db
        .prepare(
          `INSERT INTO users (name, email, password_hash, phone, city, role, is_active)
           VALUES (?, ?, ?, ?, ?, 'doctor', 1)`
        )
        .run(doc.name, normalizedEmail, defaultHash, doc.phone || '', doc.hub_city);
      userId = Number(ins.lastInsertRowid);
    }
    db.prepare('UPDATE doctors SET user_id = ? WHERE id = ?').run(userId, doc.id);
  }
}

function seedDefaultResultScenarios() {
  const defaultPass = process.env.DEMO_USER_PASSWORD?.trim() || 'Healthcheck@123';
  const passwordHash = bcrypt.hashSync(defaultPass, 10);

  const ensurePatientUser = (u: {
    name: string;
    email: string;
    phone: string;
    age: number;
    gender: string;
  }): number => {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(u.email) as { id: number } | undefined;
    if (existing) return existing.id;
    const ins = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, phone, age, gender, address, city, pincode, role, is_active)
         VALUES (?, ?, ?, ?, ?, ?, '18 MG Road', 'Bengaluru', '560001', 'user', 1)`
      )
      .run(u.name, u.email, passwordHash, u.phone, u.age, u.gender);
    return Number(ins.lastInsertRowid);
  };

  const cbcTest = db.prepare('SELECT id, name, price, mrp FROM tests WHERE slug = ?').get('complete-blood-count-cbc') as
    | { id: number; name: string; price: number; mrp: number }
    | undefined;
  const lipidTest = db.prepare('SELECT id, name, price, mrp FROM tests WHERE slug = ?').get('lipid-profile-comprehensive') as
    | { id: number; name: string; price: number; mrp: number }
    | undefined;
  const thyroidTest = db.prepare('SELECT id, name, price, mrp FROM tests WHERE slug = ?').get('thyroid-profile-total') as
    | { id: number; name: string; price: number; mrp: number }
    | undefined;
  const hba1cTest = db.prepare('SELECT id, name, price, mrp FROM tests WHERE slug = ?').get('hba1c-glycosylated-hemoglobin') as
    | { id: number; name: string; price: number; mrp: number }
    | undefined;
  const slot1 = db.prepare('SELECT id, slot_label FROM time_slots ORDER BY id ASC LIMIT 1').get() as
    | { id: number; slot_label: string }
    | undefined;

  if (!cbcTest || !slot1) return;

  const docRajesh = db.prepare('SELECT id, name, email FROM doctors WHERE email = ?').get('rajesh.rao@healthcheck.com') as
    | { id: number; name: string; email: string }
    | undefined;
  const docSunita = db.prepare('SELECT id, name, email FROM doctors WHERE email = ?').get('sunita.sharma@healthcheck.com') as
    | { id: number; name: string; email: string }
    | undefined;
  const docMeera = db.prepare('SELECT id, name, email FROM doctors WHERE email = ?').get('meera.krishnan@healthcheck.com') as
    | { id: number; name: string; email: string }
    | undefined;

  const pastDate2 = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const pastDate1 = new Date(Date.now() - 1 * 86400000).toISOString().slice(0, 10);
  const todayDate = new Date().toISOString().slice(0, 10);

  // Scenario 1: Aarav Sharma — Report Ready & Viewed by Patient
  if (!db.prepare('SELECT id FROM bookings WHERE booking_code = ?').get('HCL-2026-1001')) {
    const uid = ensurePatientUser({
      name: 'Aarav Sharma',
      email: 'aarav.sharma@healthcheck.com',
      phone: '9880112233',
      age: 32,
      gender: 'Male',
    });
    const subtotal = cbcTest.price + (lipidTest?.price || 0);
    const mrp = cbcTest.mrp + (lipidTest?.mrp || 0);
    const ins = db
      .prepare(
        `INSERT INTO bookings (
          booking_code, user_id, patient_name, patient_age, patient_gender, patient_phone, patient_email,
          collection_type, address, city, pincode, appointment_date, time_slot_id, time_slot_label,
          subtotal, home_collection_fee, discount_amount, total_amount, status, payment_status,
          doctor_id, doctor_name, doctor_email, doctor_dispatch_status, doctor_dispatched_at
        ) VALUES (?, ?, 'Aarav Sharma', 32, 'Male', '9880112233', 'aarav.sharma@healthcheck.com',
          'home', '14 Lavelle Road', 'Bengaluru', '560001', ?, ?, ?, ?, 0, ?, ?, 'report_ready', 'paid',
          ?, ?, ?, 'sample_collected', datetime('now', '-2 days'))`
      )
      .run(
        'HCL-2026-1001',
        uid,
        pastDate2,
        slot1.id,
        slot1.slot_label,
        subtotal,
        Math.max(0, mrp - subtotal),
        subtotal,
        docRajesh?.id ?? null,
        docRajesh?.name ?? 'Dr. Rajesh Rao',
        docRajesh?.email ?? 'rajesh.rao@healthcheck.com'
      );
    const bId = Number(ins.lastInsertRowid);
    db.prepare('INSERT INTO booking_items (booking_id, item_type, item_id, item_name, quantity, unit_price, mrp) VALUES (?, ?, ?, ?, 1, ?, ?)').run(
      bId,
      'test',
      cbcTest.id,
      cbcTest.name,
      cbcTest.price,
      cbcTest.mrp
    );
    if (lipidTest) {
      db.prepare('INSERT INTO booking_items (booking_id, item_type, item_id, item_name, quantity, unit_price, mrp) VALUES (?, ?, ?, ?, 1, ?, ?)').run(
        bId,
        'test',
        lipidTest.id,
        lipidTest.name,
        lipidTest.price,
        lipidTest.mrp
      );
    }
    db.prepare(
      `INSERT INTO payments (booking_id, user_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, method, status)
       VALUES (?, ?, 'order_scen_1001', 'pay_scen_1001', 'scenario_verified_sig', ?, 'demo_test_upi', 'captured')`
    ).run(bId, uid, subtotal);

    const biomarkers = [
      { name: 'Hemoglobin (Hb)', value: '14.4', unit: 'g/dL', referenceRange: '13.0 - 17.0', flag: 'Normal' },
      { name: 'Total Leukocyte Count (WBC)', value: '6,900', unit: 'cells/mcL', referenceRange: '4,000 - 11,000', flag: 'Normal' },
      { name: 'Platelet Count', value: '2.58', unit: 'lakhs/mcL', referenceRange: '1.50 - 4.50', flag: 'Normal' },
      { name: 'Total Cholesterol', value: '208', unit: 'mg/dL', referenceRange: '< 200', flag: 'Borderline' },
      { name: 'HDL Cholesterol', value: '48', unit: 'mg/dL', referenceRange: '> 40', flag: 'Normal' },
      { name: 'LDL Cholesterol', value: '132', unit: 'mg/dL', referenceRange: '< 100', flag: 'Borderline' },
    ];
    db.prepare(
      `INSERT INTO reports (
        booking_id, user_id, title, summary_notes, biomarkers_json, report_status, verified_by, is_available, patient_viewed_at, uploaded_at
      ) VALUES (?, ?, ?, ?, ?, 'published', ?, 1, datetime('now', '-1 day'), datetime('now', '-2 days'))`
    ).run(
      bId,
      uid,
      'Complete Blood Count & Lipid Profile Report',
      'CBC indices are completely normal. Borderline Total Cholesterol (208 mg/dL) and LDL (132 mg/dL); dietary follow-up advised with Dr. Rajesh Rao.',
      JSON.stringify(biomarkers),
      'Dr. Rajesh Rao & Dr. Sunita Sharma, MD (Pathology)'
    );
  }

  // Scenario 2: Kavya Reddy — Report Ready, Not Yet Viewed by Patient
  if (thyroidTest && !db.prepare('SELECT id FROM bookings WHERE booking_code = ?').get('HCL-2026-1002')) {
    const uid = ensurePatientUser({
      name: 'Kavya Reddy',
      email: 'kavya.reddy@healthcheck.com',
      phone: '9880223344',
      age: 28,
      gender: 'Female',
    });
    const ins = db
      .prepare(
        `INSERT INTO bookings (
          booking_code, user_id, patient_name, patient_age, patient_gender, patient_phone, patient_email,
          collection_type, address, city, pincode, appointment_date, time_slot_id, time_slot_label,
          subtotal, home_collection_fee, discount_amount, total_amount, status, payment_status,
          doctor_id, doctor_name, doctor_email, doctor_dispatch_status, doctor_dispatched_at
        ) VALUES (?, ?, 'Kavya Reddy', 28, 'Female', '9880223344', 'kavya.reddy@healthcheck.com',
          'home', '27 Jubilee Hills Road', 'Bengaluru', '560038', ?, ?, ?, ?, 149, ?, ?, 'report_ready', 'paid',
          ?, ?, ?, 'sample_collected', datetime('now', '-1 day'))`
      )
      .run(
        'HCL-2026-1002',
        uid,
        pastDate1,
        slot1.id,
        slot1.slot_label,
        thyroidTest.price,
        Math.max(0, thyroidTest.mrp - thyroidTest.price),
        thyroidTest.price + 149,
        docSunita?.id ?? null,
        docSunita?.name ?? 'Dr. Sunita Sharma',
        docSunita?.email ?? 'sunita.sharma@healthcheck.com'
      );
    const bId = Number(ins.lastInsertRowid);
    db.prepare('INSERT INTO booking_items (booking_id, item_type, item_id, item_name, quantity, unit_price, mrp) VALUES (?, ?, ?, ?, 1, ?, ?)').run(
      bId,
      'test',
      thyroidTest.id,
      thyroidTest.name,
      thyroidTest.price,
      thyroidTest.mrp
    );
    db.prepare(
      `INSERT INTO payments (booking_id, user_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, method, status)
       VALUES (?, ?, 'order_scen_1002', 'pay_scen_1002', 'scenario_verified_sig', ?, 'demo_test_upi', 'captured')`
    ).run(bId, uid, thyroidTest.price + 149);

    const biomarkers = [
      { name: 'Total Triiodothyronine (T3)', value: '116', unit: 'ng/dL', referenceRange: '80 - 200', flag: 'Normal' },
      { name: 'Total Thyroxine (T4)', value: '8.1', unit: 'mcg/dL', referenceRange: '4.5 - 12.5', flag: 'Normal' },
      { name: 'Ultrasensitive TSH', value: '5.12', unit: 'uIU/mL', referenceRange: '0.40 - 4.20', flag: 'High' },
    ];
    db.prepare(
      `INSERT INTO reports (
        booking_id, user_id, title, summary_notes, biomarkers_json, report_status, verified_by, is_available, patient_viewed_at, uploaded_at
      ) VALUES (?, ?, ?, ?, ?, 'published', ?, 1, '', datetime('now', '-3 hours'))`
    ).run(
      bId,
      uid,
      'Thyroid Profile (Total T3, T4, TSH) Report',
      'Mildly elevated TSH (5.12 uIU/mL) with normal T3/T4. Recommended physician review for subclinical hypothyroidism.',
      JSON.stringify(biomarkers),
      'Dr. Sunita Sharma, MD (Pathology)'
    );
  }

  // Scenario 3: Meera Patel — Sample In Progress (No Result Published Yet)
  if (hba1cTest && !db.prepare('SELECT id FROM bookings WHERE booking_code = ?').get('HCL-2026-1003')) {
    const uid = ensurePatientUser({
      name: 'Meera Patel',
      email: 'meera.patel@healthcheck.com',
      phone: '9880334455',
      age: 36,
      gender: 'Female',
    });
    const ins = db
      .prepare(
        `INSERT INTO bookings (
          booking_code, user_id, patient_name, patient_age, patient_gender, patient_phone, patient_email,
          collection_type, lab_center, appointment_date, time_slot_id, time_slot_label,
          subtotal, home_collection_fee, discount_amount, total_amount, status, payment_status,
          doctor_id, doctor_name, doctor_email, doctor_dispatch_status, doctor_dispatched_at
        ) VALUES (?, ?, 'Meera Patel', 36, 'Female', '9880334455', 'meera.patel@healthcheck.com',
          'lab', 'Bengaluru — Koramangala Hub', ?, ?, ?, ?, 0, ?, ?, 'processing', 'paid',
          ?, ?, ?, 'sample_collected', datetime('now', '-2 hours'))`
      )
      .run(
        'HCL-2026-1003',
        uid,
        todayDate,
        slot1.id,
        slot1.slot_label,
        hba1cTest.price,
        Math.max(0, hba1cTest.mrp - hba1cTest.price),
        hba1cTest.price,
        docMeera?.id ?? null,
        docMeera?.name ?? 'Dr. Meera Krishnan',
        docMeera?.email ?? 'meera.krishnan@healthcheck.com'
      );
    const bId = Number(ins.lastInsertRowid);
    db.prepare('INSERT INTO booking_items (booking_id, item_type, item_id, item_name, quantity, unit_price, mrp) VALUES (?, ?, ?, ?, 1, ?, ?)').run(
      bId,
      'test',
      hba1cTest.id,
      hba1cTest.name,
      hba1cTest.price,
      hba1cTest.mrp
    );
    db.prepare(
      `INSERT INTO payments (booking_id, user_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, method, status)
       VALUES (?, ?, 'order_scen_1003', 'pay_scen_1003', 'scenario_verified_sig', ?, 'demo_test_upi', 'captured')`
    ).run(bId, uid, hba1cTest.price);
  }
}

export function pingDatabase(): boolean {
  db.prepare('SELECT 1').get();
  return true;
}

export function closeDatabase(): void {
  if (db.open) {
    db.close();
  }
}

export default db;
