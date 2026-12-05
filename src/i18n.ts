import type { AvailabilityStatus, Category, Language } from './types';

export interface Translations {
  nav: {
    catalog: string;
    collections: string;
    about: string;
    guide: string;
    bag: string;
    admin: string;
  };
  hero: {
    kicker: string;
    secondaryCta: string;
    archivalPromise: string;
  };
  sections: {
    collectionsTitle: string;
    collectionsLead: string;
    catalogTitle: string;
    newArrivals: string;
    bestSellers: string;
    allWorks: string;
    curated: string;
    searchPlaceholder: string;
    spotlightKicker: string;
    aboutKicker: string;
    newsletterKicker: string;
    newsletterPlaceholder: string;
    subscribe: string;
    subscribed: string;
  };
  product: {
    addToBag: string;
    added: string;
    soldOut: string;
    viewWork: string;
    printView: string;
    wallMockup: string;
    frameFinish: string;
    walnut: string;
    oak: string;
    charcoal: string;
    selectSize: string;
    paperPrinting: string;
    artist: string;
    edition: string;
    availability: string;
    editorialNote: string;
    relatedWorks: string;
    shareLink: string;
    copied: string;
    inStock: string;
    limited: string;
    preorder: string;
  };
  cart: {
    title: string;
    emptyTitle: string;
    emptyBody: string;
    subtotal: string;
    discount: string;
    deliveryFee: string;
    freeDelivery: string;
    total: string;
    promoPlaceholder: string;
    apply: string;
    proceedCheckout: string;
    checkoutTitle: string;
    codNotice: string;
    fullName: string;
    phone: string;
    city: string;
    address: string;
    notes: string;
    placeOrder: string;
    backToBag: string;
    confirmedTitle: string;
    confirmedSubtitle: string;
    orderNumber: string;
    paymentMethod: string;
    codLabel: string;
    continueBrowsing: string;
  };
  footer: {
    support: string;
    policies: string;
    shippingPolicy: string;
    codPolicy: string;
    privacyPolicy: string;
    ownerGuide: string;
    adminPortal: string;
    rights: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    nav: {
      catalog: 'Catalog',
      collections: 'Collections',
      about: 'Editorial',
      guide: 'Owner Guide',
      bag: 'Bag',
      admin: 'Admin',
    },
    hero: {
      kicker: 'Independent Cultural Archive',
      secondaryCta: 'View Curatorial Story',
      archivalPromise: '310gsm cotton rag · Numbered archival runs · Cash on Delivery across Morocco',
    },
    sections: {
      collectionsTitle: 'Curated Disciplines',
      collectionsLead:
        'An independent marketplace uniting cinema, sound, literature, fine illustration, and tactile experiments.',
      catalogTitle: 'The Print Archive',
      newArrivals: 'New Arrivals',
      bestSellers: 'Best Sellers',
      allWorks: 'All Works',
      curated: 'Featured',
      searchPlaceholder: 'Search works, artists, or medium...',
      spotlightKicker: 'Curator Spotlight',
      aboutKicker: 'Atelier Manifesto',
      newsletterKicker: 'Gallery Dispatches',
      newsletterPlaceholder: 'Enter your email address',
      subscribe: 'Subscribe',
      subscribed: 'Subscribed to dispatches',
    },
    product: {
      addToBag: 'Add to Bag',
      added: 'Added to Bag',
      soldOut: 'Sold Out',
      viewWork: 'Inspect Work',
      printView: 'Archival Print',
      wallMockup: 'Framed Wall View',
      frameFinish: 'Frame Finish',
      walnut: 'Walnut',
      oak: 'Natural Oak',
      charcoal: 'Matte Charcoal',
      selectSize: 'Select Format',
      paperPrinting: 'Paper & Printing',
      artist: 'Artist / Studio',
      edition: 'Edition',
      availability: 'Availability',
      editorialNote: 'Editorial Note',
      relatedWorks: 'Related Works from the Archive',
      shareLink: 'Copy Share Link',
      copied: 'Link Copied',
      inStock: 'In Stock',
      limited: 'Limited Edition',
      preorder: 'Made to Order',
    },
    cart: {
      title: 'Your Gallery Bag',
      emptyTitle: 'Your bag is currently empty',
      emptyBody: 'Explore our curated cinema, music, literature, and visual art editions.',
      subtotal: 'Subtotal',
      discount: 'Promo Discount',
      deliveryFee: 'Delivery Fee',
      freeDelivery: 'Complimentary',
      total: 'Total Due on Delivery',
      promoPlaceholder: 'Promo code (e.g. ATELIER10)',
      apply: 'Apply',
      proceedCheckout: 'Checkout · Cash on Delivery',
      checkoutTitle: 'Cash on Delivery Order',
      codNotice: 'No account required. Pay in Moroccan Dirhams (MAD) directly upon delivery.',
      fullName: 'Full Name',
      phone: 'Moroccan Phone Number',
      city: 'City',
      address: 'Full Delivery Address',
      notes: 'Delivery Instructions (Optional)',
      placeOrder: 'Confirm Order (COD)',
      backToBag: 'Back to Bag',
      confirmedTitle: 'Order Confirmed',
      confirmedSubtitle: 'Your archival print order has been logged for preparation.',
      orderNumber: 'Ticket / Order No.',
      paymentMethod: 'Payment',
      codLabel: 'Cash on Delivery (MAD)',
      continueBrowsing: 'Return to Gallery',
    },
    footer: {
      support: 'Client Care & Studio',
      policies: 'Gallery Policies',
      shippingPolicy: 'Morocco Delivery (2–5 days)',
      codPolicy: 'Cash on Delivery Verification',
      privacyPolicy: 'Private Customer Data Protection',
      ownerGuide: 'Architecture & Store Guide',
      adminPortal: 'Admin Dashboard',
      rights: 'Independent Art & Cultural Print Gallery',
    },
  },
  fr: {
    nav: {
      catalog: 'Catalogue',
      collections: 'Collections',
      about: 'Éditorial',
      guide: 'Guide Atelier',
      bag: 'Panier',
      admin: 'Admin',
    },
    hero: {
      kicker: 'Archive Culturelle Indépendante',
      secondaryCta: 'Découvrir le Manifeste',
      archivalPromise: 'Papier coton 310g · Tirages limités · Paiement à la livraison au Maroc',
    },
    sections: {
      collectionsTitle: 'Disciplines Curatées',
      collectionsLead:
        'Un espace indépendant réunissant cinéma, musique, littérature, arts visuels et expériences graphiques.',
      catalogTitle: 'Les Éditions d’Art',
      newArrivals: 'Nouveautés',
      bestSellers: 'Meilleures Ventes',
      allWorks: 'Toutes les Œuvres',
      curated: 'Sélection',
      searchPlaceholder: 'Rechercher une œuvre, un artiste...',
      spotlightKicker: 'Coup de Projecteur',
      aboutKicker: 'À Propos de la Galerie',
      newsletterKicker: 'Gazette de l’Atelier',
      newsletterPlaceholder: 'Votre adresse e-mail',
      subscribe: 'S’inscrire',
      subscribed: 'Inscription confirmée',
    },
    product: {
      addToBag: 'Ajouter au Panier',
      added: 'Ajouté au Panier',
      soldOut: 'Épuisé',
      viewWork: 'Voir l’Œuvre',
      printView: 'Tirage Seul',
      wallMockup: 'Mise en Situation',
      frameFinish: 'Finition du Cadre',
      walnut: 'Noyer',
      oak: 'Chêne Naturel',
      charcoal: 'Noir Charbon',
      selectSize: 'Format Disponible',
      paperPrinting: 'Papier & Impression',
      artist: 'Artiste / Studio',
      edition: 'Édition',
      availability: 'Disponibilité',
      editorialNote: 'Note Éditoriale',
      relatedWorks: 'Œuvres Associées',
      shareLink: 'Copier le Lien',
      copied: 'Lien Copié',
      inStock: 'En Stock',
      limited: 'Édition Limitée',
      preorder: 'Sur Commande',
    },
    cart: {
      title: 'Votre Panier',
      emptyTitle: 'Votre panier est vide',
      emptyBody: 'Découvrez nos éditions inspirées du cinéma, de la musique et de la littérature.',
      subtotal: 'Sous-total',
      discount: 'Remise',
      deliveryFee: 'Frais de Livraison',
      freeDelivery: 'Offerte',
      total: 'Total à Payer à la Livraison',
      promoPlaceholder: 'Code promo (ex. ATELIER10)',
      apply: 'Appliquer',
      proceedCheckout: 'Commander · Paiement à la Livraison',
      checkoutTitle: 'Finaliser la Commande',
      codNotice: 'Sans création de compte. Réglez en Dirhams (MAD) à la réception.',
      fullName: 'Nom Complet',
      phone: 'Téléphone Marocain',
      city: 'Ville',
      address: 'Adresse Complète de Livraison',
      notes: 'Instructions de Livraison (Optionnel)',
      placeOrder: 'Confirmer la Commande',
      backToBag: 'Retour au Panier',
      confirmedTitle: 'Commande Confirmée',
      confirmedSubtitle: 'Votre commande a été enregistrée par notre atelier.',
      orderNumber: 'N° de Commande',
      paymentMethod: 'Paiement',
      codLabel: 'Paiement à la Livraison (MAD)',
      continueBrowsing: 'Continuer la Visite',
    },
    footer: {
      support: 'Service Client & Atelier',
      policies: 'Engagements',
      shippingPolicy: 'Livraison au Maroc (2–5 jours)',
      codPolicy: 'Paiement à la Réception',
      privacyPolicy: 'Protection des Données',
      ownerGuide: 'Architecture & Guide Propriétaire',
      adminPortal: 'Espace Administrateur',
      rights: 'Galerie Indépendante d’Art & d’Édition',
    },
  },
  ar: {
    nav: {
      catalog: 'الأعمال',
      collections: 'المجموعات',
      about: 'عن المعرض',
      guide: 'دليل الإدارة',
      bag: 'السلة',
      admin: 'الإدارة',
    },
    hero: {
      kicker: 'أرشيف ثقافي وفني مستقل',
      secondaryCta: 'قصة المعرض',
      archivalPromise: 'ورق قطني 310 غرام · نسخ محدودة · الدفع عند الاستلام في جميع مدن المغرب',
    },
    sections: {
      collectionsTitle: 'الأقسام الفنية',
      collectionsLead: 'فضاء مستقل يجمع بين السينما والموسيقى والأدب والفنون البصرية والتجارب الطباعية.',
      catalogTitle: 'أرشيف المطبوعات',
      newArrivals: 'وصل حديثاً',
      bestSellers: 'الأكثر طلباً',
      allWorks: 'كل الأعمال',
      curated: 'مختارات',
      searchPlaceholder: 'ابحث عن عمل أو فنان...',
      spotlightKicker: 'عمل تحت الضوء',
      aboutKicker: 'بيان المحترف',
      newsletterKicker: 'رسائل المعرض',
      newsletterPlaceholder: 'أدخل بريدك الإلكتروني',
      subscribe: 'اشترك',
      subscribed: 'تم الاشتراك بنجاح',
    },
    product: {
      addToBag: 'أضف إلى السلة',
      added: 'تمت الإضافة',
      soldOut: 'نفد المخزون',
      viewWork: 'عرض التفاصيل',
      printView: 'الطبعة الفنية',
      wallMockup: 'معاينة داخل إطار',
      frameFinish: 'نوع الإطار',
      walnut: 'جوز داكن',
      oak: 'بلوط طبيعي',
      charcoal: 'فحمي مطفي',
      selectSize: 'اختر المقاس',
      paperPrinting: 'الورق وجودة الطباعة',
      artist: 'الفنان / المحترف',
      edition: 'الإصدار',
      availability: 'التوفر',
      editorialNote: 'ملاحظة تحريرية',
      relatedWorks: 'أعمال ذات صلة',
      shareLink: 'نسخ الرابط',
      copied: 'تم النسخ',
      inStock: 'متوفر',
      limited: 'نسخة محدودة',
      preorder: 'حسب الطلب',
    },
    cart: {
      title: 'سلة المقتنيات',
      emptyTitle: 'سلتك فارغة حالياً',
      emptyBody: 'استكشف مطبوعات السينما والموسيقى والأدب والفنون البصرية.',
      subtotal: 'المجموع الفرعي',
      discount: 'الخصم',
      deliveryFee: 'رسوم التوصيل',
      freeDelivery: 'مجاني',
      total: 'المبلغ المستحق عند الاستلام',
      promoPlaceholder: 'رمز التخفيض (مثل ATELIER10)',
      apply: 'تطبيق',
      proceedCheckout: 'إتمام الطلب · الدفع عند الاستلام',
      checkoutTitle: 'معلومات التوصيل',
      codNotice: 'لا حاجة لإنشاء حساب. ادفع بالدرهم المغربي عند استلام الطلب.',
      fullName: 'الاسم الكامل',
      phone: 'رقم الهاتف المغربي',
      city: 'المدينة',
      address: 'عنوان التوصيل الكامل',
      notes: 'ملاحظات التوصيل (اختياري)',
      placeOrder: 'تأكيد الطلب',
      backToBag: 'العودة للسلة',
      confirmedTitle: 'تم تأكيد طلبك',
      confirmedSubtitle: 'تم تسجيل طلبك بنجاح وجارٍ تجهيزه في المحترف.',
      orderNumber: 'رقم الطلب',
      paymentMethod: 'طريقة الدفع',
      codLabel: 'الدفع عند الاستلام (درهم)',
      continueBrowsing: 'العودة إلى المعرض',
    },
    footer: {
      support: 'خدمة العملاء والمحترف',
      policies: 'سياسات المعرض',
      shippingPolicy: 'التوصيل داخل المغرب (2-5 أيام)',
      codPolicy: 'الدفع عند الاستلام',
      privacyPolicy: 'حماية بيانات الزبناء',
      ownerGuide: 'الهندسة التقنية ودليل التسيير',
      adminPortal: 'لوحة التحكم',
      rights: 'معرض فني وثقافي مستقل',
    },
  },
};

export function getCategoryName(cat: Category, lang: Language): string {
  if (lang === 'fr') return cat.nameFr || cat.nameEn;
  if (lang === 'ar') return cat.nameAr || cat.nameEn;
  return cat.nameEn;
}

export function getCategoryDescription(cat: Category, lang: Language): string {
  if (lang === 'fr') return cat.descriptionFr || cat.descriptionEn;
  if (lang === 'ar') return cat.descriptionAr || cat.descriptionEn;
  return cat.descriptionEn;
}

export function getAvailabilityLabel(status: AvailabilityStatus, lang: Language): string {
  const t = TRANSLATIONS[lang].product;
  switch (status) {
    case 'limited':
      return t.limited;
    case 'sold_out':
      return t.soldOut;
    case 'preorder':
      return t.preorder;
    default:
      return t.inStock;
  }
}

export const MOROCCAN_CITIES = [
  'Casablanca',
  'Rabat',
  'Marrakech',
  'Tangier',
  'Fès',
  'Agadir',
  'Essaouira',
  'Meknès',
  'Oujda',
  'Kenitra',
  'Tetouan',
  'Salé',
  'Mohammedia',
  'El Jadida',
  'Safi',
  'Beni Mellal',
  'Nador',
  'Ouarzazate',
];
