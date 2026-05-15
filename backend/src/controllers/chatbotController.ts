import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import fs from 'fs';
import path from 'path';
import { dbPool } from '../services/db';

function fuzzyScore(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const bigrams = (s: string): Set<string> => {
    const set = new Set<string>();
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
    return set;
  };
  const A = bigrams(a);
  const B = bigrams(b);
  let overlap = 0;
  for (const x of A) if (B.has(x)) overlap++;
  return (2 * overlap) / (A.size + B.size);
}

type Intent = {
  tag: string;
  patterns: string[];
  responses: string[];
  sendProducts?: boolean;
  filter?: { category?: string; brand?: boolean; price?: boolean; ram?: boolean; cpu?: boolean };
};

let intentsData: { intents: Intent[] } | null = null;

export function loadIntents(): Intent[] {
  if (intentsData) return intentsData.intents;
  const candidates = [
    path.resolve(process.cwd(), 'backend', 'data', 'chatbot_intents.json'),
    path.resolve(process.cwd(), 'data', 'chatbot_intents.json')
  ];
  let raw: string | null = null;
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      raw = fs.readFileSync(filePath, 'utf-8');
      break;
    }
  }
  if (!raw) throw new Error('chatbot_intents.json not found');
  intentsData = JSON.parse(raw) as { intents: Intent[] };
  const intents = intentsData!.intents;
  const productTags = ['laptop_gaming', 'laptop_van_phong', 'laptop_do_hoa', 'theo_hang', 'theo_gia', 'ram_search', 'cpu_search', 'xem_san_pham_dat_nhat', 'xem_san_pham_re_nhat'];
  const productFirst = intents.filter((i) => i.sendProducts && productTags.includes(i.tag));
  const genericBuy = intents.filter((i) => i.tag === 'generic_buy');
  const rest = intents.filter(
    (i) => !i.sendProducts || !productTags.includes(i.tag) && i.tag !== 'generic_buy'
  );
  return [...productFirst, ...genericBuy, ...rest];
}

const TYPO_FIXES: [string, string][] = [
  ['16pyzen', '16 ryzen'],
  ['16ryzen', '16 ryzen'],
  ['16 pyzen', '16 ryzen'],
  ['pyzen', 'ryzen'],
  ['exel', 'excel']
];

const ABBREV_REPLACE: [RegExp, string][] = [
  [/\blap\b/gi, 'laptop'],
  [/\bdc\b/gi, 'duoc'],
  [/\bko\b/gi, 'khong'],
  [/\bsv\b/gi, 'sinh vien'],
  [/\bbn\b/gi, 'ban'],
  [/\bmk\b/gi, 'minh'],
  [/\bmik\b/gi, 'minh'],
  [/\bt\b/g, 'toi'],
  [/\bk\s*$/gi, 'khong'],
  [/\b(\d+)\s*tr\b/gi, '$1 trieu']
];

export function normalize(s: string): string {
  let out = s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [typo, fix] of TYPO_FIXES) {
    out = out.replace(new RegExp(typo.replace(/ /g, '\\s*'), 'gi'), fix);
  }
  for (const [re, replacement] of ABBREV_REPLACE) {
    out = out.replace(re, replacement);
  }
  out = out.replace(/\s+/g, ' ').trim();
  return out;
}

const REQUEST_PHRASES = [
  'cho toi xem', 'cho xem', 'co laptop', 'gui cho toi', 'muon mua laptop', 'xem laptop',
  'can laptop', 'cho toi xem may', 'co may', 'goi y laptop', 'tam ', 'trieu', 'tr '
];

const EXPLICIT_REQUEST_PHRASES = [
  'cho toi xem', 'cho xem', 'co laptop', 'co may', 'xem laptop', 'gui cho toi', 'muon mua laptop', 'goi y laptop',
  'tu van', 'tu van cho toi', 'tu van gium', 'ban co the tu van', 'muon mua may', 'can mua may', 'dang tim may', 'goi y cho toi'
];

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  laptop_van_phong: ['van phong', 'laptop hoc', 'may hoc', 'may van phong', 'laptop van phong'],
  laptop_gaming: ['gaming', 'game', 'choi game', 'laptop gaming', 'may gaming'],
  laptop_do_hoa: ['do hoa', 'thiet ke', 'design', 'laptop do hoa', 'may do hoa']
};

function hasExplicitRequestForCategory(queryNorm: string, intentTag: string): boolean {
  const keywords = CATEGORY_KEYWORDS[intentTag];
  if (!keywords) return false;
  const hasRequest = EXPLICIT_REQUEST_PHRASES.some((p) => queryNorm.includes(p));
  const hasCategory = keywords.some((k) => queryNorm.includes(k));
  return hasRequest && hasCategory;
}

function hasRequestOrSpecs(queryNorm: string): boolean {
  if (REQUEST_PHRASES.some((phrase) => queryNorm.includes(phrase))) return true;
  if (extractBrand(queryNorm)) return true;
  if (extractPriceRange(queryNorm)) return true;
  return false;
}

/** Chỉ gửi danh sách sản phẩm khi khách yêu cầu rõ hoặc đã xác định được hãng / mức giá / loại (RAM, CPU, category). */
function shouldSendProductList(intentTag: string, queryNorm: string): boolean {
  if (intentTag === 'xem_san_pham_dat_nhat' || intentTag === 'xem_san_pham_re_nhat') return true;
  if (intentTag === 'theo_hang') return !!extractBrand(queryNorm);
  if (intentTag === 'theo_gia') return !!extractPriceRange(queryNorm);
  if (intentTag === 'ram_search') return !!extractRam(queryNorm);
  if (intentTag === 'cpu_search') return !!extractCpu(queryNorm);
  if (CATEGORY_KEYWORDS[intentTag]) {
    return (
      hasExplicitRequestForCategory(queryNorm, intentTag) ||
      !!extractBrand(queryNorm) ||
      !!extractPriceRange(queryNorm)
    );
  }
  return true;
}

