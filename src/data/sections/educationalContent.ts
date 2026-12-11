import type { QuizSourceTag, SectionId } from '@/types';

// ============================================================
// Educational Content Foundation (Azerbaijani)
// Sources: Phase 1 Parts 1, 2, 3 (DOCX + PPTX + Scientific Agencies)
// Scope: MVP Sections A, C, D, I, J + Conclusion
// ============================================================

export interface GlobalStatItem {
  id: string;
  figure: string;
  unit: string;
  description: string;
  nuance: string;
  source: string;
  tag: QuizSourceTag;
}

export const SECTION_A_DATA = {
  eyebrow: 'Bölmə A · Əsas Anlayışlar',
  title: 'Meşə Yanğınları: Böyük Təhlükə',
  lead:
    'Meşə yanğını — nəzarətsiz şəkildə meşə, kol və ot ərazilərini bürüyən, sürətlə yayılan və söndürülməsi üçün xüsusi texnika, peşəkar heyət və koordinasiyalı əməliyyatlar tələb edən təbii fəlakətdir.',
  body:
    'Adi tikili yanğınlarından fərqli olaraq meşə yanğınları açıq və çətin relyefli geniş ərazilərdə, dəyişkən külək və hava şəraitində inkişaf edir. Bu dinamika onların istiqamətini və intensivliyini qısa müddətdə kəskin dəyişdirə bilər.',
  dangerFactors: [
    {
      title: 'Sürətli Yayılma',
      detail: 'Güclü külək və yoxuş şəraitində yanğın cəbhəsi saatda onlarla kilometr məsafə qət edə bilər.',
    },
    {
      title: 'Ərazi Miqyası',
      detail: 'Əlverişsiz hava şəraitində bir gecə ərzində minlərlə hektar meşə örtüyü zərər görə bilər.',
    },
    {
      title: 'Tüstü və Hava Keyfiyyəti',
      detail: 'Yanğın tüstüsü yüzlərlə kilometr uzağa daşınaraq tənəffüs yolları üçün ciddi sağlamlıq riski yaradır.',
    },
    {
      title: 'Ekosistem və İnfrastruktur',
      detail: 'Onilliklər boyu formalaşmış ekosistemlər məhv olur; yollar, enerji xətləri və yaşayış məntəqələri təhlükəyə düşür.',
    },
  ],
  stats: [
    {
      id: 'fao',
      figure: '127 mln',
      unit: 'hektar / il',
      description: 'Dünyada hər il meşə yanğınlarından zərər görən təxmini meşə sahəsi.',
      nuance: 'FAO məlumatı meşə sahəsini əks etdirir; bütün bitki örtüyü daxil olmaqla illik yanmış sahə ~423 mln ha qiymətləndirilir (UNEP 2022).',
      source: 'FAO (2022) · State of the World’s Forests',
      tag: 'RESEARCH-ENRICHED' as QuizSourceTag,
    },
    {
      id: 'unep',
      figure: '+50%',
      unit: '2100-cü ilədək',
      description: 'İqlim dəyişikliyi nəticəsində ekstremal yanğın hadisələrinin baş vermə tezliyində proqnozlaşdırılan artım.',
      nuance: 'Bu artım adi yanğınlara deyil, məhz ekstremal və fövqəladə landşaft yanğınlarının tezliyinə aiddir.',
      source: 'UNEP (2022) · Spreading like Wildfire',
      tag: 'RESEARCH-ENRICHED' as QuizSourceTag,
    },
    {
      id: 'who',
      figure: '80–95%',
      unit: 'qlobal qiymət',
      description: 'Dünya miqyasında qeydə alınan meşə yanğınlarının insan fəaliyyəti ilə əlaqəli payı.',
      nuance: 'Bölgədən asılı olaraq dəyişir; uzaq boreal meşələrdə təbii ildırım alışmalarının payı daha yüksək olur.',
      source: 'WHO · Wildfires Fact Sheet',
      tag: 'RESEARCH-ENRICHED' as QuizSourceTag,
    },
  ] satisfies GlobalStatItem[],
  azerbaijanContext: {
    title: 'Azərbaycanda Risk Zonaları',
    regions: ['Lənkəran–Astara', 'Quba–Xaçmaz', 'Şəki–Zaqatala'],
    text:
      'Yay aylarında yüksək temperatur, aşağı nisbi rütubət və güclü küləklər dağətəyi və sıx meşə zolaqlarında yanğın təhlükəsini artırır. Azərbaycan üzrə konkret hadisə statistikası FHN-in rəsmi hesabatlarına əsaslanır.',
  },
  safetyNote:
    'Meşə yanğını zamanı peşəkar söndürmə əməliyyatları yalnız xüsusi təlimli və avadanlıqlı mütəxəssislər tərəfindən aparılır. Mülki şəxslər üçün təhlükəsiz yol — 112-yə məlumat vermək və vaxtında evakuasiya olunmaqdır.',
};

