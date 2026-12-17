import type { JellySoundMood } from '../audio/jellyVoice';

export type PinnedEdge = 'left' | 'right' | 'top' | 'bottom';

export type AssistantContextView =
  | 'landing'
  | 'visitor-guilds'
  | 'visitor-bank'
  | 'guild-store'
  | 'admin-freeze-recovery'
  | 'admin-global'
  | 'admin-kingdom'
  | 'admin-subadmin';

export type JellyExpression =
  | 'happy'
  | 'curious'
  | 'surprised'
  | 'excited'
  | 'laughing'
  | 'annoyed'
  | 'angry'
  | 'dizzy'
  | 'stretched'
  | 'squished'
  | 'shy'
  | 'loving'
  | 'sleepy'
  | 'busy'
  | 'confused'
  | 'wink'
  | 'smirk'
  | 'starry'
  | 'daydream'
  | 'yawn'
  | 'pout';

export type ArivaState =
  | 'idle'
  | 'curious'
  | 'playful'
  | 'happy'
  | 'surprised'
  | 'annoyed'
  | 'cartoon_angry'
  | 'squished'
  | 'stretched'
  | 'rebounding'
  | 'dizzy'
  | 'thrown'
  | 'impact'
  | 'shy'
  | 'seeking_attention'
  | 'feeling_ignored'
  | 'pretend_busy'
  | 'sleepy'
  | 'speaking'
  | 'recovering';

export interface AssistantLine {
  id: string;
  ar: string;
  en: string;
  state: ArivaState;
  followUp?: AssistantLine;
}

export interface ArivaSessionMemory {
  sessionStartedAt: number;
  tapCount: number;
  rapidTapStreak: number;
  squeezeCount: number;
  shakeCount: number;
  throwCount: number;
  stretchCount: number;
  wallHitCount: number;
  lastInteractionType: 'none' | 'tap' | 'squeeze' | 'drag' | 'shake' | 'throw' | 'stretch';
  lastInteractionAt: number;
  lastState: ArivaState;
  recentLineIds: string[];
  witnessedEvents: string[];
  navigationCount: number;
  hasRemarkedLateNight: boolean;
  hasRemarkedLongSession: boolean;
}

export interface ArivaStateBehavior {
  expression: JellyExpression;
  soundMood: JellySoundMood;
  priority: number;
  defaultDurationMs: number;
}

export const ARIVA_STATE_BEHAVIORS: Record<ArivaState, ArivaStateBehavior> = {
  idle: { expression: 'happy', soundMood: 'idle', priority: 0, defaultDurationMs: 0 },
  curious: { expression: 'curious', soundMood: 'curious', priority: 2, defaultDurationMs: 2200 },
  playful: { expression: 'laughing', soundMood: 'happy', priority: 2, defaultDurationMs: 2200 },
  happy: { expression: 'happy', soundMood: 'happy', priority: 2, defaultDurationMs: 2100 },
  surprised: { expression: 'surprised', soundMood: 'surprise', priority: 4, defaultDurationMs: 1400 },
  annoyed: { expression: 'annoyed', soundMood: 'annoyed', priority: 5, defaultDurationMs: 2600 },
  cartoon_angry: { expression: 'angry', soundMood: 'angry', priority: 8, defaultDurationMs: 3200 },
  squished: { expression: 'squished', soundMood: 'squeeze', priority: 7, defaultDurationMs: 0 },
  stretched: { expression: 'stretched', soundMood: 'stretch', priority: 7, defaultDurationMs: 0 },
  rebounding: { expression: 'surprised', soundMood: 'snapback', priority: 6, defaultDurationMs: 1300 },
  dizzy: { expression: 'dizzy', soundMood: 'dizzy', priority: 8, defaultDurationMs: 2400 },
  thrown: { expression: 'surprised', soundMood: 'throw', priority: 8, defaultDurationMs: 0 },
  impact: { expression: 'surprised', soundMood: 'bounce', priority: 7, defaultDurationMs: 850 },
  shy: { expression: 'shy', soundMood: 'shy', priority: 4, defaultDurationMs: 2200 },
  seeking_attention: { expression: 'curious', soundMood: 'curious', priority: 3, defaultDurationMs: 2600 },
  feeling_ignored: { expression: 'pout', soundMood: 'ignored', priority: 3, defaultDurationMs: 2800 },
  pretend_busy: { expression: 'busy', soundMood: 'busy', priority: 3, defaultDurationMs: 2600 },
  sleepy: { expression: 'sleepy', soundMood: 'sleepy', priority: 2, defaultDurationMs: 3200 },
  speaking: { expression: 'happy', soundMood: 'idle', priority: 4, defaultDurationMs: 2400 },
  recovering: { expression: 'confused', soundMood: 'idle', priority: 5, defaultDurationMs: 1300 },
};