const PRODUCT_INFO_PHRASES = [
  'co gi noi bat', 'co gi dac biet', 'noi bat khong', 'may nay co gi',
  'dac diem gi', 'tinh nang gi', 'thong tin ve', 'gioi thieu may', 'co gi noi bat khong',
  'thong so san pham', 'cho t thong so', 'cho toi thong so', 'thong so laptop',
  'thong so cua', 'thong tin so cua'
];

const GREETING_STARTS = ['cho toi hoi', 'cho em hoi', 'cho minh hoi', 'xin chao', 'chao ban', 'chao shop', 'chao anh', 'chao chi', 'em chao'];
const SHORT_GREETING = ['hi', 'hello', 'halo', 'alo'];

export function matchIntent(queryNorm: string, intents: Intent[]): Intent | null {
  if (SHORT_GREETING.includes(queryNorm) || GREETING_STARTS.some((s) => queryNorm === s || queryNorm.startsWith(s + ' '))) {
    if (!queryNorm.startsWith('cho toi hoi mua') && !queryNorm.startsWith('cho em hoi mua') && !queryNorm.startsWith('cho minh hoi mua')) {
      const g = intents.find((i) => i.tag === 'greeting');
      if (g) return g;
    }
  }
  if (
    (queryNorm.includes('cam on') || queryNorm.includes('tam biet') || queryNorm.includes('de minh suy nghi') || queryNorm.includes('ok minh hieu')) &&
    queryNorm.length < 35
  ) {
    const thanks = intents.find((i) => i.tag === 'thanks');
    if (thanks) return thanks;
  }
  if ((queryNorm.includes('ghz') || /up\s*to\s*[\d.]/.test(queryNorm)) && /la\s*sao|la\s*gi|nghia\s*la/.test(queryNorm)) {
    const c = intents.find((i) => i.tag === 'cpu_definition');
    if (c) return c;
  }
  const defPhrase = /(nghia la gi|nghia la sao|nghia la the nao|la gi|la sao|giai thich)/;
  if (defPhrase.test(queryNorm)) {
    if (queryNorm.includes('ram')) {
      const r = intents.find((i) => i.tag === 'ram_definition');
      if (r) return r;
    }
    if (queryNorm.includes('cpu') || queryNorm.includes('chip') || queryNorm.includes('ryzen') || /\bi[3579]\b/.test(queryNorm)) {
      const c = intents.find((i) => i.tag === 'cpu_definition');
      if (c) return c;
    }
    if (queryNorm.includes('ssd')) {
      const s = intents.find((i) => i.tag === 'ssd_definition');
      if (s) return s;
    }
    if (queryNorm.includes('gpu') || queryNorm.includes('card man hinh')) {
      const g = intents.find((i) => i.tag === 'gpu_definition');
      if (g) return g;
    }
  }
  if (/co may (i3|i5|i7|i9|ryzen\s*[357]?)\s*khong/i.test(queryNorm)) {
    const cpu = intents.find((i) => i.tag === 'cpu_search');
    if (cpu) return cpu;
  }
  if (/(may|laptop)\s+co\s+(i3|i5|i7|i9|ryzen\s*[357])/i.test(queryNorm)) {
    const cpu = intents.find((i) => i.tag === 'cpu_search');
    if (cpu) return cpu;
  }
  if (extractCpu(queryNorm) && !extractPriceRange(queryNorm)) {
    const cpu = intents.find((i) => i.tag === 'cpu_search');
    if (cpu) return cpu;
  }
  if (/co may ram\s*\d+\s*gb\s*khong|co may ram\s*\d+\s*gb/i.test(queryNorm)) {
    const ram = intents.find((i) => i.tag === 'ram_search');
    if (ram) return ram;
  }
  if (queryNorm.includes('pin') && (queryNorm.includes('chai') || queryNorm.includes('nhanh het') || queryNorm.includes('may tieng') || queryNorm.includes('de chai') || queryNorm.includes('yeu') || queryNorm.includes('nhanh chai'))) {
    const pin = intents.find((i) => i.tag === 'pin_definition');
    if (pin) return pin;
  }
  if (
    queryNorm.includes('laptop nay co gi') ||
    queryNorm === 'thong so may' ||
    queryNorm.endsWith(' thong so may') ||
    ((queryNorm === 'thong so san pham' || queryNorm.endsWith(' thong so san pham')) && !queryNorm.includes('cho toi'))
  ) {
    const specIntent = intents.find((i) => i.tag === 'laptop_spec');
    if (specIntent) return specIntent;
  }
  if (
    queryNorm.includes('laptop nay co') &&
    queryNorm.includes(' khong') &&
    /bluetooth|type c|mong nhe|dang mua|nong|manh/.test(queryNorm)
  ) {
    const specIntent = intents.find((i) => i.tag === 'laptop_spec');
    if (specIntent) return specIntent;
  }
  if (
    (queryNorm.includes('thong so') || queryNorm.includes('thong tin so')) &&
    (queryNorm.includes('cua no') ||
      (queryNorm.includes('cua san pham') || (queryNorm.includes('cho minh xem thong so') || queryNorm.includes('ban cho minh xem'))))
  ) {
    const specIntent = intents.find((i) => i.tag === 'laptop_spec');
    if (specIntent) return specIntent;
  }
  if (PRODUCT_INFO_PHRASES.some((phrase) => queryNorm.includes(phrase))) {
    const infoIntent = intents.find((i) => i.tag === 'product_info_request');
    if (infoIntent) return infoIntent;
  }
  const hasBrand = /(dell|asus|hp|lenovo|acer)/i.test(queryNorm);
  const comparePhrase =
    queryNorm.includes('so sanh') ||
    (queryNorm.includes('hay') && (queryNorm.includes('tot hon') || queryNorm.includes('nao tot') || queryNorm.includes('nen chon') || /(dell|asus|hp|lenovo|acer)\s+hay\s+(dell|asus|hp|lenovo|acer)/.test(queryNorm))) ||
    (queryNorm.includes('voi') && queryNorm.includes('cai nao')) ||
    (queryNorm.includes('hang nao tot') || queryNorm.includes('hang nao ben') || queryNorm.includes('nen chon hang nao')) ||
    (hasBrand && (
      queryNorm.includes('co tot khong') ||
      queryNorm.includes('co ben khong') ||
      queryNorm.includes('co dang mua khong') ||
      queryNorm.includes('co on khong') ||
      queryNorm.includes('co chay on dinh khong') ||
      (queryNorm.includes('danh gia') && queryNorm.includes('the nao'))
    ));
  if (comparePhrase) {
    const compareIntent = intents.find((i) => i.tag === 'compare_laptop');
    if (compareIntent) return compareIntent;
  }
  if (
    queryNorm.includes('bao hanh') ||
    queryNorm.includes('doi tra') ||
    queryNorm.includes('sua chua') ||
    (queryNorm.includes('may loi') && (queryNorm.includes('doi') || queryNorm.includes('sao')))
  ) {
    const warrantyIntent = intents.find((i) => i.tag === 'warranty');
    if (warrantyIntent) return warrantyIntent;
  }
  if (
    queryNorm.includes('giao hang') ||
    queryNorm.includes('giao nhanh') ||
    queryNorm.includes('ship ') ||
    queryNorm.includes(' cod ') ||
    queryNorm.includes('van chuyen') ||
    queryNorm.includes('toan quoc') ||
    queryNorm.includes('trong ngay') ||
    queryNorm.includes('mien phi van chuyen') ||
    queryNorm.includes('kiem tra hang truoc')
  ) {
    const deliveryIntent = intents.find((i) => i.tag === 'delivery');
    if (deliveryIntent) return deliveryIntent;
  }
  if (
    queryNorm.includes('tra gop') ||
    queryNorm.includes('tra truoc') ||
    queryNorm.includes('thanh toan') ||
    queryNorm.includes('chuyen khoan') ||
    queryNorm.includes('momo') ||
    queryNorm.includes('vi dien tu') ||
    queryNorm.includes('thanh toan khi nhan') ||
    queryNorm.includes('the tin dung')
  ) {
    const paymentIntent = intents.find((i) => i.tag === 'payment');
    if (paymentIntent) return paymentIntent;
  }
  if (extractBrand(queryNorm) && extractPriceRange(queryNorm) && /\b(trieu|tr\b|duoi|khoang|tam|gia)\b/.test(queryNorm)) {
    const hangIntent = intents.find((i) => i.tag === 'theo_hang');
    if (hangIntent) return hangIntent;
  }
  if (
    (queryNorm.includes('sinh vien') || queryNorm.includes('van phong') || queryNorm.includes('hoc ') || queryNorm.includes('lam viec') || queryNorm.includes('choi game on dinh') || queryNorm.includes('vua hoc vua choi')) &&
    (queryNorm.includes('khoang') || queryNorm.includes('tam ') || queryNorm.includes('trieu') || queryNorm.includes('trong tam')) &&
    (queryNorm.includes('laptop') || queryNorm.includes('may')) &&
    extractPriceRange(queryNorm)
  ) {
    const vanPhong = intents.find((i) => i.tag === 'laptop_van_phong');
    if (vanPhong) return vanPhong;
  }
  if (
    (queryNorm.includes('gaming') || queryNorm.includes('choi game')) &&
    (queryNorm.includes('tam ') || queryNorm.includes('khoang ') || queryNorm.includes('tam gia') || queryNorm.includes('trong tam')) &&
    (queryNorm.includes('laptop') || queryNorm.includes('may')) &&
    !(queryNorm.includes(' co ') && queryNorm.includes(' khong'))
  ) {
    const gamingIntent = intents.find((i) => i.tag === 'laptop_gaming');
    if (gamingIntent) return gamingIntent;
  }
  if (
    extractPriceRange(queryNorm) &&
    /\b(trieu|tr\b|duoi|khoang|tam\s*\d|gia\s*tam|muc\s*gia|tam\s*gia|\d+r\b)/.test(queryNorm) &&
    !/\d+\s*nam\b/.test(queryNorm)
  ) {
    const giaIntent = intents.find((i) => i.tag === 'theo_gia');
    if (giaIntent) return giaIntent;
  }
  if (
    !queryNorm.includes('bao nhieu') &&
    (queryNorm.includes('san pham re nhat') ||
    queryNorm.includes('gia re nhat') ||
    queryNorm.includes('gia thap nhat') ||
    (queryNorm.includes('re nhat') && (queryNorm.includes('xem') || queryNorm.includes('cho toi') || queryNorm.includes('cua ban') || queryNorm.includes('san pham'))) ||
    queryNorm.includes('laptop re nhat') ||
    queryNorm.includes('may re nhat'))
  ) {
    const xemReNhat = intents.find((i) => i.tag === 'xem_san_pham_re_nhat');
    if (xemReNhat) return xemReNhat;
  }
  if (
    queryNorm.includes('san pham dat nhat') ||
    (queryNorm.includes('dat nhat') && (queryNorm.includes('xem') || queryNorm.includes('cho toi') || queryNorm.includes('co may'))) ||
    queryNorm.includes('gia cao nhat') ||
    queryNorm.includes('mac nhat')
  ) {
    const xemDatNhat = intents.find((i) => i.tag === 'xem_san_pham_dat_nhat');
    if (xemDatNhat) return xemDatNhat;
  }
  if (
    queryNorm.includes('do hoa') &&
    (queryNorm.includes('can may') || queryNorm.includes('muon mua') || queryNorm.includes('cho xem') || queryNorm.includes('hoc do hoa') || queryNorm.includes('de hoc'))
  ) {
    const doHoa = intents.find((i) => i.tag === 'laptop_do_hoa');
    if (doHoa) return doHoa;
  }
  if (
    (queryNorm.includes('lam giao vien') || queryNorm.includes('la giao vien')) &&
    (queryNorm.includes('can laptop') || queryNorm.includes('can may') || queryNorm.includes('tu van') || queryNorm.includes('laptop de lam viec') || queryNorm.includes('de lam viec'))
  ) {
    const vanPhong = intents.find((i) => i.tag === 'laptop_van_phong');
    if (vanPhong) return vanPhong;
  }
  if (
    (queryNorm.includes('dung excel') || queryNorm.includes('dung exel')) &&
    (queryNorm.includes('mua') || queryNorm.includes('nen mua') || queryNorm.includes('san pham'))
  ) {
    const vanPhong = intents.find((i) => i.tag === 'laptop_van_phong');
    if (vanPhong) return vanPhong;
  }
  const availabilityName = extractProductAvailabilityQuery(queryNorm);
  if (availabilityName && availabilityName.length >= 4) {
    const availIntent = intents.find((i) => i.tag === 'product_availability');
    if (availIntent) return availIntent;
  }
  if (
    queryNorm.includes('lam giang vien') &&
    (queryNorm.includes('powpoit') || queryNorm.includes('powerpoint') || queryNorm.includes('excel'))
  ) {
    if (hasRequestOrSpecs(queryNorm)) {
      const vanPhong = intents.find((i) => i.tag === 'laptop_van_phong');
      if (vanPhong) return vanPhong;
    }
  }
  if (
    queryNorm.includes('thiet ke chuyen nghiep') ||
    queryNorm.includes('lam thiet ke chuyen nghiep')
  ) {
    const doHoa = intents.find((i) => i.tag === 'laptop_do_hoa');
    if (doHoa) return doHoa;
  }
  if (
    (queryNorm.includes('thiet ke do hoa') ||
      queryNorm.includes('may de thiet ke') ||
      queryNorm.includes('thiet ke dong hoa') ||
      (queryNorm.includes('lam thiet ke') && (queryNorm.includes('tu van') || queryNorm.includes('goi y') || queryNorm.includes('cho toi')))) &&
    (queryNorm.includes('muon mua') ||
      queryNorm.includes('mua may') ||
      queryNorm.includes('cho xem') ||
      queryNorm.includes('tu van') ||
      queryNorm.includes('can may') ||
      queryNorm.includes('dang tim') ||
      queryNorm.includes('ban co the') ||
      queryNorm.includes('goi y') ||
      queryNorm.includes('cho toi'))
  ) {
    const doHoa = intents.find((i) => i.tag === 'laptop_do_hoa');
    if (doHoa) return doHoa;
  }
  if (
    (queryNorm.includes('gaming') || queryNorm.includes('may gaming') || queryNorm.includes('choi game')) &&
    (queryNorm.includes('muon mua may') || queryNorm.includes('muon mua') || queryNorm.includes('can may') || queryNorm.includes('cho xem') || queryNorm.includes('dang tim may') || queryNorm.includes('tu van'))
  ) {
    const gamingIntent = intents.find((i) => i.tag === 'laptop_gaming');
    if (gamingIntent) return gamingIntent;
  }
  for (const intent of intents) {
    for (const p of intent.patterns) {
      const patternNorm = normalize(p);
      if (patternNorm.length === 0) continue;
      if (!queryNorm.includes(patternNorm)) continue;
      if (patternNorm.length <= 3 && queryNorm !== patternNorm && !queryNorm.startsWith(patternNorm + ' ') && !queryNorm.endsWith(' ' + patternNorm)) continue;
      return intent;
    }
  }
  for (const intent of intents) {
    for (const p of intent.patterns) {
      const patternNorm = normalize(p);
      if (patternNorm.length === 0 || queryNorm.length < 4) continue;
      if (patternNorm.includes(queryNorm)) return intent;
    }
  }
  const keywordMatch = matchIntentByKeywords(queryNorm, intents);
  if (keywordMatch) return keywordMatch;
  const fuzzyMatch = matchIntentByFuzzy(queryNorm, intents);
  if (fuzzyMatch) return fuzzyMatch;
  return null;
}