// ──────────────────────────────────────────────────────────────
// SECTION C — Fire Types (Ground, Surface, Crown + Torf)
// ──────────────────────────────────────────────────────────────
export interface FireTypeInfo {
  id: 'ground' | 'surface' | 'crown';
  code: string;
  nameAz: string;
  nameEn: string;
  accentHex: string;
  badgeVariant: 'info' | 'warning' | 'fire';
  layerLabel: string;
  visibility: string;
  speed: string;
  smoke: string;
  emberRisk: string;
  difficulty: string;
  summary: string;
  characteristics: string[];
  suppressionNote: string;
}

export const SECTION_C_DATA = {
  eyebrow: 'Bölmə C · Yanğınların Təsnifatı',
  title: 'Üç Növ Yanğın: Torpaqdan Tacağa',
  subtitle:
    'Meşə yanğını eyni ərazidə belə üç fərqli şaquli təbəqədə inkişaf edə bilər. Hər növün yayılma mexanizmi və yaratdığı təhlükə əsaslı şəkildə fərqlənir.',
  types: [
    {
      id: 'ground',
      code: '01',
      nameAz: 'Yer Altı (Torpaq) Yanğını',
      nameEn: 'Ground / Subsurface Fire',
      accentHex: '#60a5fa',
      badgeVariant: 'info',
      layerLabel: 'Torpaq altı qat · Torf, köklər, çürümüş üzvi qalıq',
      visibility: 'Aşağı / görünmür',
      speed: 'Çox yavaş (gündə sm)',
      smoke: 'Sıx, boğucu yerüstü tüstü',
      emberRisk: 'Aşağı',
      difficulty: 'Çox çətin (aylarla davam edə bilər)',
      summary:
        'Torpağın səthi altında gizli şəkildə üzvi maddələri və torfu yandıran yanğın növüdür. Alov görünməsə də, güclü közərti qatı həftələrlə, hətta qış boyunca davam edə ("davamlı torpaq yanğını") və yazda yenidən səthə çıxa bilər.',
      characteristics: [
        'Açıq alov azdır — əsasən səthdə boğucu tüstü və çökəkliklər müşahidə olunur.',
        'Adi yağış torfun dərinliyinə nüfuz edə bilmədiyi üçün yanğını tam söndürmür.',
        'Küləyin istiqamətindən asılı olmayaraq bütün istiqamətlərdə yayılır.',
      ],
      suppressionNote:
        'Söndürülməsi üçün ərazinin mineral süxurlara və ya qrunt sularına qədər qazılan ayırıcı qanovlarla təcrid olunması və suvarılması tətbiq edilir.',
    },
    {
      id: 'surface',
      code: '02',
      nameAz: 'Yer Üstü Yanğını',
      nameEn: 'Surface Fire',
      accentHex: '#faa307',
      badgeVariant: 'warning',
      layerLabel: 'Səth örtüyü · Quru ot, yarpaq, kollar, budaqlar',
      visibility: 'Orta – Yüksək',
      speed: 'Dəyişkən (m/saat → km/saat)',
      smoke: 'Orta',
      emberRisk: 'Orta',
      difficulty: 'Orta (vaxtında müdaxilə ilə idarəolunan)',
      summary:
        'Meşə yanğınlarının böyük əksəriyyəti yer üstü yanğın kimi başlayır. Səthdəki quru ot, xəzəl və kolluqları yandırır; külək və yoxuşla birləşdikdə alçaq budaqlar ("nərdivanvari yanacaq") vasitəsilə ağac tacına keçə bilər.',
      characteristics: [
        'Aşkarlanması nisbətən asandır, lakin külək və yamac boyunca sürəti kəskin artır.',
        'Alçaq kollar və aşağı budaqlar alovu yuxarı tacağa daşıyan "nərdivanvari yanacaq" rolunu oynayır.',
        'Aşağı intensivlikdə bəzi adaptasiya olunmuş meşələrdə ağac gövdələri sağ qala bilər.',
      ],
      suppressionNote:
        'İntensivlik aşağı olduqda peşəkar briqadalar birbaşa hücum və yanğın zolaqları (firebreaks) ilə cəbhəni məhdudlaşdırır.',
    },
    {
      id: 'crown',
      code: '03',
      nameAz: 'Tac Yanğını',
      nameEn: 'Crown Fire',
      accentHex: '#dc2f02',
      badgeVariant: 'fire',
      layerLabel: 'Üst meşə tacı · Ağac budaqları və yarpaq çətiri',
      visibility: 'Yüksək (geniş tüstü sütunu)',
      speed: 'Əlverişli şəraitdə 20–30 km/saat-a qədər',
      smoke: 'Nəhəng konveksiya sütunu',
      emberRisk: 'Çox yüksək (km-lərlə daşınma)',
      difficulty: 'Son dərəcə çətin',
      summary:
        'Ağacların üst tacını bürüyən ən intensiv və sürətli yanğın növüdür. İki forması var: tək-tək ağacların alışdığı passiv tac yanğını və yer üstü yanğından asılı olmadan tacdan-taca sıçrayan aktiv tac yanğını.',
      characteristics: [
        'Aktiv tac yanğını güclü külək, dik yamac və sıx tac şəraitində yüksək sürətə çatır.',
        'Havaya qalxan isti közərtilər (ember) əsas yanğın xəttindən kilometrlərlə öndə yeni ocaqlar törədir.',
        'Mülki şəxslərin yaxınlaşması ölümcül təhlükə yaradır; hava vasitələrinin də effektivliyi küləklə məhdudlaşa bilər.',
      ],
      suppressionNote:
        'Yüksək intensivlikdə birbaşa müdaxilə mümkün olmur — peşəkar qüvvələr dolayı hücum, geniş yanğın zolaqları və kənd/infrastruktur müdafiəsinə keçir.',
    },
  ] satisfies FireTypeInfo[],
  torfHighlight: {
    tag: 'BOTH-SOURCES' as QuizSourceTag,
    title: 'Mühazirə Materialından: Torf Yanğınlarının Xüsusiyyətləri',
    facts: [
      { label: 'Karbon tərkibi', value: '50–60%', note: 'Dünyada ~500 mlrd ton ehtiyat (DOCX Para 243, PPTX Slayd 24)' },
      { label: 'Öz-özünə alışma', value: '> 50°C', note: 'Yayda torpaq səthi 52–54°C-yə çata bilər (DOCX Para 244, PPTX Slayd 24)' },
      { label: 'Ayırıcı qanov eni', value: '0.71 m / 0.7–1 m', note: 'Mühazirə texniki parametri (DOCX / PPTX); əməliyyat şəraitindən asılıdır' },
    ],
    connectionNote:
      'Meşə yanğınları ağac gövdələri vasitəsilə yeraltı torf qatlarına keçə bilər və zəif yağışa, qar örtüyünə baxmayaraq küləkdən asılı olmayaraq yayıla bilər.',
  },
};

