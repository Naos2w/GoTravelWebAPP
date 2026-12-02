export interface AirportCoords {
  lat: number;
  lng: number;
}

export interface AirportEntry extends AirportCoords {
  country: string;
}

export interface CountryMeta {
  code: string;
  nameZh: string;
  nameEn: string;
  lat: number;
  lng: number;
}

/**
 * ISO 3166-1 alpha-2 country metadata with localized names and focal coordinates for the 3D globe.
 */
export const COUNTRY_META: Record<string, CountryMeta> = {
  TW: { code: "TW", nameZh: "台灣", nameEn: "Taiwan", lat: 25.0330, lng: 121.5654 },
  JP: { code: "JP", nameZh: "日本", nameEn: "Japan", lat: 35.6762, lng: 139.6503 },
  KR: { code: "KR", nameZh: "韓國", nameEn: "South Korea", lat: 37.5665, lng: 126.9780 },
  HK: { code: "HK", nameZh: "香港", nameEn: "Hong Kong", lat: 22.3193, lng: 114.1694 },
  MO: { code: "MO", nameZh: "澳門", nameEn: "Macau", lat: 22.1987, lng: 113.5439 },
  CN: { code: "CN", nameZh: "中國", nameEn: "China", lat: 35.8617, lng: 104.1954 },
  SG: { code: "SG", nameZh: "新加坡", nameEn: "Singapore", lat: 1.3521, lng: 103.8198 },
  TH: { code: "TH", nameZh: "泰國", nameEn: "Thailand", lat: 13.7563, lng: 100.5018 },
  VN: { code: "VN", nameZh: "越南", nameEn: "Vietnam", lat: 14.0583, lng: 108.2772 },
  MY: { code: "MY", nameZh: "馬來西亞", nameEn: "Malaysia", lat: 3.1390, lng: 101.6869 },
  ID: { code: "ID", nameZh: "印尼", nameEn: "Indonesia", lat: -6.2088, lng: 106.8456 },
  PH: { code: "PH", nameZh: "菲律賓", nameEn: "Philippines", lat: 14.5995, lng: 120.9842 },
  KH: { code: "KH", nameZh: "柬埔寨", nameEn: "Cambodia", lat: 11.5564, lng: 104.9282 },
  CH: { code: "CH", nameZh: "瑞士", nameEn: "Switzerland", lat: 46.8182, lng: 8.2275 },
  AE: { code: "AE", nameZh: "阿聯酋", nameEn: "UAE", lat: 25.2048, lng: 55.2708 },
  QA: { code: "QA", nameZh: "卡達", nameEn: "Qatar", lat: 25.2854, lng: 51.5310 },
  TR: { code: "TR", nameZh: "土耳其", nameEn: "Turkey", lat: 41.0082, lng: 28.9784 },
  GB: { code: "GB", nameZh: "英國", nameEn: "United Kingdom", lat: 51.5072, lng: -0.1276 },
  FR: { code: "FR", nameZh: "法國", nameEn: "France", lat: 48.8566, lng: 2.3522 },
  DE: { code: "DE", nameZh: "德國", nameEn: "Germany", lat: 50.1109, lng: 8.6821 },
  NL: { code: "NL", nameZh: "荷蘭", nameEn: "Netherlands", lat: 52.3676, lng: 4.9041 },
  IT: { code: "IT", nameZh: "義大利", nameEn: "Italy", lat: 41.9028, lng: 12.4964 },
  ES: { code: "ES", nameZh: "西班牙", nameEn: "Spain", lat: 40.4168, lng: -3.7038 },
  AT: { code: "AT", nameZh: "奧地利", nameEn: "Austria", lat: 48.2082, lng: 16.3738 },
  CZ: { code: "CZ", nameZh: "捷克", nameEn: "Czechia", lat: 50.0755, lng: 14.4378 },
  US: { code: "US", nameZh: "美國", nameEn: "United States", lat: 39.8283, lng: -98.5795 },
  CA: { code: "CA", nameZh: "加拿大", nameEn: "Canada", lat: 56.1304, lng: -106.3468 },
  AU: { code: "AU", nameZh: "澳洲", nameEn: "Australia", lat: -33.8688, lng: 151.2093 },
  NZ: { code: "NZ", nameZh: "紐西蘭", nameEn: "New Zealand", lat: -36.8485, lng: 174.7633 },
};

