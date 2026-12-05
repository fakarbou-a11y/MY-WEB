export type Language = 'en' | 'fr' | 'ar';

export interface ThemePalette {
  warmIvory: string;
  burgundy: string;
  charcoal: string;
  ochre: string;
  mutedSage: string;
}

export interface CityShippingFee {
  city: string;
  feeMad: number;
}

export interface StoreSettings {
  brandName: string;
  tagline: string;
  secondaryTagline: string;
  announcementText: string;
  heroHeadline: string;
  heroSubtitle: string;
  heroCta: string;
  heroImage: string;
  spotlightProductId: number | null;
  aboutHeadline: string;
  aboutBody: string;
  aboutQuote: string;
  newsletterHeadline: string;
  newsletterSubtitle: string;
  contactEmail: string;
  contactPhone: string;
  studioCity: string;
  currencyLabel: string;
  defaultDeliveryFeeMad: number;
  freeDeliveryThresholdMad: number;
  cityShippingFees: CityShippingFee[];
  palette: ThemePalette;
}

export interface Category {
  id: number;
  slug: string;
  indexCode: string;
  nameEn: string;
  nameFr: string;
  nameAr: string;
  descriptionEn: string;
  descriptionFr: string;
  descriptionAr: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Collection {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  isFeatured: boolean;
  sortOrder: number;
}

export interface ProductSize {
  label: string;
  dimensions: string;
  priceDeltaMad: number;
  stock: number;
}

export type AvailabilityStatus = 'in_stock' | 'limited' | 'sold_out' | 'preorder';

export interface Product {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  artist: string;
  yearLabel: string;
  categoryId: number;
  collectionId: number | null;
  description: string;
  editorialNote: string;
  paperSpec: string;
  priceMad: number;
  compareAtMad: number | null;
  sizes: ProductSize[];
  images: string[];
  mockupStyle: 'walnut' | 'oak' | 'charcoal';
  stockCount: number;
  availability: AvailabilityStatus;
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isSpotlight: boolean;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiscountCode {
  id: number;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrderMad: number;
  isActive: boolean;
  expiresAt: string | null;
  usageCount: number;
}

export interface OrderItem {
  productId: number;
  title: string;
  sizeLabel: string;
  dimensions: string;
  unitPriceMad: number;
  quantity: number;
  image: string;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface OrderRecord {
  id: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  city: string;
  address: string;
  deliveryNotes: string;
  items: OrderItem[];
  subtotalMad: number;
  discountCode: string | null;
  discountMad: number;
  deliveryFeeMad: number;
  totalMad: number;
  paymentMethod: 'COD';
  status: OrderStatus;
  createdAt: string;
}

export interface CartItem {
  productId: number;
  slug: string;
  title: string;
  artist: string;
  image: string;
  sizeLabel: string;
  dimensions: string;
  unitPriceMad: number;
  quantity: number;
}

export interface AdminAuthStatus {
  authenticated: boolean;
  needsClaim: boolean;
  usesEnvPassword: boolean;
  totpEnabled: boolean;
  persistenceMode?: 'supabase' | 'sqlite-preview';
  bootstrapRequiresSecret?: boolean;
}
