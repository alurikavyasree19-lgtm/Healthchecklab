import bcrypt from 'bcryptjs';
import { v2 as cloudinary } from 'cloudinary';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { z } from 'zod';
import {
  requireAdmin,
  requireAuth,
  requireDoctorOrAdmin,
  signBookingReceiptToken,
  signReportAccessToken,
  signToken,
  verifyBookingReceiptToken,
  verifyReportAccessToken,
  verifyToken,
  type AuthenticatedRequest,
} from './auth.ts';
import db, { seedSampleUserRecords, UPLOADS_DIR } from './db.ts';
import { streamBookingReceiptPdf, streamDiagnosticReportPdf, type BiomarkerEntry } from './pdf.ts';

const router = express.Router();

const TEST_RAZORPAY_SECRET = crypto.randomBytes(24).toString('hex');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in a few minutes.' },
});

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.pdf', '.png', '.jpg', '.jpeg'];
    const safeExt = allowed.includes(ext) ? ext : '.pdf';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const reportUpload = multer({
  storage: uploadStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.pdf', '.png', '.jpg', '.jpeg'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, PNG, or JPG files up to 10 MB are allowed.'));
    }
  },
});

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseJsonArray<T>(raw: unknown, fallback: T[] = []): T[] {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function parsePositiveInt(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function unlinkUploadedFile(filePath: string | undefined): void {
  if (!filePath) return;
  try {
    const resolved = path.resolve(filePath);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Best-effort cleanup for rejected uploads
  }
}

const biomarkerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  value: z.union([z.string().trim().min(1).max(60), z.number().transform(String)]),
  unit: z.string().trim().max(40).optional().default(''),
  referenceRange: z.string().trim().max(80).optional().default(''),
  flag: z.enum(['Normal', 'High', 'Low', 'Borderline']).optional().default('Normal'),
});

function createNotification(
  userId: number | null,
  title: string,
  message: string,
  type: 'booking' | 'payment' | 'report' | 'system'
) {
  db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
    userId,
    title,
    message,
    type
  );
}

async function uploadToCloudinaryIfConfigured(localPath: string): Promise<string> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return '';

  try {
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
    const res = await cloudinary.uploader.upload(localPath, {
      folder: 'healthcheck-labs/reports',
      resource_type: 'auto',
      type: 'authenticated',
    });
    return res.secure_url || '';
  } catch {
    return '';
  }
}

// ---------- AUTH ROUTES ----------

const registerSchema = z.object({
  name: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(100),
  phone: z
    .string()
    .trim()
    .max(20)
    .optional()
    .default('')
    .refine((v) => v === '' || v.length >= 7, 'Phone number must be at least 7 digits.'),
  age: z.coerce.number().int().min(1).max(120).optional(),
  gender: z.string().trim().max(20).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
  city: z.string().trim().max(80).optional().default(''),
  pincode: z.string().trim().max(12).optional().default(''),
  seedSampleHistory: z.boolean().optional().default(false),
});

router.post('/auth/register', authLimiter, async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details.' });
    return;
  }
  const data = parsed.data;
  const normalizedEmail = data.email.toLowerCase();
  const derivedName =
    data.name.trim().length >= 2
      ? data.name.trim()
      : normalizedEmail
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
          .slice(0, 80) || 'Patient';

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const result = db.prepare(`
    INSERT INTO users (name, email, password_hash, phone, age, gender, address, city, pincode, role, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', 1)
  `).run(
    derivedName,
    normalizedEmail,
    passwordHash,
    data.phone,
    data.age ?? 28,
    data.gender || 'Female',
    data.address || '',
    data.city || '',
    data.pincode || ''
  );

  const userId = Number(result.lastInsertRowid);

  if (data.address) {
    db.prepare(
      'INSERT INTO addresses (user_id, label, address, city, pincode, landmark, is_default) VALUES (?, ?, ?, ?, ?, ?, 1)'
    ).run(userId, 'Home', data.address, data.city || '', data.pincode || '', '');
  }

  createNotification(
    userId,
    'Welcome to HealthCheck Labs',
    'Your diagnostic account is active. Search blood tests or book a certified home collection anytime.',
    'system'
  );

  if (data.seedSampleHistory) {
    seedSampleUserRecords(userId, derivedName, data.phone || '', normalizedEmail, data.age ?? 28, data.gender || 'Female');
  }

  const user = db.prepare(
    'SELECT id, name, email, phone, age, gender, address, city, pincode, role, is_active, created_at FROM users WHERE id = ?'
  ).get(userId) as Record<string, unknown>;

  const token = signToken({ id: userId, email: normalizedEmail, name: derivedName, role: 'user' }, false);
  res.status(201).json({ token, user });
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  rememberMe: z.boolean().optional().default(false),
});

router.post('/auth/login', authLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
    | (Record<string, unknown> & { id: number; email: string; name: string; role: 'user' | 'admin'; password_hash: string; is_active: number })
    | undefined;

  if (!userRow) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!userRow.is_active) {
    res.status(403).json({ error: 'Your account has been deactivated by an administrator.' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, userRow.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const { password_hash: _ph, ...safeUser } = userRow;
  const token = signToken(
    { id: userRow.id, email: userRow.email, name: userRow.name, role: userRow.role },
    parsed.data.rememberMe
  );

  res.json({ token, user: safeUser });
});

router.get('/auth/admin/status', (_req: Request, res: Response) => {
  const adminCount = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number };
  const envPasscode = Boolean(process.env.ADMIN_PASSCODE?.trim());
  res.json({ claimed: adminCount.c > 0, envConfigured: envPasscode });
});

const adminClaimSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(100),
});

router.post('/auth/admin/claim', authLimiter, async (req: Request, res: Response) => {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    res.status(403).json({ error: 'Admin access is configured via environment passcode. Use standard Admin Login.' });
    return;
  }

  const parsed = adminClaimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid administrator setup details.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const hash = await bcrypt.hash(parsed.data.password, 10);

  try {
    const { adminId, adminUser } = db.transaction(() => {
      const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
      if (existingAdmin) {
        throw new Error('ADMIN_EXISTS');
      }

      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existingEmail) {
        throw new Error('EMAIL_EXISTS');
      }

      const result = db.prepare(`
        INSERT INTO users (name, email, password_hash, role, city, is_active)
        VALUES (?, ?, ?, 'admin', 'Bengaluru', 1)
      `).run(parsed.data.name, email, hash);

      const newId = Number(result.lastInsertRowid);
      const userRow = db.prepare(
        'SELECT id, name, email, phone, age, gender, address, city, pincode, role, is_active, created_at FROM users WHERE id = ?'
      ).get(newId);

      return { adminId: newId, adminUser: userRow };
    })();

    const token = signToken({ id: adminId, email, name: parsed.data.name, role: 'admin' }, false);
    res.status(201).json({ token, user: adminUser });
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (code === 'ADMIN_EXISTS') {
      res.status(409).json({ error: 'An administrator account has already been claimed.' });
      return;
    }
    if (code === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'This email is already registered as a customer.' });
      return;
    }
    throw err;
  }
});

router.post('/auth/admin/login', authLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter administrator email and password.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();

  if (envPasscode && parsed.data.password === envPasscode) {
    let adminUser = db.prepare(
      "SELECT id, name, email, phone, age, gender, address, city, pincode, role, is_active, created_at FROM users WHERE email = ? AND role = 'admin'"
    ).get(email) as { id: number; name: string; email: string; role: 'admin' } | undefined;

    if (!adminUser) {
      const placeholderHash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);
      const resInsert = db.prepare(
        "INSERT INTO users (name, email, password_hash, role, city, is_active) VALUES ('Lab Administrator', ?, ?, 'admin', 'Bengaluru', 1)"
      ).run(email, placeholderHash);
      adminUser = db.prepare(
        'SELECT id, name, email, phone, age, gender, address, city, pincode, role, is_active, created_at FROM users WHERE id = ?'
      ).get(Number(resInsert.lastInsertRowid)) as { id: number; name: string; email: string; role: 'admin' };
    }

    const token = signToken({ id: adminUser.id, email: adminUser.email, name: adminUser.name, role: 'admin' }, false);
    res.json({ token, user: adminUser });
    return;
  }

  const userRow = db.prepare("SELECT * FROM users WHERE email = ? AND role IN ('admin', 'doctor')").get(email) as
    | (Record<string, unknown> & { id: number; email: string; name: string; role: 'admin' | 'doctor'; password_hash: string; is_active: number })
    | undefined;

  if (!userRow || !userRow.is_active) {
    res.status(401).json({ error: 'Invalid administrator or doctor credentials.' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, userRow.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid administrator or doctor credentials.' });
    return;
  }

  const { password_hash: _ph, ...safeUser } = userRow;
  const token = signToken({ id: userRow.id, email: userRow.email, name: userRow.name, role: userRow.role }, false);
  res.json({ token, user: safeUser });
});

router.post('/auth/doctor/login', authLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid doctor email and password.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const userRow = db
    .prepare("SELECT * FROM users WHERE email = ? AND role = 'doctor'")
    .get(email) as
    | (Record<string, unknown> & {
        id: number;
        email: string;
        name: string;
        role: 'doctor';
        password_hash: string;
        is_active: number;
      })
    | undefined;

  if (!userRow) {
    res.status(401).json({ error: 'Invalid doctor email or password.' });
    return;
  }
  if (!userRow.is_active) {
    res.status(403).json({ error: 'This doctor portal account is currently inactive.' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, userRow.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid doctor email or password.' });
    return;
  }

  const doctor = db
    .prepare('SELECT id, name, email, specialty, hub_city, phone, is_active FROM doctors WHERE user_id = ?')
    .get(userRow.id);

  const { password_hash: _ph, ...safeUser } = userRow;
  const token = signToken(
    { id: userRow.id, email: userRow.email, name: userRow.name, role: 'doctor' },
    parsed.data.rememberMe
  );
  res.json({ token, user: safeUser, doctor: doctor || null });
});

router.get('/doctors', (_req: Request, res: Response) => {
  const doctors = db.prepare(
    'SELECT id, name, email, specialty, hub_city, phone, is_active FROM doctors WHERE is_active = 1 ORDER BY id ASC'
  ).all();
  res.json({ doctors });
});

router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = db.prepare(
    'SELECT id, name, email, phone, age, gender, address, city, pincode, role, is_active, created_at FROM users WHERE id = ?'
  ).get(req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  res.json({ user });
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).optional().default(''),
  age: z.coerce.number().int().min(1).max(120).nullable().optional(),
  gender: z.string().trim().max(20).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
  city: z.string().trim().max(80).optional().default(''),
  pincode: z.string().trim().max(12).optional().default(''),
});

router.put('/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields.' });
    return;
  }
  const d = parsed.data;
  db.prepare(`
    UPDATE users SET name = ?, phone = ?, age = ?, gender = ?, address = ?, city = ?, pincode = ?
    WHERE id = ?
  `).run(d.name, d.phone, d.age ?? null, d.gender, d.address, d.city, d.pincode, req.user!.id);

  const user = db.prepare(
    'SELECT id, name, email, phone, age, gender, address, city, pincode, role, is_active, created_at FROM users WHERE id = ?'
  ).get(req.user!.id);
  res.json({ user });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(100),
});

router.put('/auth/password', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }
  const userRow = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user!.id) as
    | { id: number; password_hash: string }
    | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const ok = await bcrypt.compare(parsed.data.currentPassword, userRow.password_hash);
  if (!ok) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.user!.id);
  res.json({ success: true });
});

// ---------- SAVED ADDRESSES ----------

router.get('/addresses', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const addresses = db.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC').all(req.user!.id);
  res.json({ addresses });
});

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  address: z.string().trim().min(4).max(300),
  city: z.string().trim().min(2).max(80),
  pincode: z.string().trim().min(4).max(12),
  landmark: z.string().trim().max(150).optional().default(''),
  isDefault: z.boolean().optional().default(false),
});

router.post('/addresses', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid address details.' });
    return;
  }
  const d = parsed.data;
  const created = db.transaction(() => {
    if (d.isDefault) {
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
    }
    const ins = db.prepare(
      'INSERT INTO addresses (user_id, label, address, city, pincode, landmark, is_default) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(req.user!.id, d.label, d.address, d.city, d.pincode, d.landmark, d.isDefault ? 1 : 0);
    return db.prepare('SELECT * FROM addresses WHERE id = ?').get(Number(ins.lastInsertRowid));
  })();
  res.status(201).json({ address: created });
});

