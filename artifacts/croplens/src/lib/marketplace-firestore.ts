import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, auth, storage, handleFirestoreError, OperationType } from './firebase';
import type { SellerProfileDoc, MarketplaceRole } from '@/components/firebase-auth-context';

export type UniversalProductCategory =
  | 'Cereals and Millets'
  | 'Pulses and Legumes'
  | 'Vegetables'
  | 'Fruits'
  | 'Flowers'
  | 'Oilseeds'
  | 'Commercial Crops'
  | 'Plantation Crops'
  | 'Spices'
  | 'Medicinal and Aromatic'
  | 'Seeds and Seedlings'
  | 'Fodder and Agri Products';

export type LegacyProductCategory =
  | 'Vegetable'
  | 'Fruit'
  | 'Grain'
  | 'Pulse'
  | 'Spice'
  | 'Oilseed'
  | 'Commercial';

export type ProductCategory = UniversalProductCategory | LegacyProductCategory;

export const UNIVERSAL_CATEGORIES_LIST: UniversalProductCategory[] = [
  'Cereals and Millets',
  'Pulses and Legumes',
  'Vegetables',
  'Fruits',
  'Flowers',
  'Oilseeds',
  'Commercial Crops',
  'Plantation Crops',
  'Spices',
  'Medicinal and Aromatic',
  'Seeds and Seedlings',
  'Fodder and Agri Products',
];

export type ProductQualityGrade = 'Grade A' | 'Grade B' | 'Grade C' | 'Export Quality';
export type ProductUnit = 'kg' | 'quintal' | 'tonne' | 'crate' | 'dozen' | 'bag' | 'bundle' | 'sapling';
export type DeliveryOption = 'pickup' | 'delivery' | 'both';
export type OrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export interface CustomCatalogueCrop {
  id: string;
  name: string;
  scientificName?: string;
  category: UniversalProductCategory;
  kannadaName?: string;
  hindiName?: string;
  varieties?: string[];
  supportedUnits?: ProductUnit[];
  packaging?: string;
  imageUrl?: string;
  isKarnatakaSpecialty?: boolean;
  addedBy?: string;
  createdAt: string;
}

export interface MarketplaceProduct {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerRole?: 'farmer' | 'wholesaler';
  sellerVerified?: boolean;
  cropId?: string;
  name: string;
  category: ProductCategory;
  variety: string;
  qualityGrade: ProductQualityGrade;
  quantityAvailable: number;
  unit: ProductUnit;
  pricePerUnit: number;
  wholesaleAvailable?: boolean;
  minWholesaleQty?: number;
  wholesalePricePerUnit?: number;
  district: string;
  state: string;
  approxLat?: number;
  approxLng?: number;
  harvestDate?: string;
  organicCertified?: boolean;
  organicCertRef?: string;
  deliveryOptions: DeliveryOption;
  deliveryRadiusKm?: number;
  description?: string;
  images: string[];
  status: 'active' | 'sold_out' | 'flagged';
  suspiciousFlag?: boolean;
  suspiciousReason?: string;
  createdAt: string;
  updatedAt?: string;
  isReferenceSample?: boolean;
}

