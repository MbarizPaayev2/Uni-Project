// ============================================================
// Section K — After the fire: ash, rain, the river and the state service
// that watches over the water. Duties and dates of the service: sdnx.gov.az.
// What ash does to rivers: USGS "Water Quality After Wildfire" and US EPA
// "Wildfires: How Do They Affect Our Water Supplies?".
// ============================================================

export interface RecoveryStage {
  when: string;
  title: string;
  desc: string;
  action: string;
  photo: string;
  alt: string;
  credit: string;
}

export const SECTION_K_DATA = {
  eyebrow: 'Bölmə K · Bərpa və Su Təhlükəsizliyi',
  title: 'Yanğından Sonra: Kül, Yağış və Çay',
  subtitle:
    'Alov sönəndə iş bitmir. Meşə suyu saxlayan süngərdir: o yananda yağış yamacdan sürətlə axır, külü və torpağı çaya yuyur. Həmin çaydan isə kəndlər və şəhərlər su içir.',
  stages: [
    {
      when: 'Yanğın vaxtı və ilk günlər',
      title: 'Kül suya çökür',
      desc: 'Havadakı kül birbaşa çayın, gölün və su anbarının üstünə düşür. Yamacda ağac və ot qalmadığı üçün torpaq açıq qalır.',
      action: 'Əraziyə yalnız rəsmi icazə ilə qayıdın. Su yoxlanana qədər qablaşdırılmış su için.',
      photo: '/after/ash.jpg',
      alt: 'Yanmış meşə, yerdə kül və qaralmış ağaclar',
      credit: 'Wikimedia Commons',
    },
    {
      when: 'İlk güclü yağış',
      title: 'Yamac çaya axır',
      desc: 'Leysan külü, lili, azot və fosforu, bəzən də ağır metalları çaya yuyur. Su bulanır, balıqlar oksigensiz qalır.',
      action: 'Yamacın ətəyində və quru çay yatağında dayanmayın: sel və sürüşmə riski artır.',
      photo: '/after/sampling.jpg',
      alt: 'İki alim çayın kənarında su nümunəsi götürür',
      credit: 'CSIRO, CC BY 3.0',
    },
    {
      when: 'Həftələr və aylar',
      title: 'Nümunə və laboratoriya',
      desc: 'Su nümunələri bulanıqlıq, nitrat, metal və bakteriyaya görə yoxlanır. Su təmizləyən stansiyalar iş rejimini buna uyğun dəyişir.',
      action: 'Quyu və bulaq suyunu analizsiz içməyin.',
      photo: '/after/lab.jpg',
      alt: 'Laboratoriyada su nümunələri ilə sınaq şüşələri',
      credit: 'EC – JRC, CC BY 4.0',
    },
    {
      when: 'İllər',
      title: 'Meşə qayıdır',
      desc: 'Əvvəl ot və güllər, sonra cavan ağaclar torpağı tutur. Böyük yanğından sonra güclü yağışlar illərlə suya təsir edə bilər.',
      action: 'Bərpa olunan sahədə ocaq qalamayın, mal-qara otarmayın, ağacəkmə aksiyalarına qoşulun.',
      photo: '/after/fireweed.jpg',
      alt: 'Yanmış ağacların arasında çiçəkləyən çəhrayı güllər',
      credit: 'U.S. Fish and Wildlife Service',
    },
  ] as RecoveryStage[],
  service: {
    name: 'Suların İstifadəsinə və Mühafizəsinə Dövlət Nəzarəti Xidməti',
    parent: 'Azərbaycan Dövlət Su Ehtiyatları Agentliyi (ADSEA) yanında',
    why: 'Yanğını FHN söndürür. Çayların, göllərin və su mühafizə zonalarının vəziyyətinə isə dövlət adından bu xidmət nəzarət edir. Yanğından sonra meşənin suyu məhz onun nəzarət sahəsinə düşür.',
    duties: [
      'Su obyektlərindən istifadəyə və onların mühafizəsinə dövlət nəzarəti',
      'Sanitar, ekoloji və hidroloji tələblərə əməl olunmasına nəzarət',
      'Su mühafizə zonalarının istifadə rejiminə nəzarət',
      'Su və su təsərrüfatı obyektlərinin monitorinqi',
    ],
    dates: [
      ['2023', 'ADSEA yaradılıb, xidmətin aparatı və regional bölmələri təşkil olunub'],
      ['2024', 'Xidmətin Əsasnaməsi təsdiq edilib'],
      ['2026', 'Kür və Arazın hidroloji məntəqələrində dərinlik, axın sürəti və su sərfi ölçülüb'],
    ] as Array<[string, string]>,
    photo: '/after/service.jpg',
    photoCredit: 'Foto: sdnx.gov.az',
    url: 'https://sdnx.gov.az',
  },
};