router.delete('/addresses/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const addressId = parsePositiveInt(req.params.id);
  if (!addressId) {
    res.status(400).json({ error: 'Invalid address ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(addressId, req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Saved address not found.' });
    return;
  }
  res.json({ success: true });
});

// ---------- PUBLIC CATALOG ROUTES ----------

router.get('/categories', (_req: Request, res: Response) => {
  const categories = db.prepare(`
    SELECT c.*, COUNT(t.id) as test_count
    FROM categories c
    LEFT JOIN tests t ON t.category_id = c.id AND t.is_active = 1
    GROUP BY c.id
    ORDER BY c.sort_order ASC, c.name ASC
  `).all();
  res.json({ categories });
});

router.get('/tests', (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const fasting = String(req.query.fasting || '').trim();
  const minPrice = Number(req.query.minPrice || 0);
  const maxPrice = Number(req.query.maxPrice || 0);
  const sort = String(req.query.sort || 'popular');
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = req.query.limit ? Math.min(50, Math.max(1, Number(req.query.limit))) : 50;

  const where: string[] = ['t.is_active = 1'];
  const params: unknown[] = [];

  if (q) {
    where.push('(t.name LIKE ? OR t.code LIKE ? OR t.short_description LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (category && category !== 'all') {
    where.push('(c.slug = ? OR CAST(c.id AS TEXT) = ?)');
    params.push(category, category);
  }
  if (fasting === '0' || fasting === '1') {
    where.push('t.fasting_required = ?');
    params.push(Number(fasting));
  }
  if (!Number.isNaN(minPrice) && minPrice > 0) {
    where.push('t.price >= ?');
    params.push(minPrice);
  }
  if (!Number.isNaN(maxPrice) && maxPrice > 0) {
    where.push('t.price <= ?');
    params.push(maxPrice);
  }

  let orderBy = 't.id ASC';
  if (sort === 'price_asc') orderBy = 't.price ASC';
  else if (sort === 'price_desc') orderBy = 't.price DESC';
  else if (sort === 'name') orderBy = 't.name ASC';

  const totalRow = db.prepare(`
    SELECT COUNT(*) as total
    FROM tests t
    JOIN categories c ON c.id = t.category_id
    WHERE ${where.join(' AND ')}
  `).get(...params) as { total: number };

  const offset = (page - 1) * limit;
  const rows = db.prepare(`
    SELECT t.*, c.name as category_name, c.slug as category_slug
    FROM tests t
    JOIN categories c ON c.id = t.category_id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset) as Array<Record<string, unknown>>;

  const tests = rows.map((row) => ({
    ...row,
    parameters: parseJsonArray(row.parameters_json),
  }));

  res.json({
    tests,
    total: totalRow.total,
    page,
    totalPages: Math.max(1, Math.ceil(totalRow.total / limit)),
  });
});

router.get('/tests/:slug', (req: Request, res: Response) => {
  const row = db.prepare(`
    SELECT t.*, c.name as category_name, c.slug as category_slug
    FROM tests t
    JOIN categories c ON c.id = t.category_id
    WHERE (t.slug = ? OR CAST(t.id AS TEXT) = ?) AND t.is_active = 1
  `).get(req.params.slug, req.params.slug) as (Record<string, unknown> & { id: number; category_id: number }) | undefined;

  if (!row) {
    res.status(404).json({ error: 'Blood test not found.' });
    return;
  }

  const related = db.prepare(`
    SELECT t.*, c.name as category_name, c.slug as category_slug
    FROM tests t
    JOIN categories c ON c.id = t.category_id
    WHERE t.category_id = ? AND t.id != ? AND t.is_active = 1
    LIMIT 3
  `).all(row.category_id, row.id) as Array<Record<string, unknown>>;

  res.json({
    test: { ...row, parameters: parseJsonArray(row.parameters_json) },
    relatedTests: related.map((r) => ({ ...r, parameters: parseJsonArray(r.parameters_json) })),
  });
});

router.get('/packages', (_req: Request, res: Response) => {
  const rows = db.prepare('SELECT * FROM health_packages WHERE is_active = 1 ORDER BY id ASC').all() as Array<Record<string, unknown>>;
  const allTests = db.prepare('SELECT id, name, slug, parameters_count, price FROM tests WHERE is_active = 1').all() as Array<{
    id: number;
    name: string;
    slug: string;
    parameters_count: number;
    price: number;
  }>;
  const testMap = new Map(allTests.map((t) => [t.id, t]));

  const packages = rows.map((row) => {
    const testIds = parseJsonArray<number>(row.test_ids_json);
    const highlights = parseJsonArray<string>(row.highlights_json);
    const includedTests = testIds.map((id) => testMap.get(id)).filter(Boolean);
    return { ...row, test_ids: testIds, highlights, included_tests: includedTests };
  });

  res.json({ packages });
});

router.get('/slots', (req: Request, res: Response) => {
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
  const collectionType = req.query.type === 'lab' ? 'lab' : 'home';

  const slots = db.prepare('SELECT * FROM time_slots WHERE is_active = 1 ORDER BY start_hour ASC').all() as Array<{
    id: number;
    slot_label: string;
    start_hour: number;
    max_capacity: number;
  }>;

  const counts = db.prepare(`
    SELECT time_slot_id, COUNT(*) as booked_count
    FROM bookings
    WHERE appointment_date = ? AND collection_type = ? AND status != 'cancelled'
    GROUP BY time_slot_id
  `).all(date, collectionType) as Array<{ time_slot_id: number; booked_count: number }>;

  const countMap = new Map(counts.map((c) => [c.time_slot_id, c.booked_count]));
  const todayStr = new Date().toISOString().slice(0, 10);
  const currentHour = new Date().getHours();

  const result = slots.map((s) => {
    const booked = countMap.get(s.id) || 0;
    const remaining = Math.max(0, s.max_capacity - booked);
    const isPastToday = date === todayStr && s.start_hour <= currentHour;
    const isPastDate = date < todayStr;
    return {
      ...s,
      booked_count: booked,
      remaining_capacity: remaining,
      is_available: remaining > 0 && !isPastToday && !isPastDate,
    };
  });

  res.json({ date, collectionType, slots: result });
});

// ---------- USER BOOKINGS & RAZORPAY TEST MODE PAYMENTS ----------

const createBookingSchema = z.object({
  items: z
    .array(
      z.object({
        itemType: z.enum(['test', 'package']),
        itemId: z.number().int().positive(),
        quantity: z.coerce.number().int().min(1).max(10).optional().default(1),
      })
    )
    .min(1, 'Select at least one blood test or health package.'),
  patientName: z.string().trim().min(2).max(100),
  patientAge: z.coerce.number().int().min(1).max(120),
  patientGender: z.enum(['Male', 'Female', 'Other']),
  patientPhone: z.string().trim().min(7).max(20),
  patientEmail: z.string().trim().email().optional().or(z.literal('')).default(''),
  collectionType: z.enum(['home', 'lab']),
  address: z.string().trim().max(300).optional().default(''),
  city: z.string().trim().max(80).optional().default(''),
  pincode: z.string().trim().max(12).optional().default(''),
  landmark: z.string().trim().max(150).optional().default(''),
  labCenter: z.string().trim().max(150).optional().default(''),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid appointment date format.'),
  timeSlotId: z.coerce.number().int().positive(),
  doctorId: z.coerce.number().int().positive().nullable().optional(),
  suggestedDoctorName: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

router.post('/bookings', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking details.' });
    return;
  }

  const d = parsed.data;
  if (d.collectionType === 'home' && (!d.address || !d.pincode || !d.city)) {
    res.status(400).json({ error: 'Complete street address, city, and pincode are required for Home Sample Collection.' });
    return;
  }
  if (d.collectionType === 'lab' && !d.labCenter) {
    res.status(400).json({ error: 'Please select a diagnostic lab center for your visit.' });
    return;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  if (d.appointmentDate < todayStr) {
    res.status(400).json({ error: 'Appointment date cannot be in the past.' });
    return;
  }

  try {
    const booking = db.transaction(() => {
      const slot = db.prepare('SELECT * FROM time_slots WHERE id = ? AND is_active = 1').get(d.timeSlotId) as
        | { id: number; slot_label: string; start_hour: number; max_capacity: number }
        | undefined;

      if (!slot) throw new Error('SLOT_NOT_FOUND');
      if (d.appointmentDate === todayStr && slot.start_hour <= new Date().getHours()) {
        throw new Error('SLOT_PAST');
      }

      const duplicate = db.prepare(`
        SELECT id FROM bookings
        WHERE user_id = ? AND appointment_date = ? AND time_slot_id = ? AND status != 'cancelled'
      `).get(req.user!.id, d.appointmentDate, d.timeSlotId);

      if (duplicate) throw new Error('DUPLICATE_USER_SLOT');

      const slotUsage = db.prepare(`
        SELECT COUNT(*) as c FROM bookings
        WHERE appointment_date = ? AND time_slot_id = ? AND collection_type = ? AND status != 'cancelled'
      `).get(d.appointmentDate, d.timeSlotId, d.collectionType) as { c: number };

      if (slotUsage.c >= slot.max_capacity) throw new Error('SLOT_FULL');

      let subtotal = 0;
      let totalMrp = 0;
      const resolvedItems: Array<{ itemType: 'test' | 'package'; itemId: number; itemName: string; quantity: number; unitPrice: number; mrp: number }> = [];

      for (const item of d.items) {
        const qty = item.quantity || 1;
        if (item.itemType === 'test') {
          const t = db.prepare('SELECT id, name, price, mrp FROM tests WHERE id = ? AND is_active = 1').get(item.itemId) as
            | { id: number; name: string; price: number; mrp: number }
            | undefined;
          if (!t) throw new Error('ITEM_UNAVAILABLE');
          subtotal += t.price * qty;
          totalMrp += t.mrp * qty;
          resolvedItems.push({ itemType: 'test', itemId: t.id, itemName: t.name, quantity: qty, unitPrice: t.price, mrp: t.mrp });
        } else {
          const p = db.prepare('SELECT id, name, price, mrp FROM health_packages WHERE id = ? AND is_active = 1').get(item.itemId) as
            | { id: number; name: string; price: number; mrp: number }
            | undefined;
          if (!p) throw new Error('ITEM_UNAVAILABLE');
          subtotal += p.price * qty;
          totalMrp += p.mrp * qty;
          resolvedItems.push({ itemType: 'package', itemId: p.id, itemName: p.name, quantity: qty, unitPrice: p.price, mrp: p.mrp });
        }
      }

      const homeCollectionFee = d.collectionType === 'home' && subtotal < 999 ? 149 : 0;
      const discountAmount = Math.max(0, totalMrp - subtotal);
      const totalAmount = subtotal + homeCollectionFee;
      const bookingCode = `HCL-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;

      let resolvedDoctorId: number | null = null;
      let resolvedDoctorName = '';
      let resolvedDoctorEmail = '';

      if (d.doctorId) {
        const docRow = db
          .prepare('SELECT id, name, email FROM doctors WHERE id = ? AND is_active = 1')
          .get(d.doctorId) as { id: number; name: string; email: string } | undefined;
        if (docRow) {
          resolvedDoctorId = docRow.id;
          resolvedDoctorName = docRow.name;
          resolvedDoctorEmail = docRow.email;
        }
      } else if (d.suggestedDoctorName) {
        resolvedDoctorName = d.suggestedDoctorName;
      }

      const bRes = db.prepare(`
        INSERT INTO bookings (
          booking_code, user_id, patient_name, patient_age, patient_gender, patient_phone, patient_email,
          collection_type, address, city, pincode, landmark, lab_center,
          appointment_date, time_slot_id, time_slot_label,
          subtotal, home_collection_fee, discount_amount, total_amount,
          status, payment_status, doctor_id, doctor_name, doctor_email, doctor_dispatch_status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending', ?, ?, ?, 'pending', ?)
      `).run(
        bookingCode,
        req.user!.id,
        d.patientName,
        d.patientAge,
        d.patientGender,
        d.patientPhone,
        d.patientEmail || req.user!.email,
        d.collectionType,
        d.address,
        d.city,
        d.pincode,
        d.landmark,
        d.labCenter,
        d.appointmentDate,
        slot.id,
        slot.slot_label,
        subtotal,
        homeCollectionFee,
        discountAmount,
        totalAmount,
        resolvedDoctorId,
        resolvedDoctorName,
        resolvedDoctorEmail,
        d.notes
      );

      const bookingId = Number(bRes.lastInsertRowid);
      const insertItem = db.prepare(
        'INSERT INTO booking_items (booking_id, item_type, item_id, item_name, quantity, unit_price, mrp) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      for (const ri of resolvedItems) {
        insertItem.run(bookingId, ri.itemType, ri.itemId, ri.itemName, ri.quantity, ri.unitPrice, ri.mrp);
      }

      createNotification(
        req.user!.id,
        'Appointment Reserved',
        `Booking ${bookingCode} reserved for ${d.appointmentDate} (${slot.slot_label}). Complete payment to confirm.`,
        'booking'
      );

      return db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    })();

    res.status(201).json({ booking });
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (code === 'DUPLICATE_USER_SLOT') {
      res.status(409).json({ error: 'You already have an active appointment booked in this date and time slot.' });
      return;
    }
    if (code === 'SLOT_FULL') {
      res.status(409).json({ error: 'This time slot has reached capacity. Please choose another available slot.' });
      return;
    }
    if (code === 'SLOT_PAST') {
      res.status(400).json({ error: 'Selected time slot has already passed for today.' });
      return;
    }
    if (code === 'SLOT_NOT_FOUND' || code === 'ITEM_UNAVAILABLE') {
      res.status(400).json({ error: 'Selected test, package, or time slot is no longer available.' });
      return;
    }
    res.status(500).json({ error: 'Unable to create booking. Please try again.' });
  }
});

