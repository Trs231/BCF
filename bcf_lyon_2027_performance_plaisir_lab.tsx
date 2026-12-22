import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  AreaChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine
} from 'recharts';
import {
  Activity,
  AlertCircle,
  Award,
  BarChart2,
  Bike,
  Check,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Download,
  FileText,
  Heart,
  HelpCircle,
  Info,
  Layers,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  Save,
  Settings,
  Sliders,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  Zap
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged
} from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';

// ============================================================================
// INITIALISATION CLOUD SÉCURISÉE (FIRESTORE)
// ============================================================================
let auth = null;
let db = null;
const appId =
  typeof __app_id !== 'undefined' && __app_id ? String(__app_id) : 'bcf-lyon-2027-lab';

try {
  if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    const parsedConfig =
      typeof __firebase_config === 'string'
        ? JSON.parse(__firebase_config)
        : __firebase_config;
    if (parsedConfig && parsedConfig.apiKey) {
      const app = initializeApp(parsedConfig);
      auth = getAuth(app);
      db = getFirestore(app);
    }
  }
} catch (err) {
  console.warn('Mode hors-ligne (Cloud non configuré) :', err);
}

// ============================================================================
// BOUNDARY ANTI-CRASH (ÉVITE TOUT ÉCRAN VIDE)
// ============================================================================
class DashboardErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error && error.message ? error.message : 'Erreur inattendue'
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-900 border border-rose-500/40 rounded-2xl p-6 space-y-4 text-center">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <h2 className="text-base font-extrabold text-white">
              Récupération du Tableau de Bord
            </h2>
            <p className="text-xs text-slate-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                if (this.props.onReset) this.props.onReset();
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              Relancer avec des données propres
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ============================================================================
// CONSTANTES PHYSIOLOGIQUES DE RÉFÉRENCE & CATÉGORIES DE SÉANCES
// ============================================================================
const CHU_REF = {
  date: '19/06/2026',
  vo2MaxKg: 53.0,
  maxRampWatts: 240,
  fcMax: 193,
  fatMaxHr: 135,
  sv1Hr: 163,
  sv2Hr: 180,
  lactatesMax: 13.0
};

const FIELD_TESTS_REF = [
  {
    id: 't1',
    date: '17/09/2026',
    avg20m: 160,
    ftpDerived: 152,
    feeling: 'Tenable',
    openers: '246 W → 218 W → 180 W'
  },
  {
    id: 't2',
    date: '27/10/2026',
    avg20m: 171,
    ftpDerived: 162,
    feeling: 'Difficile',
    openers: '238 W → 192 W → 193 W'
  }
];

const DEFAULT_FTP_HISTORY = [
  { date: '2026-06-19', ftp: 150, label: 'Équiv. route Test CHU' },
  { date: '2026-09-17', ftp: 152, label: 'Test 20 min @ 160 W' },
  { date: '2026-10-27', ftp: 162, label: 'Test 20 min @ 171 W' }
];

const WORKOUT_TYPES = {
  endurance_z2: {
    key: 'endurance_z2',
    label: 'Endurance Z2 / FatMax',
    shortLabel: 'Endurance Z2',
    barColor: '#10b981',
    dotClass: 'bg-emerald-400',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
  },
  force_ss: {
    key: 'force_ss',
    label: 'Force & Sweet Spot',
    shortLabel: 'Force & SS',
    barColor: '#f59e0b',
    dotClass: 'bg-amber-400',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40'
  },
  pma_vo2: {
    key: 'pma_vo2',
    label: 'PMA / VO2max',
    shortLabel: 'PMA / VO2',
    barColor: '#f43f5e',
    dotClass: 'bg-rose-400',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40'
  },
  seuil_durabilite: {
    key: 'seuil_durabilite',
    label: 'Seuil & Durabilité BCF',
    shortLabel: 'Seuil & BCF',
    barColor: '#8b5cf6',
    dotClass: 'bg-violet-400',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/40'
  },
  recup_velocite: {
    key: 'recup_velocite',
    label: 'Récup & Vélocité',
    shortLabel: 'Récup & Vélocité',
    barColor: '#38bdf8',
    dotClass: 'bg-sky-400',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40'
  },
  test_ftp: {
    key: 'test_ftp',
    label: 'Test FTP / Évaluation',
    shortLabel: 'Test FTP',
    barColor: '#eab308',
    dotClass: 'bg-yellow-400',
    badgeClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/40'
  },
  velotaf: {
    key: 'velotaf',
    label: 'Vélotaf / Déplacement',
    shortLabel: 'Vélotaf',
    barColor: '#64748b',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-700/40 text-slate-300 border-slate-600'
  }
};

const WORKOUT_TYPE_KEYS = [
  'endurance_z2',
  'force_ss',
  'pma_vo2',
  'seuil_durabilite',
  'recup_velocite',
  'test_ftp',
  'velotaf'
];

const TRAINING_ONLY_KEYS = [
  'endurance_z2',
  'force_ss',
  'pma_vo2',
  'seuil_durabilite',
  'recup_velocite',
  'test_ftp'
];

const SAMPLE_ACTIVITIES = [
  {
    id: 'demo-1',
    date: '2026-10-27',
    title: 'Test Terrain 3x1 min + 20 min @ 171 W',
    durationMin: 53,
    distanceKm: 26.4,
    np: 168,
    avgHr: 176,
    elevM: 46,
    workoutType: 'test_ftp'
  },
  {
    id: 'demo-2',
    date: '2026-11-02',
    title: 'Sortie Longue Z2 Plaine de Chautagne',
    durationMin: 125,
    distanceKm: 58.2,
    np: 112,
    avgHr: 147,
    elevM: 280,
    workoutType: 'endurance_z2'
  },
  {
    id: 'demo-3',
    date: '2026-11-05',
    title: 'Vélotaf Aix-les-Bains',
    durationMin: 20,
    distanceKm: 7.4,
    np: 98,
    avgHr: 132,
    elevM: 45,
    workoutType: 'velotaf'
  },
  {
    id: 'demo-4',
    date: '2026-11-08',
    title: 'Force & Sweet Spot Balcons de Mouxy',
    durationMin: 72,
    distanceKm: 31.5,
    np: 144,
    avgHr: 164,
    elevM: 620,
    workoutType: 'force_ss'
  },
  {
    id: 'demo-5',
    date: '2026-11-12',
    title: 'Vélocité La Belle Via (5x30s @ 108 rpm)',
    durationMin: 50,
    distanceKm: 23.0,
    np: 102,
    avgHr: 138,
    elevM: 115,
    workoutType: 'recup_velocite'
  },
  {
    id: 'demo-6',
    date: '2026-11-15',
    title: 'Endurance Z2 Tour du Lac du Bourget',
    durationMin: 145,
    distanceKm: 64.0,
    np: 116,
    avgHr: 151,
    elevM: 790,
    workoutType: 'endurance_z2'
  }
];

// ============================================================================
// ITINÉRAIRES LOCAUX AUTOUR D'AIX-LES-BAINS (73)
// ============================================================================
const LAC_BOURGET_POLYGON = [
  [45.803, 5.833],
  [45.785, 5.852],
  [45.745, 5.862],
  [45.702, 5.882],
  [45.654, 5.867],
  [45.652, 5.844],
  [45.688, 5.842],
  [45.735, 5.835],
  [45.778, 5.822]
];

const AIX_ROUTES = [
  {
    id: 'aix-chautagne',
    source: 'Aix Riviera Cyclos',
    name: 'Plaine de Chautagne & Marais de Lavours',
    sector: 'Nord Lac du Bourget • Ruffieux • Culoz',
    openRunnerQuery: 'Chautagne Lavours Aix-les-Bains',
    distanceKm: 58.0,
    elevationM: 280,
    maxEle: 265,
    recommendedTypes: ['endurance_z2', 'test_ftp', 'recup_velocite'],
    coachNote:
      'Parcours plat sans coupure par la baie de Grésine et la digue de Chautagne : idéal pour rester sous ton SV1 (163 bpm) entre 95 et 118 W ou réaliser un test FTP.',
    climbs: [],
    coords: [
      [45.692, 5.895],
      [45.738, 5.885],
      [45.782, 5.872],
      [45.824, 5.855],
      [45.852, 5.836],
      [45.848, 5.792],
      [45.818, 5.805],
      [45.805, 5.838],
      [45.762, 5.868],
      [45.692, 5.895]
    ],
    profile: [
      { km: 0, ele: 235 },
      { km: 10, ele: 245 },
      { km: 20, ele: 262 },
      { km: 32, ele: 238 },
      { km: 45, ele: 248 },
      { km: 58, ele: 235 }
    ]
  },
  {
    id: 'aix-bellevia',
    source: 'Voie Verte 73',
    name: 'La Belle Via — Voie Verte Sud Lac du Bourget',
    sector: 'Grand Port • Mottets • Bourget-du-Lac',
    openRunnerQuery: 'Belle Via Bourget-du-Lac Aix-les-Bains',
    distanceKm: 34.0,
    elevationM: 150,
    maxEle: 275,
    recommendedTypes: ['recup_velocite', 'endurance_z2'],
    coachNote:
      'Terrain sécurisé sans feux pour tes exercices de vélocité (5 × 30s à 105–110 tr/min) et tes récupérations actives.',
    climbs: [],
    coords: [
      [45.692, 5.895],
      [45.672, 5.889],
      [45.651, 5.864],
      [45.622, 5.878],
      [45.648, 5.858],
      [45.675, 5.885],
      [45.692, 5.895]
    ],
    profile: [
      { km: 0, ele: 235 },
      { km: 9, ele: 238 },
      { km: 18, ele: 268 },
      { km: 26, ele: 250 },
      { km: 34, ele: 235 }
    ]
  },
  {
    id: 'aix-balcons',
    source: 'Classique Grimpeur Aix',
    name: 'Balcons d’Aix : Mouxy – Pugny-Chatenod – Trévignin',
    sector: 'Premiers contreforts du Revard',
    openRunnerQuery: 'Mouxy Pugny Trevignin Aix-les-Bains',
    distanceKm: 32.0,
    elevationM: 640,
    maxEle: 735,
    recommendedTypes: ['force_ss', 'pma_vo2'],
    coachNote:
      'Pente régulière à 5,8 % dès la sortie d’Aix : parfait pour tes blocs de Force à 60 rpm en Sweet Spot (143–152 W) ou tes séries PMA 4 × 3 min.',
    climbs: [
      { name: 'Mouxy → Pugny → Trévignin', startKm: 2.5, lengthKm: 7.4, avgGrade: 5.9 }
    ],
    coords: [
      [45.692, 5.912],
      [45.681, 5.936],
      [45.696, 5.955],
      [45.716, 5.953],
      [45.732, 5.942],
      [45.724, 5.921],
      [45.692, 5.912]
    ],
    profile: [
      { km: 0, ele: 255 },
      { km: 2.5, ele: 285 },
      { km: 6.2, ele: 505 },
      { km: 9.9, ele: 725 },
      { km: 20, ele: 490 },
      { km: 32, ele: 255 }
    ]
  },
  {
    id: 'aix-st-offenge',
    source: 'Aix Riviera Cyclos',
    name: 'Boucle de l’Albanais, Cusy & Saint-Offenge',
    sector: 'Grésy-sur-Aix • Cusy • Saint-Offenge',
    openRunnerQuery: 'Albanais Cusy Saint-Offenge Aix-les-Bains',
    distanceKm: 52.0,
    elevationM: 780,
    maxEle: 660,
    recommendedTypes: ['force_ss', 'seuil_durabilite', 'endurance_z2'],
    coachNote:
      'Succession de bosses de 10 à 15 min très proche du profil des événements BCF Lyon.',
    climbs: [
      { name: 'Côte de Cusy', startKm: 24.0, lengthKm: 4.8, avgGrade: 5.4 },
      { name: 'Rampe de Saint-Offenge', startKm: 35.5, lengthKm: 3.6, avgGrade: 6.1 }
    ],
    coords: [
      [45.692, 5.912],
      [45.724, 5.924],
      [45.758, 5.962],
      [45.768, 6.026],
      [45.736, 6.004],
      [45.718, 5.958],
      [45.692, 5.912]
    ],
    profile: [
      { km: 0, ele: 255 },
      { km: 14, ele: 375 },
      { km: 24, ele: 380 },
      { km: 28.8, ele: 640 },
      { km: 35.5, ele: 510 },
      { km: 39.1, ele: 660 },
      { km: 52, ele: 255 }
    ]
  },
  {
    id: 'aix-lac-chat',
    source: 'Grand Tour Savoie',
    name: 'Tour du Lac du Bourget par le Col du Chat',
    sector: 'Bourdeau • Col du Chat (638 m) • Chindrieux',
    openRunnerQuery: 'Tour du Lac du Bourget Col du Chat',
    distanceKm: 64.0,
    elevationM: 820,
    maxEle: 638,
    recommendedTypes: ['endurance_z2', 'seuil_durabilite'],
    coachNote:
      'La grande boucle locale praticable presque toute l’année (alt. max 638 m). Monte le Col du Chat au Sweet Spot puis rentre souple par Chindrieux.',
    climbs: [
      { name: 'Col du Chat (depuis Bourdeau)', startKm: 15.0, lengthKm: 6.8, avgGrade: 5.8 }
    ],
    coords: [
      [45.692, 5.895],
      [45.651, 5.862],
      [45.685, 5.854],
      [45.701, 5.826],
      [45.748, 5.808],
      [45.798, 5.822],
      [45.822, 5.852],
      [45.772, 5.876],
      [45.735, 5.886],
      [45.692, 5.895]
    ],
    profile: [
      { km: 0, ele: 240 },
      { km: 15, ele: 245 },
      { km: 21.8, ele: 638 },
      { km: 34, ele: 255 },
      { km: 41, ele: 385 },
      { km: 64, ele: 240 }
    ]
  },
  {
    id: 'aix-chambotte-sapenay',
    source: 'Spécifique Montagne BCF',
    name: 'Enchaînement Col de la Chambotte & Col du Sapenay',
    sector: 'Brison • Chambotte • Chindrieux • Cessens',
    openRunnerQuery: 'Col de la Chambotte Col du Sapenay Aix-les-Bains',
    distanceKm: 56.0,
    elevationM: 1120,
    maxEle: 897,
    recommendedTypes: ['seuil_durabilite', 'pma_vo2'],
    coachNote:
      'Séance test de durabilité au printemps : tenir ton Seuil dans le Sapenay après avoir franchi la Chambotte.',
    climbs: [
      { name: 'Col de la Chambotte', startKm: 13.0, lengthKm: 5.4, avgGrade: 6.4 },
      { name: 'Col du Sapenay', startKm: 28.0, lengthKm: 7.2, avgGrade: 8.5 }
    ],
    coords: [
      [45.692, 5.895],
      [45.738, 5.885],
      [45.778, 5.882],
      [45.814, 5.856],
      [45.812, 5.898],
      [45.768, 5.918],
      [45.724, 5.916],
      [45.692, 5.895]
    ],
    profile: [
      { km: 0, ele: 240 },
      { km: 13, ele: 310 },
      { km: 18.4, ele: 654 },
      { km: 28, ele: 280 },
      { km: 35.2, ele: 897 },
      { km: 56, ele: 240 }
    ]
  }
];

const AIX_CLIMBS = {
  chat: {
    id: 'chat',
    name: 'Col du Chat (Bourdeau)',
    lengthKm: 6.8,
    avgGrade: 5.8,
    elevGain: 395,
    gearAdvice: '35×28 ou 35×32 sur ta cassette Rival 10-36 (~82 rpm)'
  },
  chambotte: {
    id: 'chambotte',
    name: 'Col de la Chambotte',
    lengthKm: 5.2,
    avgGrade: 7.1,
    elevGain: 370,
    gearAdvice: '35×32 sur ton SRAM Rival AXS 12v pour rester fluide'
  },
  revard: {
    id: 'revard',
    name: 'Mont Revard (depuis Aix)',
    lengthKm: 18.8,
    avgGrade: 6.2,
    elevGain: 1170,
    gearAdvice: '35×28 à 35×32 — montée régulière au Sweet Spot'
  },
  mont_du_chat: {
    id: 'mont_du_chat',
    name: 'Relais du Mont du Chat',
    lengthKm: 13.4,
    avgGrade: 9.4,
    elevGain: 1260,
    gearAdvice: '35×36 indispensable sur ta XG-1250 (~66 rpm à 58 kg)'
  }
};

// ============================================================================
// FONCTIONS MÉTIER (HASH STABLE, PARSEURS CSV & GPX, SIMULATEUR)
// ============================================================================
const formatHoursMin = (totalMinutes) => {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h === 0 ? `${m} min` : `${h}h${String(m).padStart(2, '0')}`;
};

const computeStateHash = (payload) => {
  const acts = (payload.activities || []).slice(0, 250).map((a) => ({
    i: a.id,
    d: a.date,
    t: a.title,
    m: Number(a.durationMin) || 0,
    km: Number(a.distanceKm) || 0,
    el: Number(a.elevM) || 0,
    np: Number(a.np) || 0,
    hr: Number(a.avgHr) || 0,
    w: a.workoutType || 'endurance_z2'
  }));
  const gpx = (payload.customGpxRoutes || []).slice(0, 20).map((r) => r.id);
  return JSON.stringify({
    ftp: Number(payload.ftp) || 162,
    ftpGoal: Number(payload.ftpGoal) || 185,
    pma: Number(payload.pma) || 235,
    weight: Number(payload.weight) || 58,
    fcMax: Number(payload.fcMax) || 193,
    weeklyRhythm: Number(payload.weeklyRhythm) || 3,
    purgeBeforeDate: String(payload.purgeBeforeDate || '2026-03-01'),
    selectedRouteId: String(payload.selectedRouteId || 'aix-chautagne'),
    orIds: payload.openRunnerIds || {},
    acts,
    done: payload.completedSessions || {},
    hist: payload.ftpHistory || [],
    gpx
  });
};

const inferWorkoutCategory = (act, currentFtp = 162) => {
  const dur = Number(act.durationMin) || 0;
  const titleLower = String(act.title || '').toLowerCase();
  const np = Number(act.np) || 0;
  const hr = Number(act.avgHr) || 0;
  const ratio = currentFtp > 0 && np > 0 ? np / currentFtp : 0;

  if (
    titleLower.includes('vélotaf') ||
    titleLower.includes('velotaf') ||
    titleLower.includes('trajet') ||
    titleLower.includes('commute') ||
    (dur >= 13 && dur <= 26)
  ) {
    return 'velotaf';
  }
  if (titleLower.includes('ftp') || titleLower.includes('test')) return 'test_ftp';
  if (
    titleLower.includes('pma') ||
    titleLower.includes('30/30') ||
    titleLower.includes('40/20') ||
    ratio >= 1.03 ||
    hr >= 177
  ) {
    return 'pma_vo2';
  }
  if (
    titleLower.includes('seuil') ||
    titleLower.includes('bcf') ||
    (ratio >= 0.93 && dur >= 50) ||
    hr >= 171
  ) {
    return 'seuil_durabilite';
  }
  if (
    titleLower.includes('sweet') ||
    titleLower.includes('force') ||
    (ratio >= 0.83 && ratio < 0.94) ||
    (hr >= 162 && hr < 171)
  ) {
    return 'force_ss';
  }
  if (
    titleLower.includes('récup') ||
    titleLower.includes('recup') ||
    (dur <= 52 && (ratio > 0 ? ratio < 0.63 : hr > 0 && hr < 134))
  ) {
    return 'recup_velocite';
  }
  return 'endurance_z2';
};

const estimateClimbMinutesAtWatts = (
  lengthKm,
  avgGradePct,
  watts,
  riderKg,
  bikeKg = 8.4
) => {
  const distM = Math.max(100, Number(lengthKm) * 1000);
  const grade = Math.max(0.01, Number(avgGradePct) / 100);
  const totalMass = Math.max(40, Number(riderKg)) + bikeKg;
  const targetW = Math.max(70, Number(watts)) * 0.975;
  let low = 1.0;
  let high = 14.0;
  for (let i = 0; i < 28; i++) {
    const mid = (low + high) / 2;
    const pReq =
      totalMass * 9.81 * (grade + 0.0042) * mid + 0.5 * 1.18 * 0.32 * mid * mid * mid;
    if (pReq > targetW) high = mid;
    else low = mid;
  }
  return Number((distM / ((low + high) / 2) / 60).toFixed(1));
};