// ──────────────────────────────────────────────────────────────
// SECTION D — Spread Factors (Six Critical Variables)
// ──────────────────────────────────────────────────────────────
export interface SpreadFactorInfo {
  id: 'wind' | 'temperature' | 'humidity' | 'vegetation' | 'topography' | 'fmc';
  code: string;
  nameAz: string;
  categoryAz: string;
  impactSummary: string;
  mechanismAz: string;
  thresholdNote: string;
  simulationParam: string;
}

export const SECTION_D_DATA = {
  eyebrow: 'Bölmə D · Yanğın Davranışı',
  title: 'Yanğın Necə Yayılır? Altı Kritik Amil',
  subtitle:
    'Yanğın davranışı üç əsas mühit qütbünün — Hava, Yanacaq və Relyefin — qeyri-xətti qarşılıqlı təsiri ilə müəyyən olunur. Bu amillər toplanmır, bir-birini gücləndirir.',
  heatTransfer: [
    { name: 'Radiasiya', desc: 'Alovdan yayılan istilik şüaları qarşıdakı ağacları qabaqcadan qızdırır.' },
    { name: 'Konveksiya', desc: 'Yüksələn isti qazlar yuxarıdakı yanacağı qurudur — yoxuşda əsas sürətləndiricidir.' },
    { name: 'Konduksiya', desc: 'Birbaşa təmasla istilik ötürülməsi; közərti və yeraltı alışmalarda rol oynayır.' },
  ],
  factors: [
    {
      id: 'wind',
      code: '01',
      nameAz: 'Külək (Sürət və İstiqamət)',
      categoryAz: 'Hava Şəraiti',
      impactSummary: 'Yanğın davranışına ən güclü dinamik təsir göstərən amildir.',
      mechanismAz:
        'Külək alovu qarşıdakı yanacağa doğru əyərək radiativ və konvektiv qızmanı artırır, oksigen tədarükünü gücləndirir və közərtiləri uzağa daşıyaraq yeni ocaqlar (spotting) yaradır.',
      thresholdNote: 'Külək istiqamətinin qəfil dəyişməsi yanğın cəbhəsini bir neçə dəqiqəyə tam yeni istiqamətə çevirə bilər.',
      simulationParam: 'Külək Sürəti (0–50 km/saat) & İstiqamət (0–360°)',
    },
    {
      id: 'temperature',
      code: '02',
      nameAz: 'Hava Temperaturu',
      categoryAz: 'Hava Şəraiti',
      impactSummary: 'Yüksək temperatur yanacağı qabaqcadan qızdırır və alışma astanasını azaldır.',
      mechanismAz:
        'Günorta saatlarında (12:00–16:00) yüksək temperatur yanacaq səthini qurudur, yanma reaksiyası üçün tələb olunan əlavə enerji səviyyəsini endirir və atmosfer konveksiyasını gücləndirir.',
      thresholdNote: 'Yüksək temperatur torflu ərazilərdə öz-özünə alışma riskini də yüksəldir.',
      simulationParam: 'Temperatur (10–45°C)',
    },
    {
      id: 'humidity',
      code: '03',
      nameAz: 'Havanın Nisbi Rütubəti (RH)',
      categoryAz: 'Hava Şəraiti',
      impactSummary: 'Aşağı rütubət ölü yanacağı sürətlə qurudur; yüksək rütubət yanmanı ləngidir.',
      mechanismAz:
        'Nisbi rütubət <25% olduqda xəzəl və quru otlar havaya rütubət itirərək asan alışır. Rütubət >60% olduqda isə buxarlanma enerji udur və yayılma zəifləyir.',
      thresholdNote: 'Gecə vaxtı rütubətin artması adətən intensivliyi azaltsa da, güclü quru gecə küləkləri istisna yarada bilər.',
      simulationParam: 'Nisbi Rütubət (0–100%)',
    },
    {
      id: 'vegetation',
      code: '04',
      nameAz: 'Bitki Sıxlığı və Yanacaq Davamlılığı',
      categoryAz: 'Yanacaq Bazası',
      impactSummary: 'Sıx və fasiləsiz örtük daha yüksək istilik enerjisi və tac yanğını riski yaradır.',
      mechanismAz:
        'Bitki kütləsi yanğının intensivliyini müəyyən edir. Yollar, çaylar və açıq talalar yanacaq fasiləsi yaradaraq cəbhəni zəiflədir; sıx iynəyarpaqlı zolaqlar isə fasiləsiz yayılmanı dəstəkləyir.',
      thresholdNote: 'Tərkibində uçucu yağlar olan növlər və sıx alt kolluq alov hündürlüyünü kəskin artırır.',
      simulationParam: 'Bitki Sıxlığı (Aşağı / Orta / Yüksək)',
    },
    {
      id: 'topography',
      code: '05',
      nameAz: 'Relyef: Yoxuş, İstiqamət və Dərələr',
      categoryAz: 'Relyef',
      impactSummary: 'Yoxuşda yuxarı qalxan yanğın düz ərazidən qat-qat sürətlə hərəkət edir.',
      mechanismAz:
        'Konveksiya axını yuxarı yamacdakı ağacları əvvəlcədən qızdırır və alov yamaca paralel yatır. Cənuba baxan yamaclar günəşlə daha quru olur; dar dərələr isə küləyi "baca effekti" ilə sürətləndirir.',
      thresholdNote: 'Yoxuşun aşağısında qalmaq yanğınsöndürənlər üçün qaçış yolunun kəsilməsi riskini yaradır.',
      simulationParam: 'Relyef Bucağı (0–45°)',
    },
    {
      id: 'fmc',
      code: '06',
      nameAz: 'Yanacaq Nəmliyi (FMC)',
      categoryAz: 'Yanacaq Bazası',
      impactSummary: 'Havanın rütubətindən fərqli olaraq bilavasitə bitki toxumasındakı su miqdarıdır.',
      mechanismAz:
        'FMC yüksək olduqda (>30% ümumi meyar) istilik əvvəlcə suyun buxarlanmasına sərf olunur. Uzun quraqlıqdan sonra FMC <10% səviyyəsinə düşdükdə həm ölü, həm canlı yanacaq sürətlə alışır.',
      thresholdNote: '30% və 10% ümumi rəhbərlik göstəriciləridir; faktiki alışma bitki növündən və hava şəraitindən asılıdır.',
      simulationParam: 'Yanacaq Nəmliyi (5–30%)',
    },
  ] satisfies SpreadFactorInfo[],
  compoundWarning:
    'Aşağı rütubət (<25%) + yüksək temperatur + güclü külək + yoxuş + quru yanacaq bir araya gəldikdə yanğın davranışı qısa müddətdə ekstremal həddə çata bilər.',
};

