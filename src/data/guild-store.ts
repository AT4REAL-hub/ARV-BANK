export type GuildStoreCategoryId =
  | 'visits'
  | 'titles'
  | 'appearance'
  | 'protection'
  | 'admin_services'
  | 'media'
  | 'ranks';

export type GuildStoreIconKey =
  | 'PlaneTakeoff'
  | 'Plane'
  | 'UserCog'
  | 'Star'
  | 'Flame'
  | 'Crown'
  | 'VenetianMask'
  | 'Image'
  | 'Gem'
  | 'Scale'
  | 'MapPinOff'
  | 'Snowflake'
  | 'FilePlus2'
  | 'Tv'
  | 'Mic'
  | 'ShieldPlus';

export interface GuildStoreCategory {
  id: GuildStoreCategoryId;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  iconKey: GuildStoreIconKey;
}

export interface GuildStoreNote {
  textAr: string;
  textEn: string;
  severity?: 'info' | 'warning';
}

export interface GuildStoreItem {
  id: string;
  order: number;
  categoryId: GuildStoreCategoryId;
  iconKey: GuildStoreIconKey;
  titleAr: string;
  titleEn: string;
  shortDescAr: string;
  shortDescEn: string;
  priceDisplayAr: string;
  priceDisplayEn: string;
  priceNumeric: number;
  isFreeOrTiered?: boolean;
  priceTierSummaryAr?: string;
  priceTierSummaryEn?: string;
  notes: GuildStoreNote[];
}

export const GUILD_STORE_CATEGORIES: GuildStoreCategory[] = [
  {
    id: 'visits',
    titleAr: 'الزيارات والتنقل',
    titleEn: 'Visits & Travel',
    subtitleAr: 'تصاريح الزيارات والتنقل بين النقابات والممالك',
    subtitleEn: 'Permits for inter-guild and inter-kingdom visits',
    iconKey: 'PlaneTakeoff',
  },
  {
    id: 'titles',
    titleAr: 'الألقاب والشارات',
    titleEn: 'Titles & Badges',
    subtitleAr: 'تخصيص الألقاب الشرفية والأسماء المميزة',
    subtitleEn: 'Custom honorary titles and special badges',
    iconKey: 'Star',
  },
  {
    id: 'appearance',
    titleAr: 'المظهر والملصقات',
    titleEn: 'Appearance & Stickers',
    subtitleAr: 'إطارات وشعارات وملصقات خاصة داخل النقابة',
    subtitleEn: 'Custom frames, crests, and stickers',
    iconKey: 'Crown',
  },
  {
    id: 'protection',
    titleAr: 'الحماية والإعفاءات',
    titleEn: 'Protection & Exemptions',
    subtitleAr: 'امتيازات الحصانة والإعفاء وتثبيت الحالات',
    subtitleEn: 'Immunity perks, exemptions, and protection shields',
    iconKey: 'Scale',
  },
  {
    id: 'admin_services',
    titleAr: 'الخدمات الإدارية',
    titleEn: 'Administrative Services',
    subtitleAr: 'طلبات السجلات الرسمية والتعديل المعتمد',
    subtitleEn: 'Official ledger requests and approved updates',
    iconKey: 'FilePlus2',
  },
  {
    id: 'media',
    titleAr: 'الإعلام والبث',
    titleEn: 'Media & Broadcasts',
    subtitleAr: 'إعلانات رسمية ومنشورات صوتية ومرئية',
    subtitleEn: 'Official announcements and media spotlights',
    iconKey: 'Tv',
  },
  {
    id: 'ranks',
    titleAr: 'الرتب والترقيات',
    titleEn: 'Ranks & Promotions',
    subtitleAr: 'دعم الترقية للرتب المعتمدة وفق شروط النقابة',
    subtitleEn: 'Approved rank promotions subject to guild rules',
    iconKey: 'ShieldPlus',
  },
];