const parseGarminCsvText = (rawText, currentFtp = 162) => {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return { activities: [] };

  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed);
      if (json && Array.isArray(json.activities)) {
        return { isBackupJson: true, payload: json };
      }
    } catch (e) {
      // Continuer en CSV
    }
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { activities: [] };

  const headerLine = lines[0];
  const delimiter =
    (headerLine.match(/;/g) || []).length > (headerLine.match(/,/g) || []).length
      ? ';'
      : ',';

  const splitRow = (row) => {
    const cols = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') inQ = !inQ;
      else if (ch === delimiter && !inQ) {
        cols.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    cols.push(cur.trim());
    return cols.map((c) => c.replace(/^"|"$/g, '').trim());
  };

  const headers = splitRow(headerLine).map((h) =>
    h
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  );

  const findCol = (kws) => headers.findIndex((h) => kws.some((kw) => h.includes(kw)));
  const idxType = findCol(['type d', 'activity type', 'sport']);
  const idxDate = findCol(['date']);
  const idxTitle = findCol(['titre', 'title', 'nom']);
  const idxDist = findCol(['distance']);
  const idxTime = findCol(['duree', 'temps', 'time', 'moving time']);
  const idxHr = findCol(['fc moy', 'frequence cardiaque moyenne', 'avg hr', 'average hr']);
  const idxNp = findCol(['normalized power', 'np', 'puissance normalisee']);
  const idxAvgPow = findCol(['puissance moy', 'avg power', 'average power']);
  const idxElev = findCol(['ascension totale', 'denivele', 'total ascent', 'elev gain']);

  const parseNum = (val) => {
    if (!val || val === '--') return 0;
    const str = String(val).trim().replace(/\s/g, '');
    const normalized =
      str.includes(',') && str.includes('.')
        ? str.replace(/\./g, '').replace(',', '.')
        : str.replace(',', '.');
    const cleaned = normalized.replace(/[^0-9.-]/g, '');
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : 0;
  };

  const parseDurMin = (val) => {
    if (!val || val === '--') return 0;
    const parts = String(val).trim().split(':');
    if (parts.length === 3) {
      return Math.round(
        (parseFloat(parts[0]) || 0) * 60 +
          (parseFloat(parts[1]) || 0) +
          (parseFloat(parts[2]) || 0) / 60
      );
    }
    if (parts.length === 2) {
      return Math.round((parseFloat(parts[0]) || 0) + (parseFloat(parts[1]) || 0) / 60);
    }
    return Math.round(parseNum(val));
  };

  const parsed = [];
  for (let i = 1; i < lines.length; i++) {
    const row = splitRow(lines[i]);
    if (row.length < 3) continue;

    const typeStr = idxType >= 0 ? String(row[idxType] || '').toLowerCase() : 'cyclisme';
    const isBike =
      idxType < 0 ||
      typeStr.includes('cycl') ||
      typeStr.includes('velo') ||
      typeStr.includes('vélo') ||
      typeStr.includes('route') ||
      typeStr.includes('home') ||
      typeStr.includes('virtual') ||
      typeStr.includes('indoor') ||
      typeStr.includes('road') ||
      typeStr.includes('gravel') ||
      typeStr.includes('vtt');

    if (!isBike) continue;

    const rawDate = idxDate >= 0 ? String(row[idxDate] || '') : '';
    let isoDate = rawDate.slice(0, 10);
    const frMatch = rawDate.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (frMatch) isoDate = `${frMatch[3]}-${frMatch[2]}-${frMatch[1]}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      const dt = new Date(rawDate);
      if (!Number.isNaN(dt.getTime())) isoDate = dt.toISOString().slice(0, 10);
      else continue;
    }

    const durationMin = idxTime >= 0 ? parseDurMin(row[idxTime]) : 0;
    if (durationMin <= 3) continue;

    const draft = {
      id: `csv-${isoDate}-${i}-${durationMin}`,
      date: isoDate,
      title: idxTitle >= 0 && row[idxTitle] ? row[idxTitle] : `Sortie vélo ${isoDate}`,
      durationMin,
      distanceKm: Number((idxDist >= 0 ? parseNum(row[idxDist]) : 0).toFixed(1)),
      avgHr: Math.round(idxHr >= 0 ? parseNum(row[idxHr]) : 0),
      np: Math.round(
        (idxNp >= 0 ? parseNum(row[idxNp]) : 0) ||
          (idxAvgPow >= 0 ? parseNum(row[idxAvgPow]) : 0)
      ),
      elevM: Math.round(idxElev >= 0 ? parseNum(row[idxElev]) : 0)
    };
    draft.workoutType = inferWorkoutCategory(draft, currentFtp);
    parsed.push(draft);
  }

  parsed.sort((a, b) => (a.date < b.date ? 1 : -1));
  return { activities: parsed };
};

const LOCAL_STORAGE_KEY = 'bcf_lyon_2027_standalone_v6';
const GH_SYNC_STORAGE_KEY = 'bcf_lyon_2027_gh_sync_v1';

const GITHUB_STARTER_FILES = [
  {
    id: 'pkg',
    path: 'package.json',
    downloadName: 'package.json',
    desc: 'Liste des librairies (React, Recharts, Lucide, Firebase)',
    content: [
      '{',
      '  "name": "bcf-lyon-2027-dashboard",',
      '  "private": true,',
      '  "version": "1.0.0",',
      '  "type": "module",',
      '  "scripts": {',
      '    "dev": "vite",',
      '    "build": "vite build",',
      '    "preview": "vite preview"',
      '  },',
      '  "dependencies": {',
      '    "firebase": "^10.12.0",',
      '    "lucide-react": "^0.400.0",',
      '    "react": "^18.3.1",',
      '    "react-dom": "^18.3.1",',
      '    "recharts": "^2.12.7"',
      '  },',
      '  "devDependencies": {',
      '    "@vitejs/plugin-react": "^4.3.1",',
      '    "vite": "^5.4.0"',
      '  }',
      '}'
    ].join('\n')
  },
  {
    id: 'html',
    path: 'index.html',
    downloadName: 'index.html',
    desc: 'Page principale avec le design Tailwind CSS préchargé',
    content: [
      '<!DOCTYPE html>',
      '<html lang="fr">',
      '  <head>',
      '    <meta charset="UTF-8" />',
      '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
      '    <title>BCF Lyon 2027 — Performance & Plaisir Lab</title>',
      '    <script src="https://cdn.tailwindcss.com"></script>',
      '  </head>',
      '  <body class="bg-slate-950 text-slate-100">',
      '    <div id="root"></div>',
      '    <script type="module" src="/src/main.jsx"></script>',
      '  </body>',
      '</html>'
    ].join('\n')
  },
  {
    id: 'vite',
    path: 'vite.config.js',
    downloadName: 'vite.config.js',
    desc: 'Configuration compatible GitHub Pages (chemins relatifs)',
    content: [
      "import { defineConfig } from 'vite';",
      "import react from '@vitejs/plugin-react';",
      '',
      'export default defineConfig({',
      '  plugins: [react()],',
      "  base: './'",
      '});'
    ].join('\n')
  },
  {
    id: 'main',
    path: 'src/main.jsx',
    downloadName: 'main.jsx',
    desc: 'Point d’entrée qui charge ton fichier src/App.jsx',
    content: [
      "import React from 'react';",
      "import ReactDOM from 'react-dom/client';",
      "import App from './App.jsx';",
      '',
      "ReactDOM.createRoot(document.getElementById('root')).render(",
      '  <React.StrictMode>',
      '    <App />',
      '  </React.StrictMode>',
      ');'
    ].join('\n')
  },
  {
    id: 'workflow',
    path: '.github/workflows/deploy.yml',
    downloadName: 'deploy.yml',
    desc: 'Publication auto GitHub Pages (anti-404 + rangement auto de src/)',
    content: [
      'name: Deploy to GitHub Pages',
      'on:',
      '  push:',
      '    branches: [main, master]',
      '  workflow_dispatch:',
      'permissions:',
      '  contents: read',
      '  pages: write',
      '  id-token: write',
      'concurrency:',
      '  group: pages',
      '  cancel-in-progress: true',
      'jobs:',
      '  build-and-deploy:',
      '    runs-on: ubuntu-latest',
      '    environment:',
      '      name: github-pages',
      '      url: ${{ steps.deployment.outputs.page_url }}',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '      - uses: actions/setup-node@v4',
      '        with:',
      '          node-version: 20',
      '      - name: Verification arborescence src',
      '        run: |',
      '          mkdir -p src',
      '          if [ ! -f src/main.jsx ] && [ -f main.jsx ]; then cp main.jsx src/main.jsx; fi',
      '          if [ ! -f src/App.jsx ]; then',
      '            for f in App.jsx App.tsx bcf*.jsx bcf*.tsx *.tsx; do',
      '              if [ -f "$f" ] && [ "$f" != "main.jsx" ]; then',
      '                cp "$f" src/App.jsx',
      '                break',
      '              fi',
      '            done',
      '          fi',
      '      - run: npm install',
      '      - run: npm run build && cp dist/index.html dist/404.html',
      '      - uses: actions/configure-pages@v5',
      '      - uses: actions/upload-pages-artifact@v3',
      '        with:',
      '          path: ./dist',
      '      - id: deployment',
      '        uses: actions/deploy-pages@v4'
    ].join('\n')
  }
];

const mergeActivitiesList = (existingList = [], incomingList = []) => {
  const merged = [...existingList];
  let addedCount = 0;
  let skippedCount = 0;

  incomingList.forEach((inc) => {
    const isDuplicate = merged.some(
      (ex) =>
        ex.date === inc.date &&
        Math.abs((Number(ex.durationMin) || 0) - (Number(inc.durationMin) || 0)) <= 2 &&
        Math.abs((Number(ex.distanceKm) || 0) - (Number(inc.distanceKm) || 0)) <= 1.5
    );
    if (isDuplicate) {
      skippedCount += 1;
    } else {
      merged.push(inc);
      addedCount += 1;
    }
  });

  merged.sort((a, b) => (a.date < b.date ? 1 : -1));
  return { merged, addedCount, skippedCount };
};

const parseTcxXml = (xmlText, fileName = 'Sortie.tcx', currentFtp = 162) => {
  const parser = new DOMParser();
  const xml = parser.parseFromString(xmlText, 'text/xml');
  const allNodes = Array.from(xml.getElementsByTagName('*'));

  const activityNode = allNodes.find((n) => n.localName === 'Activity');
  if (!activityNode) return null;

  const sportAttr = String(activityNode.getAttribute('Sport') || '').toLowerCase();
  if (sportAttr.includes('run') || sportAttr.includes('swim')) return null;

  const idNode = allNodes.find((n) => n.localName === 'Id' && n.textContent);
  const notesNode = allNodes.find((n) => n.localName === 'Notes' && n.textContent);

  const laps = allNodes.filter((n) => n.localName === 'Lap');
  let rawIso = idNode ? idNode.textContent.trim() : '';
  if (!rawIso && laps.length > 0) {
    rawIso = String(laps[0].getAttribute('StartTime') || '').trim();
  }
  const isoDate = /^\d{4}-\d{2}-\d{2}/.test(rawIso)
    ? rawIso.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  let totalSec = 0;
  let totalDistM = 0;
  let weightedHrSum = 0;
  let hrDurSum = 0;
  let weightedLapWatts = 0;
  let wattsDurSum = 0;

  laps.forEach((lap) => {
    let lapSec = 0;
    let lapDist = 0;
    let lapHr = 0;
    Array.from(lap.children || []).forEach((ch) => {
      if (ch.localName === 'TotalTimeSeconds') {
        lapSec = parseFloat(ch.textContent) || 0;
      } else if (ch.localName === 'DistanceMeters') {
        lapDist = parseFloat(ch.textContent) || 0;
      } else if (ch.localName === 'AverageHeartRateBpm') {
        const v = Array.from(ch.getElementsByTagName('*')).find(
          (x) => x.localName === 'Value'
        );
        if (v) lapHr = parseFloat(v.textContent) || 0;
      }
    });
    const avgWNode = Array.from(lap.getElementsByTagName('*')).find(
      (x) => x.localName === 'AvgWatts'
    );
    const lapW = avgWNode ? parseFloat(avgWNode.textContent) || 0 : 0;

    totalSec += lapSec;
    totalDistM += lapDist;
    if (lapHr > 0 && lapSec > 0) {
      weightedHrSum += lapHr * lapSec;
      hrDurSum += lapSec;
    }
    if (lapW > 0 && lapSec > 0) {
      weightedLapWatts += lapW * lapSec;
      wattsDurSum += lapSec;
    }
  });

  const trackpoints = allNodes.filter((n) => n.localName === 'Trackpoint');
  const wattsSamples = [];
  const hrSamples = [];
  let maxTpDistM = 0;
  let elevGain = 0;
  let anchorEle = null;
  let firstTpMs = null;
  let lastTpMs = null;

  trackpoints.forEach((tp) => {
    const tpEls = Array.from(tp.getElementsByTagName('*'));
    for (let i = 0; i < tpEls.length; i++) {
      const el = tpEls[i];
      const ln = el.localName;
      if (ln === 'Time' && el.textContent) {
        const ms = Date.parse(el.textContent.trim());
        if (!Number.isNaN(ms)) {
          if (firstTpMs === null) firstTpMs = ms;
          lastTpMs = ms;
        }
      } else if (ln === 'DistanceMeters' && el.parentNode === tp) {
        const d = parseFloat(el.textContent) || 0;
        if (d > maxTpDistM) maxTpDistM = d;
      } else if (ln === 'AltitudeMeters') {
        const alt = parseFloat(el.textContent);
        if (Number.isFinite(alt)) {
          if (anchorEle === null) anchorEle = alt;
          else if (alt - anchorEle >= 2.5) {
            elevGain += alt - anchorEle;
            anchorEle = alt;
          } else if (anchorEle - alt >= 2.5) {
            anchorEle = alt;
          }
        }
      } else if (ln === 'HeartRateBpm') {
        const v = Array.from(el.getElementsByTagName('*')).find(
          (x) => x.localName === 'Value'
        );
        const hr = v ? parseFloat(v.textContent) : NaN;
        if (Number.isFinite(hr) && hr > 30) hrSamples.push(hr);
      } else if (ln === 'Watts') {
        const w = parseFloat(el.textContent);
        if (Number.isFinite(w) && w >= 0) wattsSamples.push(w);
      }
    }
  });

  if (totalSec <= 0 && firstTpMs !== null && lastTpMs !== null && lastTpMs > firstTpMs) {
    totalSec = (lastTpMs - firstTpMs) / 1000;
  }
  if (totalDistM <= 0 && maxTpDistM > 0) {
    totalDistM = maxTpDistM;
  }

  const durationMin = Math.round(totalSec / 60);
  if (durationMin < 3) return null;

  let computedNp = 0;
  if (wattsSamples.length >= 30) {
    let winSum = 0;
    let fourthSum = 0;
    let n30 = 0;
    for (let i = 0; i < wattsSamples.length; i++) {
      winSum += wattsSamples[i];
      if (i >= 30) winSum -= wattsSamples[i - 30];
      if (i >= 29) {
        const avg30 = winSum / 30;
        fourthSum += avg30 ** 4;
        n30 += 1;
      }
    }
    computedNp = n30 > 0 ? Math.round(fourthSum ** 0.25 / n30 ** 0.25) : 0;
  } else if (wattsSamples.length > 0) {
    computedNp = Math.round(
      wattsSamples.reduce((s, v) => s + v, 0) / wattsSamples.length
    );
  } else if (wattsDurSum > 0) {
    computedNp = Math.round(weightedLapWatts / wattsDurSum);
  }

  const avgHr =
    hrDurSum > 0
      ? Math.round(weightedHrSum / hrDurSum)
      : hrSamples.length > 0
      ? Math.round(hrSamples.reduce((s, v) => s + v, 0) / hrSamples.length)
      : 0;

  const cleanTitle =
    (notesNode && notesNode.textContent.trim()) ||
    fileName.replace(/\.tcx$/i, '').replace(/[_-]+/g, ' ').trim() ||
    `Sortie TCX ${isoDate}`;

  const draft = {
    id: `tcx-${isoDate}-${durationMin}-${Math.round(totalDistM)}`,
    date: isoDate,
    title: cleanTitle,
    durationMin,
    distanceKm: Number((totalDistM / 1000).toFixed(1)),
    avgHr,
    np: computedNp,
    elevM: Math.round(elevGain)
  };
  draft.workoutType = inferWorkoutCategory(draft, currentFtp);
  return draft;
};

const parseGpxXml = (xmlText, fileName = 'Trace.gpx') => {
  const parser = new DOMParser();
  const xml = parser.parseFromString(xmlText, 'text/xml');
  const nameNodes = xml.getElementsByTagName('name');
  const cleanName =
    (nameNodes.length > 0 &&
      nameNodes[0].textContent &&
      nameNodes[0].textContent.trim()) ||
    fileName.replace(/\.gpx$/i, '');

  let pts = Array.from(xml.getElementsByTagName('trkpt'));
  if (pts.length === 0) pts = Array.from(xml.getElementsByTagName('rtept'));
  if (pts.length < 5) return null;

  const haversineKm = (lat1, lon1, lat2, lon2) => {
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const rawPoints = [];
  let cumKm = 0;
  let prevLat = null;
  let prevLon = null;

  for (let i = 0; i < pts.length; i++) {
    const lat = parseFloat(pts[i].getAttribute('lat'));
    const lon = parseFloat(pts[i].getAttribute('lon'));
    const eleNodes = pts[i].getElementsByTagName('ele');
    const ele = eleNodes.length > 0 ? parseFloat(eleNodes[0].textContent) : 250;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (prevLat !== null) cumKm += haversineKm(prevLat, prevLon, lat, lon);
    prevLat = lat;
    prevLon = lon;
    rawPoints.push({
      km: cumKm,
      ele: Number.isFinite(ele) ? ele : 250,
      lat: Number(lat.toFixed(5)),
      lon: Number(lon.toFixed(5))
    });
  }

  if (rawPoints.length < 5 || cumKm < 0.5) return null;

  const stepKm = Math.max(0.3, cumKm / 100);
  const sampled = [];
  const sampledCoords = [];
  let nextKm = 0;
  for (let i = 0; i < rawPoints.length; i++) {
    if (rawPoints[i].km >= nextKm || i === rawPoints.length - 1) {
      sampled.push({
        km: Number(rawPoints[i].km.toFixed(1)),
        ele: Math.round(rawPoints[i].ele)
      });
      sampledCoords.push([rawPoints[i].lat, rawPoints[i].lon]);
      nextKm += stepKm;
    }
  }

  let elevationM = 0;
  let maxEle = 0;
  for (let i = 0; i < sampled.length; i++) {
    if (sampled[i].ele > maxEle) maxEle = sampled[i].ele;
    if (i > 0 && sampled[i].ele - sampled[i - 1].ele > 1.5) {
      elevationM += sampled[i].ele - sampled[i - 1].ele;
    }
  }

  const climbs = [];
  let cStart = null;
  for (let i = 1; i < sampled.length; i++) {
    const dk = sampled[i].km - sampled[i - 1].km;
    const de = sampled[i].ele - sampled[i - 1].ele;
    const grade = dk > 0.05 ? (de / (dk * 1000)) * 100 : 0;
    if (grade >= 3.0 && cStart === null) cStart = i - 1;
    else if ((grade < 1.2 || i === sampled.length - 1) && cStart !== null) {
      const endIdx = grade < 1.2 ? i - 1 : i;
      const lenKm = sampled[endIdx].km - sampled[cStart].km;
      const gainM = sampled[endIdx].ele - sampled[cStart].ele;
      const avgG = lenKm > 0.1 ? (gainM / (lenKm * 1000)) * 100 : 0;
      if (lenKm >= 0.8 && gainM >= 35 && avgG >= 3.4) {
        climbs.push({
          name: `Côte km ${sampled[cStart].km} → ${sampled[endIdx].km}`,
          startKm: sampled[cStart].km,
          lengthKm: Number(lenKm.toFixed(1)),
          avgGrade: Number(avgG.toFixed(1))
        });
      }
      cStart = null;
    }
  }

  const ratioD = cumKm > 0 ? elevationM / cumKm : 0;
  const recommendedTypes =
    ratioD < 9
      ? ['endurance_z2', 'recup_velocite', 'test_ftp']
      : ratioD < 17
      ? ['endurance_z2', 'force_ss', 'pma_vo2']
      : ['force_ss', 'seuil_durabilite', 'pma_vo2'];

  return {
    id: `gpx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    source: 'GPX Importé',
    isCustom: true,
    name: cleanName,
    openRunnerQuery: cleanName,
    sector: `Trace importée (${climbs.length} côte${climbs.length > 1 ? 's' : ''})`,
    distanceKm: Number(cumKm.toFixed(1)),
    elevationM: Math.round(elevationM),
    maxEle: Math.round(maxEle),
    recommendedTypes,
    coachNote:
      ratioD < 9
        ? 'Parcours roulant adapté à ton Endurance Z2 (< 163 bpm) ou à un test chronométré.'
        : `Parcours vallonné (${Math.round(ratioD)} m D+/km) idéal pour placer tes séries en bosse.`,
    climbs,
    coords: sampledCoords,
    profile: sampled
  };
};