/**
 * WGS-84 coordinates and ISO country codes for major international and regional airports keyed by 3-letter IATA code.
 */
export const AIRPORT_COORDS: Record<string, AirportEntry> = {
  // Taiwan
  TPE: { lat: 25.0797, lng: 121.2342, country: "TW" }, // Taiwan Taoyuan International
  TSA: { lat: 25.0694, lng: 121.5525, country: "TW" }, // Taipei Songshan
  KHH: { lat: 22.5771, lng: 120.3500, country: "TW" }, // Kaohsiung International
  RMQ: { lat: 24.2647, lng: 120.6206, country: "TW" }, // Taichung International
  TNN: { lat: 22.9504, lng: 120.2058, country: "TW" }, // Tainan
  HUN: { lat: 24.0231, lng: 121.6178, country: "TW" }, // Hualien
  TTT: { lat: 22.7550, lng: 121.1017, country: "TW" }, // Taitung
  MZG: { lat: 23.5687, lng: 119.6283, country: "TW" }, // Penghu (Magong)
  KNH: { lat: 24.4279, lng: 118.3592, country: "TW" }, // Kinmen

  // Japan
  NRT: { lat: 35.7720, lng: 140.3929, country: "JP" }, // Narita International
  HND: { lat: 35.5494, lng: 139.7798, country: "JP" }, // Tokyo Haneda
  KIX: { lat: 34.4347, lng: 135.2441, country: "JP" }, // Kansai International
  ITM: { lat: 34.7855, lng: 135.4382, country: "JP" }, // Osaka Itami
  FUK: { lat: 33.5859, lng: 130.4507, country: "JP" }, // Fukuoka
  CTS: { lat: 42.7752, lng: 141.6923, country: "JP" }, // New Chitose (Sapporo)
  OKA: { lat: 26.1958, lng: 127.6459, country: "JP" }, // Naha (Okinawa)
  NGO: { lat: 34.8584, lng: 136.8054, country: "JP" }, // Chubu Centrair (Nagoya)
  KOJ: { lat: 31.8034, lng: 130.7194, country: "JP" }, // Kagoshima
  KMJ: { lat: 32.8373, lng: 130.8551, country: "JP" }, // Kumamoto
  SDJ: { lat: 38.1397, lng: 140.9169, country: "JP" }, // Sendai
  HIJ: { lat: 34.4361, lng: 132.9194, country: "JP" }, // Hiroshima
  TAK: { lat: 34.2142, lng: 134.0156, country: "JP" }, // Takamatsu
  OKJ: { lat: 34.7570, lng: 133.8553, country: "JP" }, // Okayama
  FSZ: { lat: 34.7961, lng: 138.1894, country: "JP" }, // Mt. Fuji Shizuoka
  KMQ: { lat: 36.3946, lng: 136.4065, country: "JP" }, // Komatsu

  // Korea
  ICN: { lat: 37.4602, lng: 126.4407, country: "KR" }, // Incheon International
  GMP: { lat: 37.5583, lng: 126.7906, country: "KR" }, // Gimpo International
  PUS: { lat: 35.1796, lng: 128.9382, country: "KR" }, // Gimhae International (Busan)
  CJU: { lat: 33.5113, lng: 126.4930, country: "KR" }, // Jeju International
  TAE: { lat: 35.8941, lng: 128.6589, country: "KR" }, // Daegu International

  // Hong Kong, Macau & China
  HKG: { lat: 22.3080, lng: 113.9185, country: "HK" }, // Hong Kong International
  MFM: { lat: 22.1496, lng: 113.5916, country: "MO" }, // Macau International
  PVG: { lat: 31.1443, lng: 121.8083, country: "CN" }, // Shanghai Pudong
  SHA: { lat: 31.1979, lng: 121.3363, country: "CN" }, // Shanghai Hongqiao
  PEK: { lat: 40.0799, lng: 116.6031, country: "CN" }, // Beijing Capital
  PKX: { lat: 39.5098, lng: 116.4105, country: "CN" }, // Beijing Daxing
  CAN: { lat: 23.3924, lng: 113.2988, country: "CN" }, // Guangzhou Baiyun
  SZX: { lat: 22.6393, lng: 113.8107, country: "CN" }, // Shenzhen Bao'an
  CTU: { lat: 30.5785, lng: 103.9471, country: "CN" }, // Chengdu Shuangliu

  // Southeast Asia
  SIN: { lat: 1.3644, lng: 103.9915, country: "SG" },  // Singapore Changi
  BKK: { lat: 13.6900, lng: 100.7501, country: "TH" }, // Bangkok Suvarnabhumi
  DMK: { lat: 13.9126, lng: 100.6067, country: "TH" }, // Bangkok Don Mueang
  CNX: { lat: 18.7668, lng: 98.9626, country: "TH" },  // Chiang Mai
  HKT: { lat: 8.1132, lng: 98.3169, country: "TH" },   // Phuket
  KUL: { lat: 2.7456, lng: 101.7072, country: "MY" },  // Kuala Lumpur International
  PEN: { lat: 5.2971, lng: 100.2769, country: "MY" },  // Penang
  BKI: { lat: 5.9372, lng: 116.0512, country: "MY" },  // Kota Kinabalu
  SGN: { lat: 10.8188, lng: 106.6519, country: "VN" }, // Ho Chi Minh City Tan Son Nhat
  HAN: { lat: 21.2212, lng: 105.8072, country: "VN" }, // Hanoi Noi Bai
  DAD: { lat: 16.0439, lng: 108.1994, country: "VN" }, // Da Nang
  MNL: { lat: 14.5086, lng: 121.0198, country: "PH" }, // Manila Ninoy Aquino
  CEB: { lat: 10.3075, lng: 123.9794, country: "PH" }, // Mactan-Cebu
  CGK: { lat: -6.1256, lng: 106.6559, country: "ID" }, // Jakarta Soekarno-Hatta
  DPS: { lat: -8.7482, lng: 115.1672, country: "ID" }, // Bali Ngurah Rai
  PNH: { lat: 11.5466, lng: 104.8441, country: "KH" }, // Phnom Penh International
  REP: { lat: 13.4107, lng: 103.8128, country: "KH" }, // Siem Reap

  // Europe
  ZRH: { lat: 47.4647, lng: 8.5492, country: "CH" },   // Zurich
  GVA: { lat: 46.2381, lng: 6.1090, country: "CH" },   // Geneva
  LHR: { lat: 51.4700, lng: -0.4543, country: "GB" },  // London Heathrow
  LGW: { lat: 51.1537, lng: -0.1821, country: "GB" },  // London Gatwick
  CDG: { lat: 49.0097, lng: 2.5479, country: "FR" },   // Paris Charles de Gaulle
  FRA: { lat: 50.0379, lng: 8.5622, country: "DE" },   // Frankfurt
  MUC: { lat: 48.3537, lng: 11.7750, country: "DE" },  // Munich
  AMS: { lat: 52.3105, lng: 4.7683, country: "NL" },   // Amsterdam Schiphol
  FCO: { lat: 41.8003, lng: 12.2389, country: "IT" },  // Rome Fiumicino
  MXP: { lat: 45.6301, lng: 8.7255, country: "IT" },   // Milan Malpensa
  BCN: { lat: 41.2974, lng: 2.0833, country: "ES" },   // Barcelona-El Prat
  MAD: { lat: 40.4983, lng: -3.5676, country: "ES" },  // Madrid-Barajas
  VIE: { lat: 48.1103, lng: 16.5697, country: "AT" },  // Vienna International
  PRG: { lat: 50.1008, lng: 14.2600, country: "CZ" },  // Prague Vaclav Havel
  IST: { lat: 41.2753, lng: 28.7519, country: "TR" },  // Istanbul

  // North America
  YVR: { lat: 49.1967, lng: -123.1815, country: "CA" }, // Vancouver International
  YZF: { lat: 62.4628, lng: -114.4403, country: "CA" }, // Yellowknife
  YYZ: { lat: 43.6777, lng: -79.6248, country: "CA" },  // Toronto Pearson
  YYC: { lat: 51.1215, lng: -114.0076, country: "CA" }, // Calgary International
  YUL: { lat: 45.4706, lng: -73.7408, country: "CA" },  // Montreal-Trudeau
  LAX: { lat: 33.9416, lng: -118.4085, country: "US" }, // Los Angeles International
  SFO: { lat: 37.6213, lng: -122.3790, country: "US" }, // San Francisco International
  SEA: { lat: 47.4502, lng: -122.3088, country: "US" }, // Seattle-Tacoma
  JFK: { lat: 40.6413, lng: -73.7781, country: "US" },  // New York JFK
  EWR: { lat: 40.6895, lng: -74.1745, country: "US" },  // Newark Liberty
  ORD: { lat: 41.9742, lng: -87.9073, country: "US" },  // Chicago O'Hare
  DFW: { lat: 32.8998, lng: -97.0403, country: "US" },  // Dallas/Fort Worth
  IAH: { lat: 29.9902, lng: -95.3368, country: "US" },  // Houston George Bush
  HNL: { lat: 21.3187, lng: -157.9225, country: "US" }, // Honolulu Daniel K. Inouye

  // Oceania & Middle East
  SYD: { lat: -33.9399, lng: 151.1753, country: "AU" }, // Sydney Kingsford Smith
  MEL: { lat: -37.6690, lng: 144.8410, country: "AU" }, // Melbourne
  BNE: { lat: -27.3942, lng: 153.1218, country: "AU" }, // Brisbane
  AKL: { lat: -37.0082, lng: 174.7850, country: "NZ" }, // Auckland
  DXB: { lat: 25.2532, lng: 55.3657, country: "AE" },  // Dubai International
  DOH: { lat: 25.2731, lng: 51.6081, country: "QA" },  // Doha Hamad International
};