export const GUILD_STORE_ITEMS: GuildStoreItem[] = [
  {
    id: 'visit-short',
    order: 1,
    categoryId: 'visits',
    iconKey: 'PlaneTakeoff',
    titleAr: 'تصريح زيارة قصيرة',
    titleEn: 'Short Visit Permit',
    shortDescAr: 'زيارة رسمية مؤقتة لنقابة أو مملكة أخرى لمدة محددة.',
    shortDescEn: 'Temporary official visit to another guild or kingdom.',
    priceDisplayAr: '0 → 30K×2',
    priceDisplayEn: '0 → 30K×2',
    priceNumeric: 0,
    isFreeOrTiered: true,
    priceTierSummaryAr: 'الزيارة الأولى مجانية، ثم 30,000 لكل زيارة وتُضاعف عند التكرار.',
    priceTierSummaryEn: 'First visit free, then 30,000 per visit (doubles on repeat).',
    notes: [
      {
        textAr: 'يشترط موافقة مشرف النقابة المضيفة قبل الدخول.',
        textEn: 'Requires approval from the host guild supervisor.',
        severity: 'info',
      },
    ],
  },
  {
    id: 'visit-diplomatic',
    order: 2,
    categoryId: 'visits',
    iconKey: 'Plane',
    titleAr: 'تصريح بعثة دبلوماسية',
    titleEn: 'Diplomatic Envoy Pass',
    shortDescAr: 'تصريح تنقل مفتوح لتمثيل النقابة في الفعاليات المشتركة.',
    shortDescEn: 'Extended travel pass for representing your guild in joint events.',
    priceDisplayAr: '50,000',
    priceDisplayEn: '50,000',
    priceNumeric: 50000,
    notes: [],
  },
  {
    id: 'title-custom',
    order: 3,
    categoryId: 'titles',
    iconKey: 'UserCog',
    titleAr: 'تغيير أو تخصيص اللقب',
    titleEn: 'Custom Title Slot',
    shortDescAr: 'تعيين لقب خاص يظهر بجانب اسم العضو في السجلات.',
    shortDescEn: 'Assign a custom display title next to your guild record.',
    priceDisplayAr: '40,000',
    priceDisplayEn: '40,000',
    priceNumeric: 40000,
    notes: [
      {
        textAr: 'لا يسمح باختيار ألقاب محجوزة للرتب الإمبراطورية.',
        textEn: 'Reserved imperial rank titles cannot be chosen.',
        severity: 'warning',
      },
    ],
  },
  {
    id: 'title-star',
    order: 4,
    categoryId: 'titles',
    iconKey: 'Star',
    titleAr: 'وسام النجم الملكي',
    titleEn: 'Royal Star Badge',
    shortDescAr: 'شارة تميّز دائمة تُضاف إلى بطاقة العضو التقديرية.',
    shortDescEn: 'Permanent distinction badge added to your member card.',
    priceDisplayAr: '75,000',
    priceDisplayEn: '75,000',
    priceNumeric: 75000,
    notes: [],
  },
  {
    id: 'title-flame',
    order: 5,
    categoryId: 'titles',
    iconKey: 'Flame',
    titleAr: 'لقب الشعلة الحصرية',
    titleEn: 'Blazing Flame Title',
    shortDescAr: 'لقب موسمي نادر يبرز في قائمة الأعضاء النشطين.',
    shortDescEn: 'Rare seasonal title highlighted among active guild members.',
    priceDisplayAr: '95,000',
    priceDisplayEn: '95,000',
    priceNumeric: 95000,
    notes: [],
  },
  {
    id: 'app-crown',
    order: 6,
    categoryId: 'appearance',
    iconKey: 'Crown',
    titleAr: 'زينة التاج الملكي',
    titleEn: 'Royal Crown Trim',
    shortDescAr: 'تزيين خاص لشعار الحساب الشخصي داخل المجموعة.',
    shortDescEn: 'Special golden trim decoration for your profile emblem.',
    priceDisplayAr: '120,000',
    priceDisplayEn: '120,000',
    priceNumeric: 120000,
    notes: [],
  },
  {
    id: 'app-mask',
    order: 7,
    categoryId: 'appearance',
    iconKey: 'VenetianMask',
    titleAr: 'قناع التنكر والفعاليات',
    titleEn: 'Masquerade Identity',
    shortDescAr: 'هوية احتفالية مؤقتة مخصصة لأمسيات ومسابقات النقابة.',
    shortDescEn: 'Festive temporary identity for guild events and games.',
    priceDisplayAr: '35,000',
    priceDisplayEn: '35,000',
    priceNumeric: 35000,
    notes: [],
  },
  {
    id: 'app-banner',
    order: 8,
    categoryId: 'appearance',
    iconKey: 'Image',
    titleAr: 'تحديث صورة أو ملصق خاص',
    titleEn: 'Custom Crest / Sticker',
    shortDescAr: 'إضافة ملصق أو صورة معتمدة لملف النقابة.',
    shortDescEn: 'Add an approved custom sticker or portrait asset.',
    priceDisplayAr: '60,000',
    priceDisplayEn: '60,000',
    priceNumeric: 60000,
    notes: [],
  },
  {
    id: 'prot-gem',
    order: 9,
    categoryId: 'protection',
    iconKey: 'Gem',
    titleAr: 'حزمة الجوهرة الوقائية',
    titleEn: 'Guardian Gem Shield',
    shortDescAr: 'حماية إضافية للرصيد والامتيازات خلال التحديات الأسبوعية.',
    shortDescEn: 'Extra protection for your standing during weekly challenges.',
    priceDisplayAr: '150,000',
    priceDisplayEn: '150,000',
    priceNumeric: 150000,
    notes: [],
  },
  {
    id: 'prot-scale',
    order: 10,
    categoryId: 'protection',
    iconKey: 'Scale',
    titleAr: 'صك التسوية والإنصاف',
    titleEn: 'Charter of Balance',
    shortDescAr: 'مراجعة إدارية رسمية لأي مخالفة مسجلة وفق قوانين المملكة.',
    shortDescEn: 'Formal administrative review under Kingdom Laws.',
    priceDisplayAr: '110,000',
    priceDisplayEn: '110,000',
    priceNumeric: 110000,
    notes: [
      {
        textAr: 'لا يشمل المخالفات الصادر فيها قرار نهائي من الإدارة العليا.',
        textEn: 'Excludes final rulings issued by Supreme Administration.',
        severity: 'warning',
      },
    ],
  },
  {
    id: 'prot-mute-exempt',
    order: 11,
    categoryId: 'protection',
    iconKey: 'MapPinOff',
    titleAr: 'إعفاء القيود المؤقتة',
    titleEn: 'Restriction Exemption',
    shortDescAr: 'تخفيف أو رفع قيد مؤقت بالتنسيق مع مشرف النقابة.',
    shortDescEn: 'Ease or lift a minor temporary restriction with supervisor approval.',
    priceDisplayAr: '85,000',
    priceDisplayEn: '85,000',
    priceNumeric: 85000,
    notes: [],
  },
  {
    id: 'prot-frost',
    order: 12,
    categoryId: 'protection',
    iconKey: 'Snowflake',
    titleAr: 'درع الصقيع الشتوي',
    titleEn: 'Winter Frost Ward',
    shortDescAr: 'حماية خاصة للملف الشخصي خلال فترة إجازة العضو.',
    shortDescEn: 'Protects member activity status during approved leave.',
    priceDisplayAr: '65,000',
    priceDisplayEn: '65,000',
    priceNumeric: 65000,
    notes: [],
  },
  {
    id: 'admin-record',
    order: 13,
    categoryId: 'admin_services',
    iconKey: 'FilePlus2',
    titleAr: 'طلب تعديل أو توثيق سجل',
    titleEn: 'Official Ledger Update',
    shortDescAr: 'تحديث رسمي للملاحظات أو تفاصيل العضوية في بنك النقابة.',
    shortDescEn: 'Official update to notes or membership records in the guild bank.',
    priceDisplayAr: '25,000',
    priceDisplayEn: '25,000',
    priceNumeric: 25000,
    notes: [],
  },
  {
    id: 'media-spotlight',
    order: 14,
    categoryId: 'media',
    iconKey: 'Tv',
    titleAr: 'إعلان مرئي أو تنويه رسمي',
    titleEn: 'Official Spotlight Ad',
    shortDescAr: 'نشر إعلان منسق باسم العضو أو الفعالية في القنوات المعتمدة.',
    shortDescEn: 'Publish a formatted spotlight announcement in approved channels.',
    priceDisplayAr: '90,000',
    priceDisplayEn: '90,000',
    priceNumeric: 90000,
    notes: [],
  },
  {
    id: 'media-voice',
    order: 15,
    categoryId: 'media',
    iconKey: 'Mic',
    titleAr: 'تقديم فعالية صوتية',
    titleEn: 'Voice Event Host Pass',
    shortDescAr: 'حجز فقرة تقديم أو مساحة صوتية لفعالية نقابية.',
    shortDescEn: 'Reserve a spotlight hosting slot for a guild voice event.',
    priceDisplayAr: '70,000',
    priceDisplayEn: '70,000',
    priceNumeric: 70000,
    notes: [],
  },
  {
    id: 'rank-promotion',
    order: 16,
    categoryId: 'ranks',
    iconKey: 'ShieldPlus',
    titleAr: 'ترقية رتبة داخل النقابة',
    titleEn: 'Guild Rank Promotion',
    shortDescAr: 'طلب ترقية معتمد لرتبة إدارية أعلى داخل النقابة.',
    shortDescEn: 'Approved promotion request to a higher guild rank.',
    priceDisplayAr: '250,000',
    priceDisplayEn: '250,000',
    priceNumeric: 250000,
    notes: [
      {
        textAr: 'تتم الترقية بعد مراجعة النشاط وموافقة الأدميرال أو مسؤول المملكة.',
        textEn: 'Subject to activity review and Admiral or Kingdom Manager approval.',
        severity: 'warning',
      },
    ],
  },
];

export function getStoreCategoryById(id: GuildStoreCategoryId): GuildStoreCategory | undefined {
  return GUILD_STORE_CATEGORIES.find((cat) => cat.id === id);
}
