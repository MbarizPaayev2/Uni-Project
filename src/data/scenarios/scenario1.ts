import type { Scenario } from '@/types';

// ============================================================
// Scenario 1 — Primary Scenario (Full Design)
// Source: Phase 1 Part 2, Section 8
// Title: "Meşə yanğını sürətlə yayılır və yaxınlıqdakı
//         yaşayış məntəqəsi təhlükə altına düşür"
//
// Environment: Fiktiv "Qayalıq Dərəsi Meşəsi", Dəmirçi kəndi
// 8 stages: briefing → dp1 → update1 → dp2 → update2 → dp3 → outcome → debrief
// 3 Decision Points with 3 options each; multi-dimension scoring
// ============================================================

export const scenario1: Scenario = {
  id: 'scenario-1',
  title: 'Meşə Yanğını: Kəndi Xilas Et',
  description:
    'Meşə yanğını sürətlə yayılır və yaxınlıqdakı yaşayış məntəqəsi təhlükə altına düşür. ' +
    'Siz rayon mülki müdafiə koordinasiya mərkəzinin növbətçi əməkdaşısınız. ' +
    'Üç kritik qərar nöqtəsini keçərək kəndi xilas etməyə çalışın.',

  stages: [
    // ── STAGE 0 (1 of 8): Briefing ────────────────────────────
    {
      id: 'briefing',
      type: 'briefing',
      text:
        'Saat 12:34. Meşə müşahidə qülləsi operatoru "Qayalıq Dərəsi Meşəsi"nin ' +
        'şimal sektorunda tüstü sütunu aşkar etdi. Koordinatlar verilmişdir.\n\n' +
        'Hava şəraiti: 38°C temperatur, 18% rütubət (çox aşağı), 25 km/h şimal küləyi. ' +
        'Yanacaq nəmliyi: 8% (kritik aşağı — uzun quraqlıq sonrası).\n\n' +
        'Yanğın sürətlə cənuba — Dəmirçi kəndinə (350 sakin) doğru yayıla bilər. ' +
        'Kənd meşədən 2 km cənubda, relyef: 15° şimaldan cənuba yoxuş.\n\n' +
        'Resurslar:\n' +
        '• 2 yanğınsöndürmə avtomobili — 60 km (≈25 dəq.)\n' +
        '• 1 helikopter — 90 km (≈35 dəq.)\n' +
        '• 1 torpaq briqadası (20 nəfər) — ≈40 dəq.\n' +
        '• Kənddə könüllü briqada (8 nəfər) — ≈10 dəq.\n\n' +
        'İlk addımı atmalısınız.',
      sceneState: {
        params: {
          windSpeed: 25,
          windDirection: 0,
          temperature: 38,
          humidity: 18,
          vegetationDensity: 'medium',
          fuelMoisture: 8,
          slopeAngle: 15,
          interventionLevel: 0,
        },
      },
    },

    // ── STAGE 1 (2 of 8): Decision Point 1 ────────────────────
    {
      id: 'dp1',
      type: 'decision',
      text:
        'Yanğın hələ kiçikdir — 0.5 ha. Amma şərait pisdir: ' +
        '38°C, 18% rütubət, 25 km/h külək, 8% yanacaq nəmliyi.\n\nNə edirsən?',
      options: [
        {
          id: 'dp1-a',
          text: 'Əvvəlcə həmin ərazidəki könüllü briqadanı çağır, peşəkar resursları gözlə',
          immediateEffect:
            'Briqada 10 dəqiqəyə çatır. Peşəkar resurslar gecikir.',
          longTermConsequence:
            'Xüsusi avadanlıq olmayan 8 nəfər 38°C-də aktiv yanğına məruz qalır. ' +
            'Peşəkar resurslar gecikmə ilə gəlir. Yanğın böyüyür.',
          sceneChanges: {
            params: { interventionLevel: 0.1 },
          },
          scoreImpact: {
            safety: -1,
            responseTime: -1,
            communication: 0,
            resourceMgmt: -1,
            riskAwareness: 0,
          },
          educationalNote:
            'Xüsusi hava qoruyucu avadanlıq olmayan könüllülər yüksək temperatur, ' +
            'aşağı rütubət şəraitində aktiv yanğında həyat riski altındadır. ' +
            'Tövsiyə: Könüllüləri yalnız dəstəkçi rollarda (evakuasiya, kommunikasiya) istifadə edin.',
          isRecommended: false,
        },
        {
          id: 'dp1-b',
          text: 'Peşəkar yanğınsöndürmə avtomobillərini, helikopteri, torpaq briqadasını eyni anda çağır; kəndi xəbərdar et',
          immediateEffect:
            'Bütün resurslar yola çıxır (25–40 dəq.). Kənd məlumatlandırılır.',
          longTermConsequence:
            'Erkən koordinasiya mümkündür. Resurslar gəldikdə yanğın hələ idarəli ola bilər. ' +
            'Kənd vaxtında hazırlanır.',
          sceneChanges: {
            params: { interventionLevel: 0.3 },
          },
          scoreImpact: {
            safety: 2,
            responseTime: 2,
            communication: 2,
            resourceMgmt: 1,
            riskAwareness: 1,
          },
          educationalNote:
            'Erkən koordinasiya yanğın idarəsinin ən kritik prinsipidir. ' +
            'Resursları geri çağırmaq göndərməkdən asandır. ' +
            'Şərtlər pisdirsə hər dəqiqə önəmlidir. (Mənbə: FAO Integrated Fire Management)',
          isRecommended: true,
        },
        {
          id: 'dp1-c',
          text: 'Yanğının inkişafını 15 dəqiqə müşahidə et, sonra qərar ver',
          immediateEffect: 'Daha çox məlumat toplanır. Resurs çağırışı gecikir.',
          longTermConsequence:
            '38°C, 18% rütubət, 25 km/h külək — 15 dəqiqədə yanğın böyük ölçüdə artır. ' +
            'Resursa çatmaq gecikər, kənd mühafizəsi riski artır.',
          sceneChanges: {
            params: { interventionLevel: 0 },
          },
          scoreImpact: {
            safety: -1,
            responseTime: -2,
            communication: -1,
            resourceMgmt: -1,
            riskAwareness: 0,
          },
          educationalNote:
            'Kritik hava şəraitində gözləmə yanğının sürətlə böyüməsinə imkan verir. ' +
            'Resurs çağırışı erkən edilməlidir — sonradan ləğv etmək mümkündür.',
          isRecommended: false,
        },
      ],
    },

    // ── STAGE 2 (3 of 8): Update 1 ────────────────────────────
    {
      id: 'update1',
      type: 'update',
      text:
        'Saat 13:05 — 31 dəqiqə sonra.\n\n' +
        'Yanğın artıq 8 ha sahəni əhatə etdi. Külək intensivliyi artdı: 35 km/h-a çatdı. ' +
        'Yanğın tac yanğını xüsusiyyətləri göstərməyə başladı. ' +
        'Helikopter və avtomobillər yolda. Kənddən 2.3 km qaldı.\n\n' +
        'Yeni məlumat: Kəndin şimalında hərəkət məhdudiyyəti olan yaşlı qadın var. ' +
        'Kənddə məktəb var — 85 şagird.',
      sceneState: {
        params: { windSpeed: 35 },
      },
    },

    // ── STAGE 3 (4 of 8): Decision Point 2 ────────────────────
    {
      id: 'dp2',
      type: 'decision',
      text:
        'Helikopter gəldi — yalnız 3 su atma imkanı var. ' +
        'Torpaq briqadası da gəldi (20 nəfər). İki kritik seçim var.\n\nNə edirsən?',
      options: [
        {
          id: 'dp2-a',
          text: 'Helikopterlə yanğın başına direktə hücum et; briqada kəndə yanğın zolağı aç',
          immediateEffect:
            'Yanğın başında su atma intensivliyi azaldır. Kəndə zolaq açmaq vaxt alır.',
          longTermConsequence:
            'Helikopter suyu tükənir. Yanğın zolağı tam bitməyə bilər. ' +
            'Kəndin ön cəbhəsi qorunmasız qalır.',
          sceneChanges: {
            params: { interventionLevel: 0.35 },
          },
          scoreImpact: {
            safety: 0,
            responseTime: 0,
            communication: 0,
            resourceMgmt: -1,
            riskAwareness: -1,
          },
          educationalNote:
            'Birbaşa hücum yalnız aşağı intensivlikdə effektivdir. ' +
            'Yüksək intensivlikli yanğında dolayı hücum + kənd müdafiəsi daha məntiqlidir.',
          isRecommended: false,
        },
        {
          id: 'dp2-b',
          text: 'Kəndi yaxın kəsidə helikopterlə su ataraq qoru; briqada meşə içindəki yanğın zolağına yönəl',
          immediateEffect:
            'Kəndin ön cəbhəsi qorunur. Yanğın zolağı açılmağa başlayır.',
          longTermConsequence:
            'Kombinə taktika — dolayı hücum ilə birbaşa müdafiə. ' +
            'Kənd üçün tampon yaranır, yanğın yavaşıyır.',
          sceneChanges: {
            params: { interventionLevel: 0.5 },
          },
          scoreImpact: {
            safety: 1,
            responseTime: 1,
            communication: 1,
            resourceMgmt: 2,
            riskAwareness: 1,
          },
          educationalNote:
            'Dolayı hücum ilə birbaşa müdafiə kombinasiyası yüksək intensivlikli yanğınlarda ' +
            'ən effektiv taktikadır. Resursları paralel idarə edin.',
          isRecommended: true,
        },
        {
          id: 'dp2-c',
          text: 'Bütün resursu yanğın başına yönəlt, kəndi gözlə',
          immediateEffect: 'Yanğın başında maksimal güc tətbiq edilir.',
          longTermConsequence:
            'Kənd qorunmasız qalır. Evakuasiya gecikərsə böyük risk. ' +
            '350 sakin, 85 şagird, yaşlı qadın — hamısı risk altında.',
          sceneChanges: {
            params: { interventionLevel: 0.4 },
          },
          scoreImpact: {
            safety: -1,
            responseTime: 1,
            communication: -1,
            resourceMgmt: -1,
            riskAwareness: -2,
          },
          educationalNote:
            'Resursların hamısını bir nöqtəyə yönəltmək digər kritik əraziləri ' +
            'qorunmasız buraxır. Resurs bölgüsü qərarı mülki müdafiənin əsas çətin məsələlərindən biridir.',
          isRecommended: false,
        },
      ],
    },

    // ── STAGE 4 (5 of 8): Update 2 ────────────────────────────
    {
      id: 'update2',
      type: 'update',
      text:
        'Saat 13:40.\n\n' +
        'Yeni hava məlumatı: Külək istiqaməti dəyişdi — indi şimal-şərqdən əsir. ' +
        'Yanğının istiqaməti bir qədər dəyişdi. Kənddən şərqdəki kiçik çiflik ferması ' +
        'indi risk zonasına düşdü (10 nəfər, inəklər).\n\n' +
        'Polis kənddə evakuasiya hazırlığı başladı. Yaşlı qadın evini tərk etmək istəmir.',
      sceneState: {
        params: { windDirection: 45, windSpeed: 35 },
      },
    },

    // ── STAGE 5 (6 of 8): Decision Point 3 ────────────────────
    {
      id: 'dp3',
      type: 'decision',
      text:
        'Resurslar seyrəldi. Üç prioritet var, resurs birini tam, digərini qismən dəstəkləyə bilər.\n\n' +
        '• Kənd: 350 sakin (tam evakuasiya bitməyib)\n' +
        '• Ferma: 10 nəfər, risk zonasında (rəsmi dəstək almayıb)\n' +
        '• Yaşlı qadın: hərəkət məhdudiyyəti, evakuasiya etmək istəmir\n\nNə edirsən?',
      options: [
        {
          id: 'dp3-a',
          text: 'Kəndin tam evakuasiyasına fokuslan; fermaya xəbərdarlıq göndər, öz qərarı',
          immediateEffect:
            'Kənddə 350 nəfər evakuasiya edilir. Fermaya yalnız xəbərdarlıq mesajı göndərilir.',
          longTermConsequence:
            'Ferma sakinləri rəsmi dəstək olmadan özbaşına qərar verirlər. ' +
            'Risk artır — xüsusilə hərəkətsiz inəklər üçün.',
          sceneChanges: {
            params: { interventionLevel: 0.6 },
          },
          scoreImpact: {
            safety: 0,
            responseTime: 1,
            communication: 0,
            resourceMgmt: 1,
            riskAwareness: -2,
          },
          educationalNote:
            'Kənd əhalisinin çoxluğu əsas prioritetdir, lakin ferma sakinlərini ' +
            'tamamilə görməzdən gəlmək mülki müdafiə prinsipinə — "heç kimi geridə buraxma" — ziddir.',
          isRecommended: false,
        },
        {
          id: 'dp3-b',
          text: 'Fermaya da evakuasiya komandası göndər; kənd evakuasiyasını polis idarə etsin',
          immediateEffect:
            'Ferma və kəndin evakuasiyası paralel həyata keçirilir.',
          longTermConsequence:
            'Hər iki qrup eyni anda dəstəklənir. Yaşlı qadın da xüsusi yardımla ' +
            'kənar edilir. Heç kim geridə qalmır.',
          sceneChanges: {
            params: { interventionLevel: 0.7 },
          },
          scoreImpact: {
            safety: 2,
            responseTime: 0,
            communication: 1,
            resourceMgmt: 1,
            riskAwareness: 2,
          },
          educationalNote:
            'Mülki müdafiənin əsas prinsipi: "heç kimi geridə buraxma." ' +
            'Çoxlu qrupları paralel idarə etmək resurs koordinasiyasının yüksək nöqtəsidir.',
          isRecommended: true,
        },
        {
          id: 'dp3-c',
          text: 'Yaşlı qadına yoğunlaş (ən savunmasız şəxs), digərlər evakuasiya etsin',
          immediateEffect: 'Ən həssas şəxs xüsusi yardım alır.',
          longTermConsequence:
            'Sistemli evakuasiya liderliyi olmaya bilər. Ferma sakinlərinin ' +
            'evakuasiyası yarımçıq qala bilər.',
          sceneChanges: {
            params: { interventionLevel: 0.55 },
          },
          scoreImpact: {
            safety: 1,
            responseTime: -1,
            communication: 0,
            resourceMgmt: -1,
            riskAwareness: 0,
          },
          educationalNote:
            'Fərdi həssas şəxslərə diqqət göstərmək vacibdir, lakin sistemli ' +
            'koordinasiyanı əvəz etmir. Mülki müdafiədə həm fərdi həm də sistem səviyyəsi paralel idarə olunmalıdır.',
          isRecommended: false,
        },
      ],
    },

    // ── STAGE 6 (7 of 8): Outcome (Branching) ─────────────────
    {
      id: 'outcome',
      type: 'outcome',
      text:
        'Əməliyyat mərhələsi tamamlandı. Seçimlərinizə əsasən nəticə müəyyən edildi.',
      outcomeVariants: {
        optimal:
          'Saat 15:20. Yanğın 95% əhatə olundu. Kənd tam evakuasiya edildi. Hər kəs təhlükəsiz zonada. ' +
          'Ferma sakinləri zamanında evakuasiya etdi. Heç kim yaralanmadı. Yanğın zolağı tutdu. ' +
          'Helikopter son su yükünü atdı, tökmə nöqtəsini sabitləşdirdi.\n\n' +
          'Meşənin 23 hektarı yandı. Mülkiyyət ziyanı var, insan itkisi yoxdur.',
        mixed:
          'Orta nəticə: Bəzi mülkiyyət ziyanı və koordinasiya gecikməsi baş verdi, lakin insan itkisi yoxdur. ' +
          'Növbəti mərhələdə nəyi düzgün etdiyinizi və nəyi təkmilləşdirə biləcəyinizi nəzərdən keçirin.',
        poor:
          'Yanğın sürətlə kəndə yaxınlaşdı. Evakuasiya gecikdi. Ferma sakinləri öz başlarına qaldı. ' +
          'Kənddən bir neçə nəfər sığınacaqda otlar arasında qaldı. Xilasetmə əməliyyatı başladıldı, amma gecikdi.',
      },
    },

    // ── STAGE 7 (8 of 8): Debrief ─────────────────────────────
    {
      id: 'debrief',
      type: 'debrief',
      text:
        'Ssenari tamamlandı.\n\n' +
        'Bu ssenari üç klassik yanğın müdaxiləsi çətin amilini nümayiş etdirdi:\n' +
        '• Qəfil külək yönü dəyişikliyi\n' +
        '• Resurs məhdudiyyəti\n' +
        '• Çoxlu həssas qrup eyni anda\n\n' +
        'Əsas elmi prinsiplər:\n' +
        '• Yoxuş + külək → yanğının yayılma sürəti çarpan effekti ilə artır\n' +
        '• Erkən xəbərdarlıq əsas resource çarpanıdır\n' +
        '• Resurs bölgüsü mülki müdafiənin mərkəzi çətin məsələlərindən biridir\n\n' +
        'Mülki müdafiə prinsipləri:\n' +
        '1. Erkən koordinasiya\n' +
        '2. Heç kimi geridə buraxma\n' +
        '3. Resursları paralel idarə et\n' +
        '4. Xəbərdarlığı erkən, aydın ver\n\n' +
        '⚠️ Mühüm: Real fövqəladə hallarda yalnız 112-yə zəng edin və rəsmi mülki müdafiə göstərişlərini izləyin.',
      debriefDimensions: [
        {
          dimension: 'safety',
          labelAz: 'Təhlükəsizlik',
          score: 0,
          explanation:
            'Heç bir qrupu əsassız risk altına almadan necə qərar verdiniz?',
        },
        {
          dimension: 'responseTime',
          labelAz: 'Cavab Vaxtı',
          score: 0,
          explanation: 'Resursları nə qədər erkən aktivləşdirdiniz?',
        },
        {
          dimension: 'communication',
          labelAz: 'Kommunikasiya',
          score: 0,
          explanation:
            'Kəndi, fermanı, resursları nə qədər vaxtında məlumatlandırdınız?',
        },
        {
          dimension: 'resourceMgmt',
          labelAz: 'Resurs İdarəsi',
          score: 0,
          explanation: 'Resursları optimal bölüb-bölmədiniz?',
        },
        {
          dimension: 'riskAwareness',
          labelAz: 'Risk Farkındalığı',
          score: 0,
          explanation: 'Həssas qrupları (yaşlı, ferma, uşaqlar) müəyyən edib-etmədiniz?',
        },
      ],
    },
  ],
};