/**
 * Look up airport coordinates by 3-letter IATA code (case-insensitive).
 */
export function getAirportCoords(iataCode?: string): AirportCoords | undefined {
  if (!iataCode) return undefined;
  const normalized = iataCode.trim().toUpperCase();
  if (!normalized) return undefined;
  const coords = AIRPORT_COORDS[normalized];
  return coords ? { lat: coords.lat, lng: coords.lng } : undefined;
}

/**
 * Look up the ISO 3166-1 alpha-2 country code for a 3-letter IATA airport code.
 */
export function getAirportCountry(iataCode?: string): string | null {
  if (!iataCode) return null;
  const normalized = iataCode.trim().toUpperCase();
  if (!normalized) return null;
  return AIRPORT_COORDS[normalized]?.country ?? null;
}

const DESTINATION_COUNTRY_RULES: Array<{ code: string; pattern: RegExp }> = [
  {
    code: "JP",
    pattern:
      /日本|東京|大阪|京都|沖繩|北海道|札幌|福岡|名古屋|仙台|廣島|鹿兒島|熊本|神戶|橫濱|輕井澤|箱根|奈良|\b(?:japan|tokyo|osaka|kyoto|okinawa|hokkaido|sapporo|fukuoka|nagoya|sendai|hiroshima|nara|hakone|kobe)\b/i,
  },
  {
    code: "CH",
    pattern:
      /瑞士|日內瓦|蘇黎世|策馬特|少女峰|琉森|盧森|伯恩|格林德瓦|因特拉肯|\b(?:switzerland|swiss|geneva|zurich|zermatt|lucerne|interlaken|bern|grindelwald)\b/i,
  },
  {
    code: "KR",
    pattern:
      /韓國|南韓|首爾|釜山|濟州|大邱|仁川|\b(?:south korea|korea|seoul|busan|jeju|daegu|incheon)\b/i,
  },
  {
    code: "TW",
    pattern:
      /台灣|臺灣|台北|臺北|高雄|台中|臺中|台南|臺南|花蓮|台東|臺東|澎湖|金門|宜蘭|九份|\b(?:taiwan|taipei|kaohsiung|taichung|tainan|hualien|taitung)\b/i,
  },
  {
    code: "TH",
    pattern:
      /泰國|曼谷|清邁|普吉|芭達雅|蘇美|\b(?:thailand|bangkok|chiang mai|phuket|pattaya|samui)\b/i,
  },
  {
    code: "SG",
    pattern: /新加坡|\bsingapore\b/i,
  },
  {
    code: "HK",
    pattern: /香港|\bhong\s?kong\b/i,
  },
  {
    code: "MO",
    pattern: /澳門|\bmacau|macao\b/i,
  },
  {
    code: "CN",
    pattern:
      /中國|上海|北京|廣州|深圳|成都|重慶|杭州|西安|\b(?:china|shanghai|beijing|guangzhou|shenzhen|chengdu|hangzhou)\b/i,
  },
  {
    code: "VN",
    pattern:
      /越南|胡志明|河內|峴港|富國島|\b(?:vietnam|ho chi minh|saigon|hanoi|da nang|danang|phu quoc)\b/i,
  },
  {
    code: "MY",
    pattern:
      /馬來西亞|吉隆坡|檳城|亞庇|沙巴|\b(?:malaysia|kuala lumpur|penang|sabah|kota kinabalu)\b/i,
  },
  {
    code: "ID",
    pattern:
      /印尼|峇里島|巴里島|雅加達|日惹|\b(?:indonesia|bali|jakarta|yogyakarta)\b/i,
  },
  {
    code: "PH",
    pattern:
      /菲律賓|馬尼拉|宿霧|長灘島|\b(?:philippines|manila|cebu|boracay)\b/i,
  },
  {
    code: "KH",
    pattern:
      /柬埔寨|金邊|吳哥窟|暹粒|\b(?:cambodia|phnom penh|siem reap|angkor)\b/i,
  },
  {
    code: "AE",
    pattern: /阿聯酋|杜拜|阿布達比|\b(?:uae|united arab emirates|dubai|abu dhabi)\b/i,
  },
  {
    code: "QA",
    pattern: /卡達|多哈|杜哈|\b(?:qatar|doha)\b/i,
  },
  {
    code: "TR",
    pattern: /土耳其|伊斯坦堡|卡帕多奇亞|\b(?:turkey|turkiye|istanbul|cappadocia)\b/i,
  },
  {
    code: "GB",
    pattern:
      /英國|倫敦|愛丁堡|曼徹斯特|\b(?:united kingdom|uk|britain|england|scotland|london|edinburgh|manchester)\b/i,
  },
  {
    code: "FR",
    pattern: /法國|巴黎|尼斯|里昂|馬賽|\b(?:france|paris|nice|lyon|marseille)\b/i,
  },
  {
    code: "DE",
    pattern:
      /德國|法蘭克福|慕尼黑|柏林|科隆|新天鵝堡|\b(?:germany|frankfurt|munich|berlin|cologne)\b/i,
  },
  {
    code: "NL",
    pattern: /荷蘭|阿姆斯特丹|鹿特丹|\b(?:netherlands|holland|amsterdam|rotterdam)\b/i,
  },
  {
    code: "IT",
    pattern:
      /義大利|意大利|羅馬|米蘭|威尼斯|佛羅倫斯|拿坡里|\b(?:italy|rome|milan|venice|florence|naples)\b/i,
  },
  {
    code: "ES",
    pattern:
      /西班牙|巴塞隆納|巴塞羅那|馬德里|塞維亞|\b(?:spain|barcelona|madrid|seville)\b/i,
  },
  {
    code: "AT",
    pattern: /奧地利|維也納|薩爾斯堡|哈修塔特|\b(?:austria|vienna|salzburg|hallstatt)\b/i,
  },
  {
    code: "CZ",
    pattern: /捷克|布拉格|\b(?:czechia|czech|prague)\b/i,
  },
  {
    code: "US",
    pattern:
      /美國|紐約|洛杉磯|舊金山|西雅圖|芝加哥|夏威夷|檀香山|波士頓|拉斯維加斯|\b(?:united states|usa|america|new york|los angeles|san francisco|seattle|chicago|hawaii|honolulu|boston|las vegas)\b/i,
  },
  {
    code: "CA",
    pattern:
      /加拿大|溫哥華|黃刀鎮|多倫多|卡加利|蒙特婁|班夫|\b(?:canada|vancouver|yellowknife|toronto|calgary|montreal|banff)\b/i,
  },
  {
    code: "AU",
    pattern:
      /澳洲|澳大利亞|雪梨|墨爾本|布里斯本|黃金海岸|伯斯|\b(?:australia|sydney|melbourne|brisbane|gold coast|perth)\b/i,
  },
  {
    code: "NZ",
    pattern:
      /紐西蘭|奧克蘭|皇后鎮|基督城|\b(?:new zealand|auckland|queenstown|christchurch)\b/i,
  },
];