function listMyBookingsHandler(req: AuthenticatedRequest, res: Response) {
  const bookings = db.prepare(`
    SELECT b.*,
      (SELECT r.id FROM reports r WHERE r.booking_id = b.id AND r.is_available = 1 LIMIT 1) as report_id
    FROM bookings b
    WHERE b.user_id = ?
    ORDER BY b.created_at DESC, b.id DESC
  `).all(req.user!.id) as Array<Record<string, unknown>>;

  const itemsStmt = db.prepare('SELECT * FROM booking_items WHERE booking_id = ?');
  const enriched = bookings.map((b) => ({
    ...b,
    items: itemsStmt.all(b.id),
  }));

  res.json({ bookings: enriched });
}

router.get('/bookings', requireAuth, listMyBookingsHandler);
router.get('/bookings/my', requireAuth, listMyBookingsHandler);

router.get('/bookings/:code', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const booking = db.prepare('SELECT * FROM bookings WHERE booking_code = ? OR CAST(id AS TEXT) = ?').get(
    req.params.code,
    req.params.code
  ) as (Record<string, unknown> & { id: number; user_id: number }) | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  if (booking.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have access to this booking.' });
    return;
  }

  const items = db.prepare('SELECT * FROM booking_items WHERE booking_id = ?').all(booking.id);
  const payment = db.prepare('SELECT * FROM payments WHERE booking_id = ? ORDER BY id DESC LIMIT 1').get(booking.id);
  const report = db.prepare('SELECT id, title, is_available, uploaded_at FROM reports WHERE booking_id = ? LIMIT 1').get(booking.id);

  res.json({ booking: { ...booking, items, payment, report } });
});

router.get('/bookings/:id/receipt', (req: AuthenticatedRequest, res: Response) => {
  const accessToken = typeof req.query.accessToken === 'string' ? req.query.accessToken.trim() : '';

  let authUser: { id: number; role: 'user' | 'doctor' | 'admin' } | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const payload = verifyToken(authHeader.slice('Bearer '.length).trim());
    if (payload) {
      const uRow = db.prepare('SELECT id, is_active, role FROM users WHERE id = ?').get(payload.id) as
        | { id: number; is_active: number; role: 'user' | 'doctor' | 'admin' }
        | undefined;
      if (uRow && uRow.is_active) {
        authUser = { id: uRow.id, role: uRow.role };
      }
    }
  }

  const booking = db.prepare('SELECT * FROM bookings WHERE booking_code = ? OR CAST(id AS TEXT) = ?').get(
    req.params.id,
    req.params.id
  ) as (Record<string, unknown> & {
    id: number;
    user_id: number;
    booking_code: string;
    patient_name: string;
    patient_age: number;
    patient_gender: string;
    patient_phone: string;
    collection_type: string;
    address: string;
    city: string;
    pincode: string;
    lab_center: string;
    appointment_date: string;
    time_slot_label: string;
    subtotal: number;
    home_collection_fee: number;
    discount_amount: number;
    total_amount: number;
    payment_status: string;
    status: string;
  }) | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  const verifiedLookup = accessToken ? verifyBookingReceiptToken(accessToken, booking.id) : null;
  const isOwnerOrAdmin = Boolean(authUser && (booking.user_id === authUser.id || authUser.role === 'admin'));
  const isTokenValid = Boolean(verifiedLookup && verifiedLookup.bookingCode === booking.booking_code);

  if (!authUser && !verifiedLookup) {
    res.status(401).json({ error: 'Authentication or verified token required to download PDF.' });
    return;
  }
  if (!isOwnerOrAdmin && !isTokenValid) {
    res.status(403).json({ error: 'Unauthorized receipt download.' });
    return;
  }

  const items = db.prepare('SELECT item_name, quantity, unit_price FROM booking_items WHERE booking_id = ?').all(booking.id) as Array<{
    item_name: string;
    quantity: number;
    unit_price: number;
  }>;
  const hasReport = Boolean(
    db.prepare('SELECT id FROM reports WHERE booking_id = ? AND is_available = 1 LIMIT 1').get(booking.id)
  );
  const resultStatusLabel =
    hasReport || booking.status === 'report_ready' || booking.status === 'completed' ? "It's completed" : 'Pending';

  streamBookingReceiptPdf(res, {
    bookingCode: booking.booking_code,
    patientName: booking.patient_name,
    patientAge: booking.patient_age,
    patientGender: booking.patient_gender,
    patientPhone: booking.patient_phone,
    collectionType: booking.collection_type,
    locationText:
      booking.collection_type === 'home'
        ? `${booking.address}, ${booking.city} - ${booking.pincode}`
        : booking.lab_center,
    appointmentDate: booking.appointment_date,
    timeSlotLabel: booking.time_slot_label,
    subtotal: booking.subtotal,
    homeCollectionFee: booking.home_collection_fee,
    discountAmount: booking.discount_amount,
    totalAmount: booking.total_amount,
    paymentStatus: booking.payment_status,
    status: booking.status,
    resultStatusLabel,
    items,
  });
});

router.patch('/bookings/:id/cancel', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const bookingId = parsePositiveInt(req.params.id);
  if (!bookingId) {
    res.status(400).json({ error: 'Invalid booking ID.' });
    return;
  }
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as
    | { id: number; user_id: number; booking_code: string; status: string }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Unauthorized to cancel this booking.' });
    return;
  }
  if (!['pending', 'confirmed'].includes(booking.status)) {
    res.status(400).json({ error: 'Booking cannot be cancelled once sample collection has started.' });
    return;
  }

  db.prepare("UPDATE bookings SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?").run(bookingId);
  createNotification(
    booking.user_id,
    'Booking Cancelled',
    `Appointment ${booking.booking_code} has been cancelled.`,
    'booking'
  );

  res.json({ success: true });
});

const createOrderSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
});