// ──────────────────────────────────────────────────────────────
// SECTION I — Coordination & Azerbaijan Civil Defense Structure
// ──────────────────────────────────────────────────────────────
export const SECTION_I_DATA = {
  eyebrow: 'Bölmə İ · Dövlət və Xidmət Strukturu',
  title: 'Birlikdə: Yanğınsöndürmə Əməliyyatının Təşkili',
  subtitle:
    'Böyük meşə yanğınları tək bir qurumun deyil, mülki müdafiə, yanğınsöndürmə, meşə təsərrüfatı, polis və tibb xidmətlərinin vahid komanda altında sinxron fəaliyyətini tələb edir.',
  legalMilestone: {
    tag: 'DOCX-BASED' as QuizSourceTag,
    facts: [
      '1992 — AR Prezidentinin 73 №-li Fərmanı (Mülki Müdafiə Əsasnaməsi)',
      '1993 — Azərbaycan Beynəlxalq Mülki Müdafiə Təşkilatına üzv olmuşdur',
      '1 Mart — Ümumdünya Mülki Müdafiə Günü (BMT qərarı, 1972-ci ildən)',
      '1998 — 700 №-li Fərman ("Mülki müdafiə haqqında" Qanunun tətbiqi)',
    ],
  },
  hierarchy: [
    { level: 'Ali Ümumi Rəhbərlik', body: 'Azərbaycan Respublikasının Prezidenti' },
    { level: 'Bilavasitə Rəhbərlik', body: 'Azərbaycan Respublikasının Baş Naziri (MM rəhbəri)' },
    { level: 'Mərkəzi İcra Orqanı', body: 'Fövqəladə Hallar Nazirliyi (FHN)' },
    { level: 'Ərazi və Obyekt İdarəetməsi', body: 'Naxçıvan MR Baş Naziri · Şəhər/Rayon İcra Hakimiyyətləri · Obyekt Rəhbərləri' },
    { level: 'Rayon Səviyyəsində İcra Qərargahı', body: 'Rayon MM Qərargahı (12–16 nəfər) və 6 ixtisaslaşmış dəstə' },
  ],
  responseChain: [
    {
      step: '01',
      shortName: 'Aşkarlama',
      name: 'Aşkarlama',
      window: 'T + 0–5 dəq',
      desc: 'Müşahidə qülləsi, meşə işçiləri, peyk və ya 112-yə daxil olan vətəndaş xəbəri.',
      output: '112 çağırışı və ilkin koordinat təsdiqi',
      activeServices: ['Meşə İdarəsi', 'Kəşfiyyat və Rabitə Qrupları'],
      hierarchyIndices: [3, 4],
    },
    {
      step: '02',
      shortName: 'Qiymətləndirmə',
      name: 'İlkin Qiymətləndirmə',
      window: 'T + 5–15 dəq',
      desc: 'Ölçü, alov intensivliyi, hava və yaşayış məntəqələrinə məsafənin müəyyən edilməsi.',
      output: 'Alov sahəsi, külək istiqaməti və risk radiusu xəritəsi',
      activeServices: [
        'Yanğınsöndürmə Xidməti',
        'Meşə İdarəsi',
        'Kəşfiyyat və Rabitə Qrupları',
      ],
      hierarchyIndices: [4],
    },
    {
      step: '03',
      shortName: 'Komanda',
      name: 'Komanda Mərkəzi',
      window: 'T + 10–25 dəq',
      desc: 'FHN və koordinasiya mərkəzi tərəfindən müvafiq texnika və briqadaların səfərbər edilməsi.',
      output: 'FHN səfərbərlik əmri və briqada marşrutları',
      activeServices: ['Mülki Müdafiə Qərargahı', 'Yanğınsöndürmə Xidməti'],
      hierarchyIndices: [2, 4],
    },
    {
      step: '04',
      shortName: 'Koordinasiya',
      name: 'Sahə Koordinasiyası',
      window: 'T + 20–40 dəq',
      desc: 'Əməliyyat rəhbərinin (Incident Commander) sektorları və tapşırıqları bölməsi.',
      output: 'Sektor bölgüsü, rabitə kanalı və əməliyyat rəhbərliyi',
      activeServices: [
        'Yanğınsöndürmə Xidməti',
        'Mülki Müdafiə Qərargahı',
        'Kəşfiyyat və Rabitə Qrupları',
      ],
      hierarchyIndices: [3, 4],
    },
    {
      step: '05',
      shortName: 'Müdaxilə',
      name: 'Çoxşaxəli Müdaxilə',
      window: 'Aktiv Faza',
      desc: 'Yanğınsöndürmə, tibbi yardım, polis və mülki müdafiə qüvvələrinin paralel işi.',
      output: 'Birbaşa söndürmə, yanğın zolaqları və perimetr mühafizəsi',
      activeServices: [
        'Yanğınsöndürmə Xidməti',
        'Təcili Tibbi Yardım',
        'Polis Orqanları',
        'Mülki Müdafiə Qərargahı',
      ],
      hierarchyIndices: [2, 3, 4],
    },
    {
      step: '06',
      shortName: 'Evakuasiya',
      name: 'Rəsmi Xəbərdarlıq və Evakuasiya',
      window: 'Paralel · Kritik',
      desc: 'Əhaliyə aydın rəsmi xəbərdarlıq və təhlükəsiz marşrut göstərişlərinin verilməsi, yolların tənzimlənməsi və təxliyənin icrası.',
      output: 'Rəsmi təxliyə bildirişi və təhlükəsiz çıxış dəhlizləri',
      activeServices: [
        'Mülki Müdafiə Qərargahı',
        'Polis Orqanları',
        'Təcili Tibbi Yardım',
      ],
      hierarchyIndices: [2, 3, 4],
    },
    {
      step: '07',
      shortName: 'Resurslar',
      name: 'Resurs və Sektor İdarəsi',
      window: 'Davamlı',
      desc: 'Briqada növbələnməsi, su təchizatı, hava dəstəyi və müdafiə zolaqlarının dəyişən küləyə uyğun dinamik yenilənməsi.',
      output: 'Hava/yer su ehtiyatı və əlavə sektor gücləndirməsi',
      activeServices: [
        'Yanğınsöndürmə Xidməti',
        'Meşə İdarəsi',
        'Mülki Müdafiə Qərargahı',
      ],
      hierarchyIndices: [2, 4],
    },
    {
      step: '08',
      shortName: 'Mop-up',
      name: 'Tam Söndürmə (Mop-up) və Təhlükəsiz Qayıdış',
      window: 'Yekun Nəzarət',
      desc: 'Gizli közərtilərin tam söndürülməsi, termal yoxlama, ərazinin təhlükəsiz elan edilməsi və əhalinin rəsmi məlumatlandırma ilə qayıdışı.',
      output: 'Təhlükəsizlik təsdiqi və rəsmi qayıdış icazəsi',
      activeServices: [
        'Yanğınsöndürmə Xidməti',
        'Meşə İdarəsi',
        'Mülki Müdafiə Qərargahı',
        'Kəşfiyyat və Rabitə Qrupları',
      ],
      hierarchyIndices: [2, 3, 4],
    },
  ],
  services: [
    { service: 'Yanğınsöndürmə Xidməti', role: 'Aktiv söndürmə, yanğın zolaqlarının açılması, mop-up nəzarəti' },
    { service: 'Meşə İdarəsi', role: 'Ərazi relyefi, yanacaq xəritəsi və meşə yolları üzrə bələdçilik' },
    { service: 'Mülki Müdafiə Qərargahı', role: 'Əhalinin xəbərdarlığı, evakuasiya, sığınacaq və qurumlararası koordinasiya' },
    { service: 'Polis Orqanları', role: 'Yolların bağlanması, təhlükəsizlik perimetri, evakuasiya müşayiəti' },
    { service: 'Təcili Tibbi Yardım', role: 'Yanıqlar, tüstü zəhərlənməsi və ilkin tibbi yardımın təşkili' },
    { service: 'Kəşfiyyat və Rabitə Qrupları', role: 'Zədələnmə hüdudlarının izlənməsi və fasiləsiz rabitə təminatı' },
  ],
  contextClarification:
    'Qeyd (DOCX Para 74): Mühazirə materialında xilasedici dəstənin bir növbədə 600–1200 nəfəri 250–350 m məsafəyə daşıya bilməsi ümumi fəlakət xilasetmə normatividir — meşə yanğınına məxsus xüsusi göstərici deyil.',
};