export interface MarketplaceOrder {
  id: string;
  buyerId: string;
  buyerName: string;
  buyerPhone?: string;
  sellerId: string;
  sellerName: string;
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
  orderType: 'cod_order' | 'bulk_enquiry';
  paymentMethod: 'cash_on_delivery' | 'enquiry_only';
  deliveryOption: 'pickup' | 'delivery';
  deliveryDistrict?: string;
  deliveryNotes?: string;
  status: OrderStatus;
  cancellationReason?: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MarketplaceReview {
  id: string;
  productId: string;
  sellerId: string;
  buyerId: string;
  buyerName: string;
  orderId?: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface MarketplaceNotification {
  id: string;
  userId: string;
  type: 'order_new' | 'order_status' | 'enquiry_new' | 'review_new' | 'verification';
  title: string;
  message: string;
  orderId?: string;
  read: boolean;
  createdAt: string;
}

export interface CartItem {
  product: MarketplaceProduct;
  quantity: number;
  orderType: 'cod_order' | 'bulk_enquiry';
}

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'Pending',
  'Accepted',
  'Processing',
  'Shipped',
  'Delivered',
];

// Clearly labelled reference showcase listings shown alongside live Firestore products
// (Zero AI-generated product images; displays clean botanical category icon until real seller uploads photos)
export const REFERENCE_SAMPLE_PRODUCTS: MarketplaceProduct[] = [
  {
    id: 'sample-tomato-kolar',
    sellerId: 'sample-seller-kolar',
    sellerName: 'Nandi Hills Growers Collective',
    sellerRole: 'farmer',
    sellerVerified: false,
    cropId: 'tomato',
    name: 'Hybrid Field Tomatoes (Shivam)',
    category: 'Vegetables',
    variety: 'Hybrid Shivam (Kolar)',
    qualityGrade: 'Grade A',
    quantityAvailable: 45,
    unit: 'quintal',
    pricePerUnit: 1920,
    wholesaleAvailable: true,
    minWholesaleQty: 10,
    wholesalePricePerUnit: 1780,
    district: 'Kolar',
    state: 'Karnataka',
    approxLat: 13.1367,
    approxLng: 78.1292,
    harvestDate: 'Fresh harvest (2 days)',
    organicCertified: false,
    deliveryOptions: 'both',
    deliveryRadiusKm: 120,
    description:
      'Firm red hybrid tomatoes sorted in 25kg crates. Suitable for regional APMC buyers, supermarkets, and retail vendors.',
    images: [],
    status: 'active',
    createdAt: '2026-11-28T06:30:00.000Z',
    isReferenceSample: true,
  },
  {
    id: 'sample-ragi-mandya',
    sellerId: 'sample-seller-mandya',
    sellerName: 'Cauvery Basin Millet Producers',
    sellerRole: 'farmer',
    sellerVerified: false,
    cropId: 'ragi',
    name: 'Ragi (Finger Millet) · GPU-28',
    category: 'Cereals and Millets',
    variety: 'GPU-28',
    qualityGrade: 'Grade A',
    quantityAvailable: 60,
    unit: 'quintal',
    pricePerUnit: 4150,
    wholesaleAvailable: true,
    minWholesaleQty: 15,
    wholesalePricePerUnit: 3980,
    district: 'Mandya',
    state: 'Karnataka',
    approxLat: 12.5218,
    approxLng: 76.897,
    harvestDate: 'Cleaned sun-dried lot (<12% moisture)',
    organicCertified: false,
    deliveryOptions: 'both',
    deliveryRadiusKm: 150,
    description:
      'Machine-cleaned GPU-28 finger millet packed in 50kg PP bags, ready for flour mills, FPO aggregation, and wholesale buyers.',
    images: [],
    status: 'active',
    createdAt: '2026-12-01T09:00:00.000Z',
    isReferenceSample: true,
  },
  {
    id: 'sample-onion-nashik',
    sellerId: 'sample-seller-nashik',
    sellerName: 'Godavari Basin Farmer Group',
    sellerRole: 'wholesaler',
    sellerVerified: false,
    cropId: 'onion',
    name: 'Nashik Red Cured Onions (Garwa)',
    category: 'Vegetables',
    variety: 'Nashik Red Garwa',
    qualityGrade: 'Export Quality',
    quantityAvailable: 120,
    unit: 'quintal',
    pricePerUnit: 2340,
    wholesaleAvailable: true,
    minWholesaleQty: 25,
    wholesalePricePerUnit: 2180,
    district: 'Nashik',
    state: 'Maharashtra',
    approxLat: 20.1456,
    approxLng: 74.2285,
    harvestDate: 'Cured dry storage lot',
    organicCertified: false,
    deliveryOptions: 'both',
    deliveryRadiusKm: 300,
    description:
      'Double-skin cured red onions (45–60mm size) packed in breathable 50kg mesh jute bags for long transit shelf life.',
    images: [],
    status: 'active',
    createdAt: '2026-11-29T08:15:00.000Z',
    isReferenceSample: true,
  },
  {
    id: 'sample-basmati-ludhiana',
    sellerId: 'sample-seller-ludhiana',
    sellerName: 'Sutlej Valley Grain Producer',
    sellerRole: 'farmer',
    sellerVerified: false,
    cropId: 'paddy',
    name: 'Long-Grain Basmati Paddy 1121',
    category: 'Cereals and Millets',
    variety: 'Basmati 1121',
    qualityGrade: 'Grade A',
    quantityAvailable: 85,
    unit: 'quintal',
    pricePerUnit: 3650,
    wholesaleAvailable: true,
    minWholesaleQty: 20,
    wholesalePricePerUnit: 3480,
    district: 'Ludhiana',
    state: 'Punjab',
    approxLat: 30.7068,
    approxLng: 76.2198,
    harvestDate: 'Sun-dried (<12% moisture)',
    organicCertified: true,
    organicCertRef: 'NPOP-REF-DEMO',
    deliveryOptions: 'pickup',
    deliveryRadiusKm: 150,
    description:
      'Cleaned paddy lot tested below 12% moisture content. Direct farm gate weighbridge pickup available for rice mills and wholesalers.',
    images: [],
    status: 'active',
    createdAt: '2026-11-30T10:00:00.000Z',
    isReferenceSample: true,
  },
  {
    id: 'sample-arecanut-shivamogga',
    sellerId: 'sample-seller-shivamogga',
    sellerName: 'Malnad Plantation Growers',
    sellerRole: 'farmer',
    sellerVerified: false,
    cropId: 'arecanut',
    name: 'Shivamogga Rashi Arecanut (Red Graded)',
    category: 'Plantation Crops',
    variety: 'Shivamogga Rashi (Red)',
    qualityGrade: 'Grade A',
    quantityAvailable: 18,
    unit: 'quintal',
    pricePerUnit: 51800,
    wholesaleAvailable: true,
    minWholesaleQty: 5,
    wholesalePricePerUnit: 50500,
    district: 'Shivamogga',
    state: 'Karnataka',
    approxLat: 13.9299,
    approxLng: 75.5681,
    harvestDate: 'Cured seasonal lot',
    organicCertified: false,
    deliveryOptions: 'pickup',
    deliveryRadiusKm: 180,
    description:
      'Sun-cured and graded Rashi red arecanut packed in 65kg gunny sacks for APMC traders and cooperative buyers.',
    images: [],
    status: 'active',
    createdAt: '2026-12-02T07:20:00.000Z',
    isReferenceSample: true,
  },
  {
    id: 'sample-mango-ratnagiri',
    sellerId: 'sample-seller-ratnagiri',
    sellerName: 'Konkan Orchard Growers',
    sellerRole: 'farmer',
    sellerVerified: false,
    cropId: 'mango',
    name: 'Ratnagiri Alphonso (Hapus) Mangoes',
    category: 'Fruits',
    variety: 'Alphonso (Hapus)',
    qualityGrade: 'Export Quality',
    quantityAvailable: 30,
    unit: 'crate',
    pricePerUnit: 1450,
    wholesaleAvailable: true,
    minWholesaleQty: 10,
    wholesalePricePerUnit: 1300,
    district: 'Ratnagiri',
    state: 'Maharashtra',
    approxLat: 16.9902,
    approxLng: 73.312,
    harvestDate: 'Carbide-free hay ripened',
    organicCertified: true,
    organicCertRef: 'PGS-IND-SAMPLE',
    deliveryOptions: 'both',
    deliveryRadiusKm: 250,
    description:
      'Hand-picked Grade A orchard mangoes packed in ventilated 1-dozen cushioned boxes. Natural grass ripening without chemicals.',
    images: [],
    status: 'active',
    createdAt: '2026-12-01T07:45:00.000Z',
    isReferenceSample: true,
  },
];

function safeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const ALLOWED_PHOTO_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateMarketplacePhotoFile(file: File): string | null {
  if (!ALLOWED_PHOTO_MIME_TYPES.has((file.type || '').toLowerCase())) {
    return `"${file.name}" is not a supported format. Please upload JPG, PNG, or WebP images.`;
  }
  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    return `"${file.name}" exceeds the 5 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
  }
  return null;
}

/**
 * Compress image files client-side to lightweight JPEG Blob or data URL (<90KB)
 * Preserves authentic seller photographs cleanly for mobile Android networks.
 */
async function compressImageToBlobAndDataUrl(
  file: File,
  maxDim = 1080,
  quality = 0.8,
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Could not encode image.'));
              return;
            }
            resolve({ blob, dataUrl });
          },
          'image/jpeg',
          quality,
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function compressMarketplaceImage(file: File): Promise<string> {
  const err = validateMarketplacePhotoFile(file);
  if (err) throw new Error(err);
  const { dataUrl } = await compressImageToBlobAndDataUrl(file, 640, 0.7);
  return dataUrl;
}

/**
 * Upload real seller-uploaded produce photographs to existing Firebase Storage.
 * Falls back cleanly to a lightweight compressed JPEG data URL if Storage bucket/rules are unavailable.
 */
export async function uploadMarketplacePhoto(
  file: File,
  userId: string,
): Promise<{ url: string; storageProvider: 'firebase_storage' | 'compressed_fallback' }> {
  const validationErr = validateMarketplacePhotoFile(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  // First produce a crisp high-res JPEG for Firebase Storage
  const { blob } = await compressImageToBlobAndDataUrl(file, 1200, 0.82);

  try {
    const safeUid = (userId || 'seller').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const fileRef = storageRef(storage, `marketplace_photos/${safeUid}/${filename}`);
    const snap = await uploadBytes(fileRef, blob, {
      contentType: 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    });
    const downloadUrl = await getDownloadURL(snap.ref);
    return { url: downloadUrl, storageProvider: 'firebase_storage' };
  } catch (storageErr) {
    console.warn('[MarketplaceStorage] Firebase Storage upload fallback to compressed image:', storageErr);
    const { dataUrl } = await compressImageToBlobAndDataUrl(file, 640, 0.68);
    return { url: dataUrl, storageProvider: 'compressed_fallback' };
  }
}

export const marketplaceFirestore = {
  // 1. Live Subscription to Active Marketplace Products
  subscribeProducts(
    onData: (products: MarketplaceProduct[]) => void,
    onError?: (err: unknown) => void,
  ): Unsubscribe {
    const q = query(
      collection(db, 'marketplace_products'),
      where('status', 'in', ['active', 'sold_out']),
      limit(60),
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as MarketplaceProduct)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        onData(items);
      },
      (err) => {
        console.warn('[MarketplaceFirestore] Product stream warning:', err);
        onError?.(err);
      },
    );
  },

  // 2. Server-side validation + suspicious price anomaly detection before write
  async validateListingServerSide(payload: {
    name: string;
    category: string;
    pricePerUnit: number;
    unit: string;
    quantityAvailable: number;
    district: string;
    state: string;
  }): Promise<{
    valid: boolean;
    errors: string[];
    suspiciousFlag: boolean;
    suspiciousReason?: string;
  }> {
    try {
      const res = await fetch('/api/market/validate-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Fallback to client-side defensive validation if offline
    }
    const errors: string[] = [];
    if (!payload.name || payload.name.trim().length < 2) errors.push('Product name is required.');
    if (!payload.pricePerUnit || payload.pricePerUnit <= 0) errors.push('Price must be greater than zero.');
    if (!payload.quantityAvailable || payload.quantityAvailable <= 0) errors.push('Quantity must be greater than zero.');
    return { valid: errors.length === 0, errors, suspiciousFlag: false };
  },

  // 3. Create Marketplace Product
  async createProduct(
    input: Omit<
      MarketplaceProduct,
      'id' | 'sellerId' | 'sellerVerified' | 'createdAt' | 'updatedAt' | 'status'
    >,
  ): Promise<MarketplaceProduct> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Please sign in with Google to publish a product listing.');

    const validation = await this.validateListingServerSide({
      name: input.name,
      category: input.category,
      pricePerUnit: input.pricePerUnit,
      unit: input.unit,
      quantityAvailable: input.quantityAvailable,
      district: input.district,
      state: input.state,
    });
    if (!validation.valid) {
      throw new Error(validation.errors[0] || 'Invalid product details.');
    }

    const id = safeId('prod');
    const now = new Date().toISOString();
    const docData: MarketplaceProduct = {
      id,
      sellerId: uid,
      sellerName: (input.sellerName || auth.currentUser?.displayName || 'Farmer').slice(0, 120),
      sellerRole: input.sellerRole === 'wholesaler' ? 'wholesaler' : 'farmer',
      sellerVerified: false, // Enforced by rules: sellers cannot self-verify
      ...(input.cropId ? { cropId: input.cropId.slice(0, 128) } : {}),
      name: input.name.trim().slice(0, 160),
      category: input.category,
      variety: (input.variety || 'Standard').trim().slice(0, 100),
      qualityGrade: input.qualityGrade,
      quantityAvailable: Number(input.quantityAvailable),
      unit: input.unit,
      pricePerUnit: Number(input.pricePerUnit),
      wholesaleAvailable: Boolean(input.wholesaleAvailable),
      minWholesaleQty: input.wholesaleAvailable ? Number(input.minWholesaleQty || 10) : 0,
      wholesalePricePerUnit: input.wholesaleAvailable
        ? Number(input.wholesalePricePerUnit || input.pricePerUnit)
        : 0,
      district: input.district.trim().slice(0, 100),
      state: input.state.trim().slice(0, 100),
      approxLat: typeof input.approxLat === 'number' ? Number(input.approxLat.toFixed(2)) : 13.0,
      approxLng: typeof input.approxLng === 'number' ? Number(input.approxLng.toFixed(2)) : 77.5,
      harvestDate: (input.harvestDate || '').trim().slice(0, 40),
      organicCertified: Boolean(input.organicCertified),
      organicCertRef: (input.organicCertRef || '').trim().slice(0, 120),
      deliveryOptions: input.deliveryOptions,
      deliveryRadiusKm: Number(input.deliveryRadiusKm || 50),
      description: (input.description || '').trim().slice(0, 1000),
      images: (input.images || []).slice(0, 3),
      status: 'active',
      suspiciousFlag: Boolean(validation.suspiciousFlag),
      suspiciousReason: (validation.suspiciousReason || '').slice(0, 300),
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'marketplace_products', id), docData);
      return docData;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `marketplace_products/${id}`);
    }
  },

  // 4. Update Marketplace Product
  async updateProduct(
    productId: string,
    updates: Partial<
      Pick<
        MarketplaceProduct,
        | 'cropId'
        | 'name'
        | 'category'
        | 'variety'
        | 'qualityGrade'
        | 'quantityAvailable'
        | 'unit'
        | 'pricePerUnit'
        | 'wholesaleAvailable'
        | 'minWholesaleQty'
        | 'wholesalePricePerUnit'
        | 'district'
        | 'state'
        | 'harvestDate'
        | 'organicCertified'
        | 'organicCertRef'
        | 'deliveryOptions'
        | 'deliveryRadiusKm'
        | 'description'
        | 'images'
        | 'status'
      >
    >,
  ): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Sign in required.');
    try {
      await updateDoc(doc(db, 'marketplace_products', productId), {
        ...updates,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `marketplace_products/${productId}`);
    }
  },

  // 5. Delete Marketplace Product
  async deleteProduct(productId: string): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Sign in required.');
    try {
      await deleteDoc(doc(db, 'marketplace_products', productId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `marketplace_products/${productId}`);
    }
  },

  // 6. Save / Update Seller Profile & Request Verification
  async saveSellerProfile(input: {
    displayName: string;
    businessName?: string;
    role: MarketplaceRole;
    district: string;
    state: string;
    verificationStatus?: 'unverified' | 'pending_review';
    verificationDocType?: string;
    contactPhoneVerified?: boolean;
    publicContactChannel?: 'in_app' | 'phone_on_order';
    bio?: string;
  }): Promise<SellerProfileDoc> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Please sign in with Google to save your seller profile.');
    const ref = doc(db, 'seller_profiles', uid);
    const now = new Date().toISOString();

    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        const existing = existingSnap.data() as SellerProfileDoc;
        const safeVerificationStatus: SellerProfileDoc['verificationStatus'] =
          existing.verificationStatus === 'verified'
            ? 'verified'
            : input.verificationStatus === 'pending_review'
            ? 'pending_review'
            : existing.verificationStatus;

        const patch = {
          displayName: input.displayName.trim().slice(0, 120),
          businessName: (input.businessName || '').trim().slice(0, 150),
          role: input.role,
          district: input.district.trim().slice(0, 100),
          state: input.state.trim().slice(0, 100),
          verificationStatus: safeVerificationStatus,
          verificationDocType: (input.verificationDocType || existing.verificationDocType || '').slice(0, 80),
          contactPhoneVerified: Boolean(input.contactPhoneVerified ?? existing.contactPhoneVerified),
          publicContactChannel: input.publicContactChannel || existing.publicContactChannel || 'in_app',
          bio: (input.bio || '').trim().slice(0, 500),
          updatedAt: now,
        };
        await updateDoc(ref, patch);
        return { ...existing, ...patch };
      } else {
        const created: SellerProfileDoc = {
          userId: uid,
          displayName: input.displayName.trim().slice(0, 120),
          businessName: (input.businessName || '').trim().slice(0, 150),
          role: input.role,
          district: input.district.trim().slice(0, 100),
          state: input.state.trim().slice(0, 100),
          verificationStatus:
            input.verificationStatus === 'pending_review' ? 'pending_review' : 'unverified',
          verificationDocType: (input.verificationDocType || '').slice(0, 80),
          contactPhoneVerified: Boolean(input.contactPhoneVerified),
          publicContactChannel: input.publicContactChannel || 'in_app',
          bio: (input.bio || '').trim().slice(0, 500),
          ratingAvg: 0,
          reviewCount: 0,
          completedOrders: 0,
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(ref, created);
        return created;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `seller_profiles/${uid}`);
    }
  },

  // 7. Load Seller Profiles (public directory)
  async getSellerProfiles(): Promise<SellerProfileDoc[]> {
    try {
      const q = query(
        collection(db, 'seller_profiles'),
        where('role', 'in', ['farmer', 'wholesaler']),
        limit(40),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as SellerProfileDoc);
    } catch (error) {
      console.warn('[MarketplaceFirestore] Seller profiles load warning:', error);
      return [];
    }
  },

  // 8. Place Order / Bulk Enquiry with Idempotency Duplicate Prevention
  async createOrder(input: {
    product: MarketplaceProduct;
    quantity: number;
    orderType: 'cod_order' | 'bulk_enquiry';
    deliveryOption: 'pickup' | 'delivery';
    buyerName: string;
    buyerPhone?: string;
    deliveryDistrict: string;
    deliveryNotes?: string;
    idempotencyKey: string;
  }): Promise<MarketplaceOrder> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Please sign in with Google to place an order or enquiry.');
    if (input.product.sellerId === uid) {
      throw new Error('You cannot place an order on your own product listing.');
    }
    if (input.quantity <= 0) {
      throw new Error('Quantity must be greater than 0.');
    }

    // Duplicate prevention: deterministic order ID from idempotencyKey
    const deterministicId = `ord-${input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)}`;
    const orderRef = doc(db, 'marketplace_orders', deterministicId);

    try {
      const existingOrder = await getDoc(orderRef);
      if (existingOrder.exists()) {
        return existingOrder.data() as MarketplaceOrder;
      }

      const isWholesaleRate =
        input.product.wholesaleAvailable &&
        input.product.minWholesaleQty &&
        input.quantity >= input.product.minWholesaleQty &&
        input.product.wholesalePricePerUnit &&
        input.product.wholesalePricePerUnit > 0;

      const unitPrice = isWholesaleRate
        ? Number(input.product.wholesalePricePerUnit)
        : Number(input.product.pricePerUnit);
      const totalAmount = Math.round(unitPrice * input.quantity);
      const now = new Date().toISOString();

      const orderDoc: MarketplaceOrder = {
        id: deterministicId,
        buyerId: uid,
        buyerName: input.buyerName.trim().slice(0, 120),
        buyerPhone: (input.buyerPhone || '').trim().slice(0, 30),
        sellerId: input.product.sellerId,
        sellerName: input.product.sellerName.slice(0, 120),
        productId: input.product.id,
        productName: input.product.name.slice(0, 160),
        quantity: Number(input.quantity),
        unit: input.product.unit,
        unitPrice,
        totalAmount,
        orderType: input.orderType,
        paymentMethod: input.orderType === 'cod_order' ? 'cash_on_delivery' : 'enquiry_only',
        deliveryOption: input.deliveryOption,
        deliveryDistrict: input.deliveryDistrict.trim().slice(0, 120),
        deliveryNotes: (input.deliveryNotes || '').trim().slice(0, 500),
        status: 'Pending',
        idempotencyKey: input.idempotencyKey.slice(0, 128),
        createdAt: now,
        updatedAt: now,
      };

      await setDoc(orderRef, orderDoc);

      // Notify seller (if real user, not sample seller)
      if (!input.product.isReferenceSample) {
        const notifId = safeId('ntf');
        await setDoc(doc(db, 'marketplace_notifications', notifId), {
          id: notifId,
          userId: input.product.sellerId,
          type: input.orderType === 'bulk_enquiry' ? 'enquiry_new' : 'order_new',
          title:
            input.orderType === 'bulk_enquiry'
              ? `New Bulk Enquiry: ${orderDoc.productName}`
              : `New COD Order: ${orderDoc.productName}`,
          message: `${orderDoc.buyerName} requested ${orderDoc.quantity} ${orderDoc.unit} (₹${orderDoc.totalAmount.toLocaleString('en-IN')}).`,
          orderId: deterministicId,
          read: false,
          createdAt: now,
        }).catch(() => {
          /* non-blocking */
        });
      }

      return orderDoc;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `marketplace_orders/${deterministicId}`);
    }
  },

  // 9. Update Order Status (Seller advances Pending->Accepted->Processing->Shipped->Delivered; Buyer/Seller cancels)
  async updateOrderStatus(
    order: MarketplaceOrder,
    nextStatus: OrderStatus,
    cancellationReason?: string,
  ): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Sign in required.');
    const now = new Date().toISOString();

    const patch: Record<string, unknown> = {
      status: nextStatus,
      updatedAt: now,
    };
    if (nextStatus === 'Cancelled' && cancellationReason) {
      patch.cancellationReason = cancellationReason.trim().slice(0, 300);
    }

    try {
      await updateDoc(doc(db, 'marketplace_orders', order.id), patch);

      // Notify counterpart
      const targetUserId = uid === order.sellerId ? order.buyerId : order.sellerId;
      const notifId = safeId('ntf');
      await setDoc(doc(db, 'marketplace_notifications', notifId), {
        id: notifId,
        userId: targetUserId,
        type: 'order_status',
        title: `Order ${nextStatus}: ${order.productName}`,
        message: `Order #${order.id.slice(-6).toUpperCase()} is now ${nextStatus}.`,
        orderId: order.id,
        read: false,
        createdAt: now,
      }).catch(() => {
        /* non-blocking */
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `marketplace_orders/${order.id}`);
    }
  },

  // 10. Subscribe to Buyer Orders & Seller Orders
  subscribeUserOrders(
    userId: string,
    onData: (buyerOrders: MarketplaceOrder[], sellerOrders: MarketplaceOrder[]) => void,
  ): Unsubscribe {
    let buyerList: MarketplaceOrder[] = [];
    let sellerList: MarketplaceOrder[] = [];

    const emit = () => {
      onData(
        [...buyerList].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
        [...sellerList].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      );
    };

    const qBuyer = query(
      collection(db, 'marketplace_orders'),
      where('buyerId', '==', userId),
      limit(50),
    );
    const qSeller = query(
      collection(db, 'marketplace_orders'),
      where('sellerId', '==', userId),
      limit(50),
    );

    const unsubBuyer = onSnapshot(
      qBuyer,
      (snap) => {
        buyerList = snap.docs.map((d) => d.data() as MarketplaceOrder);
        emit();
      },
      (err) => console.warn('[MarketplaceFirestore] Buyer orders listener:', err),
    );

    const unsubSeller = onSnapshot(
      qSeller,
      (snap) => {
        sellerList = snap.docs.map((d) => d.data() as MarketplaceOrder);
        emit();
      },
      (err) => console.warn('[MarketplaceFirestore] Seller orders listener:', err),
    );

    return () => {
      unsubBuyer();
      unsubSeller();
    };
  },

  // 11. Saved Favorite Products
  subscribeSavedProducts(userId: string, onData: (productIds: string[]) => void): Unsubscribe {
    const q = query(
      collection(db, 'saved_products'),
      where('userId', '==', userId),
      limit(100),
    );
    return onSnapshot(
      q,
      (snap) => {
        onData(snap.docs.map((d) => String(d.data().productId)));
      },
      (err) => console.warn('[MarketplaceFirestore] Saved products listener:', err),
    );
  },

  async toggleSavedProduct(productId: string, currentlySaved: boolean): Promise<boolean> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Please sign in with Google to save favourite products.');
    const docId = `fav-${uid}-${productId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    const ref = doc(db, 'saved_products', docId);
    try {
      if (currentlySaved) {
        await deleteDoc(ref);
        return false;
      } else {
        await setDoc(ref, {
          id: docId,
          userId: uid,
          productId,
          createdAt: new Date().toISOString(),
        });
        return true;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `saved_products/${docId}`);
    }
  },

  // 12. Buyer Reviews
  async getProductReviews(productId: string): Promise<MarketplaceReview[]> {
    try {
      const q = query(
        collection(db, 'marketplace_reviews'),
        where('productId', '==', productId),
        limit(30),
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => d.data() as MarketplaceReview)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    } catch (err) {
      console.warn('[MarketplaceFirestore] Reviews load warning:', err);
      return [];
    }
  },

  async submitReview(input: {
    productId: string;
    sellerId: string;
    orderId?: string;
    rating: number;
    comment: string;
  }): Promise<MarketplaceReview> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Please sign in with Google to submit a review.');
    if (uid === input.sellerId) throw new Error('Sellers cannot review their own products.');

    const id = safeId('rev');
    const review: MarketplaceReview = {
      id,
      productId: input.productId,
      sellerId: input.sellerId,
      buyerId: uid,
      buyerName: (auth.currentUser?.displayName || 'Verified Buyer').slice(0, 120),
      orderId: input.orderId,
      rating: Math.max(1, Math.min(5, Math.round(input.rating))),
      comment: input.comment.trim().slice(0, 800),
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'marketplace_reviews', id), review);
      return review;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `marketplace_reviews/${id}`);
    }
  },

  // 13. Report Suspicious Listing
  async reportListing(input: {
    productId: string;
    reason: 'misleading_price' | 'fake_organic' | 'wrong_location' | 'spam_duplicate' | 'other';
    details?: string;
  }): Promise<void> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Please sign in with Google to report a suspicious listing.');
    const id = safeId('rpt');
    try {
      await setDoc(doc(db, 'marketplace_reports', id), {
        id,
        reporterId: uid,
        productId: input.productId,
        reason: input.reason,
        details: (input.details || '').trim().slice(0, 600),
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `marketplace_reports/${id}`);
    }
  },

  // 14. Notifications
  subscribeNotifications(
    userId: string,
    onData: (notifs: MarketplaceNotification[]) => void,
  ): Unsubscribe {
    const q = query(
      collection(db, 'marketplace_notifications'),
      where('userId', '==', userId),
      limit(30),
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as MarketplaceNotification)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        onData(items);
      },
      (err) => console.warn('[MarketplaceFirestore] Notifications listener:', err),
    );
  },

  async markNotificationRead(notifId: string): Promise<void> {
    try {
      await updateDoc(doc(db, 'marketplace_notifications', notifId), { read: true });
    } catch (err) {
      console.warn('[MarketplaceFirestore] Mark read warning:', err);
    }
  },

  // 15. Universal Crop Catalogue Custom Admin Additions (Firestore /crop_catalogue)
  subscribeCustomCrops(onData: (crops: CustomCatalogueCrop[]) => void): Unsubscribe {
    const q = query(collection(db, 'crop_catalogue'), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as CustomCatalogueCrop)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        onData(items);
      },
      (err) => console.warn('[MarketplaceFirestore] Custom crop catalogue listener:', err),
    );
  },

  async addCropToCatalogue(input: {
    name: string;
    scientificName?: string;
    category: UniversalProductCategory;
    kannadaName?: string;
    hindiName?: string;
    varieties?: string[];
    supportedUnits?: ProductUnit[];
    packaging?: string;
    isKarnatakaSpecialty?: boolean;
  }): Promise<CustomCatalogueCrop> {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Please sign in with an admin account to add crops to Firestore.');
    const slug = input.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);
    const id = `crop-${slug}`.replace(/[^a-zA-Z0-9_-]/g, '');
    const entry: CustomCatalogueCrop = {
      id,
      name: input.name.trim().slice(0, 160),
      scientificName: (input.scientificName || '').trim().slice(0, 160),
      category: input.category,
      kannadaName: (input.kannadaName || '').trim().slice(0, 120),
      hindiName: (input.hindiName || '').trim().slice(0, 120),
      varieties: (input.varieties || ['Standard Local']).slice(0, 12),
      supportedUnits: input.supportedUnits?.length ? input.supportedUnits : ['quintal', 'kg'],
      packaging: (input.packaging || 'Standard market packaging').slice(0, 160),
      isKarnatakaSpecialty: Boolean(input.isKarnatakaSpecialty),
      addedBy: uid,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'crop_catalogue', id), entry);
      return entry;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `crop_catalogue/${id}`);
    }
  },
};