export function pickFreshLine<T extends { id: string }>(pool: T[], recentIds: string[]): T {
  const fresh = pool.filter((item) => !recentIds.includes(item.id));
  const candidates = fresh.length > 0 ? fresh : pool;
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  recentIds.push(picked.id);
  if (recentIds.length > 10) recentIds.shift();
  return picked;
}

export const WELCOME_LINES: AssistantLine[] = [
  { id: 'w1', ar: 'يوو! أنا أريفا! امسكني لو تقدر!', en: "Yo! I'm Ariva! Catch me if you can!", state: 'happy' },
  { id: 'w2', ar: 'هيي! البنك منور، وأنا منور أكثر!', en: 'Hey! Bank looks shiny, and so do I!', state: 'playful' },
  { id: 'w3', ar: 'أهلاً! اسحبني للحافة وشوف الحركات!', en: 'Heya! Drag me to the edge, watch this!', state: 'curious' },
];

export const TOUCH_REACTIONS: AssistantLine[] = [
  { id: 't1', ar: 'هيه! هذا يزغزغ!', en: 'Haha! Hey, that tickles!', state: 'playful' },
  { id: 't2', ar: 'بوينغ! جرّب تضغط أكثر!', en: 'Boing! Try poking harder!', state: 'happy' },
  { id: 't3', ar: 'أوي! أنا بالون ملكي مو طبل!', en: "Hey! Royal balloon here, not a drum!", state: 'surprised' },
  { id: 't4', ar: 'هيي! نطّتي فخمة صح؟', en: 'Heh, crisp bounce right?', state: 'playful' },
  { id: 't5', ar: 'توت توت! يدك خفيفة اليوم!', en: 'Boop! Quick fingers today!', state: 'curious' },
];

export const MULTI_TAP_ESCALATION = {
  tier1: [
    { id: 'mt1a', ar: 'هيي هيي! شوي شوي علي!', en: 'Whoa whoa! Easy with the pokes!', state: 'surprised' as ArivaState },
    { id: 'mt1b', ar: 'خلاص فهمت! أصبعك سريع!', en: 'Okay okay! Fast thumb, I get it!', state: 'annoyed' as ArivaState },
  ],
  tier2: [
    { id: 'mt2a', ar: 'تست! بطّل نقر يا بطل!', en: 'Hey! Stop spamming taps!', state: 'annoyed' as ArivaState },
    { id: 'mt2b', ar: 'البالون بيطير منك لو كملت!', en: "Keep tapping and I'll pop-zoom!", state: 'annoyed' as ArivaState },
  ],
  tier3_freeze_counter: [
    { id: 'mt3a', ar: 'خلااااص! قفّلت معي! بوووف!', en: 'THATS IT! Overcharged! POOF!', state: 'cartoon_angry' as ArivaState },
    { id: 'mt3b', ar: 'أوف! غضب البالون الملكي انطلق!', en: 'GRRR! Royal Balloon rage mode!', state: 'cartoon_angry' as ArivaState },
  ],
};