const FUZZY_THRESHOLD = 0.7;

function matchIntentByFuzzy(queryNorm: string, intents: Intent[]): Intent | null {
  let bestIntent: Intent | null = null;
  let bestScore = FUZZY_THRESHOLD;
  for (const intent of intents) {
    if (intent.tag === 'fallback') continue;
    for (const p of intent.patterns) {
      const norm = normalize(p);
      if (norm.length < 4) continue;
      const score = fuzzyScore(queryNorm, norm);
      if (score > bestScore) {
        bestScore = score;
        bestIntent = intent;
      }
    }
  }
  return bestIntent;
}

const MIN_KEYWORDS_MATCH = 2;

const INTENT_KEYWORDS: Record<string, string[]> = {
  laptop_van_phong: ['van phong', 'laptop', 'may', 'hoc', 'excel', 'word', 'powerpoint', 'giao vien', 'giang vien', 'lam viec', 'hoc tap', 'sinh vien', 'soan thao', 'office'],
  laptop_do_hoa: ['do hoa', 'thiet ke', 'design', 'photoshop', 'render', 'video', 'dung phim', 'illustrator', 'poster'],
  laptop_gaming: ['gaming', 'game', 'choi game', 'stream', 'streamer', 'valorant', 'pubg', 'lol', 'gta'],
  ram_definition: ['ram', 'bo nho', 'gb', 'ddr'],
  cpu_definition: ['cpu', 'chip', 'intel', 'ryzen', 'i3', 'i5', 'i7'],
  warranty: ['bao hanh', 'doi tra', 'chinh sach'],
  payment: ['thanh toan', 'tien', 'tra gop', 'chuyen khoan', 'momo'],
  laptop_spec: ['thong so', 'cau hinh', 'cpu', 'ram', 'ssd', 'man hinh', 'card'],
  compare_laptop: ['so sanh', 'hon', 'tot hon', 'nao tot'],
  greeting: ['chao', 'hello', 'xin chao', 'cho hoi'],
  thanks: ['cam on', 'thanks', 'tam biet'],
  delivery: ['giao hang', 'ship', 'cod', 'van chuyen', 'toan quoc', 'trong ngay']
};

