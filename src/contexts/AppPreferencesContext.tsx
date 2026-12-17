import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  setRuntimeKingdomOverrides,
  type KingdomDefinition,
  type KingdomId,
} from '../kingdoms';
import type { BankSupervisors } from '../types';

const DEFAULT_SUPERVISORS_STATE: BankSupervisors = {
  elite: 'المسؤول⚖️:شادو',
  yumir: '',
  south: '',
};

export type ThemeMode = 'dark' | 'light';
export type AppLanguage = 'ar' | 'en';

const THEME_STORAGE_KEY = 'elit_bank_theme';
const LANG_STORAGE_KEY = 'elit_bank_lang';

const TRANSLATIONS = {
  ar: {
    appTitle: '❄️ ARIVANIA BANK | منصة بنوك أريفانيا الملكية',
    // Navigation & Common
    navHome: 'الرئيسية',
    navGuildBanks: 'بنوك الممالك',
    navAdminPanel: 'لوحة الإدارة',
    navAdminCta: 'لوحة مسؤول البنك',
    navAdminLogin: 'دخول مسؤول البنك',
    settingsBtn: 'الإعدادات',
    supervisorAttribution: 'المسؤول⚖️:شادو',
    footerSupervisorAttribution: 'مسؤول البنك شادو',
    winterTagline: 'WINTER IS COMING... ❄️',
    cancel: 'إلغاء',
    save: 'حفظ',
    closeModal: 'إغلاق النافذة',
    retry: 'إعادة المحاولة',
    search: 'بحث',
    edit: 'تعديل',
    editDataBtn: 'تعديل البيانات',
    copyCodeBtn: 'نسخ الكود',
    backBtn: 'العودة',
    delete: 'حذف',
    confirmDelete: 'تأكيد الحذف',
    deleting: 'جاري الحذف...',
    saving: 'جاري الحفظ...',
    all: 'الكل',
    balanceLabel: 'الرصيد',
    notesLabel: 'ملاحظات',
    noNotes: '—',
    infiniteSymbol: '∞',

    // Rank Tiers
    tierImperialSupreme: 'الرتب الإمبراطورية العليا',
    tierImperialSupremeDesc: 'أول 3 رتب إمبراطورية · تظهر في جميع الممالك الثلاث',
    tierSupreme: 'الرتب العليا',
    tierSupremeDesc: 'الـ 13 رتبة التالية · خاصة بهذه المملكة وتظهر في جميع نقاباتها',
    tierAdministrative: 'الرتب الإدارية',
    tierAdministrativeDesc: 'تبدأ داخل كل نقابة من الأدميرال وما دونه',
    tierUnranked: 'الأعضاء العاديون (بدون رتبة)',
    tierUnrankedDesc: 'بدون رتبة إدارية',
    unrankedLabel: 'بدون رتبة',

    // Settings Modal & Header Switchers
    settingsTitle: 'إعدادات المنصة',
    settingsSubtitle: 'اختر اللغة والمظهر',
    themeLabel: 'المظهر (الوضع)',
    themeDark: 'الوضع الشتوي الداكن',
    themeLight: 'الوضع الشتوي الساطع',
    themeSwitchToLight: 'التبديل إلى الوضع النهاري',
    themeSwitchToDark: 'التبديل إلى الوضع الليلي',
    languageLabel: 'اللغة',
    langArabic: 'العربية',
    langEnglish: 'English',
    languageSwitchTitle: 'تبديل اللغة إلى الإنجليزية',
    languageSwitchAria: 'تبديل لغة الموقع',

    // Landing Page & Kingdoms
    heroEyebrow: 'البنك المركزي للممالك الثلاث · ELITE · YUMIR · SOUTH',
    heroVisitBanksBtn: 'زيارة البنوك',
    heroLoginBtn: 'تسجيل دخول',
    goToAdminPanel: 'الانتقال إلى لوحة مسؤول البنك',
    enterVisitor: 'أنا لست مسؤول البنك',
    kingdomsSectionTitle: 'الممالك الثلاث في أريفانيا',
    kingdomsSectionSubtitle: 'اختر المملكة لاستعراض بنوك نقاباتها وأرصدتها',
    visitKingdomBtn: 'دخول بنوك المملكة',
    changeMainBankImageBtn: 'تغيير صورة البنك الرئيسية',
    changeKingdomImageBtn: 'تغيير صورة المملكة',
    editKingdomBtn: 'تعديل المملكة',
    editKingdomModalTitle: 'تعديل بيانات المملكة',
    kingdomNameArLabel: 'اسم المملكة (بالعربية)',
    kingdomNameEnLabel: 'اسم المملكة (بالإنجليزية)',
    kingdomDescArLabel: 'وصف المملكة (بالعربية)',
    kingdomDescEnLabel: 'وصف المملكة (بالإنجليزية)',
    kingdomNameMinError: 'يجب أن لا يقل اسم المملكة بالعربية والإنجليزية عن حرفين.',
    resetDefaultKingdomBtn: 'استعادة الاسم والوصف الافتراضي',
    kingdomSavedNote: 'تم تحديث بيانات المملكة وحفظها بنجاح.',
    editBrandImageModalTitle: 'تحديث صورة الواجهة',
    resetDefaultImageBtn: 'استعادة الصورة الافتراضية',
    brandImagesPanelTitle: 'صور البنك الرئيسية والممالك الثلاث',
    brandImagesLandingLabel: 'صورة البنك الرئيسية (الصفحة الأولى)',
    brandImageSavedNote: 'تم تحديث الصورة وحفظها بنجاح.',
    bankSupervisorsHeading: 'مشرفو البنوك الثلاثة',
    bankSupervisorPrefix: 'مشرف بنك',
    supervisorNotAssigned: 'لم يُحدّد بعد',
    editBankSupervisorsBtn: 'تعديل مشرفي البنوك',
    editBankSupervisorsModalTitle: 'تعديل مشرفي البنوك الثلاثة',
    supervisorInputPlaceholder: 'اكتب اسم مشرف البنك...',
    bankSupervisorsSavedNote: 'تم حفظ أسماء مشرفي البنوك الثلاثة بنجاح.',
    feature1Title: 'الرتب الإمبراطورية والعليا',
    feature1Desc:
      'الرتب الإمبراطورية العليا تظهر في جميع الممالك، بينما تختلف الرتب العليا من مملكة لأخرى وتثبت في نقاباتها.',
    feature2Title: 'بنك مستقل لكل نقابة',
    feature2Desc:
      'تضم كل نقابة أعضاءها ورتبها الإدارية الخاصة بدءاً من الأدميرال وما دونه مع إدارة دقيقة للأرصدة.',
    feature3Title: 'أكواد مشرفي النقابات (4 أرقام)',
    feature3Desc:
      'لكل نقابة في أي مملكة كود فريد من 4 أرقام يتيح لمشرفها الفرعي إدارة أعضاء وأرصدة نقابته بأمان.',
    footerRights: 'جميع الحقوق محفوظة لمنصة',
    footerKingdom: '— الممالك الثلاث (ELITE · YUMIR · SOUTH)',

    // Visitor Guilds List
    backHome: 'العودة إلى الرئيسية',
    visitorGuildsTitle: 'بنوك نقابات مملكة',
    selectKingdomLabel: 'اختر المملكة',
    searchGuildPlaceholder: 'ابحث عن اسم النقابة...',
    searchBtnLabel: 'بحث',
    clearSearchAria: 'مسح البحث',
    bankAdministratorTitle: 'مسؤول البنك',
    bankAdministratorNotSet: 'غير محدد حالياً',
    noGuildsTitle: 'لا توجد نقابات مسجلة في هذه المملكة حالياً',
    noGuildsDesc: 'لم يقم مسؤول هذه المملكة بإضافة أي نقابة حتى الآن.',
    noSearchMatches: 'لا توجد نتائج مطابقة',
    tryAnotherGuild: 'جرّب البحث باسم نقابة آخر.',
    guildMembersCount: 'الأعضاء',
    enterBank: 'دخول البنك',
    quickSearchBtn: 'بحث سريع عن نقابة',
    quickSearchTitle: 'البحث السريع عن النقابات',
    quickSearchSubtitle: 'اختر شعار النقابة للانتقال مباشرة إلى بنكها',
    quickSearchPlaceholder: 'اكتب اسم النقابة أو تصفّح الشعارات...',
    bottomNavHome: 'الرئيسية',
    bottomNavSearch: 'البحث',
    bottomNavGuilds: 'النقابات',
    bottomNavProfile: 'حسابي',

    // Visitor Guild Bank
    backToGuilds: 'العودة إلى نقابات المملكة',
    guildBankPrefix: 'بنك نقابة',
    kingdomBadgePrefix: 'مملكة',
    royalRegisteredCount: 'الرتب الملكية المسجّلة',
    guildMembersLabel: 'أعضاء النقابة',
    filterAll: 'الكل',
    filterRoyal: 'الرتب الإمبراطورية والعليا',
    filterGuild: 'أعضاء النقابة',
    searchMemberPlaceholder: 'ابحث بالاسم أو الرتبة...',
    noRoyalRegisteredTitle: 'لم يتم تسجيل أعضاء في الرتب الملكية بعد',
    noRoyalRegisteredDesc: 'سيظهر الأعضاء هنا فور تسجيلهم من قِبل الإدارة.',
    noRoyalMatches: 'لا توجد نتائج مطابقة في الرتب الملكية.',
    guildMembersSectionPrefix: 'أعضاء نقابة',
    countLabel: 'العدد',
    noGuildMembersTitle: 'لم يُضف أعضاء إلى هذه النقابة بعد',
    noGuildMembersDesc: 'سيظهر الأعضاء هنا فور إضافتهم من قِبل مسؤول البنك.',
    tryDifferentSearch: 'جرّب تغيير كلمات البحث.',
    colMember: 'العضو',
    colRank: 'الرتبة',
    colBalance: 'الرصيد',
    colNotes: 'ملاحظات',
    loadGuildError: 'تعذر تحميل بيانات النقابة.',
    backToGuildsBtn: 'العودة إلى النقابات',

    // Admin Login Modal
    loginVaultTitle: 'تأكيد كلمة سر الخزنة',
    loginTitle: 'دخول مسؤول البنك',
    loginSubtitle: 'بوابة الإدارة المركزية',
    loginWithGoogle: 'تسجيل الدخول بحساب Google المعتمد',
    verifyingGoogle: 'جاري التحقق عبر Google...',
    loginPopupClosed: 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.',
    vaultPasswordLabel: 'كلمة سر الخزنة الإضافية',
    vaultPasswordPlaceholder: 'أدخل كلمة سر الخزنة',
    vaultPasswordRequired: 'يرجى إدخال كلمة سر الخزنة الإضافية.',
    vaultPasswordInvalid: 'كلمة سر الخزنة الإضافية غير صحيحة.',
    unlockDashboard: 'فتح لوحة الإدارة',
    unlocking: 'جاري الفتح...',
    switchAccount: 'تبديل الحساب',
    showPassword: 'إظهار كلمة السر',
    hidePassword: 'إخفاء كلمة السر',
    loginModeSuper: 'مسؤول البنك (Google)',
    loginModeSubAdmin: 'مشرف فرعي (كود)',
    subAdminCodeLabel: 'كود النقابة (4 أرقام)',
    subAdminCodePlaceholder: '••••',
    subAdminLoginBtn: 'دخول إلى النقابة',
    subAdminVerifying: 'جاري التحقق من الكود...',
    subAdminRateLimitError: 'تم تجاوز محاولات الإدخال الخاطئة. يرجى الانتظار 30 ثانية.',
    subAdminRoleBadge: 'مشرف فرعي',

    // Admin Dashboard
    adminDashboardTitle: 'إدارة الممالك والنقابات',
    centralBankConsoleTitle: 'غرفة قيادة مسؤول البنوك المركزي',
    centralBankConsoleSubtitle: 'إشراف كامل على الممالك الثلاث والنقابات والرتب والأكواد والتحكم بالنظام',
    kingdomBankConsoleTitle: 'إدارة بنك مملكة',
    kingdomBankConsoleSubtitle: 'إدارة نقابات المملكة وأعضائها وأرصدتها والرتب العليا وأكواد المشرفين',
    globalRoleLabel: 'مسؤول البنوك العام',
    kingdomRoleLabel: 'مسؤول مملكة',
    searchGuildsAdminPlaceholder: 'تصفية النقابات بالاسم...',
    adminActiveLabel: 'مسؤول البنك النشط',
    globalAdminScopeBadge: 'مشرف عام (جميع الممالك الثلاث)',
    kingdomAdminScopeBadge: 'مسؤول مملكة محدد',
    switchActiveKingdomLabel: 'المملكة النشطة',
    tabGuilds: 'النقابات والبنوك',
    tabRoyal: 'الرتب الإمبراطورية والعليا',
    tabSubAdminCodes: 'أكواد المشرفين الفرعيين',
    tabSettings: 'إعدادات الحساب والمظهر',
    secureLogout: 'تسجيل الخروج الآمن',
    guildBanksHeading: 'إدارة بنوك نقابات مملكة',
    addNewGuild: 'إضافة نقابة جديدة',
    noGuildsAdminTitle: 'لم يتم إنشاء أي نقابة في هذه المملكة بعد',
    noGuildsAdminDesc: 'أنشئ أول نقابة في هذه المملكة لبدء إدارة أعضائها وأرصدتها.',
    createFirstGuild: 'إنشاء أول نقابة',
    manageBank: 'إدارة البنك',
    editGuildTitle: 'تعديل بيانات النقابة',
    createGuildTitle: 'إنشاء نقابة جديدة',
    guildNameLabel: 'اسم النقابة',
    guildNamePlaceholder: 'مثال: THRONES',
    guildNameError: 'يرجى إدخال اسم النقابة (حرفين على الأقل).',
    guildDescLabel: 'وصف النقابة (اختياري)',
    guildDescPlaceholder: 'وصف موجز عن النقابة وبنكها...',
    guildImageLabel: 'صورة أو شعار النقابة',
    guildCreateCodeLabel: 'كود المشرف الفرعي (4 أرقام - اختياري)',
    guildCreateCodeHint: 'يُولّد ويُفعّل تلقائياً فور إنشاء النقابة إذا تُرك فارغاً.',
    saveChanges: 'حفظ التعديلات',
    createGuildBtn: 'إنشاء النقابة',
    deleteGuildTitle: 'تأكيد حذف النقابة',
    deleteGuildConfirmPrefix: 'هل أنت متأكد من حذف نقابة',
    deleteGuildConfirmSuffix:
      '؟ سيؤدي ذلك إلى حذف جميع أعضائها بشكل نهائي.',

    // Sub-Admin Codes Management
    subAdminCodesTitle: 'أكواد المشرفين الفرعيين (4 أرقام)',
    copyAllCodesBtn: 'نسخ جميع الأسماء والأكواد',
    copiedAllCodes: 'تم نسخ القائمة كاملة',
    copiedCode: 'تم النسخ',
    colGuildName: 'اسم النقابة',
    colSubAdminCode: 'الكود (4 أرقام)',
    colCodeStatus: 'الحالة',
    codeActive: 'مفعّل',
    codePaused: 'موقوف',
    regenerateCodeBtn: 'تغيير عشوائي',
    customCodePlaceholder: '4 أرقام',
    saveCustomCodeBtn: 'حفظ الكود',
    pauseCodeBtn: 'إيقاف',
    enableCodeBtn: 'تفعيل',
    noCodesYet: 'لا توجد نقابات في هذه المملكة بعد لإنشاء أكواد لها.',

    // Admin Guild Bank Panel
    addMemberBtn: 'إضافة عضو',
    tabMembers: 'الأعضاء والأرصدة',
    tabRoyalView: 'الرتب الإمبراطورية والعليا',
    searchGuildMemberPlaceholder: 'ابحث عن عضو أو رتبة...',
    noMembersYet: 'لا يوجد أعضاء في هذه النقابة بعد',
    noMembersYetDesc: 'اضغط على «إضافة عضو» لبدء تسجيل أعضاء النقابة وتحديد رتبهم وأرصدتهم.',
    colActions: 'الإجراءات',
    balanceAdjustBtn: 'تعديل الرصيد',
    modalEditMember: 'تعديل بيانات العضو',
    modalCreateMember: 'إضافة عضو جديد للنقابة',
    memberNameLabel: 'اسم العضو',
    memberNamePlaceholder: 'أدخل اسم العضو',
    memberNameError: 'يرجى إدخال اسم العضو (حرفين على الأقل).',
    memberRankLabel: 'الرتبة داخل النقابة',
    admiralInfiniteHint:
      'الأدميرال هو صاحب الرصيد اللانهائي الوحيد داخل النقابة، وسيتم تعيين رصيده تلقائياً.',
    initialBalanceLabel: 'الرصيد الابتدائي',
    currentBalanceLabel: 'الرصيد الحالي',
    balanceIntError: 'يرجى إدخال رصيد رقمي صحيح.',
    memberNotesLabel: 'ملاحظات (اختياري)',
    memberNotesPlaceholder: 'أي تفاصيل إضافية...',
    memberAvatarLabel: 'صورة العضو',
    addMemberSubmit: 'إضافة العضو',
    adjustBalanceTitle: 'تعديل رصيد العضو',
    currentBalanceColon: 'الرصيد الحالي:',
    opTypeLabel: 'نوع العملية',
    opTypeDeposit: 'إيداع (+)',
    opTypeWithdraw: 'سحب (-)',
    opTypeSet: 'تعيين مباشر',
    amountLabel: 'المبلغ',
    newBalanceLabel: 'الرصيد الجديد:',
    amountPlaceholder: 'أدخل الرقم',
    amountValidError: 'يرجى إدخال مبلغ رقمي صحيح.',
    amountPositiveError: 'يجب أن يكون المبلغ أكبر من الصفر.',
    executeOpBtn: 'تنفيذ العملية',
    executingOp: 'جاري التنفيذ...',
    deleteMemberTitle: 'تأكيد حذف العضو',
    deleteMemberConfirmPrefix: 'هل أنت متأكد من حذف العضو',
    deleteMemberConfirmSuffix: 'من هذه النقابة؟',

    // Admin Royal Members Panel
    royalPanelHeading: 'الرتب الإمبراطورية والعليا',
    imperialGlobalOnlyNote: 'الرتب الإمبراطورية العليا (1 إلى 3) مشتركة بين الممالك الثلاث ويديرها المشرف العام فقط.',
    addRoyalMemberBtn: 'إضافة عضو ملكي',
    registeredRoyalHeading: 'الأعضاء المسجّلون والمنشورون',
    registeredRoyalHint: 'الإمبراطورية تظهر في كل الممالك · العليا تثبت في هذه المملكة',
    noRoyalAdminTitle: 'لم يتم تسجيل أي عضو في الرتب الملكية بعد',
    noRoyalAdminDesc: 'اضغط على «إضافة عضو ملكي» لتسجيل عضو في رتب المملكة.',
    allRoyalRanksHeading: 'تقسيم الرتب الملكية',
    multiMemberAllowedHint: 'يسمح بتعدد الأعضاء في الرتبة',
    currentlyRegistered: 'المسجّلون حالياً:',
    permanentBalance: 'الرصيد الدائم:',
    addToRankBtn: 'إضافة للرتبة',
    modalEditRoyal: 'تعديل بيانات عضو ملكي',
    modalCreateRoyal: 'تسجيل عضو في الرتب الملكية',
    royalRankFixedNote: 'رتبة دائمة',
    selectRankLabel: 'اختر الرتبة',
    displayNameLabel: 'الاسم الظاهر',
    displayNamePlaceholder: 'اكتب اسم العضو لإظهاره ونشره',
    royalNotesLabel: 'ملاحظات إضافية (اختياري)',
    royalNotesPlaceholder: 'لقب أو ملاحظة إضافية...',
    royalImageLabel: 'صورة العضو',
    royalNameError: 'يرجى كتابة اسم العضو (حرفين على الأقل) لإتمام التسجيل والنشر.',
    registerPublishBtn: 'تسجيل ونشر العضو',
    deleteRoyalMemberTitle: 'تأكيد حذف العضو الملكي',
    deleteRoyalMemberConfirmPrefix: 'هل أنت متأكد من حذف',
    deleteRoyalMemberConfirmSuffix:
      'من الرتب الملكية؟ سيختفي اسمه من النقابات المرتبطة فوراً.',

    // Admin Account Settings
    accountSettingsTitle: 'إعدادات حساب مسؤول البنك',
    verifiedAdminCardTitle: 'حساب مسؤول البنك المعتمد',
    changeVaultPwTitle: 'تغيير كلمة السر الإضافية',
    setVaultPwTitle: 'تعيين كلمة سر إضافية للخزنة',
    enabledLabel: 'مفعّلة',
    optionalLabel: 'اختيارية',
    currentPwLabel: 'كلمة السر الحالية',
    currentPwPlaceholder: 'أدخل كلمة السر الحالية',
    newPwLabel: 'كلمة السر الجديدة',
    newPwPlaceholder: '8 أحرف على الأقل',
    confirmPwLabel: 'تأكيد كلمة السر الجديدة',
    confirmPwPlaceholder: 'أعد كتابة كلمة السر الجديدة',
    changePwBtn: 'تغيير كلمة السر',
    saveEnablePwBtn: 'حفظ وتفعيل كلمة السر',
    disableVaultBtn: 'إلغاء القفل الإضافي',
    pwCurrentRequired: 'يرجى إدخال كلمة السر الحالية.',
    pwMinLength: 'يجب أن تتكون كلمة السر الجديدة من 8 أحرف على الأقل.',
    pwMismatch: 'كلمة السر الجديدة وتأكيدها غير متطابقين.',
    pwSavedSuccess: 'تم حفظ كلمة سر مسؤول البنك بنجاح.',
    pwDisableRequired: 'أدخل كلمة السر الحالية في الحقل أعلاه لإلغاء القفل الإضافي.',
    pwDisabledSuccess: 'تم إلغاء كلمة السر الإضافية بنجاح.',
    managerTitleHeading: 'اسم مسؤول البنك الظاهر',
    managerTitleLabel: 'الاسم الظاهر في لوحة الإدارة',
    managerTitleMinError: 'يجب أن يتكون اسم مسؤول البنك من حرفين على الأقل.',
    managerTitleSuccess: 'تم تحديث اسم مسؤول البنك بنجاح.',
    saveNameBtn: 'حفظ الاسم',
    updatingLabel: 'جاري التحديث...',
    endSessionTitle: 'إنهاء الجلسة الحالية',
    appearancePrefsTitle: 'تخصيص اللغة والمظهر',

    // Exclusive Admin Emails Management
    adminEmailsTitle: 'إدارة إيميلات مسؤولي البنوك',
    adminEmailsSubtitle: 'صلاحية حصرية لإضافة وتعديل إيميلات مسؤول بنك الإمبراطورية الكبير ومسؤولي الممالك الثلاث',
    adminEmailsProtectedTitle: 'الإيميلات الأساسية المحمية (محفوظة دائماً)',
    adminEmailsProtectedBadge: 'أساسي · محمي',
    adminEmailsOwnerBadge: 'المالك الرئيسي',
    adminEmailsManagedTitle: 'الإيميلات الإدارية المضافة',
    adminEmailsEmpty: 'لا توجد إيميلات مضافة حالياً. جميع الحسابات الأساسية أعلاه مفعّلة ومحفوظة بالكامل.',
    adminEmailsAddTitle: 'إضافة بريد إلكتروني لمسؤول جديد',
    adminEmailLabel: 'البريد الإلكتروني (Google)',
    adminEmailPlaceholder: 'example@gmail.com',
    adminRoleSelectLabel: 'المنصب الإداري',
    adminRoleGlobalOption: 'مسؤول بنك الإمبراطورية الكبير',
    adminRoleKingdomOption: 'مسؤول بنك مملكة',
    adminKingdomSelectLabel: 'المملكة المخصّصة',
    adminNoteLabel: 'ملاحظة تعريفية (اختياري)',
    adminNotePlaceholder: 'مثال: نائب مسؤول بنك مملكة إيليت',
    adminEmailAddBtn: 'إضافة المسؤول',
    adminEmailActiveLabel: 'مفعّل',
    adminEmailPausedLabel: 'معطّل',
    adminEmailPauseBtn: 'تعطيل',
    adminEmailEnableBtn: 'تفعيل',
    adminEmailSavedSuccess: 'تم حفظ التعديلات على قائمة المسؤولين بنجاح.',
    adminEmailInvalidError: 'يرجى إدخال بريد إلكتروني صحيح.',
    adminEmailDeleteConfirm: 'تأكيد الحذف',

    // Freeze Mode, Session Timeout & Outage Handling
    freezeNotEditableMsg:
      'الموقع حالياً في وضع التجميد الإداري. يمكنك تصفح المعلومات المتاحة، بينما تم تعليق التعديلات مؤقتاً.',
    visitBanksFrozenCta: 'زيارة البنوك',
    freezeGlobalRecoveryLogin: 'دخول المشرف العام (إدارة التجميد)',
    freezeGlobalRecoveryShort: 'إدارة التجميد',
    freezeReadOnlyBadge: 'وضع التجميد · تصفح فقط',
    freezeControlCardTitle: 'التحكم بوضع تجميد البنك',
    freezeControlCardDesc:
      'عند تفعيل وضع التجميد، يتوقف أي تعديل أو تسجيل دخول إداري وتتحول المنصة لزيارة البنوك فقط، مع بقاء صلاحية دخول المشرفين العامّين لإلغاء التجميد.',
    activateFreezeBtn: 'تفعيل وضع التجميد',
    deactivateFreezeBtn: 'إلغاء وضع التجميد',
    activatingFreeze: 'جاري تفعيل وضع التجميد...',
    deactivatingFreeze: 'جاري إلغاء وضع التجميد...',
    freezeConfirmActivateTitle: 'تأكيد تفعيل وضع التجميد',
    freezeConfirmActivateDesc:
      'سيتم إيقاف كافة عمليات التعديل وتسجيل دخول مشرفي الممالك والمشرفين الفرعيين مؤقتاً دون حذف أي حساب أو بيانات. يمكنك أنت أو المشرف العام الآخر إلغاء التجميد في أي وقت.',
    freezeActivatedSuccess: 'تم تفعيل وضع التجميد بنجاح.',
    freezeDeactivatedSuccess: 'تم إلغاء وضع التجميد بنجاح.',
    freezeRecoveryTitle: 'وضع التجميد الإداري مفعّل',
    freezeRecoverySubtitle:
      'البيانات والبنوك متاحة للتصفح بشكل طبيعي، بينما تم تعليق التعديلات مؤقتاً. يمكنك استئناف العمليات الإدارية في أي وقت.',
    freezeLastUpdatedBy: 'تم التفعيل بواسطة',
    freezeBlockedSubAdminNotice:
      'الموقع حالياً في وضع التجميد الإداري؛ التعديلات وتسجيل دخول المشرفين الفرعيين معلّقة مؤقتاً مع بقاء التصفح متاحاً.',
    sessionExpiredNotice: 'انتهت الجلسة بعد 5 دقائق من عدم النشاط. يرجى تسجيل الدخول مجددًا.',
    serviceOutageBanner: 'نواجه مشكلة مؤقتة، نعمل على استعادة الخدمة في أقرب وقت.',
    refreshDataBtn: 'تحديث البيانات',

    // Kingdom Laws System
    lawsBtn: 'القوانين',
    lawsModalTitle: 'قوانين المملكة',
    lawsModalSubtitle: 'الوثيقة الرسمية لأنظمة وقوانين بنوك أريفانيا',
    noPublishedLaws: 'لا توجد قوانين منشورة حاليًا',
    noPublishedLawsSub: 'لم يتم نشر أي قوانين بعد، ستظهر هنا فور اعتمادها من الإدارة الرئيسية.',
    lawsLoading: 'جاري تحميل القوانين...',
    lawsLastUpdated: 'آخر تحديث:',
    lawsManageTab: 'إدارة القوانين',
    lawsPanelTitle: 'إدارة قوانين المملكة',
    lawsPanelSubtitle: 'محرر مستند حر وشامل لجميع قوانين المملكة بصلاحية حصرية للمالك الرئيسي',
    lawsSaveBtn: 'حفظ التغييرات',
    lawsSavingBtn: 'جاري الحفظ...',
    lawsEditBtn: 'تعديل القوانين',
    lawsPreviewBtn: 'معاينة الزوار',
    lawsDeleteBtn: 'حذف القوانين',
    lawsDeleteConfirmTitle: 'تأكيد حذف القوانين',
    lawsDeleteConfirmDesc: 'هل أنت متأكد من حذف جميع قوانين المملكة نهائياً؟ ستظهر صفحة القوانين فارغة للزوار حتى يتم نشر قوانين جديدة.',
    lawsEditorPlaceholder: 'اكتب قوانين المملكة هنا بحرية كاملة... يدعم الأسطر الطويلة والزخارف والإيموجيات والتنسيق الكامل ❄️👑⚖️',
    lawsSavedSuccess: 'تم حفظ ونشر قوانين المملكة بنجاح.',
    lawsDeletedSuccess: 'تم حذف قوانين المملكة بنجاح.',
    lawsUnsavedNotice: 'توجد تعديلات غير محفوظة',
    lawsFormatBold: 'عريض',
    lawsFormatItalic: 'مائل',
    lawsFormatUnderline: 'تسطير',
    lawsFormatSizeLabel: 'حجم الخط',
    lawsFormatColorLabel: 'لون النص',
    lawsFormatColorCustom: 'لون مخصص',
    lawsFormatColorReset: 'اللون الافتراضي',
    lawsFormatAlignRight: 'محاذاة لليمين',
    lawsFormatAlignCenter: 'توسيط',
    lawsFormatAlignLeft: 'محاذاة لليسار',
    lawsFormatClear: 'مسح التنسيق',

    // Official Guild Store
    guildStoreNavBtn: 'المتجر',
    guildStoreBtn: 'متجر النقابة',
    guildStoreTitle: 'متجر النقابة الرسمي',
    guildStoreSubtitle: 'المرجع الرسمي المعتمد لعرض خدمات النقابة وأسعارها وشروطها وملاحظاتها.',
    guildStoreCountLabel: 'السلع المتوفرة:',
    guildStoreShowingCount: 'عرض',
    guildStoreOfTotal: 'من أصل',
    guildStoreItemUnit: 'سلعة',
    guildStoreSearchPlaceholder: 'ابحث عن خدمة أو لقب أو شرط...',
    guildStoreAllCategories: 'جميع الأقسام',
    guildStoreSortLabel: 'الترتيب',
    guildStoreSortDefault: 'الترتيب الرسمي',
    guildStoreSortPriceAsc: 'السعر: من الأقل للأعلى',
    guildStoreSortPriceDesc: 'السعر: من الأعلى للأقل',
    guildStoreEmptySearch: 'لا توجد سلع مطابقة لبحثك الحالي.',
    guildStoreResetFilters: 'إعادة ضبط البحث والفلاتر',
    guildStoreNotesHeading: 'ملاحظات وشروط',
    guildStoreExpandNotes: 'قراءة التفاصيل كاملة',
    guildStoreCollapseNotes: 'إخفاء التفاصيل',
    guildStoreDetailsBtn: 'عرض التفاصيل',
    guildStoreFreeBadgeLabel: 'يبدأ مجاناً · تسعيرة متدرجة',
    guildStoreOfficialPriceLabel: 'السعر الرسمي',
    guildStoreBackHome: 'العودة للرئيسية',
  },
  en: {
    appTitle: '❄️ ARIVANIA BANK | Royal Banking Platform',
    navHome: 'Home',
    navGuildBanks: 'Kingdom Banks',
    navAdminPanel: 'Admin Panel',
    navAdminCta: 'Bank Manager Panel',
    navAdminLogin: 'Bank Manager Login',
    settingsBtn: 'Settings',
    supervisorAttribution: 'The Official⚖️: Shadow',
    footerSupervisorAttribution: 'Bank Supervisor Shadow',
    winterTagline: 'WINTER IS COMING... ❄️',
    cancel: 'Cancel',
    save: 'Save',
    closeModal: 'Close modal',
    retry: 'Retry',
    search: 'Search',
    edit: 'Edit',
    editDataBtn: 'Edit Details',
    copyCodeBtn: 'Copy Code',
    backBtn: 'Back',
    delete: 'Delete',
    confirmDelete: 'Confirm Delete',
    deleting: 'Deleting...',
    saving: 'Saving...',
    all: 'All',
    balanceLabel: 'Balance',
    notesLabel: 'Notes',
    noNotes: '—',
    infiniteSymbol: '∞',

    // Rank Tiers
    tierImperialSupreme: 'Imperial Supreme Ranks',
    tierImperialSupremeDesc: 'First 3 imperial ranks · Shown across all 3 kingdoms',
    tierSupreme: 'Supreme Ranks',
    tierSupremeDesc: 'Next 13 ranks · Kingdom-specific across all its guilds',
    tierAdministrative: 'Administrative Ranks',
    tierAdministrativeDesc: 'Per-guild ranks from Admiral and below',
    tierUnranked: 'Regular Members (Unranked)',
    tierUnrankedDesc: 'Unranked members',
    unrankedLabel: 'Unranked',

    // Settings Modal & Header Switchers
    settingsTitle: 'Platform Settings',
    settingsSubtitle: 'Choose language and appearance',
    themeLabel: 'Appearance Mode',
    themeDark: 'Winter Dark Mode',
    themeLight: 'Winter Light Mode',
    themeSwitchToLight: 'Switch to Light Mode',
    themeSwitchToDark: 'Switch to Dark Mode',
    languageLabel: 'Language',
    langArabic: 'العربية',
    langEnglish: 'English',
    languageSwitchTitle: 'Switch language to Arabic',
    languageSwitchAria: 'Switch site language',

    // Landing Page & Kingdoms
    heroEyebrow: 'Central Bank of the Three Kingdoms · ELITE · YUMIR · SOUTH',
    heroVisitBanksBtn: 'Visit Banks',
    heroLoginBtn: 'Sign In',
    goToAdminPanel: 'Go to Bank Manager Panel',
    enterVisitor: 'I am not the Bank Manager',
    kingdomsSectionTitle: 'The Three Kingdoms of Arivania',
    kingdomsSectionSubtitle: 'Select any kingdom to browse its guild banks and balances',
    visitKingdomBtn: 'Enter Kingdom Banks',
    changeMainBankImageBtn: 'Change Main Bank Image',
    changeKingdomImageBtn: 'Change Kingdom Image',
    editKingdomBtn: 'Edit Kingdom',
    editKingdomModalTitle: 'Edit Kingdom Details',
    kingdomNameArLabel: 'Kingdom Name (Arabic)',
    kingdomNameEnLabel: 'Kingdom Name (English)',
    kingdomDescArLabel: 'Kingdom Description (Arabic)',
    kingdomDescEnLabel: 'Kingdom Description (English)',
    kingdomNameMinError: 'Both Arabic and English kingdom names must be at least 2 characters.',
    resetDefaultKingdomBtn: 'Restore Default Name & Description',
    kingdomSavedNote: 'Kingdom details updated and saved.',
    editBrandImageModalTitle: 'Update Branding Image',
    resetDefaultImageBtn: 'Restore Default Image',
    brandImagesPanelTitle: 'Main Bank & Kingdom Images',
    brandImagesLandingLabel: 'Main Bank Image (Landing Page)',
    brandImageSavedNote: 'Image updated and saved successfully.',
    bankSupervisorsHeading: 'Kingdom Bank Supervisors',
    bankSupervisorPrefix: 'Bank Supervisor:',
    supervisorNotAssigned: 'Not assigned yet',
    editBankSupervisorsBtn: 'Edit Bank Supervisors',
    editBankSupervisorsModalTitle: 'Edit Kingdom Bank Supervisors',
    supervisorInputPlaceholder: 'Enter supervisor name...',
    bankSupervisorsSavedNote: 'Bank supervisors updated successfully.',
    feature1Title: 'Imperial & Kingdom Supreme Ranks',
    feature1Desc:
      'Imperial Supreme ranks span all 3 kingdoms, while Supreme ranks are tailored per kingdom and fixed across its guilds.',
    feature2Title: 'Independent Guild Bank',
    feature2Desc:
      'Each guild maintains its own members and administrative ranks from Admiral down with accurate balance management.',
    feature3Title: '4-Digit Guild Sub-Admin Codes',
    feature3Desc:
      'Every guild across all three kingdoms gets a unique 4-digit passcode for delegated guild bank management.',
    footerRights: 'All rights reserved to',
    footerKingdom: '— Three Kingdoms (ELITE · YUMIR · SOUTH)',

    // Visitor Guilds List
    backHome: 'Back to Home',
    visitorGuildsTitle: 'Guild Banks of',
    selectKingdomLabel: 'Select Kingdom',
    searchGuildPlaceholder: 'Search guild name...',
    searchBtnLabel: 'Search',
    clearSearchAria: 'Clear search',
    bankAdministratorTitle: 'Bank Administrator',
    bankAdministratorNotSet: 'Not assigned yet',
    noGuildsTitle: 'No guilds registered in this kingdom yet',
    noGuildsDesc: 'No guilds have been added to this kingdom yet.',
    noSearchMatches: 'No matching results',
    tryAnotherGuild: 'Try searching with a different guild name.',
    guildMembersCount: 'Members',
    enterBank: 'Enter Bank',
    quickSearchBtn: 'Quick Guild Search',
    quickSearchTitle: 'Quick Guild Search',
    quickSearchSubtitle: 'Tap any guild emblem to jump directly to its bank',
    quickSearchPlaceholder: 'Type guild name or pick an emblem...',
    bottomNavHome: 'Home',
    bottomNavSearch: 'Search',
    bottomNavGuilds: 'Guilds',
    bottomNavProfile: 'Profile',

    // Visitor Guild Bank
    backToGuilds: 'Back to Kingdom Guilds',
    guildBankPrefix: 'Guild Bank:',
    kingdomBadgePrefix: 'Kingdom:',
    royalRegisteredCount: 'Registered Royal Members',
    guildMembersLabel: 'Guild Members',
    filterAll: 'All',
    filterRoyal: 'Imperial & Supreme Ranks',
    filterGuild: 'Guild Members',
    searchMemberPlaceholder: 'Search by name or rank...',
    noRoyalRegisteredTitle: 'No members registered in Royal Ranks yet',
    noRoyalRegisteredDesc: 'Registered members will appear here automatically.',
    noRoyalMatches: 'No matching results in Royal Ranks.',
    guildMembersSectionPrefix: 'Members of',
    countLabel: 'Count',
    noGuildMembersTitle: 'No members added to this guild yet',
    noGuildMembersDesc: 'Guild members will appear here once added.',
    tryDifferentSearch: 'Try adjusting your search keywords.',
    colMember: 'Member',
    colRank: 'Rank',
    colBalance: 'Balance',
    colNotes: 'Notes',
    loadGuildError: 'Failed to load guild data.',
    backToGuildsBtn: 'Back to Guilds',

    // Admin Login Modal
    loginVaultTitle: 'Confirm Vault Passcode',
    loginTitle: 'Bank Manager Login',
    loginSubtitle: 'Central Administration Gateway',
    loginWithGoogle: 'Sign in with Authorized Google Account',
    verifyingGoogle: 'Verifying via Google...',
    loginPopupClosed: 'Sign-in window was closed before completing authentication.',
    vaultPasswordLabel: 'Additional Vault Passcode',
    vaultPasswordPlaceholder: 'Enter vault passcode',
    vaultPasswordRequired: 'Please enter the additional vault passcode.',
    vaultPasswordInvalid: 'Incorrect additional vault passcode.',
    unlockDashboard: 'Open Admin Panel',
    unlocking: 'Unlocking...',
    switchAccount: 'Switch Account',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    loginModeSuper: 'Bank Manager (Google)',
    loginModeSubAdmin: 'Sub-Admin (Code)',
    subAdminCodeLabel: 'Guild Access Code (4 digits)',
    subAdminCodePlaceholder: '••••',
    subAdminLoginBtn: 'Enter Guild Bank',
    subAdminVerifying: 'Verifying code...',
    subAdminRateLimitError: 'Too many failed attempts. Please wait 30 seconds.',
    subAdminRoleBadge: 'Sub-Admin',

    // Admin Dashboard
    adminDashboardTitle: 'Kingdoms & Guild Management',
    centralBankConsoleTitle: 'Central Bank Executive Console',
    centralBankConsoleSubtitle: 'Full governance across all three kingdoms, guilds, ranks, access codes, and system controls',
    kingdomBankConsoleTitle: 'Kingdom Bank Console —',
    kingdomBankConsoleSubtitle: 'Manage guild vaults, member balances, kingdom supreme ranks, and sub-admin codes',
    globalRoleLabel: 'Global Bank Manager',
    kingdomRoleLabel: 'Kingdom Manager',
    searchGuildsAdminPlaceholder: 'Filter guilds by name...',
    adminActiveLabel: 'Active Bank Manager',
    globalAdminScopeBadge: 'Global Super Admin (All 3 Kingdoms)',
    kingdomAdminScopeBadge: 'Kingdom-Scoped Admin',
    switchActiveKingdomLabel: 'Active Kingdom',
    tabGuilds: 'Guilds & Banks',
    tabRoyal: 'Imperial & Supreme Ranks',
    tabSubAdminCodes: 'Sub-Admin Codes',
    tabSettings: 'Account & Display Settings',
    secureLogout: 'Secure Logout',
    guildBanksHeading: 'Guild Banks Management —',
    addNewGuild: 'Add New Guild',
    noGuildsAdminTitle: 'No guilds created in this kingdom yet',
    noGuildsAdminDesc: 'Create your first guild in this kingdom to manage members and balances.',
    createFirstGuild: 'Create First Guild',
    manageBank: 'Manage Bank',
    editGuildTitle: 'Edit Guild Details',
    createGuildTitle: 'Create New Guild',
    guildNameLabel: 'Guild Name',
    guildNamePlaceholder: 'e.g. THRONES',
    guildNameError: 'Please enter a guild name (at least 2 characters).',
    guildDescLabel: 'Guild Description (optional)',
    guildDescPlaceholder: 'Brief description of the guild and its bank...',
    guildImageLabel: 'Guild Image or Crest',
    guildCreateCodeLabel: 'Sub-Admin Code (4 digits - optional)',
    guildCreateCodeHint: 'Automatically generated & enabled on creation if left empty.',
    saveChanges: 'Save Changes',
    createGuildBtn: 'Create Guild',
    deleteGuildTitle: 'Confirm Guild Deletion',
    deleteGuildConfirmPrefix: 'Are you sure you want to delete guild',
    deleteGuildConfirmSuffix:
      '? This will permanently remove all its members.',

    // Sub-Admin Codes Management
    subAdminCodesTitle: 'Sub-Admin Access Codes (4 Digits)',
    copyAllCodesBtn: 'Copy All Names & Codes',
    copiedAllCodes: 'All copied',
    copiedCode: 'Copied',
    colGuildName: 'Guild Name',
    colSubAdminCode: 'Code (4 digits)',
    colCodeStatus: 'Status',
    codeActive: 'Active',
    codePaused: 'Disabled',
    regenerateCodeBtn: 'Regenerate',
    customCodePlaceholder: '4 digits',
    saveCustomCodeBtn: 'Save',
    pauseCodeBtn: 'Disable',
    enableCodeBtn: 'Enable',
    noCodesYet: 'No guilds in this kingdom yet.',

    // Admin Guild Bank Panel
    addMemberBtn: 'Add Member',
    tabMembers: 'Members & Balances',
    tabRoyalView: 'Imperial & Supreme Ranks',
    searchGuildMemberPlaceholder: 'Search member or rank...',
    noMembersYet: 'No members in this guild yet',
    noMembersYetDesc: 'Click "Add Member" to start registering guild members, ranks, and balances.',
    colActions: 'Actions',
    balanceAdjustBtn: 'Adjust Balance',
    modalEditMember: 'Edit Member Details',
    modalCreateMember: 'Add New Guild Member',
    memberNameLabel: 'Member Name',
    memberNamePlaceholder: 'Enter member name',
    memberNameError: 'Please enter a member name (at least 2 characters).',
    memberRankLabel: 'Guild Rank',
    admiralInfiniteHint:
      'Admiral is the only infinite-balance rank inside a guild and is automatically set.',
    initialBalanceLabel: 'Initial Balance',
    currentBalanceLabel: 'Current Balance',
    balanceIntError: 'Please enter a valid whole number balance.',
    memberNotesLabel: 'Notes (optional)',
    memberNotesPlaceholder: 'Additional notes...',
    memberAvatarLabel: 'Member Avatar',
    addMemberSubmit: 'Add Member',
    adjustBalanceTitle: 'Adjust Member Balance',
    currentBalanceColon: 'Current Balance:',
    opTypeLabel: 'Operation Type',
    opTypeDeposit: 'Deposit (+)',
    opTypeWithdraw: 'Withdraw (-)',
    opTypeSet: 'Set Direct',
    amountLabel: 'Amount',
    newBalanceLabel: 'New Balance:',
    amountPlaceholder: 'Enter number',
    amountValidError: 'Please enter a valid whole number.',
    amountPositiveError: 'Amount must be greater than zero.',
    executeOpBtn: 'Execute Operation',
    executingOp: 'Processing...',
    deleteMemberTitle: 'Confirm Member Deletion',
    deleteMemberConfirmPrefix: 'Are you sure you want to remove',
    deleteMemberConfirmSuffix: 'from this guild?',

    // Admin Royal Members Panel
    royalPanelHeading: 'Imperial & Supreme Ranks',
    imperialGlobalOnlyNote: 'Imperial Supreme Ranks (1–3) span all 3 kingdoms and are managed by Global Super Admins only.',
    addRoyalMemberBtn: 'Add Royal Member',
    registeredRoyalHeading: 'Registered & Published Members',
    registeredRoyalHint: 'Imperial ranks appear in all kingdoms · Supreme ranks apply to this kingdom',
    noRoyalAdminTitle: 'No members registered in Royal Ranks yet',
    noRoyalAdminDesc: 'Click "Add Royal Member" to register a member.',
    allRoyalRanksHeading: 'Royal Rank Tiers',
    multiMemberAllowedHint: 'Multiple members allowed per rank',
    currentlyRegistered: 'Registered:',
    permanentBalance: 'Permanent Balance:',
    addToRankBtn: 'Add to Rank',
    modalEditRoyal: 'Edit Royal Member Details',
    modalCreateRoyal: 'Register Royal Rank Member',
    royalRankFixedNote: 'Permanent rank',
    selectRankLabel: 'Select Rank',
    displayNameLabel: 'Display Name',
    displayNamePlaceholder: 'Enter member name to register & publish',
    royalNotesLabel: 'Additional Notes (optional)',
    royalNotesPlaceholder: 'Title or optional note...',
    royalImageLabel: 'Member Photo',
    royalNameError: 'Please enter a name (at least 2 characters) to register and publish.',
    registerPublishBtn: 'Register & Publish',
    deleteRoyalMemberTitle: 'Confirm Royal Member Deletion',
    deleteRoyalMemberConfirmPrefix: 'Are you sure you want to remove',
    deleteRoyalMemberConfirmSuffix:
      'from Royal Ranks? They will disappear from associated guilds immediately.',

    // Admin Account Settings
    accountSettingsTitle: 'Bank Manager Account Settings',
    verifiedAdminCardTitle: 'Authorized Bank Manager Account',
    changeVaultPwTitle: 'Change Additional Vault Password',
    setVaultPwTitle: 'Set Additional Vault Password',
    enabledLabel: 'Enabled',
    optionalLabel: 'Optional',
    currentPwLabel: 'Current Password',
    currentPwPlaceholder: 'Enter current password',
    newPwLabel: 'New Password',
    newPwPlaceholder: 'At least 8 characters',
    confirmPwLabel: 'Confirm New Password',
    confirmPwPlaceholder: 'Re-enter new password',
    changePwBtn: 'Change Password',
    saveEnablePwBtn: 'Save & Enable Password',
    disableVaultBtn: 'Disable Vault Lock',
    pwCurrentRequired: 'Please enter your current password.',
    pwMinLength: 'New password must be at least 8 characters long.',
    pwMismatch: 'New password and confirmation do not match.',
    pwSavedSuccess: 'Bank Manager vault password saved.',
    pwDisableRequired: 'Enter your current password above to disable the vault lock.',
    pwDisabledSuccess: 'Additional vault lock disabled.',
    managerTitleHeading: 'Bank Manager Display Name',
    managerTitleLabel: 'Display Name in Admin Panel',
    managerTitleMinError: 'Bank Manager name must be at least 2 characters.',
    managerTitleSuccess: 'Bank Manager display name updated.',
    saveNameBtn: 'Save Name',
    updatingLabel: 'Updating...',
    endSessionTitle: 'End Current Session',
    appearancePrefsTitle: 'Language & Appearance Preferences',

    // Exclusive Admin Emails Management
    adminEmailsTitle: 'Bank Admin Emails Governance',
    adminEmailsSubtitle: 'Exclusive control to add and edit Global Empire Bank & Three Kingdoms Bank Manager emails',
    adminEmailsProtectedTitle: 'Protected Core Accounts (Always Preserved)',
    adminEmailsProtectedBadge: 'Core · Protected',
    adminEmailsOwnerBadge: 'Primary Owner',
    adminEmailsManagedTitle: 'Managed Admin Emails',
    adminEmailsEmpty: 'No additional admin emails added yet. All core accounts above remain active and preserved.',
    adminEmailsAddTitle: 'Add New Admin Email',
    adminEmailLabel: 'Google Email Address',
    adminEmailPlaceholder: 'example@gmail.com',
    adminRoleSelectLabel: 'Administrative Role',
    adminRoleGlobalOption: 'Global Empire Bank Manager',
    adminRoleKingdomOption: 'Kingdom Bank Manager',
    adminKingdomSelectLabel: 'Assigned Kingdom',
    adminNoteLabel: 'Note (Optional)',
    adminNotePlaceholder: 'e.g. Deputy manager for Elite',
    adminEmailAddBtn: 'Add Admin',
    adminEmailActiveLabel: 'Active',
    adminEmailPausedLabel: 'Disabled',
    adminEmailPauseBtn: 'Disable',
    adminEmailEnableBtn: 'Enable',
    adminEmailSavedSuccess: 'Admin email directory updated successfully.',
    adminEmailInvalidError: 'Please enter a valid email address.',
    adminEmailDeleteConfirm: 'Confirm Delete',

    // Freeze Mode, Session Timeout & Outage Handling
    freezeNotEditableMsg:
      'The site is currently in Freeze Mode. You can browse available information while edits are temporarily paused.',
    visitBanksFrozenCta: 'Visit Banks',
    freezeGlobalRecoveryLogin: 'Global Admin Access (Manage Freeze)',
    freezeGlobalRecoveryShort: 'Manage Freeze',
    freezeReadOnlyBadge: 'Freeze Mode · Read-Only',
    freezeControlCardTitle: 'Bank Freeze Mode Control',
    freezeControlCardDesc:
      'When Freeze Mode is enabled, all edits, kingdom admin logins, and sub-admin logins are paused while preserving all data. Only Global Super Admins can sign in to unfreeze.',
    activateFreezeBtn: 'Enable Freeze Mode',
    deactivateFreezeBtn: 'Disable Freeze Mode',
    activatingFreeze: 'Enabling freeze mode...',
    deactivatingFreeze: 'Disabling freeze mode...',
    freezeConfirmActivateTitle: 'Confirm Enabling Freeze Mode',
    freezeConfirmActivateDesc:
      'All edits and kingdom/sub-admin logins will be temporarily paused without deleting any accounts or data. Only Global Super Admins can sign in to disable Freeze Mode.',
    freezeActivatedSuccess: 'Freeze mode enabled successfully.',
    freezeDeactivatedSuccess: 'Freeze mode disabled successfully.',
    freezeRecoveryTitle: 'Administrative Freeze Mode Active',
    freezeRecoverySubtitle:
      'All banks and public data remain accessible for browsing while edits are temporarily paused. You may restore normal administrative operations anytime.',
    freezeLastUpdatedBy: 'Paused by',
    freezeBlockedSubAdminNotice:
      'The site is currently in Freeze Mode. Edits and sub-admin logins are temporarily paused while browsing remains available.',
    sessionExpiredNotice: 'Your session expired after 5 minutes of inactivity. Please sign in again.',
    serviceOutageBanner: 'We are experiencing a temporary issue and are working to restore service soon.',
    refreshDataBtn: 'Refresh Data',

    // Kingdom Laws System
    lawsBtn: 'Laws',
    lawsModalTitle: 'Kingdom Laws',
    lawsModalSubtitle: 'Official regulations of Arivania Banks',
    noPublishedLaws: 'No laws are published at the moment',
    noPublishedLawsSub: 'No regulations have been published yet. They will appear here once published.',
    lawsLoading: 'Loading laws...',
    lawsLastUpdated: 'Last updated:',
    lawsManageTab: 'Manage Laws',
    lawsPanelTitle: 'Kingdom Laws Management',
    lawsPanelSubtitle: 'Single open free-text document editor with exclusive primary-owner access',
    lawsSaveBtn: 'Save Changes',
    lawsSavingBtn: 'Saving...',
    lawsEditBtn: 'Edit Laws',
    lawsPreviewBtn: 'Visitor Preview',
    lawsDeleteBtn: 'Delete Laws',
    lawsDeleteConfirmTitle: 'Confirm Deleting Laws',
    lawsDeleteConfirmDesc: 'Are you sure you want to permanently delete all Kingdom Laws? Visitors will see an empty laws notice until new laws are published.',
    lawsEditorPlaceholder: 'Write all kingdom laws freely here... Supports unlimited length, emojis, ornaments, line breaks, and full formatting ❄️👑⚖️',
    lawsSavedSuccess: 'Kingdom laws saved and published successfully.',
    lawsDeletedSuccess: 'Kingdom laws deleted successfully.',
    lawsUnsavedNotice: 'Unsaved changes',
    lawsFormatBold: 'Bold',
    lawsFormatItalic: 'Italic',
    lawsFormatUnderline: 'Underline',
    lawsFormatSizeLabel: 'Font Size',
    lawsFormatColorLabel: 'Text Color',
    lawsFormatColorCustom: 'Custom color',
    lawsFormatColorReset: 'Default color',
    lawsFormatAlignRight: 'Align right',
    lawsFormatAlignCenter: 'Align center',
    lawsFormatAlignLeft: 'Align left',
    lawsFormatClear: 'Clear formatting',

    // Official Guild Store
    guildStoreNavBtn: 'Store',
    guildStoreBtn: 'Guild Store',
    guildStoreTitle: 'Official Guild Store',
    guildStoreSubtitle: 'Official catalog for browsing guild services, certified prices, notes, and conditions.',
    guildStoreCountLabel: 'Available Items:',
    guildStoreShowingCount: 'Showing',
    guildStoreOfTotal: 'of',
    guildStoreItemUnit: 'items',
    guildStoreSearchPlaceholder: 'Search by service, title, or condition...',
    guildStoreAllCategories: 'All Categories',
    guildStoreSortLabel: 'Sort',
    guildStoreSortDefault: 'Official Order',
    guildStoreSortPriceAsc: 'Price: Low to High',
    guildStoreSortPriceDesc: 'Price: High to Low',
    guildStoreEmptySearch: 'No store items match your current search.',
    guildStoreResetFilters: 'Reset search & filters',
    guildStoreNotesHeading: 'Notes & Conditions',
    guildStoreExpandNotes: 'Read full details',
    guildStoreCollapseNotes: 'Show less',
    guildStoreDetailsBtn: 'View Details',
    guildStoreFreeBadgeLabel: 'Starts Free · Tiered Pricing',
    guildStoreOfficialPriceLabel: 'Official Price',
    guildStoreBackHome: 'Back to Home',
  },
} as const;

