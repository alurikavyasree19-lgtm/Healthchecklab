import mongoose, { Schema } from 'mongoose';

const addressSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, required: true, trim: true, default: 'Home' },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    landmark: { type: String, trim: true, default: '' },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, trim: true, default: '' },
    age: { type: Number, min: 1, max: 120 },
    gender: { type: String, enum: ['Male', 'Female', 'Other', ''], default: '' },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer', index: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const categorySchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const bloodTestSchema = new Schema(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    shortDescription: { type: String, required: true },
    description: { type: String, required: true },
    sampleType: { type: String, required: true },
    fastingRequired: { type: Boolean, default: false },
    fastingHours: { type: Number, default: 0 },
    reportTime: { type: String, required: true },
    parametersCount: { type: Number, default: 1, min: 1 },
    parameters: [
      {
        name: { type: String, required: true },
        unit: { type: String, default: '' },
        referenceRange: { type: String, default: '' },
      },
    ],
    preparationInstructions: { type: String, default: '' },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

const healthPackageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    tagline: { type: String, required: true },
    description: { type: String, required: true },
    testsIncludedCount: { type: Number, required: true, min: 1 },
    testIds: [{ type: Schema.Types.ObjectId, ref: 'BloodTest' }],
    highlights: [{ type: String }],
    sampleType: { type: String, required: true },
    fastingRequired: { type: Boolean, default: true },
    reportTime: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

const bookingSchema = new Schema(
  {
    bookingCode: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: [
      {
        itemType: { type: String, enum: ['test', 'package'], required: true },
        itemId: { type: Schema.Types.ObjectId, required: true },
        itemName: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1, default: 1 },
        unitPrice: { type: Number, required: true },
        mrp: { type: Number, required: true },
      },
    ],
    patientName: { type: String, required: true },
    patientAge: { type: Number, required: true, min: 1, max: 120 },
    patientGender: { type: String, enum: ['Male', 'Female', 'Other'], required: true },
    patientPhone: { type: String, required: true },
    patientEmail: { type: String, default: '' },
    collectionType: { type: String, enum: ['home', 'lab'], required: true },
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    pincode: { type: String, default: '' },
    landmark: { type: String, default: '' },
    labCenter: { type: String, default: '' },
    appointmentDate: { type: String, required: true, index: true },
    timeSlotId: { type: Number, required: true, index: true },
    timeSlotLabel: { type: String, required: true },
    subtotal: { type: Number, required: true },
    homeCollectionFee: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'sample_collected', 'processing', 'report_ready', 'completed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);
bookingSchema.index({ userId: 1, appointmentDate: 1, timeSlotId: 1 });

const paymentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    razorpayOrderId: { type: String, required: true, index: true },
    razorpayPaymentId: { type: String, default: '' },
    razorpaySignature: { type: String, default: '' },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    method: { type: String, default: 'razorpay_test' },
    status: { type: String, enum: ['created', 'captured', 'failed'], default: 'created' },
  },
  { timestamps: true }
);

const reportSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    summaryNotes: { type: String, default: '' },
    cloudinaryUrl: { type: String, default: '' },
    filePath: { type: String, default: '' },
    originalFilename: { type: String, default: '' },
    biomarkers: [
      {
        name: String,
        value: String,
        unit: String,
        referenceRange: String,
        flag: { type: String, enum: ['Normal', 'Borderline', 'High', 'Low'], default: 'Normal' },
      },
    ],
    reportStatus: { type: String, enum: ['draft', 'verified', 'published'], default: 'published' },
    verifiedBy: { type: String, default: 'Dr. Sunita Sharma, MD (Pathology)' },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, enum: ['booking', 'payment', 'report', 'system'], default: 'system' },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const MongoModels = {
  User: mongoose.models.User || mongoose.model('User', userSchema),
  Address: mongoose.models.Address || mongoose.model('Address', addressSchema),
  Category: mongoose.models.Category || mongoose.model('Category', categorySchema),
  BloodTest: mongoose.models.BloodTest || mongoose.model('BloodTest', bloodTestSchema),
  HealthPackage: mongoose.models.HealthPackage || mongoose.model('HealthPackage', healthPackageSchema),
  Booking: mongoose.models.Booking || mongoose.model('Booking', bookingSchema),
  Payment: mongoose.models.Payment || mongoose.model('Payment', paymentSchema),
  Report: mongoose.models.Report || mongoose.model('Report', reportSchema),
  Notification: mongoose.models.Notification || mongoose.model('Notification', notificationSchema),
};

export async function connectMongoIfConfigured(): Promise<boolean> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return false;
  try {
    await mongoose.connect(uri);
    console.log('Connected to MongoDB Atlas via Mongoose');
    return true;
  } catch (err) {
    console.warn('MongoDB connection warning (falling back to local SQLite store):', err instanceof Error ? err.message : err);
    return false;
  }
}