function matchIntentByKeywords(queryNorm: string, intents: Intent[]): Intent | null {
  let bestTag: string | null = null;
  let bestCount = MIN_KEYWORDS_MATCH - 1;
  for (const [tag, keywords] of Object.entries(INTENT_KEYWORDS)) {
    const count = keywords.filter((kw) => queryNorm.includes(kw)).length;
    if (count > bestCount) {
      bestCount = count;
      bestTag = tag;
    }
  }
  if (!bestTag || bestCount < MIN_KEYWORDS_MATCH) return null;
  return intents.find((i) => i.tag === bestTag) ?? null;
}

const BRAND_ALIASES: Record<string, string> = {
  dell: 'Dell',
  asus: 'ASUS',
  hp: 'HP',
  lenovo: 'Lenovo',
  acer: 'Acer'
};

function extractBrand(queryNorm: string): string | null {
  for (const [key, name] of Object.entries(BRAND_ALIASES)) {
    if (queryNorm.includes(key)) return name;
  }
  return null;
}

function extractRam(queryNorm: string): string | null {
  const m = queryNorm.match(/(\d+)\s*gb|ram\s*(\d+)/i);
  if (m) {
    const gb = parseInt(m[1] || m[2] || '0', 10);
    if (gb >= 8 && gb <= 64) return `${gb}GB`;
  }
  if (/ram\s+lon/.test(queryNorm)) return '16';
  return null;
}