export type TranslationDict = typeof TRANSLATIONS['ar'];

interface AppPreferencesContextValue {
  theme: ThemeMode;
  language: AppLanguage;
  dir: 'rtl' | 'ltr';
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setLanguage: (lang: AppLanguage) => void;
  t: TranslationDict;
  kingdomMetadata: Record<KingdomId, KingdomDefinition>;
  applyKingdomSettings: (next: Record<KingdomId, KingdomDefinition>) => void;
  bankSupervisors: BankSupervisors;
  applyBankSupervisors: (next: BankSupervisors) => void;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

function getInitialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'ar') return saved;
  } catch {
    // ignore storage errors
  }
  return 'ar';
}

export function AppPreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);
  const [language, setLanguageState] = useState<AppLanguage>(getInitialLanguage);
  const [kingdomMetadata, setKingdomMetadata] = useState<Record<KingdomId, KingdomDefinition>>(
    () => setRuntimeKingdomOverrides({}),
  );
  const [bankSupervisors, setBankSupervisors] = useState<BankSupervisors>(
    DEFAULT_SUPERVISORS_STATE,
  );

  const dir: 'rtl' | 'ltr' = language === 'ar' ? 'rtl' : 'ltr';
  const t = TRANSLATIONS[language] as TranslationDict;

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('lang', language);
    root.setAttribute('dir', dir);
    document.title = t.appTitle;
  }, [theme, language, dir, t.appTitle]);

  const setTheme = (next: ThemeMode) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  const setLanguage = (next: AppLanguage) => {
    setLanguageState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const applyKingdomSettings = useCallback((next: Record<KingdomId, KingdomDefinition>) => {
    setRuntimeKingdomOverrides(next);
    setKingdomMetadata(next);
  }, []);

  const applyBankSupervisors = useCallback((next: BankSupervisors) => {
    setBankSupervisors(next);
  }, []);

  const value = useMemo(
    () => ({
      theme,
      language,
      dir,
      setTheme,
      toggleTheme,
      setLanguage,
      t,
      kingdomMetadata,
      applyKingdomSettings,
      bankSupervisors,
      applyBankSupervisors,
    }),
    [theme, language, dir, t, kingdomMetadata, applyKingdomSettings, bankSupervisors, applyBankSupervisors],
  );

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesContextValue {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error('useAppPreferences must be used within AppPreferencesProvider');
  }
  return ctx;
}