router.post('/payments/create-order', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid bookingId is required.' });
    return;
  }
  const bookingId = parsed.data.bookingId;

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as
    | { id: number; user_id: number; booking_code: string; total_amount: number; payment_status: string; status: string }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Unauthorized access to payment order.' });
    return;
  }
  if (booking.payment_status === 'paid') {
    res.status(400).json({ error: 'This booking has already been paid.' });
    return;
  }
  if (booking.status === 'cancelled') {
    res.status(400).json({ error: 'Cannot pay for a cancelled booking.' });
    return;
  }

  const amountPaise = Math.round(booking.total_amount * 100);
  const rzpKey = process.env.RAZORPAY_KEY_ID?.trim();
  const rzpSecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  let orderId = `order_demo_${crypto.randomBytes(6).toString('hex')}`;
  let mode: 'razorpay_sandbox' | 'demo_simulator' = 'demo_simulator';

  if (rzpKey && rzpSecret && rzpKey.startsWith('rzp_test_')) {
    try {
      const auth = Buffer.from(`${rzpKey}:${rzpSecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: booking.booking_code,
        }),
      });
      if (rzpRes.ok) {
        const orderJson = (await rzpRes.json()) as { id: string };
        orderId = orderJson.id;
        mode = 'razorpay_sandbox';
      }
    } catch {
      // Fall back cleanly to demo simulator mode
    }
  }

  db.prepare(`
    INSERT INTO payments (booking_id, user_id, razorpay_order_id, amount, currency, status)
    VALUES (?, ?, ?, ?, 'INR', 'created')
  `).run(booking.id, booking.user_id, orderId, booking.total_amount);

  res.json({
    orderId,
    amount: booking.total_amount,
    amountPaise,
    currency: 'INR',
    bookingCode: booking.booking_code,
    keyId: rzpKey || 'rzp_test_demo_mode',
    mode,
  });
});

const verifyPaymentSchema = z.object({
  bookingId: z.coerce.number().int().positive(),
  orderId: z.string().min(3),
  paymentId: z.string().optional().default(''),
  signature: z.string().optional().default(''),
  method: z.string().optional().default('demo_test_upi'),
  outcome: z.enum(['success', 'failed']).optional().default('success'),
});

router.post('/payments/verify', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const parsed = verifyPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment verification payload.' });
    return;
  }

  const d = parsed.data;
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(d.bookingId) as
    | {
        id: number;
        user_id: number;
        booking_code: string;
        patient_name: string;
        patient_phone: string;
        collection_type: string;
        address: string;
        city: string;
        lab_center: string;
        total_amount: number;
        appointment_date: string;
        time_slot_label: string;
        payment_status: string;
        doctor_id: number | null;
        doctor_name: string;
        doctor_email: string;
      }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Unauthorized payment verification.' });
    return;
  }
  if (booking.payment_status === 'paid') {
    res.status(409).json({ error: 'Duplicate payment prevented: this booking is already paid.' });
    return;
  }

  const paymentRow = db.prepare(
    'SELECT * FROM payments WHERE booking_id = ? AND razorpay_order_id = ? ORDER BY id DESC LIMIT 1'
  ).get(booking.id, d.orderId) as { id: number; status: string } | undefined;

  if (!paymentRow) {
    res.status(404).json({ error: 'Matching payment order was not found.' });
    return;
  }

  if (d.outcome === 'failed') {
    db.prepare("UPDATE payments SET status = 'failed', method = ? WHERE id = ?").run(d.method, paymentRow.id);
    db.prepare("UPDATE bookings SET payment_status = 'failed', updated_at = datetime('now') WHERE id = ?").run(booking.id);
    res.status(402).json({ error: 'Payment declined in test mode. You can retry or switch payment method.' });
    return;
  }

  const configuredSecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const isDemoOrder = d.orderId.startsWith('order_demo_');
  if (configuredSecret && !isDemoOrder && !d.signature) {
    res.status(400).json({ error: 'Payment signature is required for verification.' });
    return;
  }

  const secret = configuredSecret || TEST_RAZORPAY_SECRET;
  const paymentId = d.paymentId || `pay_demo_${crypto.randomBytes(6).toString('hex')}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${d.orderId}|${paymentId}`)
    .digest('hex');

  if (d.signature) {
    const sigBuf = Buffer.from(d.signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }
  }

  try {
    db.transaction(() => {
      const paymentUpdate = db.prepare(`
        UPDATE payments
        SET razorpay_payment_id = ?, razorpay_signature = ?, method = ?, status = 'captured'
        WHERE id = ? AND status != 'captured'
      `).run(paymentId, d.signature || expectedSig, d.method, paymentRow.id);

      if (paymentUpdate.changes === 0) {
        throw new Error('ALREADY_PAID');
      }

      let assignedDocId = booking.doctor_id;
      let assignedDocName = booking.doctor_name;
      let assignedDocEmail = booking.doctor_email;
      let assignedDocUserId: number | null = null;

      if (assignedDocId) {
        const doc = db.prepare('SELECT id, user_id, name, email FROM doctors WHERE id = ?').get(assignedDocId) as
          | { id: number; user_id: number | null; name: string; email: string }
          | undefined;
        if (doc) {
          assignedDocName = doc.name;
          assignedDocEmail = doc.email;
          assignedDocUserId = doc.user_id;
        }
      } else if (!assignedDocName) {
        const defaultDoc = db
          .prepare('SELECT id, user_id, name, email FROM doctors WHERE is_active = 1 ORDER BY id ASC LIMIT 1')
          .get() as { id: number; user_id: number | null; name: string; email: string } | undefined;
        if (defaultDoc) {
          assignedDocId = defaultDoc.id;
          assignedDocName = defaultDoc.name;
          assignedDocEmail = defaultDoc.email;
          assignedDocUserId = defaultDoc.user_id;
        }
      }

      const shouldDispatch = Boolean(assignedDocId || assignedDocName);

      const bookingUpdate = db.prepare(`
        UPDATE bookings
        SET payment_status = 'paid',
            status = 'confirmed',
            doctor_id = ?,
            doctor_name = ?,
            doctor_email = ?,
            doctor_dispatch_status = ?,
            doctor_dispatched_at = ?,
            updated_at = datetime('now')
        WHERE id = ? AND payment_status != 'paid'
      `).run(
        assignedDocId,
        assignedDocName,
        assignedDocEmail,
        shouldDispatch ? 'sent_to_doctor' : 'pending',
        shouldDispatch ? new Date().toISOString() : '',
        booking.id
      );

      if (bookingUpdate.changes === 0) {
        throw new Error('ALREADY_PAID');
      }

      createNotification(
        booking.user_id,
        'Booking Confirmed & Payment Verified',
        `Payment of ₹${booking.total_amount} verified for ${booking.booking_code}. Slot: ${booking.appointment_date} (${booking.time_slot_label}).${assignedDocName ? ` Patient details sent to ${assignedDocName}.` : ''}`,
        'payment'
      );

      if (assignedDocUserId) {
        const loc =
          booking.collection_type === 'home'
            ? `${booking.address}, ${booking.city}`
            : booking.lab_center;
        createNotification(
          assignedDocUserId,
          `New Patient Dispatch (${booking.booking_code})`,
          `Patient ${booking.patient_name} (${booking.patient_phone}) scheduled for ${booking.appointment_date} (${booking.time_slot_label}) · ${loc}.`,
          'booking'
        );
      }
    })();
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_PAID') {
      res.status(409).json({ error: 'Duplicate payment prevented: this booking is already paid.' });
      return;
    }
    throw err;
  }

  const updatedBooking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(booking.id);
  res.json({ success: true, bookingCode: booking.booking_code, paymentId, booking: updatedBooking });
});

// ---------- USER REPORTS & NOTIFICATIONS ----------

function listMyReportsHandler(req: AuthenticatedRequest, res: Response) {
  if (req.user!.role === 'user') {
    db.prepare(
      `UPDATE reports SET patient_viewed_at = datetime('now') WHERE user_id = ? AND is_available = 1 AND patient_viewed_at = ''`
    ).run(req.user!.id);
  }

  const rows = db.prepare(`
    SELECT r.*, b.booking_code, b.patient_name, b.patient_age, b.patient_gender, b.appointment_date, b.collection_type,
      b.doctor_name, b.doctor_email
    FROM reports r
    JOIN bookings b ON b.id = r.booking_id
    WHERE r.user_id = ? AND r.is_available = 1
    ORDER BY r.uploaded_at DESC, r.id DESC
  `).all(req.user!.id) as Array<Record<string, unknown>>;

  const itemsStmt = db.prepare('SELECT item_name, quantity FROM booking_items WHERE booking_id = ?');

  res.json({
    reports: rows.map((r) => ({
      ...r,
      biomarkers: parseJsonArray(r.biomarkers_json),
      items: itemsStmt.all(r.booking_id),
    })),
  });
}

router.get('/reports', requireAuth, listMyReportsHandler);
router.get('/reports/my', requireAuth, listMyReportsHandler);

const lookupResultSchema = z.union([
  z.object({
    patientName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
  }),
  z.object({
    bookingCode: z.string().trim().min(4).max(40),
    contact: z.string().trim().min(4).max(160),
  }),
]);

type LookupBookingRow = Record<string, unknown> & {
  id: number;
  booking_code: string;
  patient_name: string;
  patient_age: number;
  patient_gender: string;
  patient_phone: string;
  patient_email: string;
  account_email: string;
  appointment_date: string;
  time_slot_label: string;
  collection_type: string;
  doctor_name: string;
  doctor_email: string;
  status: string;
};

router.post('/reports/lookup', authLimiter, (req: Request, res: Response) => {
  const parsed = lookupResultSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please enter a valid Patient Name and Email ID (or Booking ID with contact).',
    });
    return;
  }

  let matchedBookings: LookupBookingRow[] = [];

  if ('patientName' in parsed.data) {
    const normalizedName = parsed.data.patientName.replace(/\s+/g, ' ').trim().toLowerCase();
    const normalizedEmail = parsed.data.email.trim().toLowerCase();

    const rows = db.prepare(`
      SELECT b.*, u.email as account_email, u.name as account_name
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      WHERE b.status != 'cancelled'
        AND (LOWER(TRIM(b.patient_email)) = ? OR LOWER(TRIM(u.email)) = ?)
      ORDER BY b.created_at DESC, b.id DESC
    `).all(normalizedEmail, normalizedEmail) as Array<LookupBookingRow & { account_name?: string }>;

    matchedBookings = rows.filter((row) => {
      const bName = String(row.patient_name || '').replace(/\s+/g, ' ').trim().toLowerCase();
      const uName = String(row.account_name || '').replace(/\s+/g, ' ').trim().toLowerCase();
      return bName === normalizedName || uName === normalizedName;
    });

    if (matchedBookings.length === 0) {
      res.status(404).json({
        error: 'No test records found matching that Patient Name and Email ID.',
      });
      return;
    }
  } else {
    const bookingCode = parsed.data.bookingCode.toUpperCase();
    const rawContact = parsed.data.contact.trim();
    const normalizedContactEmail = rawContact.toLowerCase();
    const contactDigits = rawContact.replace(/\D/g, '');
    const last10Digits = contactDigits.length >= 10 ? contactDigits.slice(-10) : contactDigits;

    const booking = db.prepare(`
      SELECT b.*, u.email as account_email
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      WHERE UPPER(b.booking_code) = ?
    `).get(bookingCode) as LookupBookingRow | undefined;

    if (!booking) {
      res.status(404).json({ error: 'No booking found matching that Booking ID and contact details.' });
      return;
    }

    const phoneDigits = String(booking.patient_phone || '').replace(/\D/g, '');
    const phoneLast10 = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : phoneDigits;
    const emailMatch =
      rawContact.includes('@') &&
      ((booking.patient_email && booking.patient_email.toLowerCase() === normalizedContactEmail) ||
        (booking.account_email && booking.account_email.toLowerCase() === normalizedContactEmail));
    const phoneMatch = Boolean(last10Digits && last10Digits.length >= 7 && phoneLast10 === last10Digits);

    if (!emailMatch && !phoneMatch) {
      res.status(404).json({ error: 'No booking found matching that Booking ID and contact details.' });
      return;
    }

    matchedBookings = [booking];
  }

  const itemsStmt = db.prepare('SELECT * FROM booking_items WHERE booking_id = ?');
  const reportStmt = db.prepare(
    'SELECT * FROM reports WHERE booking_id = ? AND is_available = 1 ORDER BY id DESC LIMIT 1'
  );

  const matches = matchedBookings.map((booking) => {
    const items = itemsStmt.all(booking.id);
    const reportRow = reportStmt.get(booking.id) as
      | (Record<string, unknown> & { id: number; biomarkers_json: string; patient_viewed_at?: string })
      | undefined;
    const receiptToken = signBookingReceiptToken(booking.id, booking.booking_code);
    const isCompletedBooking =
      Boolean(reportRow) || booking.status === 'report_ready' || booking.status === 'completed';

    const sanitizedBooking = {
      id: booking.id,
      booking_code: booking.booking_code,
      patient_name: booking.patient_name,
      patient_age: booking.patient_age,
      patient_gender: booking.patient_gender,
      collection_type: booking.collection_type,
      city: booking.city,
      lab_center: booking.lab_center,
      appointment_date: booking.appointment_date,
      time_slot_label: booking.time_slot_label,
      subtotal: booking.subtotal,
      home_collection_fee: booking.home_collection_fee,
      discount_amount: booking.discount_amount,
      total_amount: booking.total_amount,
      status: booking.status,
      payment_status: booking.payment_status,
      doctor_id: booking.doctor_id,
      doctor_name: booking.doctor_name,
      doctor_email: booking.doctor_email,
      doctor_dispatch_status: booking.doctor_dispatch_status,
      created_at: booking.created_at,
      updated_at: booking.updated_at,
      items,
    };

    if (!reportRow) {
      return {
        booking: sanitizedBooking,
        report: null,
        accessToken: null,
        receiptToken,
        resultStatus: 'pending' as const,
        completionStatus: isCompletedBooking ? ('completed' as const) : ('pending' as const),
        clinicalStatus: isCompletedBooking ? ('normal' as const) : ('pending' as const),
      };
    }

    const biomarkers = parseJsonArray<{ flag?: string }>(reportRow.biomarkers_json);
    const hasAbnormal = biomarkers.some((bm) => bm.flag && bm.flag !== 'Normal');
    const accessToken = signReportAccessToken(reportRow.id, booking.booking_code);
    const hasPatientViewed = Boolean(String(reportRow.patient_viewed_at || '').trim());
    return {
      booking: sanitizedBooking,
      report: {
        id: reportRow.id,
        booking_id: reportRow.booking_id,
        title: reportRow.title,
        summary_notes: reportRow.summary_notes,
        verified_by: reportRow.verified_by,
        report_status: reportRow.report_status,
        is_available: reportRow.is_available,
        patient_viewed_at: reportRow.patient_viewed_at,
        uploaded_at: reportRow.uploaded_at,
        booking_code: booking.booking_code,
        patient_name: booking.patient_name,
        patient_age: booking.patient_age,
        patient_gender: booking.patient_gender,
        appointment_date: booking.appointment_date,
        collection_type: booking.collection_type,
        doctor_name: booking.doctor_name,
        doctor_email: booking.doctor_email,
        biomarkers,
      },
      accessToken,
      receiptToken,
      resultStatus: hasPatientViewed ? ('viewed' as const) : ('ready_unviewed' as const),
      completionStatus: 'completed' as const,
      clinicalStatus: hasAbnormal ? ('attention' as const) : ('normal' as const),
    };
  });

  res.json({
    matches,
    booking: matches[0].booking,
    report: matches[0].report,
    accessToken: matches[0].accessToken,
    receiptToken: matches[0].receiptToken,
    resultStatus: matches[0].resultStatus,
    completionStatus: matches[0].completionStatus,
    clinicalStatus: matches[0].clinicalStatus,
  });
});

function isDoctorAssignedToBooking(userId: number, doctorId: number | null): boolean {
  if (!doctorId) return false;
  const doc = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(userId) as { id: number } | undefined;
  return Boolean(doc && doc.id === doctorId);
}

router.get('/reports/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const reportId = parsePositiveInt(req.params.id);
  if (!reportId) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }

  const row = db.prepare(`
    SELECT r.*, b.booking_code, b.patient_name, b.patient_age, b.patient_gender, b.patient_phone,
      b.appointment_date, b.collection_type, b.doctor_id, b.doctor_name, b.doctor_email
    FROM reports r
    JOIN bookings b ON b.id = r.booking_id
    WHERE r.id = ?
  `).get(reportId) as
    | (Record<string, unknown> & { user_id: number; is_available: number; doctor_id: number | null })
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  const isOwner = row.user_id === req.user!.id;
  const isAdmin = req.user!.role === 'admin';
  const isAssignedDoc = req.user!.role === 'doctor' && isDoctorAssignedToBooking(req.user!.id, row.doctor_id);

  if (!isOwner && !isAdmin && !isAssignedDoc) {
    res.status(403).json({ error: 'Access denied to this diagnostic report.' });
    return;
  }

  if (!row.is_available && !isAdmin && !isAssignedDoc) {
    res.status(404).json({ error: 'This report is not yet published.' });
    return;
  }

  if (isOwner && req.user!.role === 'user' && !row.patient_viewed_at) {
    db.prepare(`UPDATE reports SET patient_viewed_at = datetime('now') WHERE id = ? AND patient_viewed_at = ''`).run(
      reportId
    );
    row.patient_viewed_at = new Date().toISOString();
  }

  res.json({ report: { ...row, biomarkers: parseJsonArray(row.biomarkers_json) } });
});

router.get('/reports/:id/download', (req: AuthenticatedRequest, res: Response) => {
  const reportId = parsePositiveInt(req.params.id);
  if (!reportId) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }
  const accessToken = typeof req.query.accessToken === 'string' ? req.query.accessToken.trim() : '';

  let authUser: { id: number; role: 'user' | 'doctor' | 'admin' } | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const payload = verifyToken(authHeader.slice('Bearer '.length).trim());
    if (payload) {
      const uRow = db.prepare('SELECT id, is_active, role FROM users WHERE id = ?').get(payload.id) as
        | { id: number; is_active: number; role: 'user' | 'doctor' | 'admin' }
        | undefined;
      if (uRow && uRow.is_active) {
        authUser = { id: uRow.id, role: uRow.role };
      }
    }
  }

  const verifiedLookup = accessToken ? verifyReportAccessToken(accessToken, reportId) : null;
  if (!authUser && !verifiedLookup) {
    res.status(401).json({ error: 'Authentication or verified report token required.' });
    return;
  }

  const row = db.prepare(`
    SELECT r.*, b.booking_code, b.patient_name, b.patient_age, b.patient_gender, b.patient_phone,
      b.appointment_date, b.collection_type, b.doctor_id
    FROM reports r
    JOIN bookings b ON b.id = r.booking_id
    WHERE r.id = ?
  `).get(reportId) as
    | (Record<string, unknown> & {
        id: number;
        user_id: number;
        doctor_id: number | null;
        is_available: number;
        file_path: string;
        cloudinary_url: string;
        original_filename: string;
        booking_code: string;
        title: string;
        patient_name: string;
        patient_age: number;
        patient_gender: string;
        patient_phone: string;
        appointment_date: string;
        collection_type: string;
        uploaded_at: string;
        verified_by: string;
        summary_notes: string;
        biomarkers_json: string;
      })
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Diagnostic report not found.' });
    return;
  }

  const isOwner = Boolean(authUser && row.user_id === authUser.id);
  const isAdmin = Boolean(authUser && authUser.role === 'admin');
  const isAssignedDoc = Boolean(
    authUser && authUser.role === 'doctor' && isDoctorAssignedToBooking(authUser.id, row.doctor_id)
  );
  const isTokenValid = Boolean(verifiedLookup && verifiedLookup.bookingCode === row.booking_code);

  if (!isOwner && !isAdmin && !isAssignedDoc && !isTokenValid) {
    res.status(403).json({ error: 'You are not authorized to download this report.' });
    return;
  }
  if (!row.is_available && !isAdmin && !isAssignedDoc) {
    res.status(404).json({ error: 'This report is currently unavailable.' });
    return;
  }

  if (isOwner && authUser?.role === 'user' && !row.patient_viewed_at) {
    db.prepare(`UPDATE reports SET patient_viewed_at = datetime('now') WHERE id = ? AND patient_viewed_at = ''`).run(
      reportId
    );
  }

  if (row.file_path) {
    const resolved = path.resolve(UPLOADS_DIR, path.basename(row.file_path));
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      const downloadName = row.original_filename || `${row.booking_code}-report${path.extname(resolved)}`;
      res.download(resolved, downloadName);
      return;
    }
  }

  streamDiagnosticReportPdf(res, {
    bookingCode: row.booking_code,
    reportTitle: row.title,
    patientName: row.patient_name,
    patientAge: row.patient_age,
    patientGender: row.patient_gender,
    patientPhone: row.patient_phone,
    appointmentDate: row.appointment_date,
    collectionType: row.collection_type,
    uploadedAt: row.uploaded_at,
    verifiedBy: row.verified_by,
    summaryNotes: row.summary_notes,
    biomarkers: parseJsonArray<BiomarkerEntry>(row.biomarkers_json),
  });
});

router.get('/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const notifications = db.prepare(`
    SELECT * FROM notifications
    WHERE user_id = ?
    ORDER BY created_at DESC, id DESC
    LIMIT 40
  `).all(req.user!.id);
  res.json({ notifications });
});

router.patch('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ success: true });
});

router.patch('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const notificationId = parsePositiveInt(req.params.id);
  if (!notificationId) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  const result = db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    notificationId,
    req.user!.id
  );
  if (result.changes === 0) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ success: true });
});

// ---------- ADMIN ROUTES ----------

function adminDashboardStatsHandler(_req: AuthenticatedRequest, res: Response) {
  const usersCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'user'").get() as { c: number }).c;
  const bookingsCount = (db.prepare('SELECT COUNT(*) as c FROM bookings').get() as { c: number }).c;
  const upcomingCount = (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status IN ('pending', 'confirmed', 'sample_collected', 'processing')").get() as { c: number }).c;
  const completedCount = (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status IN ('report_ready', 'completed')").get() as { c: number }).c;
  const cancelledCount = (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status = 'cancelled'").get() as { c: number }).c;
  const activeTests = (db.prepare('SELECT COUNT(*) as c FROM tests WHERE is_active = 1').get() as { c: number }).c;
  const activePackages = (db.prepare('SELECT COUNT(*) as c FROM health_packages WHERE is_active = 1').get() as { c: number }).c;
  const revenue = (db.prepare("SELECT COALESCE(SUM(total_amount), 0) as total FROM bookings WHERE payment_status = 'paid'").get() as { total: number }).total;
  const homeCollectionsPending = (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE collection_type = 'home' AND status IN ('pending', 'confirmed')").get() as { c: number }).c;
  const reportsPublished = (db.prepare('SELECT COUNT(*) as c FROM reports WHERE is_available = 1').get() as { c: number }).c;

  const statusBreakdown = db.prepare(`
    SELECT status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as amount
    FROM bookings
    GROUP BY status
  `).all();

  const recentBookings = db.prepare(`
    SELECT b.*, u.email as user_email
    FROM bookings b
    JOIN users u ON u.id = b.user_id
    ORDER BY b.created_at DESC, b.id DESC
    LIMIT 8
  `).all();

  res.json({
    stats: {
      usersCount,
      bookingsCount,
      upcomingCount,
      completedCount,
      cancelledCount,
      activeTests,
      activePackages,
      revenue,
      homeCollectionsPending,
      reportsPublished,
    },
    statusBreakdown,
    recentBookings,
  });
}

router.get('/admin/stats', requireAdmin, adminDashboardStatsHandler);
router.get('/admin/dashboard', requireAdmin, adminDashboardStatsHandler);

// Categories CRUD
const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional().default(''),
  sortOrder: z.coerce.number().int().optional().default(0),
});

function createCategoryHandler(req: AuthenticatedRequest, res: Response) {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category data.' });
    return;
  }
  const slug = slugify(parsed.data.name);
  try {
    const result = db.prepare(
      'INSERT INTO categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?)'
    ).run(parsed.data.name, slug, parsed.data.description, parsed.data.sortOrder);
    const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ category });
  } catch {
    res.status(409).json({ error: 'A category with this name already exists.' });
  }
}

function updateCategoryHandler(req: AuthenticatedRequest, res: Response) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid category data.' });
    return;
  }
  const slug = slugify(parsed.data.name);
  try {
    const result = db.prepare('UPDATE categories SET name = ?, slug = ?, description = ?, sort_order = ? WHERE id = ?').run(
      parsed.data.name,
      slug,
      parsed.data.description,
      parsed.data.sortOrder,
      id
    );
    if (result.changes === 0) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    res.json({ category });
  } catch {
    res.status(409).json({ error: 'A category with this name already exists.' });
  }
}

function deleteCategoryHandler(req: AuthenticatedRequest, res: Response) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  const testCount = (db.prepare('SELECT COUNT(*) as c FROM tests WHERE category_id = ?').get(id) as { c: number }).c;
  if (testCount > 0) {
    res.status(409).json({ error: 'Reassign or delete blood tests in this category before removing it.' });
    return;
  }
  const result = db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  res.json({ success: true });
}

router.post('/admin/categories', requireAdmin, createCategoryHandler);
router.put('/admin/categories/:id', requireAdmin, updateCategoryHandler);
router.delete('/admin/categories/:id', requireAdmin, deleteCategoryHandler);
router.post('/categories', requireAdmin, createCategoryHandler);
router.put('/categories/:id', requireAdmin, updateCategoryHandler);
router.delete('/categories/:id', requireAdmin, deleteCategoryHandler);

// Tests CRUD
router.get('/admin/tests', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const rows = db.prepare(`
    SELECT t.*, c.name as category_name
    FROM tests t
    JOIN categories c ON c.id = t.category_id
    ORDER BY t.id DESC
  `).all() as Array<Record<string, unknown>>;

  res.json({ tests: rows.map((r) => ({ ...r, parameters: parseJsonArray(r.parameters_json) })) });
});

const DEFAULT_TEST_IMAGE = '/src/assets/images/cbc_hematology_test_1796031027434.jpg';

const adminTestSchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(150),
  code: z.string().trim().min(2).max(30),
  shortDescription: z.string().trim().min(5).max(300),
  description: z.string().trim().min(5).max(2000),
  sampleType: z.string().trim().min(2).max(80),
  fastingRequired: z.boolean().optional().default(false),
  fastingHours: z.coerce.number().int().min(0).max(24).optional().default(0),
  reportTime: z.string().trim().min(2).max(60),
  parametersCount: z.coerce.number().int().min(1).max(200).optional().default(1),
  preparationInstructions: z.string().trim().max(500).optional().default(''),
  price: z.coerce.number().positive(),
  mrp: z.coerce.number().positive(),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => !val || val.startsWith('/') || val.startsWith('https://') || val.startsWith('http://'),
      'Image URL must be a relative path or an http(s) URL.'
    )
    .optional()
    .default(''),
  isActive: z.boolean().optional().default(true),
  parameters: z
    .array(
      z.object({
        name: z.string(),
        unit: z.string().optional().default(''),
        referenceRange: z.string().optional().default(''),
      })
    )
    .optional()
    .default([]),
});

function createTestHandler(req: AuthenticatedRequest, res: Response) {
  const parsed = adminTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid test fields.' });
    return;
  }
  const d = parsed.data;
  const slug = `${slugify(d.name)}-${crypto.randomInt(100, 999)}`;
  const imageUrl = d.imageUrl || DEFAULT_TEST_IMAGE;
  try {
    const result = db.prepare(`
      INSERT INTO tests (
        category_id, name, slug, code, short_description, description,
        sample_type, fasting_required, fasting_hours, report_time,
        parameters_count, parameters_json, preparation_instructions, price, mrp, image_url, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      d.categoryId,
      d.name,
      slug,
      d.code.toUpperCase(),
      d.shortDescription,
      d.description,
      d.sampleType,
      d.fastingRequired ? 1 : 0,
      d.fastingHours,
      d.reportTime,
      d.parameters.length || d.parametersCount,
      JSON.stringify(d.parameters),
      d.preparationInstructions,
      d.price,
      Math.max(d.mrp, d.price),
      imageUrl,
      d.isActive ? 1 : 0
    );
    const test = db.prepare('SELECT * FROM tests WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ test });
  } catch {
    res.status(409).json({ error: 'Test code already exists. Please use a unique test code.' });
  }
}

function updateTestHandler(req: AuthenticatedRequest, res: Response) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid test ID.' });
    return;
  }
  const parsed = adminTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid test data.' });
    return;
  }
  const d = parsed.data;
  const existing = db.prepare('SELECT image_url FROM tests WHERE id = ?').get(id) as { image_url: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Blood test not found.' });
    return;
  }
  const imageUrl = d.imageUrl || existing.image_url || DEFAULT_TEST_IMAGE;
  try {
    db.prepare(`
      UPDATE tests SET
        category_id = ?, name = ?, code = ?, short_description = ?, description = ?,
        sample_type = ?, fasting_required = ?, fasting_hours = ?, report_time = ?,
        parameters_count = ?, parameters_json = ?, preparation_instructions = ?,
        price = ?, mrp = ?, image_url = ?, is_active = ?
      WHERE id = ?
    `).run(
      d.categoryId,
      d.name,
      d.code.toUpperCase(),
      d.shortDescription,
      d.description,
      d.sampleType,
      d.fastingRequired ? 1 : 0,
      d.fastingHours,
      d.reportTime,
      d.parameters.length || d.parametersCount,
      JSON.stringify(d.parameters),
      d.preparationInstructions,
      d.price,
      Math.max(d.mrp, d.price),
      imageUrl,
      d.isActive ? 1 : 0,
      id
    );
    const test = db.prepare('SELECT * FROM tests WHERE id = ?').get(id);
    res.json({ test });
  } catch {
    res.status(409).json({ error: 'Test code already exists. Please use a unique test code.' });
  }
}

