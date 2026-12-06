import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import db from './db.ts';

const FALLBACK_JWT_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  return process.env.JWT_SECRET?.trim() || FALLBACK_JWT_SECRET;
}

export interface JwtUserPayload {
  id: number;
  email: string;
  name: string;
  role: 'user' | 'doctor' | 'admin';
}

export interface AuthenticatedRequest extends Request {
  user?: JwtUserPayload;
}

export function signToken(payload: JwtUserPayload, rememberMe = false): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: rememberMe ? '30d' : '2d' });
}

export function verifyToken(token: string): JwtUserPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as JwtUserPayload;
    if (!decoded || typeof decoded.id !== 'number' || !decoded.role) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

interface ReportAccessPayload {
  purpose: 'report-download';
  reportId: number;
  bookingCode: string;
}

export function signReportAccessToken(reportId: number, bookingCode: string): string {
  const payload: ReportAccessPayload = {
    purpose: 'report-download',
    reportId,
    bookingCode,
  };
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '1h' });
}

export function verifyReportAccessToken(token: string, expectedReportId: number): ReportAccessPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as Partial<ReportAccessPayload>;
    if (
      decoded &&
      decoded.purpose === 'report-download' &&
      decoded.reportId === expectedReportId &&
      typeof decoded.bookingCode === 'string'
    ) {
      return decoded as ReportAccessPayload;
    }
    return null;
  } catch {
    return null;
  }
}

interface BookingReceiptPayload {
  purpose: 'booking-receipt';
  bookingId: number;
  bookingCode: string;
}

export function signBookingReceiptToken(bookingId: number, bookingCode: string): string {
  const payload: BookingReceiptPayload = {
    purpose: 'booking-receipt',
    bookingId,
    bookingCode,
  };
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '1h' });
}

export function verifyBookingReceiptToken(token: string, expectedBookingId: number): BookingReceiptPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as Partial<BookingReceiptPayload>;
    if (
      decoded &&
      decoded.purpose === 'booking-receipt' &&
      decoded.bookingId === expectedBookingId &&
      typeof decoded.bookingCode === 'string'
    ) {
      return decoded as BookingReceiptPayload;
    }
    return null;
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const userRow = db.prepare('SELECT id, is_active, role FROM users WHERE id = ?').get(payload.id) as
    | { id: number; is_active: number; role: 'user' | 'doctor' | 'admin' }
    | undefined;

  if (!userRow || !userRow.is_active) {
    res.status(403).json({ error: 'This account is inactive or unavailable.' });
    return;
  }

  req.user = { ...payload, role: userRow.role };
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

export function requireDoctorOrAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'doctor' && req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Doctor or administrator access required.' });
      return;
    }
    next();
  });
}