/**
 * Infer an ISO 3166-1 alpha-2 country code from a free-text destination string
 * as a fallback when a trip has no flight segments.
 */
export function inferCountryFromDestination(destination?: string): string | null {
  if (!destination) return null;
  const trimmed = destination.trim();
  if (!trimmed) return null;

  for (const rule of DESTINATION_COUNTRY_RULES) {
    if (rule.pattern.test(trimmed)) {
      return rule.code;
    }
  }

  return null;
}

/**
 * Resolve airport coordinates from an itinerary place name such as "TPE Airport",
 * "FUK Airport", or "TPE" without falsely matching unrelated place names.
 */
export function resolveAirportCoordsFromPlaceName(placeName?: string): AirportCoords | undefined {
  if (!placeName) return undefined;
  const trimmed = placeName.trim();
  if (!trimmed) return undefined;

  const directMatch = trimmed.match(/^([A-Za-z]{3})(?:\s+(?:international\s+)?airport|\s*機場)?$/i);
  if (directMatch) {
    return getAirportCoords(directMatch[1]);
  }

  if (/(?:airport|機場)/i.test(trimmed)) {
    const parenMatch = trimmed.match(/\(([A-Za-z]{3})\)/);
    if (parenMatch) {
      return getAirportCoords(parenMatch[1]);
    }
  }

  return undefined;
}

/**
 * Enrich an airport Place itinerary item that is missing coordinates with fallback
 * airport coordinates so previously-created trips display airport pins immediately.
 */
export function enrichAirportCoords<
  T extends {
    type?: string;
    transportType?: string;
    placeName?: string;
    lat?: number;
    lng?: number;
  }
>(item: T): T & Partial<AirportCoords> {
  if (item.type !== 'Place') return item;

  const hasValidCoords =
    item.lat != null &&
    item.lng != null &&
    Number.isFinite(Number(item.lat)) &&
    Number.isFinite(Number(item.lng));
  if (hasValidCoords) return item;

  const isFlightOrAirport =
    item.transportType === 'Flight' ||
    /\bairport$/i.test((item.placeName || '').trim());
  if (!isFlightOrAirport) return item;

  const fallback = resolveAirportCoordsFromPlaceName(item.placeName);
  if (!fallback) return item;

  return { ...item, lat: fallback.lat, lng: fallback.lng };
}