function extractCpu(queryNorm: string): string | null {
  if (/chip\s+manh|cpu\s+manh|chip\s+tot|cpu\s+tot/.test(queryNorm)) return 'i7';
  if (queryNorm.includes('i9') || queryNorm.includes('i 9')) return 'i9';
  if (queryNorm.includes('i7') || queryNorm.includes('i 7')) return 'i7';
  if ((queryNorm.includes('i5') || queryNorm.includes('i 5')) && !queryNorm.includes('ddr5')) return 'i5';
  if ((queryNorm.includes('i3') || queryNorm.includes('i 3')) && !queryNorm.includes('ddr3')) return 'i3';
  if (queryNorm.includes('ryzen 7') || (queryNorm.includes('r7') && !queryNorm.includes('ddr7'))) return 'Ryzen 7';
  if (queryNorm.includes('ryzen 5') || (queryNorm.includes('r5') && !queryNorm.includes('ddr5'))) return 'Ryzen 5';
  if (queryNorm.includes('ryzen 3') || (queryNorm.includes('r3') && !queryNorm.includes('ddr3'))) return 'Ryzen 3';
  return null;
}

function extractPriceRange(queryNorm: string): { min?: number; max?: number } | null {
  const normalized = queryNorm.replace(/(\d+)r\b/g, '$1 tr ').replace(/(\d+)tr/g, '$1 tr ');
  const numbers = normalized.match(/\d+/g);
  if (!numbers || numbers.length === 0) return null;
  const nums = numbers.map((n) => parseInt(n, 10)).filter((n) => n > 0 && n < 1000);
  if (nums.length === 0) return null;
  const hasDuoi = /duoi|under/.test(normalized);
  const hasKhoang = /khoang|tu|den|tam|\.\.\.|-/.test(normalized);
  if (hasDuoi && nums.length >= 1) {
    const max = Math.max(...nums);
    return { max: max * 1e6 };
  }
  if (hasKhoang && nums.length >= 2) {
    const sorted = [...nums].sort((a, b) => a - b);
    return { min: sorted[0] * 1e6, max: sorted[sorted.length - 1] * 1e6 };
  }
  if (nums.length >= 1) {
    const max = Math.max(...nums);
    if (max < 1000) return { max: max * 1e6 };
  }
  return null;
}

type ProductRow = RowDataPacket & {
  id: number;
  name: string;
  slug: string;
  brand_name: string;
  category_name: string;
  price: number;
  sale_price: number | null;
  thumbnail: string | null;
  ram?: string | null;
  cpu?: string | null;
};

const productSelect = `SELECT p.id, p.name, p.slug, b.name AS brand_name, c.name AS category_name, p.price, p.sale_price, p.thumbnail, p.ram, p.cpu
FROM products p
LEFT JOIN brands b ON b.id = p.brand_id
LEFT JOIN categories c ON c.id = p.category_id
WHERE p.status = 1 AND p.stock > 0`;

function applyPriceCondition(
  queryNorm: string,
  conditions: string[],
  params: (string | number)[]
): void {
  const range = extractPriceRange(queryNorm);
  if (!range) return;
  const priceCol = 'COALESCE(p.sale_price, p.price)';
  if (range.min != null && range.max != null) {
    conditions.push(`${priceCol} BETWEEN ? AND ?`);
    params.push(range.min, range.max);
  } else if (range.max != null) {
    conditions.push(`${priceCol} <= ?`);
    params.push(range.max);
  } else if (range.min != null) {
    conditions.push(`${priceCol} >= ?`);
    params.push(range.min);
  }
}