// ──────────────────────────────────────────────────────────────
// SECTION J — Civilian Protection & Evacuation
// ──────────────────────────────────────────────────────────────
export interface ProtocolPhase {
  id: 'prep' | 'alert' | 'evac' | 'trapped' | 'return';
  code: string;
  label: string;
  title: string;
  accent: 'safe' | 'warning' | 'fire';
  items: string[];
  caution?: string;
}

export const SECTION_J_DATA = {
  eyebrow: 'Bölmə J · Mülki Təhlükəsizlik Protokolu',
  title: 'Əhalinin Qorunması: Nə Etməli, Nə Etməməli',
  goldenRule:
    'Meşə yanğını və ya tüstü aşkar etdikdə yaxınlaşmayın və özünüz söndürməyə çalışmayın: uzaqlaşın, dərhal 112-yə zəng edin və yalnız rəsmi mülki müdafiə göstərişlərinə əməl edin.',
  phases: [
    {
      id: 'prep',
      code: '01',
      label: 'Hazırlıq',
      title: 'Yanğın Mövsümündən Əvvəl Hazırlıq',
      accent: 'safe',
      items: [
        'Ailə üzvləri ilə evakuasiya planı, əsas/ehtiyat çıxış yolları və yığışma nöqtəsini əvvəlcədən müəyyən edin.',
        'Fövqəladə hazırlıq çantası (go-bag) hazırlayın: 3 günlük su və qida, şəxsiyyət sənədləri, dərmanlar, N95 maska, enerji bloku.',
        'FHN və rəsmi xəbərdarlıq kanallarını aktiv saxlayın; yaşlı və hərəkət məhdudiyyətli qonşular üçün kömək planı qurun.',
      ],
    },
    {
      id: 'alert',
      code: '02',
      label: 'Xəbərdarlıq',
      title: 'Yanğın Yaxınlaşdıqda Ön Tədbirlər',
      accent: 'warning',
      items: [
        'Ev ətrafındakı alışqan əşyaları kənarlaşdırın; qapı və pəncərələri sıx bağlayın.',
        'Qaz təchizatını bağlayın; tüstünün içəri çəkilməməsi üçün kondisioneri söndürün.',
        'Avtomobili çıxış istiqamətində park edin, çantanı yerləşdirin və tüstüdə görünmə üçün işıqları yandırın.',
      ],
    },
    {
      id: 'evac',
      code: '03',
      label: 'Evakuasiya',
      title: 'Evakuasiya Əmri Verildikdə',
      accent: 'fire',
      items: [
        'Rəsmi evakuasiya göstərişini GECİKDİRMƏYİN — əmr verildikdə dərhal yola çıxın.',
        'Yalnız rəsmi tövsiyə olunan marşrutları izləyin; qeyri-rəsmi meşə yollarına girməyin.',
        'Avtomobildə havanı daxili dövriyyəyə keçirin, işıqları yandırın və şəbəkəni yükləməmək üçün yaxınlarınıza SMS ilə xəbər verin.',
      ],
    },
    {
      id: 'trapped',
      code: '04',
      label: 'Tutulduqda',
      title: 'Yalnız Çıxış Yolu Tamamilə Bağlandıqda (Son Çarə)',
      accent: 'fire',
      items: [
        'Binada qalmısınızsa: qapı altlarını nəm parça ilə bağlayın, su ehtiyatı yığın, birinci mərtəbədə xarici divarlardan uzaq durun və 112-yə yerinizi bildirin.',
        'Avtomobildə tamamilə tıxanmısınızsa: ağaclardan uzaq açıq yol kənarında saxlayın, pəncərələri qaldırın, işıqları yandırın, döşəməyə əyilərək qalın yun örtüklə örtünün və 112-yə xəbər verin.',
      ],
      caution:
        'Xəbərdarlıq: Avtomobil normal evakuasiya sığınacağı deyil! Normal şəraitdə heç vaxt açıq sahədə dayanmayın — avtomobilə sığınma yalnız bütün evakuasiya yolları bağlandıqda son çarədir (FEMA / ReadyForWildfire).',
    },
    {
      id: 'return',
      code: '05',
      label: 'Qayıdış',
      title: 'Yanğın Sonrası Təhlükəsiz Qayıdış',
      accent: 'safe',
      items: [
        'Yalnız rəsmi mülki müdafiə icazəsi verildikdən sonra əraziyə qayıdın.',
        'Qırılmış elektrik xətləri, zəifləmiş ağaclar və torpaq altındakı gizli közərtilərdən uzaq durun.',
        'Su şəbəkəsi yoxlanana qədər yalnız qablaşdırılmış sudan istifadə edin.',
      ],
    },
  ] satisfies ProtocolPhase[],
  prohibited: [
    'Peşəkar yanğınsöndürən kimi alova müdaxilə etmək',
    'Foto və ya video çəkmək üçün yanğına yaxınlaşmaq',
    'Rəsmi evakuasiya göstərişini gecikdirmək və ya rədd etmək',
    'Sıx tüstü içində yüksək sürətlə və ya qeyri-rəsmi yollarla hərəkət etmək',
  ],
  checklistItems: [
    { id: 'docs', label: 'Şəxsiyyət və əmlak sənədləri sukeçirməz paketdə' },
    { id: 'water', label: '3 günlük içməli su və tez xarab olmayan ərzaq' },
    { id: 'meds', label: 'Gündəlik dərmanlar və ilkin tibbi yardım dəsti' },
    { id: 'mask', label: 'Tüstüdən qorunma üçün N95 tipli respirator maska' },
    { id: 'power', label: 'Telefon, enerji bloku (powerbank), fənər və nağd pul' },
    { id: 'route', label: 'Ailə ilə razılaşdırılmış 2 çıxış yolu və yığışma nöqtəsi' },
  ],
  phaseChecklists: {
    prep: {
      eyebrow: 'Mərhələ 01 · Hazırlıq Siyahısı',
      title: 'Təcili Evakuasiya Çantası (Go-Bag)',
      items: [
        { id: 'prep_docs', label: 'Şəxsiyyət və əmlak sənədləri sukeçirməz paketdə' },
        { id: 'prep_water', label: '3 günlük içməli su və tez xarab olmayan ərzaq' },
        { id: 'prep_meds', label: 'Gündəlik dərmanlar və ilkin tibbi yardım dəsti' },
        { id: 'prep_mask', label: 'Tüstüdən qorunma üçün N95 tipli respirator maska' },
        { id: 'prep_power', label: 'Telefon, enerji bloku (powerbank), fənər və nağd pul' },
        { id: 'prep_route', label: 'Ailə ilə razılaşdırılmış 2 çıxış yolu və yığışma nöqtəsi' },
      ],
    },
    alert: {
      eyebrow: 'Mərhələ 02 · Ön Tədbirlər',
      title: 'Evi Tərk Etməzdən Əvvəl 5 Dəqiqəlik Yoxlama',
      items: [
        { id: 'alert_gas', label: 'Qaz təchizatını və əsas ventilləri bağlayın' },
        { id: 'alert_ac', label: 'Kondisioneri və havalandırmanı söndürün (tüstü sorulmasın)' },
        { id: 'alert_windows', label: 'Bütün qapı, pəncərə və nəfəslikləri sıx bağlayın' },
        { id: 'alert_car', label: 'Avtomobili çıxış istiqamətində park edib çantanı yükləyin' },
        { id: 'alert_clear', label: 'Həyətdəki və eyvandakı tezalışan əşyaları kənarlaşdırın' },
      ],
    },
    evac: {
      eyebrow: 'Mərhələ 03 · Təxliyə Protokolu',
      title: 'Təxliyə Yolunda Yoxlama',
      items: [
        { id: 'evac_route', label: 'Yalnız rəsmi tövsiyə olunan çıxış marşrutunu izləyin' },
        { id: 'evac_recirc', label: 'Avtomobildə havanı daxili dövriyyə rejiminə keçirin' },
        { id: 'evac_lights', label: 'Tüstüdə görünmək üçün avtomobil faralarını yandırın' },
        { id: 'evac_sms', label: 'Şəbəkəni yükləməmək üçün yaxınlarınıza SMS ilə xəbər verin' },
        { id: 'evac_mask', label: 'Açıq sahəyə çıxdıqda N95/nəm qoruyucu maska taxın' },
      ],
    },
    trapped: {
      eyebrow: 'Mərhələ 04 · Son Çarə',
      title: 'Son Çarə Təhlükəsizlik Yoxlaması',
      items: [
        { id: 'trapped_112', label: 'Dərhal 112-yə dəqiq koordinat və neçə nəfər olduğunuzu bildirin' },
        { id: 'trapped_wet', label: 'Binada qapı və pəncərə aralıqlarını nəm parça ilə bağlayın' },
        { id: 'trapped_low', label: 'Tüstüdən qorunmaq üçün döşəmə səviyyəsinə yaxın qalın' },
        { id: 'trapped_blanket', label: 'Avtomobildə pəncərələri qaldırıb qalın yun örtüklə örtünün' },
        { id: 'trapped_open', label: 'Avtomobili ağaclardan uzaq açıq yol kənarında saxlayın' },
      ],
    },
    return: {
      eyebrow: 'Mərhələ 05 · Təhlükəsiz Qayıdış',
      title: 'Qayıdış Təhlükəsizliyi Yoxlaması',
      items: [
        { id: 'return_permit', label: 'Yalnız FHN/Mülki Müdafiə rəsmi icazəsindən sonra qayıdın' },
        { id: 'return_power', label: 'Qırılmış elektrik xətləri və zəifləmiş ağaclardan uzaq durun' },
        { id: 'return_ash', label: 'Kül və torpaq altındakı gizli közərtilərə ayaq basmayın' },
        { id: 'return_water', label: 'Su şəbəkəsi yoxlanana qədər yalnız qablaşdırılmış su için' },
        { id: 'return_mask', label: 'Kül və tozlu sahədə təmizlik zamanı respirator maska taxın' },
      ],
    },
  } satisfies Record<
    ProtocolPhase['id'],
    { eyebrow: string; title: string; items: Array<{ id: string; label: string }> }
  >,
  sources: 'FEMA · CDC · ReadyForWildfire.org · Italian Civil Protection · DOCX Mühazirə 9',
};

