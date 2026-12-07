import type { QuizQuestion } from '@/types';

// ============================================================
// MVP Quiz — 10 Questions
// Source: Phase 1 Part 3, Section D (Questions 1–8, 14, 15)
// All text in Azerbaijani
// ============================================================

export const mvpQuizQuestions: QuizQuestion[] = [
  {
    id: 1,
    text: 'Meşə yanğınını aşkar edən vətəndaş üçün ən düzgün ilk addım hansıdır?',
    options: [
      'Yanğını özü söndürməyə çalışmaq',
      'Fotoşəkil çəkib sosial mediada paylaşmaq',
      'Dərhal 112-yə zəng etmək, yanğından uzaqlaşmaq və rəsmi göstərişlərə əməl etmək',
      'Yanğının daha da yaxınlaşmasını gözləmək',
    ],
    correctIndex: 2,
    explanation:
      'Yanğın aşkarlandıqda vətəndaşın tək doğru addımı: yanğına yaxınlaşma, dərhal 112-yə zəng et, uzaqlaş, rəsmi mülki müdafiə göstərişlərini izlə.',
    sourceTag: 'RESEARCH-ENRICHED',
    section: 'Section J',
    difficulty: 'applied',
  },
  {
    id: 2,
    text: 'Torf yanğınlarının xarakter xüsusiyyəti nədir?',
    options: [
      'Çoxlu miqdarda tüstü yaranır, küləkdən asılı olmayaraq yayılır, söndürülməsi çox çətindir',
      'Çox sürətli yayılır, söndürülməsi asandır',
      'Yalnız yüksək rütubətdə baş verir',
      'Yalnız yer səthi yanğınlarından yaranır',
    ],
    correctIndex: 0,
    explanation:
      'Torf yanğınları torpağın altında gedir, çoxlu tüstü yaradır, küləkdən asılı olmayaraq bütün istiqamətlərdə yayılır, söndürülməsi son dərəcə çətindir.',
    sourceTag: 'BOTH-SOURCES',
    section: 'Section C',
    difficulty: 'understanding',
  },
  {
    id: 3,
    text: 'Yanğın üçbucağının üç elementi hansılardır?',
    options: [
      'Temperatur, rütubət, külək',
      'Yanacaq, oksigen, istilik',
      'Tüstü, alov, közərti',
      'Torpaq, hava, su',
    ],
    correctIndex: 1,
    explanation:
      'Yanmanın əsas kimyəvi prinsipi — yanacaq + oksigen + istilik. Bu üçünün vəhdəti yanğın yaradır; birini aradan qaldırmaq söndürməyə imkan verir.',
    sourceTag: 'SUPPLEMENTARY',
    section: 'Section B',
    difficulty: 'basic',
  },
  {
    id: 4,
    text: 'Aktiv tac yanğınını digər yanğın növlərindən xüsusilə fərqləndirən xüsusiyyət hansıdır?',
    options: [
      'Torpaq altında gizli yayılması',
      'Söndürülmə üçün su tətbiqinin kifayət etməsi',
      'Yer üstü yanğınından müstəqil şəkildə tacdan taca keçməsi və böyük miqdarda ember (közərti) istehsal etməsi',
      'Yalnız gecə saatlarında aktiv olması',
    ],
    correctIndex: 2,
    explanation:
      'Aktiv tac yanğını yer üstü yanğınından müstəqil şəkildə tacdan taca keçir, nəhəng konveksiya sütunu yaranır, çox böyük közərti istehsal edir — bu közərtilər küləklə kilometrlərlə daşınaraq yeni yanğın ocaqları yaradır.',
    sourceTag: 'RESEARCH-ENRICHED',
    section: 'Section C',
    difficulty: 'understanding',
  },
  {
    id: 5,
    text: 'Azərbaycan Respublikasında mülki müdafiəyə bilavasitə kim rəhbərlik edir?',
    options: [
      'Fövqəladə Hallar Naziri',
      'Azərbaycan Respublikasının Baş Naziri',
      'AR Prezidenti',
      'Rayon icra hakimiyyəti başçısı',
    ],
    correctIndex: 1,
    explanation:
      'AR Qanununa müvafiq olaraq, MM-ə bilavasitə Baş Nazir rəhbərlik edir. Ümumi rəhbərlik isə Prezidentə aiddir.',
    sourceTag: 'DOCX-BASED',
    section: 'Section I',
    difficulty: 'basic',
  },
  {
    id: 6,
    text: 'Meşə yanğınının yoxuşda yuxarıya doğru yayılması niyə daha sürətlidir?',
    options: [
      'Konveksiya istilik yuxarıdakı yanacağı qızdırır, alov yuxarıya yatır',
      'Torpaq yuxarıda daha qurudur',
      'Küləklər həmişə yuxarıya əsir',
      'Su qaynaqları aşağıda olduğuna görə',
    ],
    correctIndex: 0,
    explanation:
      'Yoxuşda konveksiya istilik yuxarıdakı bitkiləri qurudur, alov da yuxarıya yataraq yanacağı daha sürətlə alışdırır.',
    sourceTag: 'RESEARCH-ENRICHED',
    section: 'Section D',
    difficulty: 'understanding',
  },
  {
    id: 7,
    text: 'Mühazirə materialında torf yanğınını söndürmək üçün nə eni olan ayırıcı qanov qazmaq göstərilir?',
    options: [
      '0.3–0.5 metr',
      '0.71 metr (DOCX), 0.7–1 metr aralığı (PPTX)',
      '2–3 metr',
      '5 metrdən artıq',
    ],
    correctIndex: 1,
    explanation:
      'Bu rəqəm mühazirə materialında göstərilən texniki parametrdir (DOCX Para 245; PPTX Slide 24). Əməliyyat şəraitindən asılı olaraq dəyişə bilər.',
    sourceTag: 'BOTH-SOURCES',
    section: 'Section C',
    difficulty: 'basic',
  },
  {
    id: 8,
    text: 'Meşə yanğınının yayılmasına ən güclü dinamik təsir edən amil hansıdır?',
    options: [
      'Temperatur',
      'Bitki növü',
      'Külək',
      'Torpağın növü',
    ],
    correctIndex: 2,
    explanation:
      'Külək yanğın istiqamətini müəyyən edir, oksigen tədarükünü artırır, közərti daşıyır və alovu yanacağa doğru əyir. İstiqaməti qəfil dəyişdikdə yanğın davranışı tamamilə dəyişir.',
    sourceTag: 'RESEARCH-ENRICHED',
    section: 'Section D',
    difficulty: 'understanding',
  },
  {
    id: 14,
    text: 'Hava nisbi rütubətinin yanğın riskini necə təsir etdiyi haqqında hansı ifadə doğrudur?',
    options: [
      'Aşağı rütubət yanacağı qurudur, yanğın riski artır; yüksək rütubət yanmağı çətinləşdirir',
      'Rütubət yanğın sürətinə heç bir təsir etmir',
      'Yüksək rütubət yanğın riskini artırır',
      'Rütubətin yalnız bitkilərə təsiri var, yanğına yox',
    ],
    correctIndex: 0,
    explanation:
      'Aşağı rütubət (<25%) yanacağı tez qurudur → yanğın sürəti artır. Yüksək rütubət (>60%) isə yanmanı əhəmiyyətli dərəcədə ləngidər.',
    sourceTag: 'RESEARCH-ENRICHED',
    section: 'Section D',
    difficulty: 'understanding',
  },
  {
    id: 15,
    text: 'Torf öz-özünə alışmanı başlatmaq üçün minimum temperatur mühazirə materialında neçə göstərilir?',
    options: [
      '30°C',
      '40°C',
      '50°C',
      '100°C',
    ],
    correctIndex: 2,
    explanation:
      'Torf 50°C-dən yüksək temperaturda öz-özünə alışma qabiliyyətinə malikdir. Yay vaxtı torpaq səthi 52–54°C-yə çata bilər. Bu rəqəm mühazirə materialında göstərilən şərait göstəricisidir; dəqiq alovlanma temperaturu yanacağın növündən, nəmliyindən, oksigen mövcudluğundan asılı olaraq dəyişə bilər.',
    sourceTag: 'BOTH-SOURCES',
    section: 'Section C',
    difficulty: 'basic',
  },
  {
    id: 16,
    text: 'Yanacaq nəmliyi (FMC) aşağı düşdükdə (məsələn, 6–8% olduqda) meşə ekosistemində nə baş verir?',
    options: [
      'Alovlanma ehtimalı kəskin artır, yanğın cəbhəsi daha sürətli və şiddətli yayılır',
      'Yanğın yalnız yer altında qalır və səthə çıxmır',
      'Külək sürəti avtomatik olaraq sıfıra enir',
      'Ağacların yanması tamamilə dayanır',
    ],
    correctIndex: 0,
    explanation:
      'Quru bitki örtüyü (aşağı FMC) alovun bitkiləri qurutması üçün tələb olunan istilik enerjisini azaldır; nəticədə həm alışma tezləşir, həm də yayılma sürəti artır.',
    sourceTag: 'RESEARCH-ENRICHED',
    section: 'Simulation',
    difficulty: 'applied',
  },
  {
    id: 17,
    text: '3D simulyasiyada və taktiki ssenarilərdə müdafiə zolağının (firebreak) əsas rolu nədir?',
    options: [
      'Küləyin istiqamətini əks tərəfə çevirmək',
      'Yanacaq zəncirini kəsərək yanğının qorunan zonaya keçməsini ləngitmək və ya dayandırmaq',
      'Yalnız tüstünün rəngini dəyişmək',
      'Temperaturu yüksəltmək',
    ],
    correctIndex: 1,
    explanation:
      'Müdafiə zolağı yanacaq üçbucağının "yanacaq" elementini aradan qaldırır; güclü külək közərtini zolağın üzərindən atmazsa, yerüstü yanğın cəbhəsi burada dayanır.',
    sourceTag: 'RESEARCH-ENRICHED',
    section: 'Simulation',
    difficulty: 'applied',
  },
];