async function getProductsByFilter(
  filter: Intent['filter'],
  queryNorm: string
): Promise<ProductRow[]> {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filter?.category) {
    conditions.push('c.name = ?');
    params.push(filter.category);
  }
  if (filter?.brand === true) {
    const brand = extractBrand(queryNorm);
    if (brand) {
      conditions.push('b.name = ?');
      params.push(brand);
    }
  }
  const hasPriceInQuery = extractPriceRange(queryNorm) != null;
  if (filter?.price === true || hasPriceInQuery) {
    applyPriceCondition(queryNorm, conditions, params);
  }
  if (filter?.ram === true) {
    const ram = extractRam(queryNorm);
    if (ram) {
      if (ram === '16') {
        conditions.push('(p.ram LIKE ? OR p.ram LIKE ?)');
        params.push('%16%', '%32%');
      } else {
        conditions.push('p.ram LIKE ?');
        params.push(`%${ram}%`);
      }
    }
  }
  if (filter?.cpu === true) {
    const cpu = extractCpu(queryNorm);
    if (cpu) {
      conditions.push('p.cpu LIKE ?');
      params.push(`%${cpu}%`);
    }
  }

  if (conditions.length === 0) {
    const [rows] = await dbPool.query<ProductRow[]>(
      `${productSelect} ORDER BY p.sale_price IS NOT NULL DESC, p.price ASC LIMIT 12`
    );
    return rows ?? [];
  }

  const [rows] = await dbPool.query<ProductRow[]>(
    `${productSelect} AND ${conditions.join(' AND ')} ORDER BY p.sale_price IS NOT NULL DESC, p.price ASC LIMIT 12`,
    params
  );
  return rows ?? [];
}

async function getProductsMostExpensive(): Promise<ProductRow[]> {
  const [rows] = await dbPool.query<ProductRow[]>(
    `${productSelect} ORDER BY COALESCE(p.sale_price, p.price) DESC LIMIT 12`
  );
  return rows ?? [];
}

async function getProductsCheapest(): Promise<ProductRow[]> {
  const [rows] = await dbPool.query<ProductRow[]>(
    `${productSelect} ORDER BY COALESCE(p.sale_price, p.price) ASC LIMIT 12`
  );
  return rows ?? [];
}

const PRODUCT_INFO_STOP = ['gi', 'khong', 'cua', 'ban', 'cho', 'toi', 've', 'nay', 'co', 'the', 'dac', 'biet', 'noi', 'bat', 'tinh', 'nang', 'gioi', 'thieu', 'di', 'no'];