// ──────────────────────────────────────────────────────────────
// CONCLUSION DATA
// ──────────────────────────────────────────────────────────────
export const CONCLUSION_DATA = {
  eyebrow: 'Yekunlar · Mülki Müdafiə Mesajı',
  title: 'Hazırlıq, Koordinasiya və Vaxtında Qərar Həyat Xilas Edir',
  lead:
    'Meşə yanğınları ilə mübarizə yalnız alovu söndürmək deyil — elmi bilik, erkən aşkarlama, qurumlararası koordinasiya və məlumatlı əhali davranışı arasında qırılmaz zəncirdir.',
  pillars: [
    {
      code: '01',
      title: 'Erkən Xəbərdarlıq və Monitorinq',
      desc: 'Tüstü və ya alov aşkarlandıqda ilk və dəyişməz addım — uzaqlaşmaq və dərhal 112 xidmətinə dəqiq yer məlumatı verməkdir.',
      badgeAz: '112 · Erkən Xəbərdarlıq',
      targetSection: 'section-i' as SectionId,
      ctaLabel: 'Müdaxilə Zəncirinə bax',
    },
    {
      code: '02',
      title: 'Elmi Əsaslı Risk İdarəsi',
      desc: 'Külək, relyef, temperatur, rütubət və yanacaq nəmliyinin birgə təsirini anlamaq həm profilaktik planlaşdırmanın, həm də əməliyyatların əsasıdır.',
      badgeAz: 'Elmi Modelləşdirmə',
      targetSection: 'simulation' as SectionId,
      ctaLabel: '3D Simulyasiyada sına',
    },
    {
      code: '03',
      title: 'Əhalinin Hazırlıq Mədəniyyəti',
      desc: 'Əvvəlcədən hazırlanmış evakuasiya planı və rəsmi göstərişlərə əməl etmək mülki müdafiənin ən güclü qoruyucu mexanizmidir.',
      badgeAz: 'İctimai Hazırlıq',
      targetSection: 'section-j' as SectionId,
      ctaLabel: 'Hazırlıq Siyahısına bax',
    },
  ],
  sourceAttribution: [
    'Mülki Müdafiə — Mühazirə Konspektləri (Mövzu 1, 2, 9, 14, 15)',
    'Fövqəladə Halların Təsnifatı — Tədris Təqdimatı (Slayd 5, 6, 7, 19, 24, 27)',
    'FAO · UNEP · WHO · FEMA · CDC · NWCG · NPS · NW Fire Science · UC ANR',
  ],
};