const buildGpxFromRoute = (route) => {
  const coords =
    Array.isArray(route && route.coords) && route.coords.length >= 2
      ? route.coords
      : [
          [45.692, 5.895],
          [45.738, 5.885],
          [45.692, 5.895]
        ];
  const prof =
    Array.isArray(route && route.profile) && route.profile.length > 0
      ? route.profile
      : [{ km: 0, ele: 240 }];
  const safeName = String((route && route.name) || 'Parcours Aix-les-Bains')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const trkpts = coords
    .map((pt, idx) => {
      const pIdx = Math.min(
        prof.length - 1,
        Math.round((idx / Math.max(1, coords.length - 1)) * (prof.length - 1))
      );
      const ele =
        prof[pIdx] && Number.isFinite(prof[pIdx].ele) ? prof[pIdx].ele : 245;
      return `      <trkpt lat="${pt[0]}" lon="${pt[1]}"><ele>${ele}</ele></trkpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="BCF Lyon 2027 Lab - Aix-les-Bains" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${safeName}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
};

function RouteSvgMap({ route }) {
  const coords =
    Array.isArray(route && route.coords) && route.coords.length >= 2
      ? route.coords
      : [
          [45.692, 5.895],
          [45.738, 5.885],
          [45.692, 5.895]
        ];

  const firstLat = Number(coords[0][0]) || 45.692;
  const firstLon = Number(coords[0][1]) || 5.895;
  const nearAix =
    Math.abs(firstLat - 45.73) < 0.35 && Math.abs(firstLon - 5.9) < 0.45;

  const allPts = nearAix ? [...coords, ...LAC_BOURGET_POLYGON] : coords;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  allPts.forEach((pt) => {
    const la = Number(pt[0]);
    const lo = Number(pt[1]);
    if (Number.isFinite(la) && Number.isFinite(lo)) {
      if (la < minLat) minLat = la;
      if (la > maxLat) maxLat = la;
      if (lo < minLon) minLon = lo;
      if (lo > maxLon) maxLon = lo;
    }
  });

  if (!Number.isFinite(minLat) || !Number.isFinite(minLon)) {
    minLat = 45.64;
    maxLat = 45.85;
    minLon = 5.8;
    maxLon = 6.03;
  }

  const cosLat = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180)) || 0.7;
  const spanLat = Math.max(0.015, maxLat - minLat);
  const spanLon = Math.max(0.015, maxLon - minLon);

  const W = 460;
  const H = 230;
  const pad = 26;
  const scaleY = (H - pad * 2) / spanLat;
  const scaleX = (W - pad * 2) / (spanLon * cosLat);
  const scale = Math.min(scaleX, scaleY);

  const usedW = spanLon * cosLat * scale;
  const usedH = spanLat * scale;
  const offsetX = (W - usedW) / 2;
  const offsetY = (H - usedH) / 2;

  const project = (la, lo) => {
    const x = offsetX + (lo - minLon) * cosLat * scale;
    const y = H - (offsetY + (la - minLat) * scale);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  };

  const routePointsStr = coords
    .map((pt) =>
      project(Number(pt[0]) || firstLat, Number(pt[1]) || firstLon).join(',')
    )
    .join(' ');

  const lakePointsStr = nearAix
    ? LAC_BOURGET_POLYGON.map((pt) => project(pt[0], pt[1]).join(',')).join(' ')
    : '';

  const startXY = project(firstLat, firstLon);
  const midIdx = Math.floor(coords.length / 2);
  const midXY = project(
    Number(coords[midIdx][0]) || firstLat,
    Number(coords[midIdx][1]) || firstLon
  );
  const aixXY = project(45.692, 5.9);

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
      <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
        <span className="font-bold text-slate-300 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-emerald-400" />
          Aperçu Cartographique GPS ({coords.length} pts)
        </span>
        <span className="text-[10px] text-sky-300">
          {nearAix ? 'Secteur Lac du Bourget • Savoie' : 'Trace GPS personnalisée'}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-52 rounded-lg bg-slate-900/90 border border-slate-800/80"
      >
        <defs>
          <pattern id="gridAix" width="38" height="38" patternUnits="userSpaceOnUse">
            <path
              d="M 38 0 L 0 0 0 38"
              fill="none"
              stroke="#1e293b"
              strokeWidth="0.8"
            />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#gridAix)" />

        {nearAix && lakePointsStr && (
          <g>
            <polygon
              points={lakePointsStr}
              fill="#0ea5e9"
              fillOpacity="0.18"
              stroke="#38bdf8"
              strokeOpacity="0.45"
              strokeWidth="1.2"
            />
            <text
              x={aixXY[0] - 34}
              y={aixXY[1] - 18}
              fill="#38bdf8"
              fillOpacity="0.7"
              fontSize="9"
              fontWeight="bold"
            >
              Lac du Bourget
            </text>
          </g>
        )}

        <polyline
          points={routePointsStr}
          fill="none"
          stroke="#10b981"
          strokeOpacity="0.25"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points={routePointsStr}
          fill="none"
          stroke="#34d399"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <circle
          cx={midXY[0]}
          cy={midXY[1]}
          r="4"
          fill="#f59e0b"
          stroke="#020617"
          strokeWidth="1.5"
        />
        <circle
          cx={startXY[0]}
          cy={startXY[1]}
          r="5.5"
          fill="#10b981"
          stroke="#ffffff"
          strokeWidth="1.8"
        />
        <text
          x={Math.min(W - 85, startXY[0] + 8)}
          y={Math.max(16, startXY[1] + 4)}
          fill="#f8fafc"
          fontSize="10"
          fontWeight="bold"
        >
          Départ
        </text>

        <g transform={`translate(${W - 26}, 22)`}>
          <circle r="11" fill="#020617" fillOpacity="0.75" stroke="#334155" />
          <text
            x="0"
            y="3.5"
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="9"
            fontWeight="bold"
          >
            N
          </text>
        </g>
      </svg>
    </div>
  );
}

// ============================================================================
// PLAN D'ENTRAÎNEMENT ÉVOLUTIF 3:1 (BLOCS 1-2-3 × S1→S4) + GARMIN EDGE 840
// ============================================================================
const buildPlanData = (ftp, pma, rhythm) => {
  const w = (p) => Math.round(ftp * p);
  const wp = (p) => Math.round(pma * p);

  const z1L = w(0.48);
  const z1H = w(0.58);
  const fatL = w(0.58);
  const fatH = w(0.66);
  const z2L = w(0.62);
  const z2H = w(0.73);
  const ssL = w(0.88);
  const ssH = w(0.94);
  const thL = w(0.95);
  const thH = w(1.02);
  const pmaL = wp(0.86);
  const pmaH = wp(0.94);
  const pmaLgL = wp(0.82);
  const pmaLgH = wp(0.88);

  const phases = [
    {
      id: 'bloc-1',
      badge: 'BLOC 1 • FONDATION HIVER',
      title: 'Base Aérobie FatMax & Force Sous-Max',
      subtitle: 'Stabiliser l’endurance sous SV1 (163 bpm) et le couple en bosse à 60 rpm.',
      weeks: {
        S1: {
          label: 'S1 • Mise en route',
          sessions: [
            {
              id: 'b1-s1-q',
              slot: 1,
              title: 'Qualité : Force Sous-Max en Bosse (4 × 5 min @ 60 rpm)',
              workoutType: 'force_ss',
              duration: '1h10',
              tss: 68,
              location: 'Mode ERG (D100) ou Côte de Mouxy',
              routeId: 'aix-balcons',
              formula: `15' échauf. + 4 × (5 min @ ${ssL}–${ssH} W à 55–65 rpm / 3 min Z1) + 13' calme`,
              plain:
                'Grand braquet à basse cadence (60 tr/min) mais puissance contrôlée (Sweet Spot) pour renforcer tes fibres musculaires sans acidose.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2L} W (Puiss. 3s)`, sec: '85–90 tr/min' },
                { step: 'Répétition × 4 — Effort', dur: '05:00', target: `${ssL}–${ssH} W`, sec: 'Cadence 55–65 tr/min' },
                { step: 'Répétition × 4 — Récup', dur: '03:00', target: `${z1L}–${z1H} W`, sec: 'Souple 90 tr/min' },
                { step: 'Retour au calme', dur: '13:00', target: `${z1L}–${fatH} W`, sec: 'Relâchement' }
              ]
            },
            {
              id: 'b1-s1-r',
              slot: 3,
              title: 'Vélocité & Coordination (ton exemple 5 × 30s)',
              workoutType: 'recup_velocite',
              duration: '50 min',
              tss: 36,
              location: 'La Belle Via ou Mode ERG souple',
              routeId: 'aix-bellevia',
              formula: `10' échauf. + 5 × (30s @ 105–110 rpm / 3 min 30s FatMax @ ${fatL}–${fatH} W) + 15' calme`,
              plain:
                'Ce n’est pas un sprint en watts : garde une résistance légère (~100 W) et tourne les jambes très vite (105–110 tr/min) sans sautiller sur la selle.',
              garmin: [
                { step: 'Échauffement', dur: '10:00', target: `${z1L}–${fatH} W`, sec: '85–90 tr/min' },
                { step: 'Répétition × 5 — Vélo (30s)', dur: '00:30', target: `${fatL}–${fatH} W`, sec: 'Cible sec. : Cadence 105–110 tr/min' },
                { step: 'Répétition × 5 — Récup (3’30)', dur: '03:30', target: `${fatL}–${fatH} W`, sec: 'Cadence normale 85–90 tr/min' },
                { step: 'Retour au calme', dur: '15:00', target: `${z1L}–${z1H} W`, sec: 'Souple' }
              ]
            },
            {
              id: 'b1-s1-l',
              slot: 2,
              title: 'Sortie Longue Z2 Stricte — Plaine de Chautagne',
              workoutType: 'endurance_z2',
              duration: '2h00',
              tss: 98,
              location: 'Plaine de Chautagne',
              routeId: 'aix-chautagne',
              formula: `2h00 continues @ ${z2L}–${z2H} W • Plafond FC : 158 bpm (< SV1 163 bpm)`,
              plain:
                'Reste sous ton SV1 du CHU (163 bpm) pour maximiser la combustion des lipides (0,97 g/min).',
              garmin: [
                { step: 'Sortie Libre (sans bip)', dur: '2:00:00', target: `${z2L}–${z2H} W`, sec: 'Alerte FC haute réglée à 160 bpm sur l’Edge 840' }
              ]
            },
            {
              id: 'b1-s1-b',
              slot: 4,
              title: 'Bonus 4e séance : FatMax & 4 Sprints 8s',
              workoutType: 'recup_velocite',
              duration: '45 min',
              tss: 34,
              location: 'Belle Via ou Mode Libre D100',
              routeId: 'aix-bellevia',
              formula: `35' FatMax @ ${fatL}–${fatH} W + 4 × (sprint 8s / 2'20 Z1)`,
              plain: 'Tonicité neuromusculaire sans fatigue lactique.',
              garmin: [
                { step: 'Sortie Libre', dur: '45:00', target: `${fatL}–${fatH} W`, sec: '4 sprints courts de 8s en fin de séance' }
              ]
            }
          ]
        },
        S2: {
          label: 'S2 • Progression',
          sessions: [
            {
              id: 'b1-s2-q',
              slot: 1,
              title: 'Qualité : Transfert Force → Vélocité (3 × 8 min)',
              workoutType: 'force_ss',
              duration: '1h15',
              tss: 76,
              location: 'Mode ERG (D100) ou Mouxy → Pugny',
              routeId: 'aix-balcons',
              formula: `15' Z1 + 3 × (6 min @ ${ssL}–${ssH} W à 60 rpm + 2 min @ ${ssL} W à 95 rpm / 4' Z1) + 12' calme`,
              plain: 'Convertir le couple musculaire en coup de pédale fluide.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2L} W`, sec: '85 rpm' },
                { step: 'Répétition × 3 — Force + Vélocité', dur: '08:00', target: `${ssL}–${ssH} W`, sec: '6 min @ 60 rpm puis 2 min @ 95 rpm' },
                { step: 'Répétition × 3 — Récup', dur: '04:00', target: `${z1L}–${z1H} W`, sec: 'Souple' },
                { step: 'Retour au calme', dur: '12:00', target: `${z1L}–${fatH} W`, sec: 'Détente' }
              ]
            },
            {
              id: 'b1-s2-r',
              slot: 3,
              title: 'Escalier de Cadence (55 min)',
              workoutType: 'recup_velocite',
              duration: '55 min',
              tss: 40,
              location: 'Mode ERG ou Belle Via',
              routeId: 'aix-bellevia',
              formula: `12' Z1 + 4 × (1' @ 95 rpm + 1' @ 105 rpm + 30s @ 112 rpm / 2'30 Z1) + 15' FatMax`,
              plain: 'Fluidité articulaire à haute cadence.',
              garmin: [
                { step: 'Échauffement', dur: '12:00', target: `${z1L}–${fatH} W`, sec: '85 rpm' },
                { step: 'Répétition × 4 — Escalier', dur: '02:30', target: `${fatL}–${z2L} W`, sec: '95 → 105 → 112 rpm' },
                { step: 'Répétition × 4 — Récup', dur: '02:30', target: `${z1L}–${z1H} W`, sec: '85 rpm' },
                { step: 'Retour FatMax', dur: '15:00', target: `${fatL}–${fatH} W`, sec: 'Souple' }
              ]
            },
            {
              id: 'b1-s2-l',
              slot: 2,
              title: 'Sortie Longue Z2 sans dérive FC (2h15)',
              workoutType: 'endurance_z2',
              duration: '2h15',
              tss: 112,
              location: 'Chautagne & Marais de Lavours',
              routeId: 'aix-chautagne',
              formula: `2h15 @ ${z2L}–${z2H} W (< 158 bpm)`,
              plain: 'Vérifier que ta FC ne dérive pas de plus de 5 % sur la 2e heure.',
              garmin: [
                { step: 'Sortie Libre + Lap à 1h', dur: '2:15:00', target: `${z2L}–${z2H} W`, sec: 'Hydratation 500 mL/h' }
              ]
            },
            {
              id: 'b1-s2-b',
              slot: 4,
              title: 'Bonus 4e séance : Récupération Z1 (45 min)',
              workoutType: 'recup_velocite',
              duration: '45 min',
              tss: 28,
              location: 'Mode ERG ou Belle Via',
              routeId: 'aix-bellevia',
              formula: `45 min @ ${z1L}–${fatL} W (< 135 bpm)`,
              plain: 'Récupération active.',
              garmin: [
                { step: 'Continu Z1', dur: '45:00', target: `${z1L}–${fatL} W`, sec: '90 rpm' }
              ]
            }
          ]
        },
        S3: {
          label: 'S3 • Pic de bloc',
          sessions: [
            {
              id: 'b1-s3-q',
              slot: 1,
              title: 'Qualité : Sweet Spot Vallonné (2 × 14 min)',
              workoutType: 'force_ss',
              duration: '1h20',
              tss: 84,
              location: 'Mode ERG ou Albanais / St-Offenge',
              routeId: 'aix-st-offenge',
              formula: `15' Z1 + 2 × (14 min @ ${ssL}–${ssH} W / 5 min Z1) + 17' Z2`,
              plain: '28 minutes sous le seuil pour élever ta FTP sans fatigue excessive.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2L} W`, sec: '88 rpm' },
                { step: 'Répétition × 2 — Sweet Spot', dur: '14:00', target: `${ssL}–${ssH} W`, sec: 'Régulier assis' },
                { step: 'Répétition × 2 — Récup', dur: '05:00', target: `${z1L}–${z1H} W`, sec: 'Souple' },
                { step: 'Retour Z2', dur: '17:00', target: `${fatL}–${z2H} W`, sec: 'FC < 160 bpm' }
              ]
            },
            {
              id: 'b1-s3-r',
              slot: 3,
              title: 'Rappel PMA Court (10 × 30s / 30s)',
              workoutType: 'pma_vo2',
              duration: '55 min',
              tss: 54,
              location: 'Mode ERG (D100)',
              routeId: 'aix-balcons',
              formula: `15' échauf. + 10 × (30s @ ${pmaL}–${pmaH} W / 30s @ ${z1L} W) + 25' FatMax`,
              plain: 'Entretenir la cylindrée VO2max avant le Bloc 2.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2H} W`, sec: '90 rpm' },
                { step: 'Répétition × 10 — 30s/30s', dur: '01:00', target: `30s @ ${pmaL}–${pmaH} W / 30s @ ${z1L} W`, sec: '95–100 rpm' },
                { step: 'Retour FatMax', dur: '25:00', target: `${fatL}–${fatH} W`, sec: 'FC < 145 bpm' }
              ]
            },
            {
              id: 'b1-s3-l',
              slot: 2,
              title: 'Sortie Longue Tour du Lac du Bourget (2h30)',
              workoutType: 'endurance_z2',
              duration: '2h30',
              tss: 126,
              location: 'Tour du Lac par Col du Chat',
              routeId: 'aix-lac-chat',
              formula: `2h30 @ ${z2L}–${z2H} W (Col du Chat plafonné à ${ssL} W)`,
              plain: 'Volume pic du Bloc 1 en lissant l’effort dans le Col du Chat.',
              garmin: [
                { step: 'Sortie Libre GPX', dur: '2:30:00', target: `Plat ${z2L}–${z2H} W • Bosse max ${ssL} W`, sec: '40 g glucides/h' }
              ]
            },
            {
              id: 'b1-s3-b',
              slot: 4,
              title: 'Bonus 4e séance : Souplesse Z1 (45 min)',
              workoutType: 'recup_velocite',
              duration: '45 min',
              tss: 28,
              location: 'Belle Via',
              routeId: 'aix-bellevia',
              formula: `45 min @ ${z1L}–${fatH} W`,
              plain: 'Assimilation.',
              garmin: [
                { step: 'Continu souple', dur: '45:00', target: `${z1L}–${fatH} W`, sec: '90 rpm' }
              ]
            }
          ]
        },
        S4: {
          label: 'S4 • Assimilation (-30 %)',
          sessions: [
            {
              id: 'b1-s4-q',
              slot: 1,
              title: 'Rappel Sweet Spot Court (2 × 8 min)',
              workoutType: 'force_ss',
              duration: '55 min',
              tss: 52,
              location: 'Mode ERG (D100)',
              routeId: 'aix-balcons',
              formula: `15' Z1 + 2 × (8 min @ ${ssL}–${ssH} W / 4 min Z1) + 16' Z1`,
              plain: 'Semaine allégée indispensable pour surcompenser.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2L} W`, sec: '88 rpm' },
                { step: 'Répétition × 2 — 8 min SS', dur: '08:00', target: `${ssL}–${ssH} W`, sec: 'Récup 4 min Z1' },
                { step: 'Retour calme', dur: '16:00', target: `${z1L}–${fatH} W`, sec: 'Facile' }
              ]
            },
            {
              id: 'b1-s4-r',
              slot: 3,
              title: 'Sortie Plaisir Bord du Lac (45 min)',
              workoutType: 'recup_velocite',
              duration: '45 min',
              tss: 28,
              location: 'La Belle Via',
              routeId: 'aix-bellevia',
              formula: `45 min libres < 140 bpm`,
              plain: 'Plaisir sans montre.',
              garmin: [
                { step: 'Sortie Libre', dur: '45:00', target: 'FC < 140 bpm', sec: 'Détente' }
              ]
            },
            {
              id: 'b1-s4-l',
              slot: 2,
              title: 'Endurance Souple Chautagne (1h35)',
              workoutType: 'endurance_z2',
              duration: '1h35',
              tss: 72,
              location: 'Plaine de Chautagne',
              routeId: 'aix-chautagne',
              formula: `1h35 @ ${fatL}–${z2H} W (< 155 bpm)`,
              plain: 'Recharger les réserves avant le cycle PMA.',
              garmin: [
                { step: 'Sortie Libre Z2', dur: '1:35:00', target: `${fatL}–${z2H} W`, sec: 'Aisance totale' }
              ]
            }
          ]
        }
      }
    },
    {
      id: 'bloc-2',
      badge: 'BLOC 2 • PLAFOND VO2MAX',
      title: 'Développement PMA / VO2max & Test FTP',
      subtitle: 'Ton SV2 CHU est à 97 % de ta VO2max : monter la PMA est la clé n°1 pour débloquer ta FTP.',
      weeks: {
        S1: {
          label: 'S1 • PMA 30/30',
          sessions: [
            {
              id: 'b2-s1-q',
              slot: 1,
              title: 'Qualité : PMA 2 × [10 × (30s / 30s)]',
              workoutType: 'pma_vo2',
              duration: '1h05',
              tss: 74,
              location: 'Mode ERG (D100 — parfait sous les 600 W)',
              routeId: 'aix-balcons',
              formula: `15' échauf. + 2 × [10 × (30s @ ${pmaL}–${pmaH} W / 30s @ ${z1L} W)] (récup 5') + 15' calme`,
              plain: 'Régularité stricte de la 1re à la 20e répétition sans partir à 245 W.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2H} W`, sec: '90 rpm' },
                { step: '2 Séries de 10 × (30s / 30s)', dur: '25:00', target: `ON ${pmaL}–${pmaH} W / OFF ${z1L} W`, sec: '5:00 Z1 entre les 2 séries' },
                { step: 'Retour calme', dur: '15:00', target: `${z1L}–${fatH} W`, sec: 'Souple' }
              ]
            },
            {
              id: 'b2-s1-r',
              slot: 3,
              title: 'Récupération & Vélocité (50 min)',
              workoutType: 'recup_velocite',
              duration: '50 min',
              tss: 34,
              location: 'Belle Via ou ERG',
              routeId: 'aix-bellevia',
              formula: `50 min @ ${z1L}–${fatH} W + 4 × 20s à 108 rpm`,
              plain: 'Drainage post-PMA.',
              garmin: [
                { step: 'Continu Z1/FatMax', dur: '50:00', target: `${z1L}–${fatH} W`, sec: 'FC < 142 bpm' }
              ]
            },
            {
              id: 'b2-s1-l',
              slot: 2,
              title: 'Sortie Longue Z2 + 1 Bosse Sweet Spot (2h15)',
              workoutType: 'endurance_z2',
              duration: '2h15',
              tss: 116,
              location: 'Albanais / St-Offenge',
              routeId: 'aix-st-offenge',
              formula: `2h00 Z2 (${z2L}–${z2H} W) + 1 montée de 12 min @ ${ssL}–${ssH} W`,
              plain: 'Entretenir le Sweet Spot au sein du volume.',
              garmin: [
                { step: 'Sortie Libre + Lap en bosse', dur: '2:15:00', target: `Z2 ${z2L}–${z2H} W / Bosse ${ssL} W`, sec: 'Fluide' }
              ]
            }
          ]
        },
        S2: {
          label: 'S2 • PMA 40/20',
          sessions: [
            {
              id: 'b2-s2-q',
              slot: 1,
              title: 'Qualité : PMA Dense 2 × [8 × (40s / 20s)]',
              workoutType: 'pma_vo2',
              duration: '1h05',
              tss: 79,
              location: 'Mode ERG (D100)',
              routeId: 'aix-balcons',
              formula: `15' échauf. + 2 × [8 × (40s @ ${pmaLgL}–${pmaH} W / 20s @ ${z1L} W)] (récup 5') + 18' calme`,
              plain: 'Temps passé à VO2max accru grâce aux récupérations courtes de 20s.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2H} W`, sec: '90 rpm' },
                { step: '2 Séries de 8 × (40s / 20s)', dur: '21:00', target: `ON ${pmaLgL}–${pmaH} W / OFF ${z1L} W`, sec: '5:00 Z1 entre les 2 séries' },
                { step: 'Retour calme', dur: '18:00', target: `${z1L}–${fatH} W`, sec: 'Souple' }
              ]
            },
            {
              id: 'b2-s2-r',
              slot: 3,
              title: 'FatMax Pur (55 min)',
              workoutType: 'recup_velocite',
              duration: '55 min',
              tss: 38,
              location: 'Belle Via ou ERG',
              routeId: 'aix-bellevia',
              formula: `55 min @ ${fatL}–${fatH} W (~135–145 bpm)`,
              plain: 'Cœur de cible lipidique CHU.',
              garmin: [
                { step: 'Continu FatMax', dur: '55:00', target: `${fatL}–${fatH} W`, sec: '135–145 bpm' }
              ]
            },
            {
              id: 'b2-s2-l',
              slot: 2,
              title: 'Sortie Longue Z2 Pure Chautagne (2h30)',
              workoutType: 'endurance_z2',
              duration: '2h30',
              tss: 120,
              location: 'Plaine de Chautagne',
              routeId: 'aix-chautagne',
              formula: `2h30 @ ${z2L}–${z2H} W (< 158 bpm)`,
              plain: 'Polarisation 80/20 stricte.',
              garmin: [
                { step: 'Sortie Libre Z2', dur: '2:30:00', target: `${z2L}–${z2H} W`, sec: '< 160 bpm' }
              ]
            }
          ]
        },
        S3: {
          label: 'S3 • VO2 Longue 4×3 min',
          sessions: [
            {
              id: 'b2-s3-q',
              slot: 1,
              title: 'Qualité : VO2max Soutenue 4 × 3 min (Mouxy / D100)',
              workoutType: 'pma_vo2',
              duration: '1h10',
              tss: 82,
              location: 'Côte de Mouxy ou Mode ERG',
              routeId: 'aix-balcons',
              formula: `15' échauf. + 4 × (3 min @ ${pmaLgL}–${pmaLgH} W / 3 min Z1) + 21' FatMax`,
              plain: 'Effort continu de 3 min pour stimuler le débit cardiaque maximal.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2H} W`, sec: 'Progressif' },
                { step: 'Répétition × 4 — 3 min ON / 3 min OFF', dur: '06:00', target: `3' @ ${pmaLgL}–${pmaLgH} W / 3' @ ${z1L} W`, sec: '1re minute maîtrisée' },
                { step: 'Retour FatMax', dur: '21:00', target: `${fatL}–${fatH} W`, sec: 'Calme' }
              ]
            },
            {
              id: 'b2-s3-r',
              slot: 3,
              title: 'Souplesse & Récupération (50 min)',
              workoutType: 'recup_velocite',
              duration: '50 min',
              tss: 33,
              location: 'Belle Via',
              routeId: 'aix-bellevia',
              formula: `50 min @ ${z1L}–${fatH} W`,
              plain: 'Assimilation.',
              garmin: [
                { step: 'Continu souple', dur: '50:00', target: `${z1L}–${fatH} W`, sec: '90 rpm' }
              ]
            },
            {
              id: 'b2-s3-l',
              slot: 2,
              title: 'Sortie Longue Tour du Lac (2h40)',
              workoutType: 'endurance_z2',
              duration: '2h40',
              tss: 132,
              location: 'Tour du Lac du Bourget',
              routeId: 'aix-lac-chat',
              formula: `2h40 @ ${z2L}–${z2H} W`,
              plain: 'Endurance longue.',
              garmin: [
                { step: 'Sortie Libre GPX', dur: '2:40:00', target: `${z2L}–${z2H} W`, sec: '45 g glucides/h' }
              ]
            }
          ]
        },
        S4: {
          label: 'S4 • Test FTP Recalibré',
          sessions: [
            {
              id: 'b2-s4-q',
              slot: 1,
              title: 'Test FTP Terrain (Ouvertures dosées + 20 min)',
              workoutType: 'test_ftp',
              duration: '55 min',
              tss: 68,
              location: 'Chautagne (plat) ou Rampe D100',
              routeId: 'aix-chautagne',
              formula: `15' échauf. + 3 × (1 min @ ${wp(0.85)} W MAX / 2 min Z1) + 20 min régulier + 11' calme`,
              plain:
                'Tes 3 ouvertures sont bridées vers ~200 W (surtout pas 240 W !) pour garder toute ta fraîcheur sur le 20 min.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2L} W`, sec: '88 rpm' },
                { step: 'Répétition × 3 — Ouverture 1 min', dur: '01:00', target: `${wp(0.82)}–${wp(0.88)} W`, sec: 'Suivi de 02:00 Z1' },
                { step: 'TEST 20 MINUTES', dur: '20:00', target: `Départ @ ${w(1.03)} W puis progressif`, sec: 'Noter W moy. dans l’Onglet 3' },
                { step: 'Retour calme', dur: '11:00', target: `${z1L}–${z1H} W`, sec: 'Souple' }
              ]
            },
            {
              id: 'b2-s4-r',
              slot: 3,
              title: 'Décrassage Z1 (45 min)',
              workoutType: 'recup_velocite',
              duration: '45 min',
              tss: 26,
              location: 'Belle Via',
              routeId: 'aix-bellevia',
              formula: `45 min @ ${z1L}–${fatL} W`,
              plain: 'Récupération.',
              garmin: [
                { step: 'Continu Z1', dur: '45:00', target: `${z1L}–${fatL} W`, sec: 'Souple' }
              ]
            },
            {
              id: 'b2-s4-l',
              slot: 2,
              title: 'Endurance Assimilation (1h40)',
              workoutType: 'endurance_z2',
              duration: '1h40',
              tss: 75,
              location: 'Plaine de Chautagne',
              routeId: 'aix-chautagne',
              formula: `1h40 @ ${fatL}–${z2H} W`,
              plain: 'Assimilation.',
              garmin: [
                { step: 'Sortie Libre', dur: '1:40:00', target: `${fatL}–${z2H} W`, sec: 'FC < 155 bpm' }
              ]
            }
          ]
        }
      }
    },
    {
      id: 'bloc-3',
      badge: 'BLOC 3 • SPÉCIFIQUE BCF LYON',
      title: 'Seuil SV2, Relances & Durabilité',
      subtitle: 'Tenir ton Seuil après 2h de selle et absorber les relances de peloton.',
      weeks: {
        S1: {
          label: 'S1 • Over-Under',
          sessions: [
            {
              id: 'b3-s1-q',
              slot: 1,
              title: 'Qualité : Over-Under 3 × 9 min',
              workoutType: 'seuil_durabilite',
              duration: '1h15',
              tss: 82,
              location: 'Mode ERG (D100) ou Mouxy',
              routeId: 'aix-balcons',
              formula: `15' échauf. + 3 × [3 × (2 min @ ${ssL} W + 1 min @ ${w(1.08)} W)] / 5' Z1 + 15' calme`,
              plain: 'Recycler les lactates à 90 % FTP juste après une relance d’1 min au-dessus du seuil.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2H} W`, sec: '90 rpm' },
                { step: '3 Blocs de 9 min (2’ Under / 1’ Over)', dur: '09:00', target: `2' @ ${ssL} W / 1' @ ${w(1.08)} W`, sec: '5:00 Z1 entre blocs' },
                { step: 'Retour calme', dur: '15:00', target: `${z1L}–${fatH} W`, sec: 'Souple' }
              ]
            },
            {
              id: 'b3-s1-r',
              slot: 3,
              title: 'Vélocité & Fraîcheur (50 min)',
              workoutType: 'recup_velocite',
              duration: '50 min',
              tss: 35,
              location: 'Belle Via',
              routeId: 'aix-bellevia',
              formula: `50 min Z1/FatMax + 5 relances 10s`,
              plain: 'Tonicité.',
              garmin: [
                { step: 'Sortie Libre', dur: '50:00', target: `${z1L}–${fatH} W`, sec: '5 relances de 10s' }
              ]
            },
            {
              id: 'b3-s1-l',
              slot: 2,
              title: 'Durabilité : 15 min Seuil après 1h50 Z2 (2h30)',
              workoutType: 'seuil_durabilite',
              duration: '2h30',
              tss: 134,
              location: 'Tour du Lac du Bourget',
              routeId: 'aix-lac-chat',
              formula: `1h50 Z2 (${z2L}–${z2H} W) PUIS 15 min @ ${thL}–${thH} W + 25' calme`,
              plain: 'Maintenir ta FTP malgré la pré-fatigue.',
              garmin: [
                { step: 'Sortie Libre + Lap à 1h50', dur: '2:30:00', target: `15 min finaux @ ${thL}–${thH} W`, sec: 'Glucides avant la bosse' }
              ]
            }
          ]
        },
        S2: {
          label: 'S2 • Seuil 3×10 min',
          sessions: [
            {
              id: 'b3-s2-q',
              slot: 1,
              title: 'Qualité : Seuil FTP 3 × 10 min',
              workoutType: 'seuil_durabilite',
              duration: '1h15',
              tss: 86,
              location: 'Col du Chat ou Mode ERG',
              routeId: 'aix-balcons',
              formula: `15' échauf. + 3 × (10 min @ ${thL}–${thH} W / 5 min Z1) + 15' calme`,
              plain: '30 minutes cumulées sur ton seuil SV2.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2H} W`, sec: '88 rpm' },
                { step: 'Répétition × 3 — 10 min Seuil', dur: '10:00', target: `${thL}–${thH} W`, sec: 'Récup 5 min Z1' },
                { step: 'Retour calme', dur: '15:00', target: `${z1L}–${fatH} W`, sec: 'Souple' }
              ]
            },
            {
              id: 'b3-s2-r',
              slot: 3,
              title: 'Récupération Active (50 min)',
              workoutType: 'recup_velocite',
              duration: '50 min',
              tss: 32,
              location: 'Belle Via',
              routeId: 'aix-bellevia',
              formula: `50 min @ ${z1L}–${fatH} W`,
              plain: 'Assimilation.',
              garmin: [
                { step: 'Continu souple', dur: '50:00', target: `${z1L}–${fatH} W`, sec: 'FC < 140 bpm' }
              ]
            },
            {
              id: 'b3-s2-l',
              slot: 2,
              title: 'Simulation BCF : Chambotte + Sapenay (2h45)',
              workoutType: 'seuil_durabilite',
              duration: '2h45',
              tss: 148,
              location: 'Chambotte & Sapenay',
              routeId: 'aix-chambotte-sapenay',
              formula: `Chambotte @ ${ssL} W + Sapenay @ ${thL} W`,
              plain: 'Répétition générale montagne avec nutrition 60 g glucides/h.',
              garmin: [
                { step: 'Sortie Libre GPX', dur: '2:45:00', target: `Col 1 ${ssL} W • Col 2 ${thL} W`, sec: 'Vallées en Z2' }
              ]
            }
          ]
        },
        S3: {
          label: 'S3 • Attaques & Seuil',
          sessions: [
            {
              id: 'b3-s3-q',
              slot: 1,
              title: 'Qualité : Pied de Bosse Explosif (4 × [45s PMA + 6’ SS])',
              workoutType: 'seuil_durabilite',
              duration: '1h15',
              tss: 85,
              location: 'Mode Libre D100 ou Mouxy',
              routeId: 'aix-balcons',
              formula: `15' Z1 + 4 × (45s @ ${pmaL} W + 6 min @ ${ssL}–${thL} W / 4'30 Z1) + 16' calme`,
              plain: 'Accélération franche au pied de la bosse suivie d’une montée soutenue.',
              garmin: [
                { step: 'Échauffement', dur: '15:00', target: `${z1L}–${z2H} W`, sec: '90 rpm' },
                { step: 'Répétition × 4 — 45s + 6 min', dur: '06:45', target: `45s @ ${pmaL} W puis 6' @ ${ssL}–${thL} W`, sec: 'Récup 4:30 Z1' },
                { step: 'Retour calme', dur: '16:00', target: `${z1L}–${fatH} W`, sec: 'Souple' }
              ]
            },
            {
              id: 'b3-s3-r',
              slot: 3,
              title: 'Vélocité Souple (50 min)',
              workoutType: 'recup_velocite',
              duration: '50 min',
              tss: 33,
              location: 'Belle Via',
              routeId: 'aix-bellevia',
              formula: `50 min @ ${z1L}–${fatH} W`,
              plain: 'Fraîcheur.',
              garmin: [
                { step: 'Continu Z1', dur: '50:00', target: `${z1L}–${fatH} W`, sec: '90 rpm' }
              ]
            },
            {
              id: 'b3-s3-l',
              slot: 2,
              title: 'Endurance Albanais (2h30)',
              workoutType: 'endurance_z2',
              duration: '2h30',
              tss: 122,
              location: 'Albanais / Cusy',
              routeId: 'aix-st-offenge',
              formula: `2h30 @ ${z2L}–${z2H} W`,
              plain: 'Dernière sortie longue avant affûtage.',
              garmin: [
                { step: 'Sortie Libre Z2', dur: '2:30:00', target: `${z2L}–${z2H} W`, sec: 'Fluide' }
              ]
            }
          ]
        },
        S4: {
          label: 'S4 • Affûtage BCF Lyon',
          sessions: [
            {
              id: 'b3-s4-q',
              slot: 1,
              title: 'Déblocage J-2 Avant Événement BCF (45 min)',
              workoutType: 'pma_vo2',
              duration: '45 min',
              tss: 44,
              location: 'Belle Via ou Chautagne',
              routeId: 'aix-bellevia',
              formula: `15' Z1 + 3 min @ ${ssL} W + 3' Z1 + 3 × (30s @ ${pmaL} W / 1'30 Z1) + 15' calme`,
              plain: 'Activer le système cardiovasculaire sans entamer le glycogène.',
              garmin: [
                { step: 'Déblocage pré-course', dur: '45:00', target: `3' @ ${ssL} W + 3×30s @ ${pmaL} W`, sec: 'Jambes fraîches' }
              ]
            },
            {
              id: 'b3-s4-r',
              slot: 3,
              title: 'Check-up RCR AXS (35 min)',
              workoutType: 'recup_velocite',
              duration: '35 min',
              tss: 20,
              location: 'Bord du Lac',
              routeId: 'aix-bellevia',
              formula: `35 min @ ${z1L} W`,
              plain: 'Vérifier pression Zipp 303 S (3,5 / 3,7 bar) et batteries AXS.',
              garmin: [
                { step: 'Sortie Libre', dur: '35:00', target: `${z1L}–${z1H} W`, sec: 'Très souple' }
              ]
            },
            {
              id: 'b3-s4-l',
              slot: 2,
              title: 'Jour J — Événement BCF Lyon !',
              workoutType: 'seuil_durabilite',
              duration: 'Jour J',
              tss: 165,
              location: 'Van Rysel RCR AXS • Zipp 303 S',
              routeId: 'aix-st-offenge',
              formula: `Départ contrôlé < ${thL} W • Abri peloton sur le plat • Faire parler tes 58 kg en bosse`,
              plain: 'Profite pleinement de ta préparation !',
              garmin: [
                { step: 'Écran Course Edge 840', dur: 'Jour J', target: 'Puiss. 3s • FC • Lap NP', sec: '60 g glucides/h' }
              ]
            }
          ]
        }
      }
    }
  ];

  const allowed = rhythm === 2 ? [1, 2] : rhythm === 3 ? [1, 3, 2] : [1, 3, 2, 4];
  return phases.map((p) => {
    const wks = {};
    Object.keys(p.weeks).forEach((k) => {
      wks[k] = {
        ...p.weeks[k],
        sessions: p.weeks[k].sessions.filter((s) => allowed.includes(s.slot))
      };
    });
    return { ...p, weeks: wks };
  });
};