export const SQUEEZE_REACTIONS: AssistantLine[] = [
  { id: 'sq1', ar: 'فففف! لا تعصرني بصير فطيرة!', en: "Pffft! Don't squish me flat!", state: 'squished' },
  { id: 'sq2', ar: 'أويي! الهيليوم بيطلع من أذاني!', en: 'Ack! Helium rushing to my crown!', state: 'squished' },
  { id: 'sq3', ar: 'مطاط أصلـي مية بالمية!', en: 'Pure royal latex, zero leaks!', state: 'squished' },
];

export const STRETCH_TENSION_REACTIONS: AssistantLine[] = [
  { id: 'st1', ar: 'وييي! مطّيتني كأني علكة!', en: "Wheee! Stretching like taffy!", state: 'stretched' },
  { id: 'st2', ar: 'أوووه! الحافة لاصقة فيني بقوة!', en: "Ooh! That edge grip is super sticky!", state: 'stretched' },
  { id: 'st3', ar: 'شوي وبنفلت زي النبيلة!', en: 'One more inch and I slingshot!', state: 'stretched' },
];

export const SNAPBACK_REACTIONS: AssistantLine[] = [
  { id: 'sn1', ar: 'بووب! انطلقت من الشفاطة!', en: 'POP! Unstuck from the edge!', state: 'rebounding' },
  { id: 'sn2', ar: 'زووم! حرية البالون!', en: 'ZOOM! Back in open air!', state: 'rebounding' },
];

export const SHAKE_DIZZY_REACTIONS: AssistantLine[] = [
  { id: 'sh1', ar: 'دوّختني! الدنيا كلها تلف!', en: 'Whoa—everything is spinning!', state: 'dizzy' },
  { id: 'sh2', ar: 'أحح! أنا بالون مو خلاط عصير!', en: "Ugh! I'm a balloon, not a blender!", state: 'dizzy' },
  { id: 'sh3', ar: 'سقف ولا أرض؟ ما عدت أفرق!', en: "Up or down? Can't tell anymore!", state: 'dizzy' },
];

export const WALL_BOUNCE_REACTIONS: AssistantLine[] = [
  { id: 'wb1', ar: 'بونك! لصقت بالجدار زي اللبان!', en: 'BONK! Stuck right to the wall!', state: 'rebounding' },
  { id: 'wb2', ar: 'تاتش! هبوط نظيف ومشدود!', en: 'THUD! Zero bounce, pure stick!', state: 'impact' },
  { id: 'wb3', ar: 'أوتش! الجدار بارد بس مريح!', en: 'OOF! Chilly wall, cozy grip!', state: 'shy' },
];

export const EDGE_PIN_REACTIONS: Record<PinnedEdge, AssistantLine[]> = {
  left: [
    { id: 'ep_l1', ar: 'لصقت يسار! كأني بوستر ملكي!', en: 'Stuck left! Living my best sticker life!', state: 'shy' },
    { id: 'ep_l2', ar: 'هنا مكاني! اسحبني لو تقدر!', en: 'Locked left! Try peeling me off!', state: 'shy' },
  ],
  right: [
    { id: 'ep_r1', ar: 'لصقت يمين! زاويتي المفضلة!', en: 'Stuck right! Cozy side wall!', state: 'shy' },
    { id: 'ep_r2', ar: 'بوووب! متكي على الجدار اليمين!', en: 'Boop! Chillin on the right edge!', state: 'shy' },
  ],
  top: [
    { id: 'ep_t1', ar: 'فوووق السقف! هيليوم فاخر!', en: 'Ceiling float! Top-tier helium!', state: 'shy' },
    { id: 'ep_t2', ar: 'أراقب الخزنة من السقف!', en: 'Vault patrol from the ceiling!', state: 'shy' },
  ],
  bottom: [
    { id: 'ep_b1', ar: 'هبطت تحت! قيلولة ملكية سريعة!', en: 'Grounded! Quick royal floor chill!', state: 'shy' },
    { id: 'ep_b2', ar: 'لصقت بالأرضية! ثابت كالجبل!', en: 'Planted flush! Zero drift!', state: 'shy' },
  ],
};