function deleteTestHandler(req: AuthenticatedRequest, res: Response) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid test ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM tests WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Blood test not found.' });
    return;
  }
  res.json({ success: true });
}

router.post('/admin/tests', requireAdmin, createTestHandler);
router.put('/admin/tests/:id', requireAdmin, updateTestHandler);
router.delete('/admin/tests/:id', requireAdmin, deleteTestHandler);
router.post('/tests', requireAdmin, createTestHandler);
router.put('/tests/:id', requireAdmin, updateTestHandler);
router.delete('/tests/:id', requireAdmin, deleteTestHandler);

// Packages CRUD
router.get('/admin/packages', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM health_packages ORDER BY id DESC').all() as Array<Record<string, unknown>>;
  res.json({
    packages: rows.map((r) => ({
      ...r,
      test_ids: parseJsonArray<number>(r.test_ids_json),
      highlights: parseJsonArray<string>(r.highlights_json),
    })),
  });
});

const adminPackageSchema = z.object({
  name: z.string().trim().min(2).max(160),
  tagline: z.string().trim().min(5).max(250),
  description: z.string().trim().min(5).max(2000),
  testsIncludedCount: z.coerce.number().int().min(1).max(300),
  testIds: z.array(z.coerce.number().int().positive()).optional().default([]),
  highlights: z.array(z.string().trim().min(1)).optional().default([]),
  sampleType: z.string().trim().min(2).max(80).default('Blood & Urine'),
  fastingRequired: z.boolean().optional().default(true),
  reportTime: z.string().trim().min(2).max(60).default('12 hours'),
  price: z.coerce.number().positive(),
  mrp: z.coerce.number().positive(),
  isActive: z.boolean().optional().default(true),
});