// ============================================================================
// BULLE D'AIDE COACH ("?") AU SURVOL / CLIC
// ============================================================================
function CoachHelpPopover({ title, objective, analysis, tip }) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="w-5 h-5 rounded-full bg-slate-800 hover:bg-emerald-500/25 border border-slate-600 hover:border-emerald-400 text-slate-300 hover:text-emerald-300 flex items-center justify-center text-[11px] font-extrabold cursor-pointer"
        aria-label={title}
      >
        ?
      </button>
      {open && (
        <div className="absolute right-0 top-7 z-50 w-72 sm:w-80 p-3.5 rounded-2xl bg-slate-950 border border-emerald-500/40 shadow-2xl text-left space-y-2">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-emerald-400" />
              {title}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[10px] text-slate-400 hover:text-white sm:hidden"
            >
              Fermer
            </button>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 font-bold">
            Objectif : {objective}
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">{analysis}</p>
          {tip && (
            <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
              <strong>Conseil :</strong> {tip}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// TABLEAU DE BORD INTERNE
// ============================================================================
function DashboardInner() {
  const [activeTab, setActiveTab] = useState('analyse');

  // Constantes physiologiques
  const [ftp, setFtp] = useState(162);
  const [ftpGoal, setFtpGoal] = useState(185);
  const [pma, setPma] = useState(235);
  const [weight, setWeight] = useState(58.0);
  const [fcMax, setFcMax] = useState(193);
  const [weeklyRhythm, setWeeklyRhythm] = useState(3);

  // Journal & Filtres (repart sur une base propre sans données corrompues)
  const [activities, setActivities] = useState([]);
  const [activityFilter, setActivityFilter] = useState('all');
  const [purgeBeforeDate, setPurgeBeforeDate] = useState('2026-03-01');
  const [showPurgeConfirm, setShowPurgeConfirm] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newAct, setNewAct] = useState({
    date: '2026-12-12',
    title: 'Endurance Z2 Chautagne',
    durationMin: 95,
    distanceKm: 44,
    np: 112,
    avgHr: 146,
    elevM: 220,
    workoutType: 'endurance_z2'
  });

  // Plan (Onglet 2)
  const [selectedPhaseId, setSelectedPhaseId] = useState('bloc-1');
  const [selectedWeekKey, setSelectedWeekKey] = useState('S1');
  const [expandedSessions, setExpandedSessions] = useState({
    'b1-s1-q': true,
    'b1-s1-r': true
  });
  const [completedSessions, setCompletedSessions] = useState({});
  const [showGarminGuide, setShowGarminGuide] = useState(true);

  // Allures & Calculateur FTP (Onglet 3)
  const [ftpHistory, setFtpHistory] = useState(DEFAULT_FTP_HISTORY);
  const [ftpProtocol, setFtpProtocol] = useState('terrain_openers');
  const [test20Watts, setTest20Watts] = useState(171);
  const [rampMaxWatts, setRampMaxWatts] = useState(224);
  const [cp3Watts, setCp3Watts] = useState(212);
  const [cp12Watts, setCp12Watts] = useState(176);
  const [selectedClimb, setSelectedClimb] = useState('chat');

  // Itinéraires & GPX Aix-les-Bains (Onglet 5)
  const [customGpxRoutes, setCustomGpxRoutes] = useState([]);
  const [selectedRouteId, setSelectedRouteId] = useState('aix-chautagne');
  const [gpxTypeFilter, setGpxTypeFilter] = useState('all');
  const [openRunnerIds, setOpenRunnerIds] = useState({});

  // Synchronisation Cloud privée via GitHub Gist & Kit GitHub Pages
  const [ghToken, setGhToken] = useState('');
  const [ghGistId, setGhGistId] = useState('');
  const [ghSyncStatus, setGhSyncStatus] = useState('');
  const [ghBusy, setGhBusy] = useState(false);
  const [copiedGhFile, setCopiedGhFile] = useState('');

  // Sauvegarde Cloud propre (`clean_v6`) sans boucle
  const [user, setUser] = useState(null);
  const [saveStatus, setSaveStatus] = useState('saved');
  const isHydratingRef = useRef(true);
  const lastHashRef = useRef('');
  const timerRef = useRef(null);

  const csvInputRef = useRef(null);
  const jsonInputRef = useRef(null);
  const gpxInputRef = useRef(null);

  useEffect(() => {
    try {
      const rawGh = window.localStorage.getItem(GH_SYNC_STORAGE_KEY);
      if (rawGh) {
        const parsedGh = JSON.parse(rawGh);
        if (parsedGh && typeof parsedGh === 'object') {
          if (parsedGh.token) setGhToken(String(parsedGh.token));
          if (parsedGh.gistId) setGhGistId(String(parsedGh.gistId));
        }
      }
    } catch (e) {
      // Ignorer si stockage navigateur bloqué
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        GH_SYNC_STORAGE_KEY,
        JSON.stringify({ token: ghToken.trim(), gistId: ghGistId.trim() })
      );
    } catch (e) {
      // Ignorer si stockage navigateur bloqué
    }
  }, [ghToken, ghGistId]);

  const getWorkoutOptionLabel = useCallback(
    (key, short = false) => {
      const m = WORKOUT_TYPES[key] || WORKOUT_TYPES.endurance_z2;
      const base = short ? m.shortLabel : m.label;
      if (key === 'endurance_z2') {
        return `${base} (${Math.round(ftp * 0.56)}–${Math.round(ftp * 0.75)} W • 130–158 bpm)`;
      }
      if (key === 'force_ss') {
        return `${base} (${Math.round(ftp * 0.88)}–${Math.round(ftp * 0.94)} W • 60–85 rpm)`;
      }
      if (key === 'pma_vo2') {
        return `${base} (${Math.round(ftp * 1.06)}–${Math.round(pma)} W • >182 bpm)`;
      }
      if (key === 'seuil_durabilite') {
        return `${base} (${Math.round(ftp * 0.95)}–${Math.round(ftp * 1.05)} W • ~180 bpm)`;
      }
      if (key === 'recup_velocite') {
        return `${base} (<${Math.round(ftp * 0.56)} W • <135 bpm)`;
      }
      if (key === 'test_ftp') {
        return `${base} (20 min max W • FC bpm)`;
      }
      return `${base} (Trajet 15–25 min • W / bpm)`;
    },
    [ftp, pma]
  );

  const hydrateFromObject = useCallback((data) => {
    if (!data || typeof data !== 'object') return;
    const nFtp = Number(data.ftp) || 162;
    const nFtpGoal = Number(data.ftpGoal) || 185;
    const nPma = Number(data.pma) || 235;
    const nWeight = Number(data.weight) || 58.0;
    const nFc = Number(data.fcMax) || 193;
    const nRhythm = Number(data.weeklyRhythm) || 3;
    const nPurge = String(data.purgeBeforeDate || '2026-03-01');
    const nRoute = String(data.selectedRouteId || 'aix-chautagne');

    let nOrIds =
      data.openRunnerIds && typeof data.openRunnerIds === 'object'
        ? data.openRunnerIds
        : {};
    if (typeof data.openRunnerIdsJson === 'string') {
      try {
        nOrIds = JSON.parse(data.openRunnerIdsJson) || {};
      } catch (e) {
        nOrIds = {};
      }
    }

    let nActs = Array.isArray(data.activities) ? data.activities : [];
    if (typeof data.activitiesJson === 'string') {
      try {
        const p = JSON.parse(data.activitiesJson);
        if (Array.isArray(p)) nActs = p;
      } catch (e) {
        nActs = [];
      }
    }
    nActs = nActs.map((a) => ({
      ...a,
      workoutType: a.workoutType || inferWorkoutCategory(a, nFtp)
    }));

    let nDone = data.completedSessions || {};
    if (typeof data.completedSessionsJson === 'string') {
      try {
        nDone = JSON.parse(data.completedSessionsJson) || {};
      } catch (e) {
        nDone = {};
      }
    }

    let nHist =
      Array.isArray(data.ftpHistory) && data.ftpHistory.length > 0
        ? data.ftpHistory
        : DEFAULT_FTP_HISTORY;
    if (typeof data.ftpHistoryJson === 'string') {
      try {
        const p = JSON.parse(data.ftpHistoryJson);
        if (Array.isArray(p) && p.length > 0) nHist = p;
      } catch (e) {
        // garder défaut
      }
    }

    let nGpx = Array.isArray(data.customGpxRoutes) ? data.customGpxRoutes : [];
    if (typeof data.customGpxRoutesJson === 'string') {
      try {
        const p = JSON.parse(data.customGpxRoutesJson);
        if (Array.isArray(p)) nGpx = p;
      } catch (e) {
        nGpx = [];
      }
    }

    const h = computeStateHash({
      ftp: nFtp,
      ftpGoal: nFtpGoal,
      pma: nPma,
      weight: nWeight,
      fcMax: nFc,
      weeklyRhythm: nRhythm,
      purgeBeforeDate: nPurge,
      selectedRouteId: nRoute,
      openRunnerIds: nOrIds,
      activities: nActs,
      completedSessions: nDone,
      ftpHistory: nHist,
      customGpxRoutes: nGpx
    });

    isHydratingRef.current = true;
    lastHashRef.current = h;

    setFtp(nFtp);
    setFtpGoal(nFtpGoal);
    setPma(nPma);
    setWeight(nWeight);
    setFcMax(nFc);
    setWeeklyRhythm(nRhythm);
    setPurgeBeforeDate(nPurge);
    setSelectedRouteId(nRoute);
    setOpenRunnerIds(nOrIds);
    setActivities(nActs);
    setCompletedSessions(nDone);
    setFtpHistory(nHist);
    setCustomGpxRoutes(nGpx);
    setSaveStatus('saved');

    setTimeout(() => {
      isHydratingRef.current = false;
    }, 60);
  }, []);

  // Authentification Cloud (RULE 3) + Hydratation Locale Autonome (0-token)
  useEffect(() => {
    let loadedLocal = false;
    try {
      const rawLocal = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (rawLocal) {
        const parsedLocal = JSON.parse(rawLocal);
        if (parsedLocal && typeof parsedLocal === 'object') {
          hydrateFromObject(parsedLocal);
          loadedLocal = true;
        }
      }
    } catch (e) {
      // Navigation privée ou stockage restreint
    }

    if (!loadedLocal) {
      lastHashRef.current = computeStateHash({
        ftp: 162,
        ftpGoal: 185,
        pma: 235,
        weight: 58.0,
        fcMax: 193,
        weeklyRhythm: 3,
        purgeBeforeDate: '2026-03-01',
        selectedRouteId: 'aix-chautagne',
        openRunnerIds: {},
        activities: [],
        completedSessions: {},
        ftpHistory: DEFAULT_FTP_HISTORY,
        customGpxRoutes: []
      });
    }

    if (!auth) {
      if (!loadedLocal) isHydratingRef.current = false;
      return;
    }

    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (e) {
        isHydratingRef.current = false;
      }
    };
    initAuth();

    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u && !loadedLocal) isHydratingRef.current = false;
    });
    return () => unsub();
  }, [hydrateFromObject]);

  // Lecture unique depuis `clean_v6` (évite tout ancien document corrompu)
  useEffect(() => {
    if (!user || !db) return;
    let cancelled = false;

    const loadCleanDoc = async () => {
      try {
        const ref = doc(
          db,
          'artifacts',
          appId,
          'users',
          user.uid,
          'dashboardState',
          'clean_v6'
        );
        const snap = await getDoc(ref);
        if (!cancelled && snap.exists()) {
          const remoteData = snap.data();
          hydrateFromObject(remoteData);
          try {
            window.localStorage.setItem(
              LOCAL_STORAGE_KEY,
              JSON.stringify(remoteData)
            );
          } catch (err) {
            // Ignorer quota localStorage
          }
        } else if (!cancelled) {
          isHydratingRef.current = false;
        }
      } catch (e) {
        if (!cancelled) isHydratingRef.current = false;
      }
    };

    loadCleanDoc();
    return () => {
      cancelled = true;
    };
  }, [user, hydrateFromObject]);

  // Écriture Locale (localStorage) + Cloud uniquement sur modification réelle
  useEffect(() => {
    if (isHydratingRef.current) return;

    const payload = {
      ftp,
      ftpGoal,
      pma,
      weight,
      fcMax,
      weeklyRhythm,
      purgeBeforeDate,
      selectedRouteId,
      openRunnerIds,
      activities,
      completedSessions,
      ftpHistory,
      customGpxRoutes
    };

    const nextHash = computeStateHash(payload);
    if (nextHash === lastHashRef.current) return;

    setSaveStatus('saving');
    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(async () => {
      lastHashRef.current = nextHash;

      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
      } catch (err) {
        // Ignorer si mode privé strict
      }

      if (!db || !user) {
        setSaveStatus('saved');
        return;
      }
      try {
        const ref = doc(
          db,
          'artifacts',
          appId,
          'users',
          user.uid,
          'dashboardState',
          'clean_v6'
        );
        await setDoc(
          ref,
          {
            ftp: payload.ftp,
            ftpGoal: payload.ftpGoal,
            pma: payload.pma,
            weight: payload.weight,
            fcMax: payload.fcMax,
            weeklyRhythm: payload.weeklyRhythm,
            purgeBeforeDate: payload.purgeBeforeDate,
            selectedRouteId: payload.selectedRouteId,
            openRunnerIdsJson: JSON.stringify(payload.openRunnerIds || {}),
            activitiesJson: JSON.stringify((payload.activities || []).slice(0, 250)),
            completedSessionsJson: JSON.stringify(payload.completedSessions || {}),
            ftpHistoryJson: JSON.stringify(payload.ftpHistory || []),
            customGpxRoutesJson: JSON.stringify(
              (payload.customGpxRoutes || []).slice(0, 20)
            )
          },
          { merge: true }
        );
        setSaveStatus('saved');
      } catch (e) {
        setSaveStatus('error');
      }
    }, 900);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [
    ftp,
    ftpGoal,
    pma,
    weight,
    fcMax,
    weeklyRhythm,
    purgeBeforeDate,
    selectedRouteId,
    openRunnerIds,
    activities,
    completedSessions,
    ftpHistory,
    customGpxRoutes,
    user
  ]);

  // ==========================================================================
  // CALCULS MÉTRIQUES
  // ==========================================================================
  const enrichedActivities = useMemo(() => {
    return activities.map((a) => {
      const durH = (Number(a.durationMin) || 0) / 60;
      const wType = a.workoutType || inferWorkoutCategory(a, ftp);
      const isVelotaf = wType === 'velotaf';
      const npVal =
        Number(a.np) > 0
          ? Number(a.np)
          : Number(a.avgHr) > 0
          ? Math.round(ftp * Math.max(0.48, Math.min(1.05, (a.avgHr - 75) / 110)))
          : Math.round(ftp * 0.65);
      const ifVal = ftp > 0 ? npVal / ftp : 0.65;
      const tss = Math.round(durH * ifVal * ifVal * 100);
      const ef =
        Number(a.avgHr) > 80 && npVal > 0
          ? Number((npVal / Number(a.avgHr)).toFixed(2))
          : null;
      return { ...a, workoutType: wType, isVelotaf, estimatedNp: npVal, tss, ef };
    });
  }, [activities, ftp]);

  const breakdown = useMemo(() => {
    const counts = {};
    const minutes = {};
    WORKOUT_TYPE_KEYS.forEach((k) => {
      counts[k] = 0;
      minutes[k] = 0;
    });
    enrichedActivities.forEach((a) => {
      counts[a.workoutType] = (counts[a.workoutType] || 0) + 1;
      minutes[a.workoutType] = (minutes[a.workoutType] || 0) + (a.durationMin || 0);
    });
    const trainSessions = TRAINING_ONLY_KEYS.reduce((s, k) => s + counts[k], 0);
    const trainMinutes = TRAINING_ONLY_KEYS.reduce((s, k) => s + minutes[k], 0);
    const pctByKey = {};
    TRAINING_ONLY_KEYS.forEach((k) => {
      pctByKey[k] =
        trainMinutes > 0 ? Math.round((minutes[k] / trainMinutes) * 100) : 0;
    });
    const totalAll = enrichedActivities.length;
    pctByKey.velotaf =
      totalAll > 0 ? Math.round(((counts.velotaf || 0) / totalAll) * 100) : 0;

    return {
      counts,
      minutes,
      pctByKey,
      trainSessions,
      trainMinutes,
      commuteSessions: counts.velotaf || 0
    };
  }, [enrichedActivities]);

  const weeklyData = useMemo(() => {
    const targetH = weeklyRhythm === 2 ? 3.4 : weeklyRhythm === 3 ? 4.3 : 5.4;
    if (enrichedActivities.length === 0) return [];
    const map = {};
    enrichedActivities.forEach((a) => {
      const d = new Date(a.date);
      if (Number.isNaN(d.getTime())) return;
      const day = d.getDay() || 7;
      const mon = new Date(d);
      mon.setDate(d.getDate() - day + 1);
      const key = mon.toISOString().slice(0, 10);
      if (!map[key]) {
        map[key] = {
          key,
          label: `${key.slice(8, 10)}/${key.slice(5, 7)}`,
          trainMin: 0,
          veloMin: 0,
          totalTss: 0
        };
      }
      if (a.isVelotaf) map[key].veloMin += a.durationMin;
      else map[key].trainMin += a.durationMin;
      map[key].totalTss += a.tss;
    });
    return Object.values(map)
      .sort((a, b) => (a.key > b.key ? 1 : -1))
      .slice(-10)
      .map((w) => ({
        label: w.label,
        trainingHours: Number((w.trainMin / 60).toFixed(2)),
        velotafHours: Number((w.veloMin / 60).toFixed(2)),
        totalTss: w.totalTss,
        targetHours: targetH
      }));
  }, [enrichedActivities, weeklyRhythm]);

  const couplingData = useMemo(() => {
    return enrichedActivities
      .filter((a) => !a.isVelotaf && (a.avgHr > 0 || a.np > 0))
      .slice(0, 15)
      .reverse()
      .map((a) => ({
        label: `${a.date.slice(8, 10)}/${a.date.slice(5, 7)}`,
        np: a.estimatedNp,
        avgHr: a.avgHr || null
      }));
  }, [enrichedActivities]);

  const kpis = useMemo(() => {
    const targetH = weeklyRhythm === 2 ? 3.4 : weeklyRhythm === 3 ? 4.3 : 5.4;
    const tssRange =
      weeklyRhythm === 2 ? '170–235' : weeklyRhythm === 3 ? '220–295' : '280–360';
    const targetEf = Number(((ftp * 0.78) / 146).toFixed(2));

    const trainActs = enrichedActivities.filter((a) => !a.isVelotaf);
    const hrActs = trainActs.filter((a) => a.avgHr > 0);
    const underMin = hrActs
      .filter((a) => a.avgHr <= CHU_REF.sv1Hr)
      .reduce((s, a) => s + a.durationMin, 0);
    const totHrMin = hrActs.reduce((s, a) => s + a.durationMin, 0);
    const underSv1Pct = totHrMin > 0 ? Math.round((underMin / totHrMin) * 100) : 0;

    const efs = trainActs.filter((a) => a.ef !== null).map((a) => a.ef);
    const avgEf =
      efs.length > 0
        ? Number((efs.reduce((s, v) => s + v, 0) / efs.length).toFixed(2))
        : 0;

    const avgH =
      weeklyData.length > 0
        ? Number(
            (
              weeklyData.reduce((s, w) => s + w.trainingHours + w.velotafHours, 0) /
              weeklyData.length
            ).toFixed(1)
          )
        : 0;
    const avgTss =
      weeklyData.length > 0
        ? Math.round(
            weeklyData.reduce((s, w) => s + w.totalTss, 0) / weeklyData.length
          )
        : 0;

    return {
      hasData: enrichedActivities.length > 0,
      targetH,
      tssRange,
      targetEf,
      underSv1Pct,
      avgEf,
      avgH,
      avgTss
    };
  }, [enrichedActivities, weeklyData, weeklyRhythm, ftp]);

  const visibleActivities = useMemo(() => {
    if (activityFilter === 'all') return enrichedActivities;
    if (activityFilter === 'training_only') {
      return enrichedActivities.filter((a) => !a.isVelotaf);
    }
    return enrichedActivities.filter((a) => a.workoutType === activityFilter);
  }, [enrichedActivities, activityFilter]);

  const planPhases = useMemo(
    () => buildPlanData(ftp, pma, weeklyRhythm),
    [ftp, pma, weeklyRhythm]
  );
  const currentPhase =
    planPhases.find((p) => p.id === selectedPhaseId) || planPhases[0];
  const currentWeek = currentPhase.weeks[selectedWeekKey] || currentPhase.weeks.S1;

  const zones = useMemo(() => {
    const w = (p) => Math.round(ftp * p);
    return [
      {
        z: 'Z1',
        name: 'Récupération Active',
        watts: `< ${w(0.55)} W`,
        hr: '< 130 bpm',
        note: 'Drainage actif, vélocité souple',
        cls: 'border-sky-500/40 bg-sky-500/10 text-sky-300'
      },
      {
        z: 'Z2 • FatMax',
        name: 'Endurance & FatMax CHU',
        watts: `${w(0.56)} – ${w(0.75)} W`,
        hr: '130 – 158 bpm',
        note: 'Pic lipidique CHU à 135 bpm (0,97 g/min). Plafond strict < SV1 (163 bpm)',
        cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
      },
      {
        z: 'Z3',
        name: 'Tempo (Zone grise à limiter)',
        watts: `${w(0.76)} – ${w(0.87)} W`,
        hr: '159 – 170 bpm',
        note: 'Chute des lipides dès 163 bpm pour un gain modéré',
        cls: 'border-teal-500/40 bg-teal-500/10 text-teal-300'
      },
      {
        z: 'Sweet Spot',
        name: 'Sweet Spot & Force 60 rpm',
        watts: `${w(0.88)} – ${w(0.94)} W`,
        hr: '168 – 176 bpm',
        note: 'Zone reine en bosse pour élever ta FTP',
        cls: 'border-amber-500/40 bg-amber-500/10 text-amber-300'
      },
      {
        z: 'Z4 • Seuil',
        name: 'Seuil FTP / SV2',
        watts: `${w(0.95)} – ${w(1.05)} W`,
        hr: '175 – 182 bpm',
        note: 'Calé sur ton SV2 CHU (180 bpm) et ton test 20 min @ 171 W',
        cls: 'border-violet-500/40 bg-violet-500/10 text-violet-300'
      },
      {
        z: 'Z5 • PMA',
        name: 'VO2max / PMA',
        watts: `${w(1.06)} – ${Math.round(pma)} W`,
        hr: `182 – ${fcMax} bpm`,
        note: 'Priorité Bloc 2 (30/30, 40/20, 4×3 min) pour monter tes 53 mL/min/kg',
        cls: 'border-rose-500/40 bg-rose-500/10 text-rose-300'
      }
    ];
  }, [ftp, pma, fcMax]);

  const ftpCalc = useMemo(() => {
    if (ftpProtocol === 'terrain_openers') {
      const val = Math.round(Number(test20Watts) * 0.95);
      return {
        ftp: val,
        pma: Math.round(val * 1.44),
        wKg: (val / weight).toFixed(2),
        note: 'Protocole 3×1 min + 20 min : 0,95 × P20 (171 W → 162 W).'
      };
    }
    if (ftpProtocol === 'ramp_d100') {
      const val = Math.round(Number(rampMaxWatts) * 0.725);
      return {
        ftp: val,
        pma: Math.round(Number(rampMaxWatts) * 0.98),
        wKg: (val / weight).toFixed(2),
        note: 'Rampe +20 W/min sur D100 : coeff. 0,725 adapté à ton profil lactique.'
      };
    }
    const p3 = Math.max(90, Number(cp3Watts));
    const p12 = Math.max(70, Math.min(p3 - 5, Number(cp12Watts)));
    const cp = Math.round((720 * p12 - 180 * p3) / 540);
    return {
      ftp: cp,
      pma: p3,
      wKg: (cp / weight).toFixed(2),
      note: 'Puissance Critique calculée sur tes records 3 min et 12 min.'
    };
  }, [ftpProtocol, test20Watts, rampMaxWatts, cp3Watts, cp12Watts, weight]);

  const climbSim = useMemo(() => {
    const c = AIX_CLIMBS[selectedClimb] || AIX_CLIMBS.chat;
    const nowMin = estimateClimbMinutesAtWatts(c.lengthKm, c.avgGrade, ftp * 0.93, weight);
    const nextMin = estimateClimbMinutesAtWatts(
      c.lengthKm,
      c.avgGrade,
      (ftp + 18) * 0.93,
      weight
    );
    return {
      climb: c,
      nowMin,
      nextMin,
      gain: (nowMin - nextMin).toFixed(1)
    };
  }, [selectedClimb, ftp, weight]);

  const allRoutes = useMemo(
    () => [...customGpxRoutes, ...AIX_ROUTES],
    [customGpxRoutes]
  );
  const filteredRoutes = useMemo(() => {
    if (gpxTypeFilter === 'all') return allRoutes;
    return allRoutes.filter((r) => (r.recommendedTypes || []).includes(gpxTypeFilter));
  }, [allRoutes, gpxTypeFilter]);
  const activeRoute =
    allRoutes.find((r) => r.id === selectedRouteId) ||
    filteredRoutes[0] ||
    AIX_ROUTES[0];

  // ==========================================================================
  // ACTIONS UTILISATEUR
  // ==========================================================================
  const handleCsvUpload = (e) => {
    const files = Array.from((e.target && e.target.files) || []);
    if (files.length === 0) return;

    const readTextFile = (f) =>
      new Promise((resolve) => {
        const r = new FileReader();
        r.onload = (ev) =>
          resolve({
            name: f.name,
            text: String((ev.target && ev.target.result) || '')
          });
        r.onerror = () => resolve({ name: f.name, text: '' });
        r.readAsText(f, 'UTF-8');
      });

    Promise.all(files.map(readTextFile)).then((results) => {
      const incoming = [];
      let restoredBackupName = null;

      results.forEach(({ name, text }) => {
        const trimmed = text.trim();
        if (!trimmed) return;

        const isTcx =
          /\.tcx$/i.test(name) ||
          trimmed.includes('TrainingCenterDatabase') ||
          (trimmed.startsWith('<') && trimmed.includes('<Activity'));

        if (isTcx) {
          const tcxAct = parseTcxXml(trimmed, name, ftp);
          if (tcxAct) incoming.push(tcxAct);
          return;
        }

        const res = parseGarminCsvText(trimmed, ftp);
        if (res.isBackupJson && res.payload) {
          hydrateFromObject(res.payload);
          isHydratingRef.current = false;
          restoredBackupName = name;
          return;
        }
        if (Array.isArray(res.activities)) {
          incoming.push(...res.activities);
        }
      });

      if (restoredBackupName && incoming.length === 0) {
        setFeedback(`Sauvegarde complète restaurée depuis ${restoredBackupName}.`);
        return;
      }

      if (incoming.length === 0) {
        setFeedback('Aucune sortie cycliste valide détectée dans le(s) fichier(s).');
        return;
      }

      setActivities((prev) => {
        const { merged, addedCount, skippedCount } = mergeActivitiesList(
          prev,
          incoming
        );
        if (addedCount === 0) {
          setFeedback(
            `Aucune nouvelle sortie à ajouter (${skippedCount} déjà présente(s) dans ton journal).`
          );
        } else {
          setFeedback(
            `+${addedCount} nouvelle(s) sortie(s) fusionnée(s) dans ton journal${
              skippedCount > 0
                ? ` (${skippedCount} doublon(s) ignoré(s), tes classements existants sont intacts)`
                : ''
            }.`
          );
        }
        return merged;
      });
    });

    e.target.value = '';
  };

  const handleGpxUpload = (e) => {
    const files = Array.from((e.target && e.target.files) || []);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const route = parseGpxXml(
          String((evt.target && evt.target.result) || ''),
          file.name
        );
        if (route) {
          setCustomGpxRoutes((prev) => [route, ...prev]);
          setSelectedRouteId(route.id);
          setActiveTab('gpx');
        }
      };
      reader.readAsText(file, 'UTF-8');
    });
    e.target.value = '';
  };

  const handleExportJson = () => {
    const obj = {
      ftp,
      ftpGoal,
      pma,
      weight,
      fcMax,
      weeklyRhythm,
      purgeBeforeDate,
      selectedRouteId,
      openRunnerIds,
      activities,
      completedSessions,
      ftpHistory,
      customGpxRoutes
    };
    const blob = new Blob([JSON.stringify(obj, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bcf_lyon_2027_backup.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyStarterFile = (fileObj) => {
    if (!fileObj) return;
    const done = () => {
      setCopiedGhFile(fileObj.id);
      setTimeout(() => setCopiedGhFile(''), 2200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(fileObj.content)
        .then(done)
        .catch(() => {
          const ta = document.createElement('textarea');
          ta.value = fileObj.content;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          done();
        });
    } else {
      const ta = document.createElement('textarea');
      ta.value = fileObj.content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    }
  };

  const handleDownloadStarterFile = (fileObj) => {
    if (!fileObj) return;
    const blob = new Blob([fileObj.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileObj.downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleGithubGistPush = async () => {
    const cleanToken = ghToken.trim();
    if (!cleanToken) {
      setGhSyncStatus('Colle d’abord ton Token GitHub (avec la case "gist" cochée).');
      return;
    }
    setGhBusy(true);
    setGhSyncStatus('Connexion à GitHub en cours...');
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cleanToken}`,
      'Content-Type': 'application/json'
    };
    const snapshotObj = {
      ftp,
      ftpGoal,
      pma,
      weight,
      fcMax,
      weeklyRhythm,
      purgeBeforeDate,
      selectedRouteId,
      openRunnerIds,
      activities,
      completedSessions,
      ftpHistory,
      customGpxRoutes
    };

    try {
      let targetId = ghGistId.trim();
      if (!targetId) {
        const listRes = await fetch('https://api.github.com/gists?per_page=30', {
          headers
        });
        if (listRes.ok) {
          const gists = await listRes.json();
          const existing = Array.isArray(gists)
            ? gists.find((g) => g && g.files && g.files['bcf_lyon_2027_backup.json'])
            : null;
          if (existing && existing.id) targetId = String(existing.id);
        }
      }

      const url = targetId
        ? `https://api.github.com/gists/${encodeURIComponent(targetId)}`
        : 'https://api.github.com/gists';
      const method = targetId ? 'PATCH' : 'POST';
      const bodyPayload = targetId
        ? {
            files: {
              'bcf_lyon_2027_backup.json': {
                content: JSON.stringify(snapshotObj, null, 2)
              }
            }
          }
        : {
            description: 'BCF Lyon 2027 - Sauvegarde Tableau de Bord Velo',
            public: false,
            files: {
              'bcf_lyon_2027_backup.json': {
                content: JSON.stringify(snapshotObj, null, 2)
              }
            }
          };

      const res = await fetch(url, {
        method,
        headers,
        body: JSON.stringify(bodyPayload)
      });
      if (!res.ok) {
        throw new Error(
          `Erreur GitHub (${res.status}) : vérifie que ton token possède la permission "gist".`
        );
      }
      const savedGist = await res.json();
      if (savedGist && savedGist.id) {
        setGhGistId(String(savedGist.id));
      }
      const nowStr = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit'
      });
      setGhSyncStatus(`Sauvegardé sur ton Gist privé GitHub à ${nowStr}.`);
      setFeedback('Données synchronisées vers ton compte GitHub (Gist privé) !');
    } catch (err) {
      setGhSyncStatus(err && err.message ? err.message : 'Échec de connexion GitHub.');
    } finally {
      setGhBusy(false);
    }
  };

  const handleGithubGistPull = async () => {
    const cleanToken = ghToken.trim();
    if (!cleanToken) {
      setGhSyncStatus('Colle d’abord ton Token GitHub pour récupérer ta sauvegarde.');
      return;
    }
    setGhBusy(true);
    setGhSyncStatus('Recherche de ta sauvegarde sur GitHub...');
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cleanToken}`
    };

    try {
      let targetId = ghGistId.trim();
      if (!targetId) {
        const listRes = await fetch('https://api.github.com/gists?per_page=30', {
          headers
        });
        if (!listRes.ok) {
          throw new Error(`Erreur GitHub (${listRes.status}) lors de la lecture.`);
        }
        const gists = await listRes.json();
        const existing = Array.isArray(gists)
          ? gists.find((g) => g && g.files && g.files['bcf_lyon_2027_backup.json'])
          : null;
        if (existing && existing.id) targetId = String(existing.id);
      }

      if (!targetId) {
        setGhSyncStatus(
          'Aucune sauvegarde "bcf_lyon_2027_backup.json" trouvée sur ton compte GitHub.'
        );
        setGhBusy(false);
        return;
      }

      const gistRes = await fetch(
        `https://api.github.com/gists/${encodeURIComponent(targetId)}`,
        { headers }
      );
      if (!gistRes.ok) {
        throw new Error(`Impossible de lire le Gist (${gistRes.status}).`);
      }
      const gistData = await gistRes.json();
      const fileEntry =
        gistData && gistData.files && gistData.files['bcf_lyon_2027_backup.json'];
      if (!fileEntry || !fileEntry.content) {
        throw new Error('Fichier bcf_lyon_2027_backup.json introuvable dans ce Gist.');
      }

      const parsed = JSON.parse(fileEntry.content);
      hydrateFromObject(parsed);
      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
      } catch (e) {
        // Ignorer quota
      }
      isHydratingRef.current = false;
      setGhGistId(String(targetId));
      const nowStr = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit'
      });
      setGhSyncStatus(`Données restaurées depuis GitHub à ${nowStr}.`);
      setFeedback('Tableau de bord mis à jour depuis ton Gist privé GitHub !');
    } catch (err) {
      setGhSyncStatus(err && err.message ? err.message : 'Échec de chargement GitHub.');
    } finally {
      setGhBusy(false);
    }
  };

  const handleDownloadRouteGpx = (route) => {
    if (!route) return;
    const xmlStr = buildGpxFromRoute(route);
    const blob = new Blob([xmlStr], { type: 'application/gpx+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = String(route.name || 'parcours-aix')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.download = `${slug || 'parcours-aix'}.gpx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRestoreJson = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(String((evt.target && evt.target.result) || '{}'));
        hydrateFromObject(parsed);
        isHydratingRef.current = false;
        setFeedback('Backup JSON restauré avec succès.');
      } catch (err) {
        setFeedback('Fichier JSON invalide.');
      }
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  const handleFullCleanReset = () => {
    setActivities([]);
    setCustomGpxRoutes([]);
    setCompletedSessions({});
    setOpenRunnerIds({});
    setFtp(162);
    setFtpGoal(185);
    setPma(235);
    setWeight(58.0);
    setFcMax(193);
    setWeeklyRhythm(3);
    setShowPurgeConfirm(false);
    setFeedback('Toutes les données ont été nettoyées.');
  };

  const wPerKg = weight > 0 ? (ftp / weight).toFixed(2) : '0.00';
  const goalWPerKg = weight > 0 ? (ftpGoal / weight).toFixed(2) : '0.00';
  const ftpProgressPct = Math.max(
    5,
    Math.min(100, Math.round(((ftp - 150) / Math.max(5, ftpGoal - 150)) * 100))
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans pb-16">
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,.tcx,.json"
        multiple
        onChange={handleCsvUpload}
        className="hidden"
      />
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json"
        onChange={handleRestoreJson}
        className="hidden"
      />
      <input
        ref={gpxInputRef}
        type="file"
        accept=".gpx"
        multiple
        onChange={handleGpxUpload}
        className="hidden"
      />

      {/* EN-TÊTE */}
      <header className="border-b border-slate-800 bg-slate-900/95 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center">
                <Bike className="w-5 h-5 text-slate-950" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-black text-white">
                    BCF Lyon 2027 — Performance & Plaisir Lab
                  </h1>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Aix-les-Bains (73)
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Van Rysel RCR AXS • Edge 840 • Forerunner 965 • Home Trainer D100
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                  saveStatus === 'saving'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : saveStatus === 'error'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                }`}
              >
                {saveStatus === 'saving' ? (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    Sauvegarde...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-3.5 h-3.5" />
                    Sauvegardé
                  </>
                )}
              </span>

              <button
                type="button"
                onClick={() => csvInputRef.current && csvInputRef.current.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importer CSV / TCX
              </button>

              <button
                type="button"
                onClick={() => gpxInputRef.current && gpxInputRef.current.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                Importer GPX
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Backup JSON
              </button>

              <button
                type="button"
                onClick={() => jsonInputRef.current && jsonInputRef.current.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
              >
                Restaurer
              </button>
            </div>
          </div>

          {/* Barre de constantes */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <div className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase text-slate-400 font-bold block">
                  FTP Terrain
                </span>
                <span className="text-xs font-black text-emerald-400">{wPerKg} W/kg</span>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={ftp}
                  onChange={(e) => setFtp(Math.max(80, Number(e.target.value) || 162))}
                  className="w-14 bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-0.5 text-right text-xs font-extrabold text-white"
                />
                <span className="text-[11px] text-slate-400">W</span>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase text-slate-400 font-bold block">
                  PMA Cible
                </span>
                <span className="text-[10px] text-rose-300">CHU : 240 W</span>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={pma}
                  onChange={(e) => setPma(Math.max(120, Number(e.target.value) || 235))}
                  className="w-14 bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-0.5 text-right text-xs font-extrabold text-white"
                />
                <span className="text-[11px] text-slate-400">W</span>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase text-slate-400 font-bold block">
                  Poids
                </span>
                <span className="text-[10px] text-slate-400">163 cm</span>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  step="0.5"
                  value={weight}
                  onChange={(e) => setWeight(Math.max(40, Number(e.target.value) || 58))}
                  className="w-14 bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-0.5 text-right text-xs font-extrabold text-white"
                />
                <span className="text-[11px] text-slate-400">kg</span>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase text-slate-400 font-bold block">
                  FC Max
                </span>
                <span className="text-[10px] text-sky-300">SV1 163 • SV2 180</span>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={fcMax}
                  onChange={(e) => setFcMax(Math.max(140, Number(e.target.value) || 193))}
                  className="w-14 bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-0.5 text-right text-xs font-extrabold text-white"
                />
                <span className="text-[10px] text-slate-400">bpm</span>
              </div>
            </div>

            <div className="col-span-2 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Rythme
              </span>
              <div className="flex items-center gap-1">
                {[
                  { v: 2, l: '2x / sem' },
                  { v: 3, l: '3x / sem' },
                  { v: 4, l: 'Bonus 4x' }
                ].map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    onClick={() => setWeeklyRhythm(o.v)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      weeklyRhythm === o.v
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {o.l}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Navigation 5 onglets */}
          <nav className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'analyse', label: '1. Analyse & Journal', icon: BarChart2 },
              { id: 'plan', label: '2. Plan 3:1 & Garmin 840', icon: Layers },
              { id: 'allures', label: '3. Allures, CHU & FTP', icon: Sliders },
              { id: 'bilan', label: '4. Bilan, Matériel & CSV', icon: Settings },
              { id: 'gpx', label: '5. Itinéraires & GPX Aix', icon: Compass }
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* CONTENU */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-5 space-y-6">
        {feedback && (
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center justify-between">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="underline text-[11px] cursor-pointer"
            >
              Fermer
            </button>
          </div>
        )}

        {/* ================================================================
            ONGLET 1 : ANALYSE & JOURNAL
           ================================================================ */}
        {activeTab === 'analyse' && (
          <div className="space-y-5">
            {/* Rappel FTP Actuelle vs Objectif Saison BCF Lyon */}
            <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                  <Target className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-400 block">
                    Cap Physiologique BCF Lyon 2027
                  </span>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-sm sm:text-base font-black text-white">
                      FTP Actuelle :{' '}
                      <span className="text-emerald-400">
                        {ftp} W ({wPerKg} W/kg)
                      </span>
                    </span>
                    <span className="text-slate-500">→</span>
                    <span className="text-sm sm:text-base font-black text-amber-300">
                      Objectif : {ftpGoal} W ({goalWPerKg} W/kg)
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-[200px] max-w-md space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Base été : 150 W</span>
                  <span className="font-bold text-emerald-300">
                    {ftp >= ftpGoal
                      ? 'Objectif atteint !'
                      : `Encore +${ftpGoal - ftp} W vers ton objectif`}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-amber-400"
                    style={{ width: `${ftpProgressPct}%` }}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs">
                <span className="text-slate-400 font-bold">Cible FTP :</span>
                <input
                  type="number"
                  value={ftpGoal}
                  onChange={(e) =>
                    setFtpGoal(Math.max(120, Number(e.target.value) || 185))
                  }
                  className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-0.5 text-right font-extrabold text-amber-300"
                />
                <span className="text-slate-400 font-bold">W</span>
              </label>
            </div>

            {/* 4 KPI avec Objectifs & Bulles "?" */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-emerald-400" />
                    Volume Hebdo Moyen
                  </span>
                  <CoachHelpPopover
                    title="Volume Hebdomadaire"
                    objective={`${kpis.targetH} h / semaine (${weeklyRhythm} séances)`}
                    analysis="La régularité chaque semaine autour d’Aix-les-Bains est le facteur numéro 1 de progression aérobie."
                    tip="Tes trajets Vélotaf s’ajoutent en gris sans consommer tes séances clés."
                  />
                </div>
                <div className="text-2xl font-black text-white">
                  {kpis.hasData ? `${kpis.avgH} h` : '0 h'}
                </div>
                <div className="text-[11px] text-emerald-300 font-semibold">
                  Objectif : {kpis.targetH} h / sem
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-400" />
                    Charge Hebdo (TSS)
                  </span>
                  <CoachHelpPopover
                    title="Charge Globale TSS"
                    objective={`${kpis.tssRange} TSS / semaine`}
                    analysis="Combine la durée et l’intensité de tes séances + la fatigue mécanique du Vélotaf."
                    tip="Allège de 30 % en semaine S4 toutes les 4 semaines."
                  />
                </div>
                <div className="text-2xl font-black text-white">
                  {kpis.hasData ? `${kpis.avgTss} TSS` : '0 TSS'}
                </div>
                <div className="text-[11px] text-amber-300 font-semibold">
                  Objectif : {kpis.tssRange} TSS / sem
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                    <Heart className="w-4 h-4 text-sky-400" />
                    Polarisation & SV1
                  </span>
                  <CoachHelpPopover
                    title="Polarisation sous SV1 CHU (163 bpm)"
                    objective="78 à 82 % du temps d’entraînement < 163 bpm"
                    analysis="Au CHU, ta combustion des graisses passe de 0,97 g/min (135 bpm) à presque zéro (0,08 g/min) dès 163 bpm. Viser ~80 % sous SV1 évite la zone grise fatigante."
                    tip="Plafonne tes sorties longues en Chautagne à 155–158 bpm."
                  />
                </div>
                <div className="text-2xl font-black text-white">
                  {kpis.hasData ? `${kpis.underSv1Pct} % sous SV1` : '-- %'}
                </div>
                <div className="text-[11px] text-sky-300 font-semibold">
                  Objectif : 78–82 % sous 163 bpm
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-violet-400" />
                    Rendement Moteur (EF)
                  </span>
                  <CoachHelpPopover
                    title="Facteur d’Efficience (NP ÷ FC moy)"
                    objective={`Monter progressivement vers ≥ ${kpis.targetEf} W/bpm`}
                    analysis="Mesure les watts produits par battement de cœur (hors Vélotaf). Plus ce chiffre monte à FC égale, plus ton moteur aérobie progresse."
                  />
                </div>
                <div className="text-2xl font-black text-white">
                  {kpis.avgEf > 0 ? `${kpis.avgEf} W/bpm` : '-- W/bpm'}
                </div>
                <div className="text-[11px] text-violet-300 font-semibold">
                  Objectif printemps : ≥ {kpis.targetEf} W/bpm
                </div>
              </div>
            </div>

            {/* 2 Graphiques */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-white">
                      Volume Hebdomadaire : Réalisé vs Objectif
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Vert = Entraînement • Gris = Vélotaf • Pointillé = Cible ({kpis.targetH} h)
                    </p>
                  </div>
                  <CoachHelpPopover
                    title="Volume Prévu vs Réalisé"
                    objective={`${kpis.targetH} h / semaine`}
                    analysis="Visualise d’un coup d’œil ta régularité hebdomadaire et la part de Vélotaf en gris."
                  />
                </div>

                {weeklyData.length === 0 ? (
                  <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-slate-800 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-bold text-slate-300">
                      Aucune activité chargée (base propre)
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => csvInputRef.current && csvInputRef.current.click()}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold cursor-pointer"
                      >
                        Importer mon Activities.csv
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivities(SAMPLE_ACTIVITIES)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold border border-slate-700 cursor-pointer"
                      >
                        Charger 6 séances d’aperçu
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ width: '100%', height: 225 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={weeklyData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} unit="h" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#020617',
                            borderColor: '#334155',
                            borderRadius: '10px',
                            fontSize: '12px'
                          }}
                        />
                        <Bar
                          dataKey="trainingHours"
                          stackId="a"
                          name="Entraînement (h)"
                          fill="#10b981"
                        />
                        <Bar
                          dataKey="velotafHours"
                          stackId="a"
                          name="Vélotaf (h)"
                          fill="#64748b"
                        />
                        <Line
                          type="monotone"
                          dataKey="targetHours"
                          name="Objectif (h)"
                          stroke="#f59e0b"
                          strokeWidth={2}
                          strokeDasharray="5 5"
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-white">
                      Couplage Puissance (NP) & Cardio (FC moy)
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Objectif : Watts orange en hausse à FC rose stable sous SV1 (163 bpm)
                    </p>
                  </div>
                  <CoachHelpPopover
                    title="Couplage Puissance & Cardio"
                    objective="Écartement progressif Watts ↑ / FC stable"
                    analysis="Sur tes sorties d’endurance, la courbe rose doit rester sous le pointillé bleu SV1 (163 bpm). Au fil des semaines, produire plus de watts pour une même FC valide tes progrès."
                  />
                </div>

                {couplingData.length === 0 ? (
                  <div className="h-56 flex items-center justify-center text-center border border-dashed border-slate-800 rounded-xl p-4">
                    <p className="text-xs text-slate-400">
                      Importe ton fichier CSV ou ajoute une séance pour afficher le couplage NP / FC.
                    </p>
                  </div>
                ) : (
                  <div style={{ width: '100%', height: 225 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={couplingData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                        <YAxis yAxisId="left" stroke="#f59e0b" fontSize={11} unit="W" />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          stroke="#fb7185"
                          fontSize={11}
                          domain={[105, 195]}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#020617',
                            borderColor: '#334155',
                            borderRadius: '10px',
                            fontSize: '12px'
                          }}
                        />
                        <ReferenceLine
                          yAxisId="right"
                          y={163}
                          stroke="#38bdf8"
                          strokeDasharray="4 4"
                        />
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="np"
                          name="NP (W)"
                          fill="#f59e0b"
                          fillOpacity={0.2}
                          stroke="#f59e0b"
                          strokeWidth={2}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="avgHr"
                          name="FC moy (bpm)"
                          stroke="#fb7185"
                          strokeWidth={2}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            {/* Répartition par base physiologique en % */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    Répartition des séances par base physiologique (%)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {breakdown.trainSessions} séance(s) d’entraînement ({formatHoursMin(breakdown.trainMinutes)}) •{' '}
                    {breakdown.commuteSessions} Vélotaf à part
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActivityFilter('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      activityFilter === 'all'
                        ? 'bg-white text-slate-950 border-white'
                        : 'bg-slate-950 text-slate-300 border-slate-800'
                    }`}
                  >
                    Tout ({enrichedActivities.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivityFilter('training_only')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      activityFilter === 'training_only'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : 'bg-slate-950 text-emerald-300 border-slate-800'
                    }`}
                  >
                    Hors Vélotaf ({breakdown.trainSessions})
                  </button>
                </div>
              </div>

              {breakdown.trainMinutes > 0 && (
                <div className="h-5 w-full rounded-full bg-slate-950 overflow-hidden flex border border-slate-800 text-[10px] font-extrabold text-slate-950">
                  {TRAINING_ONLY_KEYS.map((k) => {
                    const pct = breakdown.pctByKey[k] || 0;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={k}
                        style={{
                          width: `${pct}%`,
                          backgroundColor: WORKOUT_TYPES[k].barColor
                        }}
                        className="flex items-center justify-center overflow-hidden whitespace-nowrap"
                        title={`${WORKOUT_TYPES[k].label} : ${pct} %`}
                      >
                        {pct >= 8 ? `${pct}%` : ''}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {WORKOUT_TYPE_KEYS.map((k) => {
                  const m = WORKOUT_TYPES[k];
                  const active = activityFilter === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setActivityFilter(active ? 'all' : k)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        active ? 'ring-2 ring-white/70 ' + m.badgeClass : m.badgeClass
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${m.dotClass}`} />
                      {m.shortLabel} ({breakdown.pctByKey[k] || 0} %)
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Journal des activités */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-white">
                  Journal des Activités
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-800 text-emerald-300 border border-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter sortie
                  </button>

                  <div className="inline-flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-xl px-2 py-1">
                    <span className="text-[10px] text-slate-400">Élaguer avant :</span>
                    <input
                      type="date"
                      value={purgeBeforeDate}
                      onChange={(e) => setPurgeBeforeDate(e.target.value)}
                      className="bg-transparent text-[11px] text-slate-200 font-bold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setActivities((prev) =>
                          prev.filter((a) => a.date >= purgeBeforeDate)
                        )
                      }
                      className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-bold text-amber-300 cursor-pointer"
                    >
                      OK
                    </button>
                  </div>

                  {!showPurgeConfirm ? (
                    <button
                      type="button"
                      onClick={() => setShowPurgeConfirm(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-500/10 text-rose-300 border border-rose-500/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Tout nettoyer
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1 bg-rose-950/70 border border-rose-500/50 rounded-xl px-2 py-1">
                      <span className="text-[11px] text-rose-200 font-bold">Confirmer ?</span>
                      <button
                        type="button"
                        onClick={handleFullCleanReset}
                        className="px-2 py-0.5 rounded bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Oui
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPurgeConfirm(false)}
                        className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] cursor-pointer"
                      >
                        Non
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {showAddForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const item = {
                      id: `m-${Date.now()}`,
                      date: newAct.date,
                      title: newAct.title || 'Sortie Vélo',
                      durationMin: Number(newAct.durationMin) || 60,
                      distanceKm: Number(newAct.distanceKm) || 25,
                      np: Number(newAct.np) || 110,
                      avgHr: Number(newAct.avgHr) || 145,
                      elevM: Number(newAct.elevM) || 200,
                      workoutType: newAct.workoutType
                    };
                    setActivities((prev) =>
                      [item, ...prev].sort((a, b) => (a.date < b.date ? 1 : -1))
                    );
                    setShowAddForm(false);
                  }}
                  className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-9 gap-2.5 p-3.5 rounded-xl bg-slate-950 border border-slate-800 items-end"
                >
                  <label className="block space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 block">
                      Date (JJ/MM/AAAA)
                    </span>
                    <input
                      type="date"
                      value={newAct.date}
                      onChange={(e) => setNewAct({ ...newAct, date: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                      required
                    />
                  </label>

                  <label className="col-span-2 block space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 block">
                      Nom de la sortie
                    </span>
                    <input
                      type="text"
                      placeholder="Ex: Endurance Chautagne"
                      value={newAct.title}
                      onChange={(e) => setNewAct({ ...newAct, title: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                      required
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10px] font-bold text-emerald-300 block">
                      Durée (min)
                    </span>
                    <input
                      type="number"
                      min="5"
                      placeholder="90 min"
                      value={newAct.durationMin}
                      onChange={(e) =>
                        setNewAct({ ...newAct, durationMin: e.target.value })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10px] font-bold text-sky-300 block">
                      Distance (km)
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      placeholder="42 km"
                      value={newAct.distanceKm}
                      onChange={(e) =>
                        setNewAct({ ...newAct, distanceKm: e.target.value })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10px] font-bold text-sky-300 block">
                      Dénivelé D+ (m)
                    </span>
                    <input
                      type="number"
                      min="0"
                      placeholder="250 m"
                      value={newAct.elevM}
                      onChange={(e) => setNewAct({ ...newAct, elevM: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10px] font-bold text-amber-300 block">
                      Puiss. NP (W)
                    </span>
                    <input
                      type="number"
                      min="0"
                      placeholder="115 W"
                      value={newAct.np}
                      onChange={(e) => setNewAct({ ...newAct, np: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10px] font-bold text-rose-300 block">
                      FC moy (bpm)
                    </span>
                    <input
                      type="number"
                      min="0"
                      placeholder="146 bpm"
                      value={newAct.avgHr}
                      onChange={(e) => setNewAct({ ...newAct, avgHr: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                  </label>

                  <label className="col-span-2 sm:col-span-3 lg:col-span-8 block space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 block">
                      Base physiologique (avec valeurs cibles en Watts et bpm)
                    </span>
                    <select
                      value={newAct.workoutType}
                      onChange={(e) =>
                        setNewAct({ ...newAct, workoutType: e.target.value })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    >
                      {WORKOUT_TYPE_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {getWorkoutOptionLabel(k, false)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="submit"
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold rounded-lg px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </form>
              )}

              {visibleActivities.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Journal vide. Clique sur « Importer CSV » ou « Charger 6 séances d’aperçu » ci-dessus.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Séance</th>
                        <th className="py-2 pr-3">Base (cibles W / bpm)</th>
                        <th className="py-2 pr-3">Durée (h/min)</th>
                        <th className="py-2 pr-3">Dist. (km) / D+ (m)</th>
                        <th className="py-2 pr-3">NP (W)</th>
                        <th className="py-2 pr-3">FC (bpm)</th>
                        <th className="py-2 pr-3">Charge (TSS)</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {visibleActivities.slice(0, 80).map((a) => {
                        const m =
                          WORKOUT_TYPES[a.workoutType] || WORKOUT_TYPES.endurance_z2;
                        return (
                          <tr
                            key={a.id}
                            className={
                              a.isVelotaf
                                ? 'bg-slate-950/60 text-slate-400 opacity-65'
                                : 'hover:bg-slate-800/30 text-slate-100'
                            }
                          >
                            <td className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap">
                              {a.date}
                            </td>
                            <td className="py-2 pr-3 font-semibold max-w-[200px] truncate">
                              {a.title}
                            </td>
                            <td className="py-2 pr-3">
                              <select
                                value={a.workoutType}
                                onChange={(e) =>
                                  setActivities((prev) =>
                                    prev.map((x) =>
                                      x.id === a.id
                                        ? { ...x, workoutType: e.target.value }
                                        : x
                                    )
                                  )
                                }
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold border bg-slate-950 cursor-pointer max-w-[215px] ${m.badgeClass}`}
                              >
                                {WORKOUT_TYPE_KEYS.map((k) => (
                                  <option
                                    key={k}
                                    value={k}
                                    className="bg-slate-900 text-slate-100"
                                  >
                                    {getWorkoutOptionLabel(k, true)}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 pr-3 whitespace-nowrap">
                              {formatHoursMin(a.durationMin)}
                            </td>
                            <td className="py-2 pr-3 whitespace-nowrap">
                              {a.distanceKm} km • {a.elevM} m
                            </td>
                            <td className="py-2 pr-3 font-bold text-amber-300 whitespace-nowrap">
                              {a.np > 0 ? `${a.np} W` : `~${a.estimatedNp} W`}
                            </td>
                            <td className="py-2 pr-3 whitespace-nowrap">
                              {a.avgHr > 0 ? `${a.avgHr} bpm` : '--'}
                            </td>
                            <td className="py-2 pr-3 font-bold">{a.tss}</td>
                            <td className="py-2 text-right whitespace-nowrap space-x-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setActivities((prev) =>
                                    prev.map((x) =>
                                      x.id === a.id
                                        ? {
                                            ...x,
                                            workoutType: x.isVelotaf
                                              ? 'endurance_z2'
                                              : 'velotaf'
                                          }
                                        : x
                                    )
                                  )
                                }
                                className="px-2 py-1 rounded bg-slate-800 text-[10px] font-bold text-slate-300 cursor-pointer"
                              >
                                {a.isVelotaf ? 'Rétablir' : 'Vélotaf'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setActivities((prev) =>
                                    prev.filter((x) => x.id !== a.id)
                                  )
                                }
                                className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================
            ONGLET 2 : PLAN 3:1 & GARMIN EDGE 840
           ================================================================ */}
        {activeTab === 'plan' && (
          <div className="space-y-5">
            <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Info className="w-4 h-4 text-emerald-400" />
                  Guide Novice : Programmer ton Garmin Edge 840 & Home Trainer D100
                </h2>
                <button
                  type="button"
                  onClick={() => setShowGarminGuide((v) => !v)}
                  className="text-xs font-bold text-emerald-300 underline cursor-pointer"
                >
                  {showGarminGuide ? 'Masquer' : 'Afficher'}
                </button>
              </div>
              {showGarminGuide && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-300">
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <strong className="text-emerald-300 block mb-1">
                      1. Exemple 5 × (30s @ 105 rpm / 3’30)
                    </strong>
                    Dans Garmin Connect → <em>Entraînements → Créer → Vélo</em> : ajoute une Répétition (5×) avec <code>00:30</code> (Puissance 3s + Cadence 105–110) suivie de <code>03:30</code> en Récupération.
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <strong className="text-sky-300 block mb-1">
                      2. Sortie Longue Z2 : zéro bip
                    </strong>
                    En Chautagne ou autour du Lac, roule en sortie libre avec <em>Puissance 3s</em> et une alerte FC haute à <code>160 bpm</code>.
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <strong className="text-amber-300 block mb-1">
                      3. Van Rysel D100 + SRAM AXS
                    </strong>
                    Sur MyWhoosh, sélectionne ton pédalier SRAM AXS en source de puissance et le D100 en résistance contrôlable (Mode ERG sur 80 % des séances).
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {planPhases.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPhaseId(p.id)}
                  className={`text-left p-4 rounded-2xl border cursor-pointer ${
                    p.id === selectedPhaseId
                      ? 'bg-emerald-500/15 border-emerald-400'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <span className="text-[10px] font-black text-emerald-300">
                    {p.badge}
                  </span>
                  <h3 className="text-sm font-extrabold text-white mt-1">{p.title}</h3>
                  <p className="text-[11px] text-slate-400 mt-1">{p.subtitle}</p>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5 bg-slate-900 border border-slate-800 rounded-2xl p-3">
              {['S1', 'S2', 'S3', 'S4'].map((wk) => (
                <button
                  key={wk}
                  type="button"
                  onClick={() => setSelectedWeekKey(wk)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                    selectedWeekKey === wk
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-950 text-slate-300 border border-slate-800'
                  }`}
                >
                  {currentPhase.weeks[wk].label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {currentWeek.sessions.map((s) => {
                const open = Boolean(expandedSessions[s.id]);
                const done = Boolean(completedSessions[s.id]);
                const m = WORKOUT_TYPES[s.workoutType] || WORKOUT_TYPES.endurance_z2;

                return (
                  <div
                    key={s.id}
                    className={`rounded-2xl border ${
                      done
                        ? 'bg-emerald-950/20 border-emerald-500/40'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div
                      onClick={() =>
                        setExpandedSessions((prev) => ({ ...prev, [s.id]: !prev[s.id] }))
                      }
                      className="p-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCompletedSessions((prev) => ({
                              ...prev,
                              [s.id]: !prev[s.id]
                            }));
                          }}
                          className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center cursor-pointer ${
                            done
                              ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                              : 'bg-slate-950 border-slate-700 text-transparent'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${m.badgeClass}`}
                            >
                              {m.label}
                            </span>
                            <span className="text-[11px] font-bold text-slate-400">
                              {s.duration} • ~{s.tss} TSS
                            </span>
                            <span className="text-[11px] text-sky-300 font-semibold">
                              {s.location}
                            </span>
                          </div>
                          <h4 className="text-sm font-extrabold text-white mt-1">
                            {s.title}
                          </h4>
                          <p className="text-xs text-amber-300 font-mono mt-0.5">
                            {s.formula}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRouteId(s.routeId);
                            setActiveTab('gpx');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-slate-950 text-emerald-300 border border-slate-700 cursor-pointer"
                        >
                          <MapPin className="w-3 h-3" />
                          Parcours Aix
                        </button>
                        {open ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </div>

                    {open && (
                      <div className="px-4 pb-4 pt-1 border-t border-slate-800 space-y-3">
                        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
                          <strong className="text-emerald-300">Explication simple :</strong>{' '}
                          {s.plain}
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border border-slate-800 rounded-xl overflow-hidden">
                            <thead className="bg-slate-950 text-[11px] text-slate-400">
                              <tr>
                                <th className="p-2">Étape Garmin Edge 840</th>
                                <th className="p-2">Durée</th>
                                <th className="p-2">Cible Puissance</th>
                                <th className="p-2">Cadence / Consigne</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800 bg-slate-950/50">
                              {s.garmin.map((g, idx) => (
                                <tr key={idx}>
                                  <td className="p-2 font-bold text-white">{g.step}</td>
                                  <td className="p-2 font-mono text-emerald-300">{g.dur}</td>
                                  <td className="p-2 font-bold text-amber-300">
                                    {g.target}
                                  </td>
                                  <td className="p-2 text-slate-300">{g.sec}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================
            ONGLET 3 : ALLURES, CHU & CALCULATEUR FTP
           ================================================================ */}
        {activeTab === 'allures' && (
          <div className="space-y-5">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-white">
                Zones d’Entraînement Calibrées (FTP {ftp} W • Seuils CHU 135 / 163 / 180 bpm)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {zones.map((z) => (
                  <div key={z.z} className={`p-3 rounded-xl border ${z.cls} space-y-1`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black">{z.z}</span>
                      <span className="text-xs font-extrabold text-white">{z.watts}</span>
                    </div>
                    <div className="text-xs font-bold text-white">{z.name}</div>
                    <div className="text-[11px] font-semibold">Cardio : {z.hr}</div>
                    <p className="text-[11px] text-slate-300 pt-1">{z.note}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-white">
                  Synthèse CHU (19/06) vs Tests Terrain (17/09 & 27/10)
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Au CHU, la rampe rapide (+20 W/min) et ta réserve lactique (13 mmol/L) t’ont porté à 240 W (VO2max 53 mL/min/kg). Sur route plate, ta FTP réelle a progressé de <strong>152 W à 162 W</strong> en 6 semaines :
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FIELD_TESTS_REF.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-bold text-emerald-300">
                        <span>{t.date}</span>
                        <span>{t.feeling}</span>
                      </div>
                      <div className="font-black text-white text-sm">
                        20 min : {t.avg20m} W → FTP {t.ftpDerived} W
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Ouvertures : {t.openers}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-white">
                  Recalculateur de FTP
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'terrain_openers', label: '3×1’ + 20 min Terrain' },
                    { id: 'ramp_d100', label: 'Rampe ERG D100' },
                    { id: 'cp_model', label: 'Puissance Critique (3’ + 12’)' }
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFtpProtocol(p.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        ftpProtocol === p.id
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-950 text-slate-300 border border-slate-800'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {ftpProtocol === 'terrain_openers' && (
                  <label className="block text-xs text-slate-300">
                    Puissance moyenne 20 min (W) :
                    <input
                      type="number"
                      value={test20Watts}
                      onChange={(e) => setTest20Watts(Number(e.target.value) || 171)}
                      className="ml-2 w-24 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-bold"
                    />
                  </label>
                )}

                {ftpProtocol === 'ramp_d100' && (
                  <label className="block text-xs text-slate-300">
                    Dernier palier 1 min validé sur D100 (W) :
                    <input
                      type="number"
                      value={rampMaxWatts}
                      onChange={(e) => setRampMaxWatts(Number(e.target.value) || 224)}
                      className="ml-2 w-24 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-bold"
                    />
                  </label>
                )}

                {ftpProtocol === 'cp_model' && (
                  <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                    <label>
                      3 min (W) :
                      <input
                        type="number"
                        value={cp3Watts}
                        onChange={(e) => setCp3Watts(Number(e.target.value) || 212)}
                        className="ml-1.5 w-20 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-bold"
                      />
                    </label>
                    <label>
                      12 min (W) :
                      <input
                        type="number"
                        value={cp12Watts}
                        onChange={(e) => setCp12Watts(Number(e.target.value) || 176)}
                        className="ml-1.5 w-20 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-bold"
                      />
                    </label>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-950 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-white">
                      Nouvelle FTP : {ftpCalc.ftp} W ({ftpCalc.wKg} W/kg) • PMA ~{ftpCalc.pma} W
                    </div>
                    <p className="text-[11px] text-slate-400">{ftpCalc.note}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFtp(ftpCalc.ftp);
                      setPma(ftpCalc.pma);
                      setFtpHistory((prev) => [
                        ...prev,
                        {
                          date: new Date().toISOString().slice(0, 10),
                          ftp: ftpCalc.ftp,
                          label: 'Mise à jour FTP'
                        }
                      ]);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold cursor-pointer"
                  >
                    Appliquer
                  </button>
                </div>
              </div>
            </div>

            {/* Simulateur Cols Aix-les-Bains */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-white">
                  Simulateur de Cols autour d’Aix-les-Bains (à 93 % FTP / {weight} kg)
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {Object.values(AIX_CLIMBS).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedClimb(c.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        selectedClimb === c.id
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-slate-950 text-slate-300 border border-slate-800'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">{climbSim.climb.name}</div>
                  <div className="text-base font-black text-white mt-0.5">
                    {climbSim.climb.lengthKm} km @ {climbSim.climb.avgGrade} %
                  </div>
                  <div className="text-[11px] text-sky-300 mt-1">
                    {climbSim.climb.gearAdvice}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">
                    Temps actuel (@ {Math.round(ftp * 0.93)} W)
                  </div>
                  <div className="text-xl font-black text-amber-300 mt-0.5">
                    {formatHoursMin(climbSim.nowMin)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-emerald-500/30">
                  <div className="text-emerald-300">
                    Objectif Printemps (FTP {ftp + 18} W)
                  </div>
                  <div className="text-xl font-black text-emerald-400 mt-0.5">
                    {formatHoursMin(climbSim.nextMin)} (-{climbSim.gain} min)
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            ONGLET 4 : BILAN, MATÉRIEL & CSV
           ================================================================ */}
        {activeTab === 'bilan' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
              <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 space-y-2">
                <div className="text-sm font-extrabold text-emerald-300 flex items-center gap-2">
                  <Award className="w-4 h-4" />
                  Points Forts de ton Profil (58 kg)
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Gabarit pur grimpeur (58 kg), excellente capacité à tenir un haut pourcentage de ta VO2max (SV2 à 180 bpm = 97 % VO2max) et belle marge de progression prouvée (+11 W gagnés entre septembre et octobre).
                </p>
              </div>
              <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-4 space-y-2">
                <div className="text-sm font-extrabold text-amber-300 flex items-center gap-2">
                  <Target className="w-4 h-4" />
                  Priorité Hiver pour BCF Lyon
                </div>
                <p className="text-slate-300 leading-relaxed">
                  1) Rester sous 163 bpm (SV1) en endurance pour épargner le glycogène. 2) Développer ta PMA en Bloc 2 (30/30 & 4×3 min) pour ouvrir le plafond au-dessus de ton SV2.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1.5">
                <div className="text-sm font-extrabold text-white">
                  Van Rysel RCR Rival AXS + Zipp 303 S
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Plateaux <strong>48/35</strong> & cassette <strong>10-36 XDR</strong>. Pression tubeless hookless idéale à 58 kg : <strong>3,5 bar AV / 3,7 bar AR</strong> en 28 mm. Étalonne (Zero-Offset) ton capteur Quarq AXS avant chaque séance clé.
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1.5">
                <div className="text-sm font-extrabold text-white">
                  Garmin Edge 840 & Forerunner 965
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Affiche <strong>Puissance 3s</strong>, FC et Cadence sur l’Edge 840 (en ANT+ si MyWhoosh tourne en Bluetooth). Utilise la VFC nocturne de ta Forerunner 965 pour ajuster la charge.
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1.5">
                <div className="text-sm font-extrabold text-white">
                  Home Trainer Van Rysel D100 (Zwift Cog)
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Monte impérativement les embouts <strong>142×12 mm</strong> (surtout côté Zwift Cog, contre 130 mm QR pour le Fuji) et la cale de frein disque. Sur MyWhoosh : Quarq en source de puissance + mode ERG dans <em>Workouts</em>.
                </p>
              </div>
            </div>

            <div className="bg-slate-900 border border-dashed border-emerald-500/40 rounded-2xl p-5 text-center space-y-2">
              <FileText className="w-7 h-7 text-emerald-400 mx-auto" />
              <h3 className="text-sm font-extrabold text-white">
                Importer des activités Garmin Connect (.CSV ou .TCX en mode fusion)
              </h3>
              <p className="text-xs text-slate-400">
                Ajoute une séance unitaire (.TCX avec calcul NP 30s) ou un historique (.CSV) sans écraser tes sorties déjà classées.
              </p>
              <button
                type="button"
                onClick={() => csvInputRef.current && csvInputRef.current.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Sélectionner fichier .CSV ou .TCX
              </button>
            </div>

            {/* Guide Hébergement GitHub, Sync Cloud Gist & Comparatif Manuel / TCX / CSV */}
            <div className="bg-slate-900 border border-emerald-500/35 rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-emerald-300 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4" />
                  Synchronisation Cloud Privée via GitHub Gist (PC ↔ Téléphone en 1 clic)
                </div>
                <span className="text-[11px] text-slate-400">
                  Token conservé uniquement sur ton appareil • Gist secret privé
                </span>
              </div>

              <p className="text-slate-300 leading-relaxed">
                Avec ton compte GitHub, crée un jeton dans{' '}
                <em>GitHub → Settings → Developer settings → Personal access tokens (Classic)</em>{' '}
                en cochant uniquement la case <strong>gist</strong>. Colle-le ci-dessous pour envoyer ou récupérer toutes tes activités entre ton PC et ton smartphone :
              </p>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                <label className="md:col-span-5 block space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 block">
                    Personal Access Token GitHub (scope : gist)
                  </span>
                  <input
                    type="password"
                    placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                    value={ghToken}
                    onChange={(e) => setGhToken(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-emerald-300"
                  />
                </label>

                <label className="md:col-span-3 block space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 block">
                    ID du Gist (auto-détecté si vide)
                  </span>
                  <input
                    type="text"
                    placeholder="Auto"
                    value={ghGistId}
                    onChange={(e) => setGhGistId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-200"
                  />
                </label>

                <div className="md:col-span-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={ghBusy}
                    onClick={handleGithubGistPush}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Envoyer sur GitHub
                  </button>
                  <button
                    type="button"
                    disabled={ghBusy}
                    onClick={handleGithubGistPull}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-sky-300 border border-slate-700 font-extrabold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Charger de GitHub
                  </button>
                </div>
              </div>

              {ghSyncStatus && (
                <div className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-amber-300 font-semibold">
                  {ghSyncStatus}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 text-xs">
              <div className="bg-slate-900 border border-sky-500/30 rounded-2xl p-4 space-y-3">
                <div className="text-sm font-extrabold text-sky-300 flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  1. Créer ton site web avec ton compte GitHub (GitHub Pages)
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Un fichier <code>.jsx</code> ne s’affiche pas tout seul sur GitHub : il a besoin de ces <strong>5 petits fichiers d’amorçage</strong> pour que GitHub compile ton site automatiquement (sans rien installer sur ton PC) :
                </p>

                <div className="space-y-1.5">
                  {GITHUB_STARTER_FILES.map((f) => (
                    <div
                      key={f.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      <div>
                        <span className="font-mono font-bold text-emerald-300">
                          {f.path}
                        </span>
                        <span className="block text-[10px] text-slate-400">
                          {f.desc}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyStarterFile(f)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] cursor-pointer"
                        >
                          {copiedGhFile === f.id ? 'Copié ✓' : 'Copier'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadStarterFile(f)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-bold text-[11px] cursor-pointer"
                        >
                          Télécharger
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5 text-[11px] text-slate-300">
                  <div>
                    <strong className="text-white">
                      Où cliquer sur ta page GitHub <code>Trs231/BCF</code> :
                    </strong>
                  </div>
                  <div>
                    1. Clique sur le bouton <strong><code>+</code></strong> (juste à gauche du bouton vert <code>&lt;&gt; Code</code>) → <strong>Upload files</strong>, glisse <code>package.json</code>, <code>index.html</code>, <code>vite.config.js</code>, <code>main.jsx</code> et le fichier du tableau de bord téléchargé depuis Gemini, puis clique sur <strong>Commit changes</strong>.
                  </div>
                  <div>
                    2. Reclique sur <strong><code>+</code></strong> → <strong>Create new file</strong>, tape <code>.github/workflows/deploy.yml</code> dans la case du nom en haut, colle le contenu de <code>deploy.yml</code> puis clique sur <strong>Commit changes</strong>.
                  </div>
                  <div className="pt-1 text-amber-300">
                    <strong>3. Lancer la mise en ligne :</strong> onglet{' '}
                    <em>Actions</em> en haut de GitHub →{' '}
                    <em>Deploy to GitHub Pages</em> → <strong>Run workflow</strong>, attends la coche verte puis ouvre{' '}
                    <code>https://trs231.github.io/BCF/</code> en navigation privée.
                  </div>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  2. Quelle méthode utiliser au fil de l’eau ?
                </div>
                <div className="space-y-2 text-slate-300">
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <strong className="text-emerald-300">Au quotidien (1 sortie Z2 / Vélotaf) → Saisie manuelle (20 s) :</strong>{' '}
                    recopier les 5 chiffres affichés sur ton Edge 840 ou MyWhoosh en descendant du vélo est le plus rapide.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <strong className="text-amber-300">Séance clé / Test FTP → Import .TCX unitaire :</strong>{' '}
                    dans Garmin Connect (roue crantée → <em>Exporter au format TCX</em>), le tableau de bord calcule ta vraie NP 30s issue de ton capteur Quarq AXS.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <strong className="text-sky-300">Toutes les 2–3 semaines → Import Activities.csv :</strong>{' '}
                    mets tout ton historique à jour d’un seul coup grâce à la fusion automatique sans doublon, puis clique sur <strong>Envoyer sur GitHub</strong> pour synchroniser ton téléphone.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            ONGLET 5 : ITINÉRAIRES & GPX AIX-LES-BAINS
           ================================================================ */}
        {activeTab === 'gpx' && (
          <div className="space-y-5">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  Parcours Vélo Aix-les-Bains & Analyseur .GPX
                </h2>
                <p className="text-[11px] text-slate-400">
                  Liste défilante à gauche • Carte GPS, OpenRunner et profil altimétrique fixes à droite.
                </p>
              </div>
              <button
                type="button"
                onClick={() => gpxInputRef.current && gpxInputRef.current.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-400 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importer un fichier .GPX
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setGpxTypeFilter('all')}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                  gpxTypeFilter === 'all'
                    ? 'bg-white text-slate-950 border-white'
                    : 'bg-slate-900 text-slate-300 border-slate-800'
                }`}
              >
                Tous ({allRoutes.length})
              </button>
              {TRAINING_ONLY_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setGpxTypeFilter(gpxTypeFilter === k ? 'all' : k)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                    WORKOUT_TYPES[k].badgeClass
                  }`}
                >
                  {WORKOUT_TYPES[k].shortLabel}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              {/* Colonne gauche avec son propre défilement indépendant */}
              <div className="space-y-2.5 lg:max-h-[680px] lg:overflow-y-auto lg:pr-1.5">
                {filteredRoutes.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => setSelectedRouteId(r.id)}
                    className={`p-3.5 rounded-2xl border cursor-pointer space-y-1 transition-colors ${
                      activeRoute && activeRoute.id === r.id
                        ? 'bg-emerald-500/15 border-emerald-400'
                        : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      {r.source}
                    </div>
                    <h3 className="text-xs font-extrabold text-white">{r.name}</h3>
                    <div className="text-[11px] text-slate-300">
                      {r.distanceKm} km • {r.elevationM} m D+ • Max {r.maxEle} m
                    </div>
                  </div>
                ))}
              </div>

              {/* Panneau droit indépendant (reste fixe pendant qu'on scrolle la liste à gauche) */}
              {activeRoute && (
                <div className="lg:col-span-2 lg:sticky lg:top-36 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-bold text-emerald-400">
                        {activeRoute.sector}
                      </span>
                      <h3 className="text-base font-black text-white">
                        {activeRoute.name}
                      </h3>
                      <p className="text-xs text-slate-300">
                        {activeRoute.distanceKm} km • {activeRoute.elevationM} m D+ • Alt. max {activeRoute.maxEle} m
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDownloadRouteGpx(activeRoute)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-400" />
                        Exporter .GPX
                      </button>

                      <a
                        href={
                          openRunnerIds[activeRoute.id]
                            ? `https://www.openrunner.com/route-details/${encodeURIComponent(
                                String(openRunnerIds[activeRoute.id]).trim()
                              )}`
                            : `https://www.openrunner.com/route-search?search=${encodeURIComponent(
                                activeRoute.openRunnerQuery ||
                                  `${activeRoute.name} Aix-les-Bains`
                              )}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Voir sur OpenRunner
                      </a>

                      {activeRoute.isCustom && (
                        <button
                          type="button"
                          onClick={() =>
                            setCustomGpxRoutes((prev) =>
                              prev.filter((x) => x.id !== activeRoute.id)
                            )
                          }
                          className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30 cursor-pointer"
                        >
                          Supprimer GPX
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Liaison optionnelle d'un identifiant direct OpenRunner */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px]">
                    <span className="text-slate-400">
                      Astuce OpenRunner : exporte le <strong>.GPX</strong> ou colle ici un n° de parcours OpenRunner pour l’ouvrir directement :
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 font-mono">ID #</span>
                      <input
                        type="text"
                        placeholder="ex: 18452310"
                        value={openRunnerIds[activeRoute.id] || ''}
                        onChange={(e) =>
                          setOpenRunnerIds((prev) => ({
                            ...prev,
                            [activeRoute.id]: e.target.value.replace(/[^0-9]/g, '')
                          }))
                        }
                        className="w-28 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-emerald-300"
                      />
                    </div>
                  </div>

                  {/* Carte GPS vectorielle + Profil Altimétrique côte à côte */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                    <RouteSvgMap route={activeRoute} />

                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                        <span className="font-bold text-slate-300">
                          Profil Altimétrique (km / m)
                        </span>
                        <span className="text-[10px] text-emerald-300">
                          D+ {activeRoute.elevationM} m
                        </span>
                      </div>
                      <div style={{ width: '100%', height: 208 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={activeRoute.profile || []}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                            <XAxis dataKey="km" stroke="#94a3b8" fontSize={11} unit=" km" />
                            <YAxis stroke="#94a3b8" fontSize={11} unit=" m" />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#020617',
                                borderColor: '#334155',
                                borderRadius: '10px',
                                fontSize: '12px'
                              }}
                            />
                            <Area
                              type="monotone"
                              dataKey="ele"
                              name="Altitude (m)"
                              stroke="#10b981"
                              fill="#10b981"
                              fillOpacity={0.22}
                              strokeWidth={2}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950 border border-emerald-500/30 text-xs text-slate-200">
                    <strong className="text-emerald-300">Conseil Coach :</strong>{' '}
                    {activeRoute.coachNote}
                  </div>

                  {activeRoute.climbs && activeRoute.climbs.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeRoute.climbs.map((cl, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                        >
                          <div className="font-bold text-white">{cl.name}</div>
                          <div className="text-[11px] text-slate-400">
                            Km {cl.startKm} • {cl.lengthKm} km @ {cl.avgGrade} %
                          </div>
                          <div className="text-[11px] text-amber-300 font-bold mt-0.5">
                            ~{formatHoursMin(
                              estimateClimbMinutesAtWatts(
                                cl.lengthKm,
                                cl.avgGrade,
                                ftp * 0.91,
                                weight
                              )
                            )}{' '}
                            @ {Math.round(ftp * 0.91)} W
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function App() {
  const [resetKey, setResetKey] = useState(0);
  return (
    <DashboardErrorBoundary onReset={() => setResetKey((k) => k + 1)}>
      <DashboardInner key={resetKey} />
    </DashboardErrorBoundary>
  );
}