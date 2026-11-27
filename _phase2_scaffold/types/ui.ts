// ============================================================
// UI / NAVIGATION TYPES
// Civil Defense: Meşə Yanğınları İnteraktiv Simulyasiya
// ============================================================

export type SectionId =
  | 'landing'
  | 'section-a'   // Meşə Yanğınları Nədir? [MVP]
  | 'section-b'   // Yanğının Elmi [Post-MVP]
  | 'section-c'   // Yanğın Növləri [MVP]
  | 'section-d'   // Yayılma Amilləri [MVP]
  | 'section-e'   // Yanğının Səbəbləri [Post-MVP]
  | 'section-f'   // Erkən Aşkarlama [Post-MVP]
  | 'section-g'   // Söndürmə Metodları [Post-MVP]
  | 'section-h'   // Avadanlıq [Post-MVP]
  | 'section-i'   // Koordinasiya [MVP]
  | 'section-j'   // Mülki Müdafiə [MVP]
  | 'section-k'   // Nəticələr [Post-MVP]
  | 'section-l'   // Profilaktika [Post-MVP]
  | 'section-m'   // Bərpa [Future]
  | 'simulation'  // 3D Simulyasiya [MVP]
  | 'scenario'    // Ssenari [MVP]
  | 'quiz'        // Test [MVP]
  | 'conclusion'; // Yekunlar [MVP]

export type SectionStatus = 'mvp' | 'post-mvp' | 'future';

export interface SectionConfig {
  id: SectionId;
  titleAz: string;
  status: SectionStatus;
  href: string;
}

export const SECTIONS: SectionConfig[] = [
  { id: 'landing',   titleAz: 'Giriş',                 status: 'mvp',      href: '/' },
  { id: 'section-a', titleAz: 'Meşə Yanğınları Nədir?', status: 'mvp',     href: '/sections/a' },
  { id: 'section-b', titleAz: 'Yanğının Elmi',          status: 'post-mvp', href: '/sections/b' },
  { id: 'section-c', titleAz: 'Yanğın Növləri',         status: 'mvp',      href: '/sections/c' },
  { id: 'section-d', titleAz: 'Yayılma Amilləri',       status: 'mvp',      href: '/sections/d' },
  { id: 'section-e', titleAz: 'Yanğının Səbəbləri',     status: 'post-mvp', href: '/sections/e' },
  { id: 'section-f', titleAz: 'Erkən Aşkarlama',        status: 'post-mvp', href: '/sections/f' },
  { id: 'section-g', titleAz: 'Söndürmə Metodları',     status: 'post-mvp', href: '/sections/g' },
  { id: 'section-h', titleAz: 'Avadanlıq',              status: 'post-mvp', href: '/sections/h' },
  { id: 'section-i', titleAz: 'Koordinasiya',           status: 'mvp',      href: '/sections/i' },
  { id: 'section-j', titleAz: 'Mülki Müdafiə',         status: 'mvp',      href: '/sections/j' },
  { id: 'section-k', titleAz: 'Nəticələr',              status: 'post-mvp', href: '/sections/k' },
  { id: 'section-l', titleAz: 'Profilaktika',           status: 'post-mvp', href: '/sections/l' },
  { id: 'section-m', titleAz: 'Bərpa',                  status: 'future',   href: '/sections/m' },
  { id: 'simulation', titleAz: '3D Simulyasiya',        status: 'mvp',      href: '/simulation' },
  { id: 'scenario',  titleAz: 'Ssenari',                status: 'mvp',      href: '/scenario' },
  { id: 'quiz',      titleAz: 'Test',                   status: 'mvp',      href: '/quiz' },
  { id: 'conclusion',titleAz: 'Yekunlar',               status: 'mvp',      href: '/conclusion' },
];

export const MVP_SECTIONS: SectionId[] = [
  'landing', 'section-a', 'section-c', 'section-d',
  'section-i', 'section-j', 'simulation', 'scenario', 'quiz', 'conclusion',
];

export interface UIState {
  currentSection: SectionId;
  isNavOpen: boolean;
  isLandingSkipped: boolean;
  isSimulationDisclaimerDismissed: boolean;
}

export interface UIActions {
  setCurrentSection: (section: SectionId) => void;
  toggleNav: () => void;
  skipLanding: () => void;
  dismissSimulationDisclaimer: () => void;
}