function createPackageHandler(req: AuthenticatedRequest, res: Response) {
  const parsed = adminPackageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid health package details.' });
    return;
  }
  const d = parsed.data;
  const slug = `${slugify(d.name)}-${crypto.randomInt(100, 999)}`;
  const result = db.prepare(`
    INSERT INTO health_packages (
      name, slug, tagline, description, tests_included_count, test_ids_json,
      highlights_json, sample_type, fasting_required, report_time, price, mrp, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    d.name,
    slug,
    d.tagline,
    d.description,
    d.testsIncludedCount,
    JSON.stringify(d.testIds),
    JSON.stringify(d.highlights),
    d.sampleType,
    d.fastingRequired ? 1 : 0,
    d.reportTime,
    d.price,
    Math.max(d.mrp, d.price),
    d.isActive ? 1 : 0
  );
  const pkg = db.prepare('SELECT * FROM health_packages WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ package: pkg });
}

function updatePackageHandler(req: AuthenticatedRequest, res: Response) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid package ID.' });
    return;
  }
  const parsed = adminPackageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid package details.' });
    return;
  }
  const d = parsed.data;
  const result = db.prepare(`
    UPDATE health_packages SET
      name = ?, tagline = ?, description = ?, tests_included_count = ?, test_ids_json = ?,
      highlights_json = ?, sample_type = ?, fasting_required = ?, report_time = ?,
      price = ?, mrp = ?, is_active = ?
    WHERE id = ?
  `).run(
    d.name,
    d.tagline,
    d.description,
    d.testsIncludedCount,
    JSON.stringify(d.testIds),
    JSON.stringify(d.highlights),
    d.sampleType,
    d.fastingRequired ? 1 : 0,
    d.reportTime,
    d.price,
    Math.max(d.mrp, d.price),
    d.isActive ? 1 : 0,
    id
  );
  if (result.changes === 0) {
    res.status(404).json({ error: 'Health package not found.' });
    return;
  }
  const pkg = db.prepare('SELECT * FROM health_packages WHERE id = ?').get(id);
  res.json({ package: pkg });
}

function deletePackageHandler(req: AuthenticatedRequest, res: Response) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid package ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM health_packages WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Health package not found.' });
    return;
  }
  res.json({ success: true });
}

router.post('/admin/packages', requireAdmin, createPackageHandler);
router.put('/admin/packages/:id', requireAdmin, updatePackageHandler);
router.delete('/admin/packages/:id', requireAdmin, deletePackageHandler);
router.post('/packages', requireAdmin, createPackageHandler);
router.put('/packages/:id', requireAdmin, updatePackageHandler);
router.delete('/packages/:id', requireAdmin, deletePackageHandler);

// Admin Bookings Management
router.get('/admin/bookings', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const status = String(req.query.status || '');
  const collectionType = String(req.query.collectionType || '');
  const date = String(req.query.date || '');
  const q = String(req.query.q || '').trim();

  const where: string[] = ['1=1'];
  const params: unknown[] = [];

  if (status && status !== 'all') {
    where.push('b.status = ?');
    params.push(status);
  }
  if (collectionType && collectionType !== 'all') {
    where.push('b.collection_type = ?');
    params.push(collectionType);
  }
  if (date) {
    where.push('b.appointment_date = ?');
    params.push(date);
  }
  if (q) {
    where.push('(b.booking_code LIKE ? OR b.patient_name LIKE ? OR u.email LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const bookings = db.prepare(`
    SELECT b.*, u.name as account_name, u.email as account_email,
      (SELECT r.id FROM reports r WHERE r.booking_id = b.id ORDER BY r.id DESC LIMIT 1) as report_id,
      (SELECT r.title FROM reports r WHERE r.booking_id = b.id ORDER BY r.id DESC LIMIT 1) as report_title
    FROM bookings b
    JOIN users u ON u.id = b.user_id
    WHERE ${where.join(' AND ')}
    ORDER BY b.created_at DESC, b.id DESC
  `).all(...params) as Array<Record<string, unknown>>;

  const itemsStmt = db.prepare('SELECT * FROM booking_items WHERE booking_id = ?');
  res.json({ bookings: bookings.map((b) => ({ ...b, items: itemsStmt.all(b.id) })) });
});

const statusUpdateSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'sample_collected', 'processing', 'report_ready', 'completed', 'cancelled']),
});

function updateBookingStatusHandler(req: AuthenticatedRequest, res: Response) {
  const bookingId = parsePositiveInt(req.params.id);
  if (!bookingId) {
    res.status(400).json({ error: 'Invalid booking ID.' });
    return;
  }
  const parsed = statusUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid booking status.' });
    return;
  }
  const booking = db
    .prepare('SELECT id, user_id, booking_code, doctor_name FROM bookings WHERE id = ?')
    .get(bookingId) as { id: number; user_id: number; booking_code: string; doctor_name: string } | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  db.prepare("UPDATE bookings SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
    parsed.data.status,
    bookingId
  );

  if (parsed.data.status === 'report_ready' || parsed.data.status === 'completed') {
    const existingReport = db
      .prepare('SELECT id FROM reports WHERE booking_id = ? AND is_available = 1 LIMIT 1')
      .get(bookingId);
    if (!existingReport) {
      const items = db
        .prepare('SELECT item_name FROM booking_items WHERE booking_id = ?')
        .all(bookingId) as Array<{ item_name: string }>;
      const panelName = items.map((i) => i.item_name).join(', ') || 'Comprehensive Diagnostic Panel';
      const defaultBiomarkers = [
        { name: 'Hemoglobin (Hb)', value: '13.9', unit: 'g/dL', referenceRange: '12.0 - 15.5', flag: 'Normal' },
        { name: 'Fasting Blood Glucose', value: '90', unit: 'mg/dL', referenceRange: '70 - 99', flag: 'Normal' },
        { name: 'Total Cholesterol', value: '174', unit: 'mg/dL', referenceRange: '< 200', flag: 'Normal' },
        { name: 'Ultrasensitive TSH', value: '2.25', unit: 'uIU/mL', referenceRange: '0.40 - 4.20', flag: 'Normal' },
      ];
      db.prepare(`
        INSERT INTO reports (
          booking_id, user_id, title, summary_notes, biomarkers_json, report_status, verified_by, is_available
        ) VALUES (?, ?, ?, ?, ?, 'published', ?, 1)
      `).run(
        booking.id,
        booking.user_id,
        `${panelName} Report`,
        'Test analysis completed. All evaluated diagnostic parameters are within normal reference ranges.',
        JSON.stringify(defaultBiomarkers),
        booking.doctor_name ? `${booking.doctor_name} & Dr. Sunita Sharma, MD (Pathology)` : 'Dr. Sunita Sharma, MD (Pathology)'
      );
    }
  }

  const labels: Record<string, string> = {
    confirmed: 'Confirmed',
    sample_collected: 'Sample Collected',
    processing: 'Lab Processing Started',
    report_ready: 'Diagnostic Report Ready',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };

  createNotification(
    booking.user_id,
    `Booking ${booking.booking_code}: ${labels[parsed.data.status] || parsed.data.status}`,
    `Your appointment status is now "${labels[parsed.data.status] || parsed.data.status}".`,
    parsed.data.status === 'report_ready' || parsed.data.status === 'completed' ? 'report' : 'booking'
  );

  res.json({ success: true });
}

router.patch('/admin/bookings/:id/status', requireAdmin, updateBookingStatusHandler);
router.patch('/bookings/:id/status', requireAdmin, updateBookingStatusHandler);

// Admin Users & Payments
router.get('/admin/users', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const q = String(req.query.q || '').trim();
  const where = q ? 'WHERE u.name LIKE ? OR u.email LIKE ?' : '';
  const params = q ? [`%${q}%`, `%${q}%`] : [];
  const users = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.age, u.gender, u.city, u.role, u.is_active, u.created_at,
      COUNT(b.id) as booking_count,
      COALESCE(SUM(CASE WHEN b.payment_status = 'paid' THEN b.total_amount ELSE 0 END), 0) as total_spent
    FROM users u
    LEFT JOIN bookings b ON b.user_id = u.id
    ${where}
    GROUP BY u.id
    ORDER BY u.created_at DESC
  `).all(...params);
  res.json({ users });
});

router.get('/admin/users/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  const user = db.prepare(
    'SELECT id, name, email, phone, age, gender, address, city, pincode, role, is_active, created_at FROM users WHERE id = ?'
  ).get(userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const bookings = db.prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC').all(userId);
  res.json({ user, bookings });
});

const toggleUserStatusSchema = z.object({
  isActive: z.boolean(),
});

router.patch('/admin/users/:id/status', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  if (userId === req.user!.id) {
    res.status(400).json({ error: 'Cannot deactivate your own active admin account.' });
    return;
  }
  const parsed = toggleUserStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid account status payload.' });
    return;
  }
  const isActive = parsed.data.isActive ? 1 : 0;
  const result = db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive, userId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ success: true });
});

router.get('/admin/payments', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const payments = db.prepare(`
    SELECT p.*, b.booking_code, b.patient_name, u.email as user_email
    FROM payments p
    JOIN bookings b ON b.id = p.booking_id
    JOIN users u ON u.id = p.user_id
    ORDER BY p.created_at DESC, p.id DESC
  `).all();
  res.json({ payments });
});

// Admin Reports Upload & Management
router.get('/admin/reports', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const rows = db.prepare(`
    SELECT r.*, b.booking_code, b.patient_name, u.email as user_email
    FROM reports r
    JOIN bookings b ON b.id = r.booking_id
    JOIN users u ON u.id = r.user_id
    ORDER BY r.uploaded_at DESC, r.id DESC
  `).all() as Array<Record<string, unknown>>;

  res.json({
    reports: rows.map((r) => ({ ...r, biomarkers: parseJsonArray(r.biomarkers_json) })),
  });
});