export const IGNORE_AND_ATTENTION_LINES = {
  seeking_attention: [
    { id: 'att1', ar: 'هيه! أنا هنا! ما في نقرة وحدة؟', en: 'Psst! Up here! Not even one poke?', state: 'seeking_attention' as ArivaState },
    { id: 'att2', ar: 'جرّب ترميني! أطير أحسن من الصقر!', en: 'Toss me! I glide way better than a falcon!', state: 'seeking_attention' as ArivaState },
  ],
  feeling_ignored: [
    { id: 'ign1', ar: 'همف! زعلت... ولا كأني بالون ملكي!', en: 'Hmph! Ignored... and I polished my crown!', state: 'feeling_ignored' as ArivaState },
    { id: 'ign2', ar: 'أوكي خلاص بطالع الجدار لحالي!', en: 'Fine! Just me and the wallpaper then!', state: 'feeling_ignored' as ArivaState },
  ],
  pretend_busy: [
    { id: 'bus1', ar: 'مشغول جداً... أعد حبّات الثلج!', en: 'Super busy... counting snowflakes!', state: 'pretend_busy' as ArivaState },
    { id: 'bus2', ar: 'لا تكلمني... أحرس الأرصدة بعيني!', en: 'Busy guarding vaults! Very official!', state: 'pretend_busy' as ArivaState },
  ],
  sleepy: [
    { id: 'slp1', ar: 'ز ز ز... هيليوم دافئ... نعسان...', en: 'Zzz... cozy helium nap mode...', state: 'sleepy' as ArivaState },
    { id: 'slp2', ar: 'أوووه... غمّضت عين وصحيت عين...', en: 'Yaaawn... one eye still on duty...', state: 'sleepy' as ArivaState },
  ],
  return_after_idle: [
    { id: 'ret1', ar: 'رجعت! فكرتك نسيت بالونك!', en: 'Back! Thought you forgot your balloon!', state: 'happy' as ArivaState },
    { id: 'ret2', ar: 'هلا! كنت على وشك أنام!', en: 'Hey! Almost drifted into dreamland!', state: 'playful' as ArivaState },
  ],
};

export const TIME_AND_SESSION_LINES = {
  late_night: [
    { id: 'ln1', ar: 'سهران في البنك؟ حراسة ليلية فخمة!', en: 'Late-night vault check? Respect!', state: 'curious' as ArivaState },
  ],
  long_session: [
    { id: 'ls1', ar: 'مطوّلين هنا! نجيب شاي ولا نكمل لعب؟', en: 'Long shift! More vaults or balloon toss?', state: 'playful' as ArivaState },
  ],
};

export const RANDOM_CHATTER_LINES: AssistantLine[] = [
  { id: 'rc1', ar: 'الذهب هنا يلمع أكثر من تاجي!', en: 'Gold gleams brighter than my crown!', state: 'happy' },
  { id: 'rc2', ar: 'شوف كيف أطفو! هيليوم درجة أولى!', en: 'Watch this float! Top-grade helium!', state: 'playful' },
  { id: 'rc3', ar: 'امسكني واضغط مطوّل لو تبغى تشوف فطيرة!', en: 'Hold-press me to see a balloon pancake!', state: 'curious' },
  { id: 'rc4', ar: 'شتاء أريفانيا بارد... بس بالوني صامد!', en: 'Winter frost hits hard, latex holds!', state: 'happy' },
];