function extractProductSearchTerms(queryNorm: string): string[] {
  let s = queryNorm;
  for (const phrase of PRODUCT_INFO_PHRASES) {
    s = s.replace(new RegExp(phrase.replace(/\s/g, '\\s*'), 'gi'), ' ');
  }
  s = s.replace(/\b(khong|cua ban|cho toi|cho t |co the)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  return s
    .split(/\s+/)
    .filter((w) => w.length >= 1 && !PRODUCT_INFO_STOP.includes(w) && w.length <= 30);
}

async function getProductsByNameSearch(queryNorm: string): Promise<ProductRow[]> {
  const terms = extractProductSearchTerms(queryNorm);
  if (terms.length === 0) return [];
  const conditions = terms.map(() => '(p.name LIKE ? OR p.slug LIKE ?)').join(' AND ');
  const params = terms.flatMap((t) => [`%${t}%`, `%${t}%`]);
  const [rows] = await dbPool.query<ProductRow[]>(
    `${productSelect} AND ${conditions} ORDER BY p.sale_price IS NOT NULL DESC, p.price ASC LIMIT 5`,
    params
  );
  return (rows ?? []) as ProductRow[];
}

function extractComparePair(queryNorm: string): [string, string] | null {
  if (!queryNorm.includes('so sanh')) return null;
  const s = queryNorm.replace(/so\s*sanh\s+/i, '').trim();
  const parts = s.split(/\s+va\s+|\s+và\s+/i).map((p) => p.trim()).filter((p) => p.length > 0);
  if (parts.length >= 2) return [parts[0], parts[1]];
  return null;
}

const PRODUCT_LIKE_WORDS = ['acer', 'dell', 'hp', 'asus', 'lenovo', 'predator', 'omen', 'vostro', 'aspire', 'expertbook', 'nitro', 'tuf', 'g15', '14s', '3520'];

const AVAILABILITY_TOPIC_BLOCK = [
  'giao hang', 'ship', 'cod', 'van chuyen', 'tra gop', 'thanh toan', 'chuyen khoan', 'momo',
  'bao hanh', 'sua chua', 'doi tra', 'dat nhat', 'san pham dat nhat', 're nhat', 'san pham re nhat', 'ho tro', 'vi dien tu'
];

function extractProductAvailabilityQuery(queryNorm: string): string | null {
  let q = queryNorm.trim();
  if (/\s+k\s*$/i.test(q)) q = q.replace(/\s+k\s*$/i, ' khong');
  if (!q.includes(' khong')) return null;
  const m = q.match(/(?:ban\s+)?co\s+(.+?)\s+khong\s*$/i);
  if (!m) return null;
  const name = m[1].trim().replace(/\s+/g, ' ');
  if (name.length < 2) return null;
  if (/^(laptop|may|may tinh)$/i.test(name)) return null;
  if (/tu van|tu van cho/.test(name) && !PRODUCT_LIKE_WORDS.some((w) => name.includes(w))) return null;
  const nameLower = name.toLowerCase();
  if (AVAILABILITY_TOPIC_BLOCK.some((topic) => nameLower.includes(topic))) return null;
  if (/^(laptop\s+)?(dell|asus|hp|lenovo|acer)(\s+laptop)?$/i.test(nameLower)) return null;
  if (/^co\s+(laptop|may)\s+(dell|asus|hp|lenovo|acer)\s*$/i.test(q)) return null;
  if (/^(laptop\s+)?(do hoa|gaming|van phong)(\s+laptop)?$/i.test(nameLower)) return null;
  if (/^may gaming$/i.test(nameLower)) return null;
  if (/^(may nao|laptop nao|san pham nao)$/i.test(nameLower)) return null;
  if (nameLower.includes('tam gia')) return null;
  if (/laptop nao tot|laptop nao dang|laptop nao phu hop|goi y laptop|goi y nao|ban chay nhat|nhieu nguoi mua|gioi thieu cho minh|mau laptop tot|laptop nao choi/i.test(nameLower)) return null;
  if (/laptop nao gon nhe|laptop nao phu hop cho hoc sinh|gon nhe cho dan van phong|choi duoc pubg/i.test(nameLower)) return null;
  if (/card roi|nang cap ram|them ssd|webcam|wifi 6|ban phim co den|card do hoa roi/i.test(nameLower)) return null;
  if (/laptop nay co (bluetooth|type c|mong nhe|dang mua|nong|manh)/i.test(nameLower) || /(bluetooth|type c|mong nhe|dang mua|co nong|co manh)\s*khong/i.test(nameLower)) return null;
  if (nameLower.includes('pin') && /chai|nhanh het|nhanh chai|may tieng|de chai|yeu/.test(nameLower)) return null;
  return name;
}

function pickResponse(intent: Intent, queryNorm?: string): string {
  const list = intent.responses;
  if (intent.tag === 'cpu_definition' && list.length > 1 && queryNorm && (queryNorm.includes('ghz') || queryNorm.includes('up to'))) {
    return list[1];
  }
  return list[Math.floor(Math.random() * list.length)];
}

export const chatbotAsk = async (req: Request, res: Response) => {
  try {
    const { message } = (req.body as { message?: string }) || {};
    const query = typeof message === 'string' ? message.trim() : '';

    if (!query) {
      return res.json({
        data: {
          message:
            'Bạn cần tư vấn gì ạ? Bạn có thể nói loại máy (gaming, văn phòng, đồ họa), hãng hoặc mức giá để mình gợi ý cụ thể nhé.',
          products: []
        }
      });
    }

    const intents = loadIntents();
    const queryNorm = normalize(query);
    const intent = matchIntent(queryNorm, intents) || intents.find((i) => i.tag === 'fallback')!;
    const replyMessage = pickResponse(intent, queryNorm);

    if (intent.tag === 'generic_buy' && queryNorm.includes('ban chay nhat')) {
      const [rows] = await dbPool.query<ProductRow[]>(
        `${productSelect} ORDER BY p.sale_price IS NOT NULL DESC, p.price ASC LIMIT 12`
      );
      const products = (rows ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        brand: p.brand_name ?? '',
        category: p.category_name ?? '',
        price: Number(p.price),
        salePrice: p.sale_price != null ? Number(p.sale_price) : null,
        thumbnail: p.thumbnail ?? '',
        specs: { ram: p.ram ?? null, cpu: p.cpu ?? null }
      }));
      return res.json({
        data: {
          message: 'Đây là các mẫu đang bán chạy tại shop. Bạn xem và chọn theo nhu cầu (văn phòng, gaming, đồ họa) hoặc nói thêm hãng/giá để mình gợi ý cụ thể hơn nhé.',
          products
        }
      });
    }

    if (!intent.sendProducts) {
      return res.json({ data: { message: replyMessage, products: [] } });
    }

    if (intent.tag === 'xem_san_pham_dat_nhat') {
      const rows = await getProductsMostExpensive();
      const products = rows.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        brand: p.brand_name ?? '',
        category: p.category_name ?? '',
        price: Number(p.price),
        salePrice: p.sale_price != null ? Number(p.sale_price) : null,
        thumbnail: p.thumbnail ?? '',
        specs: { ram: p.ram ?? null, cpu: p.cpu ?? null }
      }));
      return res.json({ data: { message: pickResponse(intent), products } });
    }

    if (intent.tag === 'xem_san_pham_re_nhat') {
      const rows = await getProductsCheapest();
      const products = rows.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        brand: p.brand_name ?? '',
        category: p.category_name ?? '',
        price: Number(p.price),
        salePrice: p.sale_price != null ? Number(p.sale_price) : null,
        thumbnail: p.thumbnail ?? '',
        specs: { ram: p.ram ?? null, cpu: p.cpu ?? null }
      }));
      return res.json({ data: { message: pickResponse(intent), products } });
    }

    if (intent.tag === 'product_info_request') {
      const rows = await getProductsByNameSearch(queryNorm);
      const products = rows.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        brand: p.brand_name ?? '',
        category: p.category_name ?? '',
        price: Number(p.price),
        salePrice: p.sale_price != null ? Number(p.sale_price) : null,
        thumbnail: p.thumbnail ?? '',
        specs: { ram: p.ram ?? null, cpu: p.cpu ?? null }
      }));
      let msg: string;
      if (products.length > 0) {
        const isNoiBat = queryNorm.includes('noi bat') || queryNorm.includes('dac biet');
        if (isNoiBat) {
          const p = products[0];
          const priceStr = p.salePrice != null ? `${(p.salePrice / 1e6).toFixed(1)} triệu` : `${(p.price / 1e6).toFixed(1)} triệu`;
          const specStr = [p.specs?.cpu, p.specs?.ram].filter(Boolean).join(', ') || 'cấu hình mạnh';
          msg = `Mẫu ${p.name} nổi bật với ${specStr}, giá ${priceStr}. Bạn bấm vào mẫu bên dưới để xem chi tiết nhé.`;
        } else {
          msg = pickResponse(intent);
        }
      } else {
        msg = 'Mình chưa tìm thấy đúng mẫu bạn nói. Bạn thử gõ tên máy (vd: HP Omen 16 Ryzen 7) hoặc nói hãng/mức giá để mình gợi ý danh sách nhé.';
      }
      return res.json({ data: { message: msg, products } });
    }

    if (intent.tag === 'compare_laptop') {
      const pair = extractComparePair(queryNorm);
      if (pair) {
        const [rows1, rows2] = await Promise.all([
          getProductsByNameSearch(pair[0]),
          getProductsByNameSearch(pair[1])
        ]);
        const p1 = rows1[0];
        const p2 = rows2[0];
        const seen = new Set<number>();
        const products: Array<{
          id: number;
          name: string;
          slug: string;
          brand: string;
          category: string;
          price: number;
          salePrice: number | null;
          thumbnail: string;
          specs: { ram: string | null; cpu: string | null };
        }> = [];
        for (const p of [p1, p2].filter(Boolean)) {
          if (p && !seen.has(p.id)) {
            seen.add(p.id);
            products.push({
              id: p.id,
              name: p.name,
              slug: p.slug,
              brand: p.brand_name ?? '',
              category: p.category_name ?? '',
              price: Number(p.price),
              salePrice: p.sale_price != null ? Number(p.sale_price) : null,
              thumbnail: p.thumbnail ?? '',
              specs: { ram: p.ram ?? null, cpu: p.cpu ?? null }
            });
          }
        }
        const msg =
          products.length >= 2
            ? 'Đây là hai mẫu bạn muốn so sánh. Bạn bấm vào từng mẫu bên dưới để xem chi tiết nhé.'
            : products.length === 1
              ? 'Mình tìm được một mẫu. Bạn nói giúp tên mẫu còn lại (vd: Asus Expertbook) để mình gợi ý so sánh nhé.'
              : 'Mình chưa tìm đủ hai mẫu. Bạn thử gõ rõ tên từng máy (vd: so sánh Dell Vostro 3520 và Asus Expertbook) nhé.';
        return res.json({ data: { message: msg, products } });
      }
      return res.json({
        data: {
          message: pickResponse(intent),
          products: []
        }
      });
    }

    if (intent.tag === 'product_availability') {
      const productName = extractProductAvailabilityQuery(queryNorm) || queryNorm;
      const rows = await getProductsByNameSearch(productName);
      const products = rows.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        brand: p.brand_name ?? '',
        category: p.category_name ?? '',
        price: Number(p.price),
        salePrice: p.sale_price != null ? Number(p.sale_price) : null,
        thumbnail: p.thumbnail ?? '',
        specs: { ram: p.ram ?? null, cpu: p.cpu ?? null }
      }));
      const msg =
        products.length > 0
          ? pickResponse(intent)
          : `Mình chưa có mẫu ${productName} trong kho ạ. Bạn có thể nói hãng hoặc loại máy (gaming, văn phòng) để mình gợi ý danh sách khác nhé.`;
      return res.json({ data: { message: msg, products } });
    }

    if (!shouldSendProductList(intent.tag, queryNorm)) {
      const msg =
        intent.tag === 'theo_hang'
          ? 'Bạn muốn xem laptop hãng nào ạ? (Dell, Asus, HP, Lenovo, Acer). Hoặc bạn nói thêm loại máy (văn phòng, gaming) hay mức giá thì mình gợi ý danh sách phù hợp nhé.'
          : intent.tag === 'theo_gia'
            ? 'Bạn cho mình biết mức giá bạn đang xem nhé (vd: dưới 20 triệu, tầm 30 tr). Có thể kèm thêm hãng hoặc loại máy thì mình gợi ý cụ thể hơn.'
            : intent.tag === 'ram_search'
              ? 'Bạn muốn xem laptop RAM bao nhiêu ạ? (8GB, 16GB, 32GB). Nói mình thì mình gửi danh sách phù hợp nhé.'
              : intent.tag === 'cpu_search'
                ? 'Bạn muốn xem máy chip nào ạ? (i3, i5, i7, Ryzen 5, Ryzen 7). Nói mình thì mình gợi ý danh sách nhé.'
                : intent.tag === 'laptop_do_hoa'
                  ? 'Bạn cần laptop đồ họa. Bạn có hãng ưa thích (Dell, Asus, HP...) hoặc mức giá (vd: dưới 25 triệu) không? Có thì mình gợi ý danh sách cụ thể.'
                  : intent.tag === 'laptop_van_phong'
                    ? 'Bạn cần laptop văn phòng. Bạn có hãng ưa thích hoặc mức giá (vd: dưới 20 triệu) không? Có thì mình gợi ý danh sách cụ thể.'
                    : intent.tag === 'laptop_gaming'
                      ? 'Bạn cần laptop gaming. Bạn có hãng ưa thích hoặc mức giá (vd: tầm 30 triệu) không? Có thì mình gợi ý danh sách cụ thể.'
                      : 'Bạn chọn giúp mình hãng (Dell, Asus, HP, Lenovo, Acer) hoặc mức giá (vd: dưới 20 triệu, tầm 30 tr) nhé. Có thông tin đó mình mới gợi ý danh sách phù hợp được ạ.';
      return res.json({ data: { message: msg, products: [] } });
    }

    const rows = await getProductsByFilter(intent.filter ?? undefined, queryNorm);
    const products = rows.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      brand: p.brand_name ?? '',
      category: p.category_name ?? '',
      price: Number(p.price),
      salePrice: p.sale_price != null ? Number(p.sale_price) : null,
      thumbnail: p.thumbnail ?? '',
      specs: { ram: p.ram ?? null, cpu: p.cpu ?? null }
    }));

    return res.json({ data: { message: replyMessage, products } });
  } catch (e) {
    console.error('chatbotAsk:', e);
      return res.status(500).json({
      message: 'Tư vấn tạm thời không khả dụng. Vui lòng thử lại sau.',
      data: { message: 'Dạ để mình kiểm tra lại, bạn thử nhắn lại giúp mình nhé.', products: [] }
    });
  }
};