async function uploadReportHandler(req: AuthenticatedRequest, res: Response) {
  const uploadedTempPath = req.file?.path;
  try {
    const bookingId = parsePositiveInt(req.body?.bookingId);
    const title = String(req.body?.title || '').trim();
    const summaryNotes = String(req.body?.summaryNotes || '').trim();
    const verifiedBy = String(req.body?.verifiedBy || 'Dr. Sunita Sharma, MD (Pathology)').trim();
    const reportStatus = ['draft', 'verified', 'published'].includes(String(req.body?.reportStatus))
      ? String(req.body.reportStatus)
      : 'published';
    const rawBiomarkers = req.body?.biomarkers;

    if (!bookingId || !title) {
      unlinkUploadedFile(uploadedTempPath);
      res.status(400).json({ error: 'Booking ID and report title are required.' });
      return;
    }

    const booking = db.prepare('SELECT id, user_id, booking_code FROM bookings WHERE id = ?').get(bookingId) as
      | { id: number; user_id: number; booking_code: string }
      | undefined;

    if (!booking) {
      unlinkUploadedFile(uploadedTempPath);
      res.status(404).json({ error: 'Target booking not found.' });
      return;
    }

    let biomarkers: BiomarkerEntry[] = [];
    if (typeof rawBiomarkers === 'string' && rawBiomarkers.trim()) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawBiomarkers);
      } catch {
        unlinkUploadedFile(uploadedTempPath);
        res.status(400).json({ error: 'Biomarkers must be a valid JSON array.' });
        return;
      }
      const checked = z.array(biomarkerSchema).safeParse(parsedJson);
      if (!checked.success) {
        unlinkUploadedFile(uploadedTempPath);
        res.status(400).json({ error: 'Each biomarker entry requires a valid name and value.' });
        return;
      }
      biomarkers = checked.data;
    }

    const filePath = req.file ? req.file.filename : '';
    const originalFilename = req.file ? req.file.originalname : '';
    const cloudinaryUrl = req.file ? await uploadToCloudinaryIfConfigured(req.file.path) : '';

    const result = db.transaction(() => {
      const ins = db.prepare(`
        INSERT INTO reports (
          booking_id, user_id, title, summary_notes, file_path, cloudinary_url, original_filename,
          biomarkers_json, report_status, verified_by, is_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `).run(
        booking.id,
        booking.user_id,
        title,
        summaryNotes,
        filePath,
        cloudinaryUrl,
        originalFilename,
        JSON.stringify(biomarkers),
        reportStatus,
        verifiedBy
      );

      db.prepare(`
        UPDATE bookings SET status = 'report_ready', updated_at = datetime('now')
        WHERE id = ? AND status != 'cancelled'
      `).run(booking.id);

      createNotification(
        booking.user_id,
        `Report Published (${booking.booking_code})`,
        `"${title}" is now available in your Test Reports section for viewing and PDF download.`,
        'report'
      );

      return Number(ins.lastInsertRowid);
    })();

    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(result);
    res.status(201).json({ report });
  } catch (err) {
    unlinkUploadedFile(uploadedTempPath);
    throw err;
  }
}

router.post('/admin/reports', requireAdmin, reportUpload.single('file'), uploadReportHandler);
router.post('/reports/upload', requireAdmin, reportUpload.single('file'), uploadReportHandler);

const reportAvailabilitySchema = z.object({
  isAvailable: z.boolean(),
  reportStatus: z.enum(['draft', 'verified', 'published']).optional(),
});

router.patch('/admin/reports/:id/availability', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const reportId = parsePositiveInt(req.params.id);
  if (!reportId) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }
  const parsed = reportAvailabilitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid report availability payload.' });
    return;
  }

  const isAvailable = parsed.data.isAvailable ? 1 : 0;
  const result = parsed.data.reportStatus
    ? db.prepare('UPDATE reports SET is_available = ?, report_status = ? WHERE id = ?').run(
        isAvailable,
        parsed.data.reportStatus,
        reportId
      )
    : db.prepare('UPDATE reports SET is_available = ? WHERE id = ?').run(isAvailable, reportId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  res.json({ success: true });
});

router.delete('/admin/reports/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }
  const existing = db.prepare('SELECT id, file_path FROM reports WHERE id = ?').get(id) as
    | { id: number; file_path: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  if (existing.file_path) {
    const resolved = path.resolve(UPLOADS_DIR, path.basename(existing.file_path));
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }
  db.prepare('DELETE FROM reports WHERE id = ?').run(id);
  res.json({ success: true });
});

const adminNotificationSchema = z.object({
  userId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(2).max(160),
  message: z.string().trim().min(2).max(1000),
  type: z.enum(['booking', 'payment', 'report', 'system']).optional().default('system'),
});

router.post('/admin/notifications', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const parsed = adminNotificationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Notification title and message are required.' });
    return;
  }

  if (parsed.data.userId) {
    const targetUser = db.prepare('SELECT id FROM users WHERE id = ?').get(parsed.data.userId);
    if (!targetUser) {
      res.status(404).json({ error: 'Recipient user not found.' });
      return;
    }
  }

  createNotification(parsed.data.userId ?? null, parsed.data.title, parsed.data.message, parsed.data.type);
  res.status(201).json({ success: true });
});

router.get('/admin/notifications', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const notifications = db.prepare(`
    SELECT n.*, u.name as user_name, u.email as user_email
    FROM notifications n
    LEFT JOIN users u ON u.id = n.user_id
    ORDER BY n.created_at DESC, n.id DESC
    LIMIT 50
  `).all();
  res.json({ notifications });
});

// ---------- ADMIN DOCTORS, RANDOM LOGINS & DISPATCH VERIFICATION ----------

function generateRandomDoctorPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!';
  const all = upper + lower + digits;
  const pick = (pool: string) => pool[crypto.randomInt(0, pool.length)];
  const chars = [
    pick(upper),
    pick(lower),
    pick(digits),
    pick(symbols),
    pick(all),
    pick(all),
    pick(all),
    pick(all),
    pick(digits),
    pick(upper),
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

router.get('/admin/doctors', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const doctors = db.prepare(`
    SELECT d.*,
      CASE WHEN u.id IS NOT NULL THEN 1 ELSE 0 END as has_login,
      COALESCE(u.is_active, 0) as login_active,
      (SELECT COUNT(*) FROM bookings b WHERE b.doctor_id = d.id AND b.doctor_dispatch_status != 'pending') as dispatched_count,
      (SELECT COUNT(*) FROM bookings b WHERE b.doctor_id = d.id AND b.status != 'cancelled') as consulted_bookings_count,
      (SELECT COUNT(*) FROM reports r JOIN bookings b ON b.id = r.booking_id WHERE b.doctor_id = d.id) as reports_count
    FROM doctors d
    LEFT JOIN users u ON u.id = d.user_id
    ORDER BY d.id ASC
  `).all();
  res.json({ doctors });
});

router.get('/admin/doctors/:id/reports', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const doctorId = parsePositiveInt(req.params.id);
  if (!doctorId) {
    res.status(400).json({ error: 'Invalid doctor ID.' });
    return;
  }
  const doctor = db
    .prepare('SELECT id, user_id, name, email, specialty, hub_city, phone, is_active FROM doctors WHERE id = ?')
    .get(doctorId) as Record<string, unknown> | undefined;

  if (!doctor) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }

  const bookingRows = db
    .prepare(
      `SELECT b.*, u.name as account_name, u.email as account_email
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       WHERE b.doctor_id = ? AND b.status != 'cancelled'
       ORDER BY b.created_at DESC, b.id DESC`
    )
    .all(doctorId) as Array<Record<string, unknown> & { id: number }>;

  const itemsStmt = db.prepare('SELECT * FROM booking_items WHERE booking_id = ?');
  const reportStmt = db.prepare('SELECT * FROM reports WHERE booking_id = ? ORDER BY id DESC LIMIT 1');

  const bookingsWithReports = bookingRows.map((b) => {
    const rep = reportStmt.get(b.id) as (Record<string, unknown> & { biomarkers_json: string }) | undefined;
    return {
      ...b,
      items: itemsStmt.all(b.id),
      report: rep
        ? {
            ...rep,
            booking_code: b.booking_code,
            patient_name: b.patient_name,
            biomarkers: parseJsonArray(rep.biomarkers_json),
          }
        : null,
    };
  });

  const reports = db
    .prepare(
      `SELECT r.*, b.booking_code, b.patient_name, b.appointment_date
       FROM reports r
       JOIN bookings b ON b.id = r.booking_id
       WHERE b.doctor_id = ?
       ORDER BY r.uploaded_at DESC, r.id DESC`
    )
    .all(doctorId) as Array<Record<string, unknown>>;

  res.json({
    doctor,
    bookings: bookingsWithReports,
    reports: reports.map((r) => ({ ...r, biomarkers: parseJsonArray(r.biomarkers_json) })),
  });
});

const createDoctorSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  specialty: z.string().trim().min(2).max(150),
  hubCity: z.string().trim().max(100).optional().default('Bengaluru — Central Lab'),
  phone: z.string().trim().max(20).optional().default(''),
});

router.post('/admin/doctors', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const parsed = createDoctorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid doctor details.' });
    return;
  }
  const d = parsed.data;
  const email = d.email.toLowerCase();
  const exists = db.prepare('SELECT id FROM doctors WHERE email = ?').get(email);
  if (exists) {
    res.status(409).json({ error: 'A doctor with this email already exists.' });
    return;
  }
  const ins = db.prepare(
    'INSERT INTO doctors (name, email, specialty, hub_city, phone, is_active) VALUES (?, ?, ?, ?, ?, 1)'
  ).run(d.name, email, d.specialty, d.hubCity, d.phone);
  const doctor = db.prepare('SELECT * FROM doctors WHERE id = ?').get(Number(ins.lastInsertRowid));
  res.status(201).json({ doctor });
});

const toggleDoctorStatusSchema = z.object({
  isActive: z.boolean(),
});

router.patch('/admin/doctors/:id/status', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const doctorId = Number(req.params.id);
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    res.status(400).json({ error: 'Invalid doctor ID.' });
    return;
  }

  const parsed = toggleDoctorStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status payload.' });
    return;
  }

  const doc = db.prepare('SELECT id, user_id, name FROM doctors WHERE id = ?').get(doctorId) as
    | { id: number; user_id: number | null; name: string }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }

  const nextActive = parsed.data.isActive ? 1 : 0;
  db.prepare('UPDATE doctors SET is_active = ? WHERE id = ?').run(nextActive, doc.id);
  if (doc.user_id) {
    db.prepare("UPDATE users SET is_active = ? WHERE id = ? AND role = 'doctor'").run(nextActive, doc.user_id);
  }

  const updated = db.prepare(`
    SELECT d.*,
      CASE WHEN u.id IS NOT NULL THEN 1 ELSE 0 END as has_login,
      COALESCE(u.is_active, 0) as login_active,
      (SELECT COUNT(*) FROM bookings b WHERE b.doctor_id = d.id AND b.doctor_dispatch_status != 'pending') as dispatched_count
    FROM doctors d
    LEFT JOIN users u ON u.id = d.user_id
    WHERE d.id = ?
  `).get(doc.id);

  res.json({ doctor: updated });
});

const provisionDoctorLoginSchema = z.object({
  doctorId: z.coerce.number().int().positive().nullable().optional(),
});

router.post('/admin/doctors/provision-logins', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = provisionDoctorLoginSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid doctor ID.' });
    return;
  }
  const doctorId = parsed.data.doctorId ?? null;
  const doctors = (doctorId
    ? db.prepare('SELECT * FROM doctors WHERE id = ?').all(doctorId)
    : db.prepare('SELECT * FROM doctors WHERE is_active = 1 ORDER BY id ASC').all()) as Array<{
    id: number;
    user_id: number | null;
    name: string;
    email: string;
    specialty: string;
    hub_city: string;
    phone: string;
  }>;

  if (doctors.length === 0) {
    res.status(404).json({ error: 'No matching doctor found.' });
    return;
  }

  const credentials: Array<{ id: number; name: string; email: string; specialty: string; password: string }> = [];

  for (const doc of doctors) {
    const plainPassword = generateRandomDoctorPassword();
    const hash = await bcrypt.hash(plainPassword, 10);
    const normalizedEmail = doc.email.toLowerCase();

    const existingUser = db.prepare('SELECT id, role FROM users WHERE email = ?').get(normalizedEmail) as
      | { id: number; role: string }
      | undefined;

    let linkedUserId: number;
    if (existingUser) {
      if (existingUser.role === 'admin') {
        continue;
      }
      db.prepare("UPDATE users SET name = ?, password_hash = ?, role = 'doctor', is_active = 1 WHERE id = ?").run(
        doc.name,
        hash,
        existingUser.id
      );
      linkedUserId = existingUser.id;
    } else {
      const ins = db.prepare(`
        INSERT INTO users (name, email, password_hash, phone, city, role, is_active)
        VALUES (?, ?, ?, ?, ?, 'doctor', 1)
      `).run(doc.name, normalizedEmail, hash, doc.phone || '', doc.hub_city);
      linkedUserId = Number(ins.lastInsertRowid);
    }

    db.prepare('UPDATE doctors SET user_id = ? WHERE id = ?').run(linkedUserId, doc.id);
    credentials.push({
      id: doc.id,
      name: doc.name,
      email: normalizedEmail,
      specialty: doc.specialty,
      password: plainPassword,
    });
  }

  res.json({ credentials });
});