export const CONTEXT_GUIDES: Record<AssistantContextView, AssistantLine[]> = {
  landing: [
    { id: 'cg_l1', ar: 'ثلاث ممالك وبنوك فخمة! اختر مملكة وادخل!', en: 'Three kingdoms, crisp vaults! Pick one!', state: 'happy' },
    { id: 'cg_l2', ar: 'تبغى تشوف السلع؟ المتجر فوق يناديك!', en: 'Peek the Guild Store anytime!', state: 'curious' },
  ],
  'visitor-guilds': [
    { id: 'cg_vg1', ar: 'اختر أي نقابة وشوف أرصدة أبطالها!', en: 'Tap any guild to inspect its vault!', state: 'curious' },
    { id: 'cg_vg2', ar: 'البحث السريع يوصلك لأي نقابة بلمسة!', en: 'Quick search jumps straight to guilds!', state: 'happy' },
  ],
  'visitor-bank': [
    { id: 'cg_vb1', ar: 'رتب إمبراطورية وأرصدة مرتبة بالملي!', en: 'Imperial ranks and balances lined up sharp!', state: 'happy' },
    { id: 'cg_vb2', ar: 'شوف الأدميرال والأعضاء، كل رقم مضبوط!', en: 'Admiral and crew—every coin counted!', state: 'curious' },
  ],
  'guild-store': [
    { id: 'cg_gs1', ar: 'أوه! متجر النقابة! أي خدمة عجبتك؟', en: 'Ooh, Guild Store! Eyeing anything cool?', state: 'playful' },
    { id: 'cg_gs2', ar: 'اضغط أي بطاقة عشان تشوف الشروط كاملة!', en: 'Tap any card for the full fine print!', state: 'curious' },
  ],
  'admin-freeze-recovery': [
    { id: 'cg_fr1', ar: 'البنك مجمد الآن! فك التجميد بيدك يا زعيم!', en: 'Bank frozen! Chief can thaw anytime!', state: 'surprised' },
  ],
  'admin-global': [
    { id: 'cg_ag1', ar: 'تحية للمسؤول العام! كل الممالك تحت أمرك!', en: 'Salute, Global Boss! Three kingdoms ready!', state: 'happy' },
  ],
  'admin-kingdom': [
    { id: 'cg_ak1', ar: 'إدارة المملكة شغالة مية بالمية!', en: 'Kingdom vault controls locked and loaded!', state: 'happy' },
  ],
  'admin-subadmin': [
    { id: 'cg_as1', ar: 'كود الـ4 أرقام شغال! أدر نقابتك بأمان!', en: '4-digit pass active! Manage your guild!', state: 'playful' },
  ],
};

export const UI_EVENT_REACTIONS: Record<
  'kingdom-switch' | 'quick-search-open' | 'laws-open' | 'notice-success' | 'notice-warning' | 'repeat-nav',
  AssistantLine[]
> = {
  'kingdom-switch': [
    { id: 'ui_ks1', ar: 'بدّلنا المملكة! يلا نشوف نقاباتها!', en: 'New kingdom! Let us check its vaults!', state: 'curious' },
  ],
  'quick-search-open': [
    { id: 'ui_qs1', ar: 'بحث سريع! نلقى النقابة في ثانية!', en: 'Quick search! Finding guilds in a flash!', state: 'curious' },
  ],
  'laws-open': [
    { id: 'ui_lw1', ar: 'قوانين المملكة! التزم بالقواعد يا بطل!', en: 'Royal Laws open! Play by the book!', state: 'shy' },
  ],
  'notice-success': [
    { id: 'ui_ns1', ar: 'بوووم! تم الحفظ بنجاح!', en: 'BOOM! Saved clean!', state: 'happy' },
  ],
  'notice-warning': [
    { id: 'ui_nw1', ar: 'أوبس! انتبه لهذا التنبيه!', en: 'Heads up! Watch that alert!', state: 'surprised' },
  ],
  'repeat-nav': [
    { id: 'ui_rn1', ar: 'تتنقل بسرعة! لا تضيعني وراك!', en: 'Zooming across pages! Wait up!', state: 'playful' },
  ],
};

export const FROZEN_NOTICE_LINE: AssistantLine = {
  id: 'frz1',
  ar: 'وضع التجميد شغال! تصفح فقط بدون تعديل!',
  en: 'Freeze mode active! Browse-only right now!',
  state: 'shy',
};