const dispatchBookingSchema = z.object({
  doctorId: z.coerce.number().int().positive(),
});

router.patch('/admin/bookings/:id/dispatch', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const bookingId = parsePositiveInt(req.params.id);
  if (!bookingId) {
    res.status(400).json({ error: 'Invalid booking ID.' });
    return;
  }
  const parsed = dispatchBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid doctorId is required.' });
    return;
  }
  const doctorId = parsed.data.doctorId;

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as
    | {
        id: number;
        booking_code: string;
        patient_name: string;
        patient_phone: string;
        collection_type: string;
        address: string;
        city: string;
        lab_center: string;
        appointment_date: string;
        time_slot_label: string;
      }
    | undefined;
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  const doc = db.prepare('SELECT * FROM doctors WHERE id = ? AND is_active = 1').get(doctorId) as
    | { id: number; user_id: number | null; name: string; email: string }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Selected doctor not found.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE bookings
    SET doctor_id = ?, doctor_name = ?, doctor_email = ?, doctor_dispatch_status = 'sent_to_doctor', doctor_dispatched_at = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(doc.id, doc.name, doc.email, nowIso, booking.id);

  if (doc.user_id) {
    const loc =
      booking.collection_type === 'home'
        ? `${booking.address}, ${booking.city}`
        : booking.lab_center;
    createNotification(
      doc.user_id,
      `Patient Dispatch (${booking.booking_code})`,
      `Patient ${booking.patient_name} (${booking.patient_phone}) · ${booking.appointment_date} (${booking.time_slot_label}) · ${loc}.`,
      'booking'
    );
  }

  res.json({ success: true, doctorName: doc.name, dispatchedAt: nowIso });
});

// Doctor Portal: strictly scoped to logged-in doctor's own dispatched patients & consulted reports
router.get('/doctor/dispatches', requireDoctorOrAdmin, (req: AuthenticatedRequest, res: Response) => {
  const doc = db.prepare('SELECT * FROM doctors WHERE user_id = ?').get(req.user!.id) as
    | { id: number; name: string; email: string; specialty: string; hub_city: string }
    | undefined;

  if (!doc && req.user!.role === 'doctor') {
    res.json({ doctor: null, bookings: [] });
    return;
  }

  const rows = (doc
    ? db
        .prepare(
          `SELECT b.*, u.name as account_name, u.email as account_email,
            (SELECT r.id FROM reports r WHERE r.booking_id = b.id ORDER BY r.id DESC LIMIT 1) as report_id,
            (SELECT r.title FROM reports r WHERE r.booking_id = b.id ORDER BY r.id DESC LIMIT 1) as report_title
           FROM bookings b
           JOIN users u ON u.id = b.user_id
           WHERE b.doctor_id = ? AND b.status != 'cancelled'
           ORDER BY b.appointment_date ASC, b.id DESC`
        )
        .all(doc.id)
    : db
        .prepare(
          `SELECT b.*, u.name as account_name, u.email as account_email,
            (SELECT r.id FROM reports r WHERE r.booking_id = b.id ORDER BY r.id DESC LIMIT 1) as report_id,
            (SELECT r.title FROM reports r WHERE r.booking_id = b.id ORDER BY r.id DESC LIMIT 1) as report_title
           FROM bookings b
           JOIN users u ON u.id = b.user_id
           WHERE b.doctor_id IS NOT NULL AND b.status != 'cancelled'
           ORDER BY b.appointment_date ASC, b.id DESC`
        )
        .all()) as Array<Record<string, unknown>>;

  const itemsStmt = db.prepare('SELECT * FROM booking_items WHERE booking_id = ?');
  res.json({
    doctor: doc || null,
    bookings: rows.map((b) => ({ ...b, items: itemsStmt.all(b.id) })),
  });
});

router.get('/doctor/reports', requireDoctorOrAdmin, (req: AuthenticatedRequest, res: Response) => {
  const doc = db.prepare('SELECT * FROM doctors WHERE user_id = ?').get(req.user!.id) as
    | { id: number; name: string; email: string; specialty: string; hub_city: string }
    | undefined;

  if (!doc && req.user!.role === 'doctor') {
    res.json({ doctor: null, bookings: [], reports: [] });
    return;
  }

  const bookingRows = (doc
    ? db
        .prepare(
          `SELECT b.*, u.name as account_name, u.email as account_email
           FROM bookings b
           JOIN users u ON u.id = b.user_id
           WHERE b.doctor_id = ? AND b.status != 'cancelled'
           ORDER BY b.created_at DESC, b.id DESC`
        )
        .all(doc.id)
    : db
        .prepare(
          `SELECT b.*, u.name as account_name, u.email as account_email
           FROM bookings b
           JOIN users u ON u.id = b.user_id
           WHERE b.doctor_id IS NOT NULL AND b.status != 'cancelled'
           ORDER BY b.created_at DESC, b.id DESC`
        )
        .all()) as Array<Record<string, unknown> & { id: number }>;

  const itemsStmt = db.prepare('SELECT * FROM booking_items WHERE booking_id = ?');
  const reportStmt = db.prepare('SELECT * FROM reports WHERE booking_id = ? ORDER BY id DESC LIMIT 1');

  const bookingsWithReports = bookingRows.map((b) => {
    const rep = reportStmt.get(b.id) as (Record<string, unknown> & { biomarkers_json: string }) | undefined;
    return {
      ...b,
      items: itemsStmt.all(b.id),
      report: rep
        ? {
            ...rep,
            booking_code: b.booking_code,
            patient_name: b.patient_name,
            biomarkers: parseJsonArray(rep.biomarkers_json),
          }
        : null,
    };
  });

  const reportRows = (doc
    ? db
        .prepare(
          `SELECT r.*, b.booking_code, b.patient_name, b.appointment_date, b.doctor_name
           FROM reports r
           JOIN bookings b ON b.id = r.booking_id
           WHERE b.doctor_id = ?
           ORDER BY r.uploaded_at DESC, r.id DESC`
        )
        .all(doc.id)
    : db
        .prepare(
          `SELECT r.*, b.booking_code, b.patient_name, b.appointment_date, b.doctor_name
           FROM reports r
           JOIN bookings b ON b.id = r.booking_id
           WHERE b.doctor_id IS NOT NULL
           ORDER BY r.uploaded_at DESC, r.id DESC`
        )
        .all()) as Array<Record<string, unknown>>;

  res.json({
    doctor: doc || null,
    bookings: bookingsWithReports,
    reports: reportRows.map((r) => ({ ...r, biomarkers: parseJsonArray(r.biomarkers_json) })),
  });
});

router.post('/doctor/reports', requireDoctorOrAdmin, reportUpload.single('file'), async (req: AuthenticatedRequest, res: Response) => {
  const uploadedTempPath = req.file?.path;
  try {
    const bookingId = parsePositiveInt(req.body?.bookingId);
    const title = String(req.body?.title || '').trim();
    const summaryNotes = String(req.body?.summaryNotes || '').trim();
    const rawBiomarkers = req.body?.biomarkers;

    if (!bookingId || !title) {
      unlinkUploadedFile(uploadedTempPath);
      res.status(400).json({ error: 'Booking ID and report title are required.' });
      return;
    }

    const booking = db.prepare('SELECT id, user_id, booking_code, doctor_id FROM bookings WHERE id = ?').get(bookingId) as
      | { id: number; user_id: number; booking_code: string; doctor_id: number | null }
      | undefined;

    if (!booking) {
      unlinkUploadedFile(uploadedTempPath);
      res.status(404).json({ error: 'Target booking not found.' });
      return;
    }

    let verifiedBy = String(req.body?.verifiedBy || '').trim();
    if (req.user!.role === 'doctor') {
      const doc = db.prepare('SELECT id, name, specialty FROM doctors WHERE user_id = ?').get(req.user!.id) as
        | { id: number; name: string; specialty: string }
        | undefined;
      if (!doc || booking.doctor_id !== doc.id) {
        unlinkUploadedFile(uploadedTempPath);
        res.status(403).json({ error: 'You can only publish test reports for your own assigned patients.' });
        return;
      }
      if (!verifiedBy) verifiedBy = `${doc.name} (${doc.specialty})`;
    } else if (!verifiedBy) {
      verifiedBy = 'Dr. Sunita Sharma, MD (Pathology)';
    }

    let biomarkers: BiomarkerEntry[] = [];
    if (typeof rawBiomarkers === 'string' && rawBiomarkers.trim()) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawBiomarkers);
      } catch {
        unlinkUploadedFile(uploadedTempPath);
        res.status(400).json({ error: 'Biomarkers must be a valid JSON array.' });
        return;
      }
      const checked = z.array(biomarkerSchema).safeParse(parsedJson);
      if (!checked.success) {
        unlinkUploadedFile(uploadedTempPath);
        res.status(400).json({ error: 'Each biomarker entry requires a valid name and value.' });
        return;
      }
      biomarkers = checked.data;
    }

    const filePath = req.file ? req.file.filename : '';
    const originalFilename = req.file ? req.file.originalname : '';
    const cloudinaryUrl = req.file ? await uploadToCloudinaryIfConfigured(req.file.path) : '';

    const reportId = db.transaction(() => {
      const ins = db.prepare(`
        INSERT INTO reports (
          booking_id, user_id, title, summary_notes, file_path, cloudinary_url, original_filename,
          biomarkers_json, report_status, verified_by, is_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, 1)
      `).run(
        booking.id,
        booking.user_id,
        title,
        summaryNotes,
        filePath,
        cloudinaryUrl,
        originalFilename,
        JSON.stringify(biomarkers),
        verifiedBy
      );

      db.prepare(`
        UPDATE bookings
        SET status = 'report_ready', doctor_dispatch_status = 'sample_collected', updated_at = datetime('now')
        WHERE id = ? AND status != 'cancelled'
      `).run(booking.id);

      createNotification(
        booking.user_id,
        `Test Results Ready (${booking.booking_code})`,
        `"${title}" has been published by ${verifiedBy} and is ready in Test Results.`,
        'report'
      );

      return Number(ins.lastInsertRowid);
    })();

    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId);
    res.status(201).json({ report });
  } catch (err) {
    unlinkUploadedFile(uploadedTempPath);
    throw err;
  }
});

const doctorDispatchStatusSchema = z.object({
  dispatchStatus: z.enum(['accepted_by_doctor', 'sample_collected']),
});

router.patch('/doctor/dispatches/:id/status', requireDoctorOrAdmin, (req: AuthenticatedRequest, res: Response) => {
  const bookingId = parsePositiveInt(req.params.id);
  if (!bookingId) {
    res.status(400).json({ error: 'Invalid booking ID.' });
    return;
  }
  const parsed = doctorDispatchStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid doctor dispatch status.' });
    return;
  }
  const nextDispatchStatus = parsed.data.dispatchStatus;

  const booking = db.prepare('SELECT id, user_id, booking_code, doctor_id, doctor_name FROM bookings WHERE id = ?').get(bookingId) as
    | { id: number; user_id: number; booking_code: string; doctor_id: number | null; doctor_name: string }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  if (req.user!.role === 'doctor') {
    const doc = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(req.user!.id) as { id: number } | undefined;
    if (!doc || booking.doctor_id !== doc.id) {
      res.status(403).json({ error: 'Access denied to another doctor patient assignment.' });
      return;
    }
  }

  if (nextDispatchStatus === 'sample_collected') {
    db.prepare(`
      UPDATE bookings
      SET doctor_dispatch_status = 'sample_collected', status = 'sample_collected', updated_at = datetime('now')
      WHERE id = ?
    `).run(booking.id);
    createNotification(
      booking.user_id,
      `Sample Collected (${booking.booking_code})`,
      `Your blood sample has been collected by ${booking.doctor_name || 'your assigned doctor'} and is en route to our lab.`,
      'booking'
    );
  } else {
    db.prepare(`
      UPDATE bookings
      SET doctor_dispatch_status = 'accepted_by_doctor', updated_at = datetime('now')
      WHERE id = ?
    `).run(booking.id);
  }

  res.json({ success: true });
});

export default router;
