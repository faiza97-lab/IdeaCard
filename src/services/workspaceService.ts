import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  formatFirestoreStepError,
  generateId,
  logFirestoreError,
  translateFirebaseError,
} from '../firebase';
import {
  AccentTheme,
  Bidang,
  BidangColor,
  BidangProposal,
  IdeaStatus,
  Period,
  User,
  UserWorkspaceSummary,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceTemplateId,
  WorkspaceTerms,
} from '../types/ideacard';

export interface WorkspaceTemplate {
  id: WorkspaceTemplateId;
  name: string;
  subtitle: string;
  defaultPrompt: string;
  accentTheme: AccentTheme;
  terms: WorkspaceTerms;
  categories: string[];
  bidangList: Omit<Bidang, 'id'>[];
}

export const DEFAULT_STATUSES: IdeaStatus[] = [
  'Baru',
  'Dikelompokkan',
  'Dibahas',
  'Disetujui',
  'Dijadikan Program',
  'Ditunda',
  'Ditolak',
];

export const WORKSPACE_TEMPLATES: WorkspaceTemplate[] = [
  {
    id: 'osis_sma',
    name: 'OSIS SMA / SMK',
    subtitle: 'Cocok untuk pengurus OSIS & MPK tingkat SMA/SMK dengan sistem Sekbid.',
    defaultPrompt: 'Kegiatan atau perbaikan apa yang paling dibutuhkan siswa di sekolah bulan ini?',
    accentTheme: 'indigo',
    terms: {
      programSingular: 'Proker',
      programPlural: 'Proker',
      bidangSingular: 'Sekbid',
      memberSingular: 'Siswa',
      meetingName: 'Rapat Pleno',
    },
    categories: ['Pertanyaan', 'Solusi', 'Pendapat', 'Aspirasi Fasilitas'],
    bidangList: [
      { name: 'Keagamaan & Karakter', color: 'mint', icon: 'HeartHandshake', picName: 'Koordinator Sekbid 1' },
      { name: 'Bela Negara & Kedisiplinan', color: 'sky', icon: 'Shield', picName: 'Koordinator Sekbid 2' },
      { name: 'Akademik & Literasi', color: 'purple', icon: 'BookOpen', picName: 'Koordinator Sekbid 3' },
      { name: 'Seni, Olahraga & Bakat', color: 'orange', icon: 'Palette', picName: 'Koordinator Sekbid 4' },
      { name: 'Humas & Media Kreatif', color: 'coral', icon: 'Megaphone', picName: 'Koordinator Sekbid 5' },
      { name: 'Lingkungan & Kewirausahaan', color: 'amber', icon: 'Leaf', picName: 'Koordinator Sekbid 6' },
    ],
  },
  {
    id: 'osis_smp',
    name: 'OSIS SMP',
    subtitle: 'Struktur sederhana dan ramah untuk pengurus OSIS tingkat SMP.',
    defaultPrompt: 'Ide kegiatan seru atau ramah siswa apa yang ingin kita adakan semester ini?',
    accentTheme: 'sky',
    terms: {
      programSingular: 'Program',
      programPlural: 'Program',
      bidangSingular: 'Sekbid',
      memberSingular: 'Siswa',
      meetingName: 'Rapat OSIS',
    },
    categories: ['Pertanyaan', 'Solusi', 'Pendapat'],
    bidangList: [
      { name: 'Keimanan & Budi Pekerti', color: 'mint', icon: 'Sparkles', picName: 'Ketua Sekbid A' },
      { name: 'Belajar & Perpustakaan', color: 'purple', icon: 'BookOpen', picName: 'Ketua Sekbid B' },
      { name: 'Olahraga & Seni', color: 'orange', icon: 'Trophy', picName: 'Ketua Sekbid C' },
      { name: 'Kebersihan & Lingkungan', color: 'amber', icon: 'Leaf', picName: 'Ketua Sekbid D' },
    ],
  },
  {
    id: 'kelas',
    name: 'Kelas / Wali Kelas',
    subtitle: 'Menjaring suara siswa yang pendiam untuk kesepakatan kelas dan acara bersama.',
    defaultPrompt: 'Apa yang bisa kita ubah agar suasana belajar di kelas terasa lebih nyaman dan adil?',
    accentTheme: 'emerald',
    terms: {
      programSingular: 'Agenda',
      programPlural: 'Agenda Kelas',
      bidangSingular: 'Seksi',
      memberSingular: 'Siswa',
      meetingName: 'Forum Kelas',
    },
    categories: ['Pertanyaan', 'Solusi', 'Pendapat', 'Usul Aturan'],
    bidangList: [
      { name: 'Kebersihan & Piket', color: 'mint', icon: 'Sparkles', picName: 'Seksi Kebersihan' },
      { name: 'Belajar & Tugas', color: 'purple', icon: 'BookOpen', picName: 'Seksi Pendidikan' },
      { name: 'Kas & Perlengkapan', color: 'amber', icon: 'Wallet', picName: 'Bendahara Kelas' },
      { name: 'Acara & Kebersamaan', color: 'coral', icon: 'Users', picName: 'Seksi Acara' },
    ],
  },
  {
    id: 'ekskul',
    name: 'Ekstrakurikuler / Klub',
    subtitle: 'Untuk klub hobi, Pramuka, PMR, robotika, paduan suara, atau olahraga.',
    defaultPrompt: 'Latihan atau proyek kolaborasi apa yang paling ingin kamu coba bulan depan?',
    accentTheme: 'amber',
    terms: {
      programSingular: 'Kegiatan',
      programPlural: 'Kegiatan',
      bidangSingular: 'Divisi',
      memberSingular: 'Anggota',
      meetingName: 'Kumpul Rutin',
    },
    categories: ['Pertanyaan', 'Solusi', 'Pendapat', 'Ide Latihan'],
    bidangList: [
      { name: 'Materi & Latihan', color: 'purple', icon: 'Compass', picName: 'Koordinator Latihan' },
      { name: 'Lomba & Pameran', color: 'orange', icon: 'Trophy', picName: 'Koordinator Lomba' },
      { name: 'Alat & Logistik', color: 'sky', icon: 'Package', picName: 'Koordinator Alat' },
      { name: 'Dokumentasi & Publikasi', color: 'coral', icon: 'Camera', picName: 'Tim Dokumentasi' },
    ],
  },
  {
    id: 'organisasi',
    name: 'Organisasi Kampus / Komunitas',
    subtitle: 'Himpunan mahasiswa, BEM, karang taruna, atau komunitas hobi.',
    defaultPrompt: 'Inisiatif berdampak apa yang paling relevan untuk anggota dan masyarakat sekitar?',
    accentTheme: 'indigo',
    terms: {
      programSingular: 'Program',
      programPlural: 'Program Kerja',
      bidangSingular: 'Divisi',
      memberSingular: 'Anggota',
      meetingName: 'Rapat Koordinasi',
    },
    categories: ['Pertanyaan', 'Solusi', 'Pendapat', 'Riset & Kebijakan'],
    bidangList: [
      { name: 'Kaderisasi & SDM', color: 'purple', icon: 'Users', picName: 'Kepala Divisi SDM' },
      { name: 'Pengabdian Masyarakat', color: 'mint', icon: 'HeartHandshake', picName: 'Kepala Divisi Sosmas' },
      { name: 'Kajian & Edukasi', color: 'sky', icon: 'BookOpen', picName: 'Kepala Divisi Kajian' },
      { name: 'Media & Kemitraan', color: 'coral', icon: 'Megaphone', picName: 'Kepala Divisi Media' },
    ],
  },
  {
    id: 'tim_kerja',
    name: 'Tim Kerja / Proyek',
    subtitle: 'Retrospektif aman, perbaikan alur kerja, dan inovasi produk atau layanan.',
    defaultPrompt: 'Hambatan proses apa yang paling perlu diperbaiki minggu ini?',
    accentTheme: 'rose',
    terms: {
      programSingular: 'Proyek',
      programPlural: 'Proyek',
      bidangSingular: 'Tim',
      memberSingular: 'Rekan Tim',
      meetingName: 'Sinkronisasi Mingguan',
    },
    categories: ['Pertanyaan', 'Solusi', 'Pendapat', 'Perbaikan Alur'],
    bidangList: [
      { name: 'Operasional & Alur', color: 'sky', icon: 'Settings', picName: 'Lead Operasional' },
      { name: 'Produk & Layanan', color: 'purple', icon: 'Lightbulb', picName: 'Lead Produk' },
      { name: 'Budaya & Kolaborasi', color: 'mint', icon: 'Users', picName: 'People Lead' },
    ],
  },
  {
    id: 'kosong',
    name: 'Kosong (Kustom Penuh)',
    subtitle: 'Mulai dari kanvas bersih dan susun sendiri bidang serta istilah kelompokmu.',
    defaultPrompt: 'Tulis gagasan, pertanyaan, atau saran terbaikmu untuk kelompok ini.',
    accentTheme: 'indigo',
    terms: {
      programSingular: 'Program',
      programPlural: 'Program',
      bidangSingular: 'Bidang',
      memberSingular: 'Anggota',
      meetingName: 'Diskusi Bersama',
    },
    categories: ['Pertanyaan', 'Solusi', 'Pendapat'],
    bidangList: [
      { name: 'Umum', color: 'purple', icon: 'Layers', picName: 'Koordinator Umum' },
    ],
  },
];

const JOIN_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRandomJoinCode(length = 7): string {
  return Array.from(
    { length },
    () => JOIN_CODE_CHARS[Math.floor(Math.random() * JOIN_CODE_CHARS.length)]
  ).join('');
}

export function normalizeJoinCode(raw: string): string {
  let value = raw.trim();
  try {
    if (value.includes('http://') || value.includes('https://') || value.includes('?')) {
      const urlCandidate = value.startsWith('http')
        ? value
        : `https://example.com/${value.replace(/^\/+/, '')}`;
      const parsed = new URL(urlCandidate);
      const fromQuery =
        parsed.searchParams.get('kode') ||
        parsed.searchParams.get('ruang') ||
        parsed.searchParams.get('gabung');
      if (fromQuery) value = fromQuery;
    }
  } catch {
    // Abaikan jika bukan URL
  }
  value = value.replace(/^kode(\s+gabung|\s+ruang)?\s*[:=]\s*/i, '');
  return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function buildWorkspaceInviteLink(workspace: Workspace): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?kode=${encodeURIComponent(workspace.joinCode)}`;
}

export function getMemberRole(workspace: Workspace, userId: string | null): WorkspaceRole | null {
  if (!userId) return null;
  return workspace.members.find((m) => m.userId === userId)?.role ?? null;
}

function hydrateWorkspaceFromParts(
  wsId: string,
  wsData: Record<string, unknown>,
  members: WorkspaceMember[],
  divisions: Bidang[],
  categories: string[]
): Workspace {
  const fallbackTpl = WORKSPACE_TEMPLATES[6];
  const terms = (wsData.terminology || wsData.terms || fallbackTpl.terms) as WorkspaceTerms;
  const themeColor = (wsData.themeColor || wsData.accentTheme || 'indigo') as AccentTheme;
  const activePrompt = String(
    wsData.activeQuestion ?? wsData.activePrompt ?? fallbackTpl.defaultPrompt
  );
  const visibility = String(wsData.visibility || (wsData.isPublicLinkEnabled === false ? 'privat' : 'publik'));
  const periods = Array.isArray(wsData.periods) ? (wsData.periods as Period[]) : [];
  const activePeriodId = String(wsData.activePeriodId || periods[0]?.id || 'prd_default');
  const statuses = Array.isArray(wsData.statuses)
    ? (wsData.statuses as IdeaStatus[])
    : [...DEFAULT_STATUSES];

  return {
    id: wsId,
    name: String(wsData.name || 'Ruang Tanpa Nama'),
    description: String(wsData.description || ''),
    joinCode: String(wsData.joinCode || ''),
    ownerUid: String(wsData.ownerUid || ''),
    templateId: (wsData.template || wsData.templateId || 'kosong') as WorkspaceTemplateId,
    accentTheme: themeColor,
    isPublicLinkEnabled: visibility !== 'privat',
    activePrompt,
    terms,
    bidangList: divisions.length > 0 ? divisions : [{ id: 'bdg_umum', name: 'Umum', color: 'purple', icon: 'Layers', picName: 'Koordinator' }],
    categories: categories.length > 0 ? categories : ['Pertanyaan', 'Solusi', 'Pendapat'],
    statuses,
    periods,
    activePeriodId,
    members,
    createdAt: String(wsData.createdAt || new Date().toISOString()),
  };
}

async function fetchWorkspaceFullWithDiagnostics(
  workspaceId: string
): Promise<{ workspace: Workspace } | { notFound: true } | { error: string }> {
  if (!db) {
    return { error: 'Firebase belum dikonfigurasi.' };
  }

  let wsSnap;
  const wsPath = `workspaces/${workspaceId}`;
  try {
    wsSnap = await getDoc(doc(db, 'workspaces', workspaceId));
  } catch (err) {
    return {
      error: formatFirestoreStepError('baca workspace', wsPath, err, 'Gagal membaca data ruang.'),
    };
  }

  if (!wsSnap.exists()) {
    return { notFound: true };
  }

  let membersSnap;
  const membersPath = `workspaces/${workspaceId}/members`;
  try {
    membersSnap = await getDocs(collection(db, 'workspaces', workspaceId, 'members'));
  } catch (err) {
    return {
      error: formatFirestoreStepError(
        'baca workspace',
        membersPath,
        err,
        'Gagal membaca daftar anggota ruang.'
      ),
    };
  }

  let divSnap;
  const divisionsPath = `workspaces/${workspaceId}/divisions`;
  try {
    divSnap = await getDocs(collection(db, 'workspaces', workspaceId, 'divisions'));
  } catch (err) {
    return {
      error: formatFirestoreStepError(
        'baca workspace',
        divisionsPath,
        err,
        'Gagal membaca daftar bidang ruang.'
      ),
    };
  }

  let catSnap;
  const categoriesPath = `workspaces/${workspaceId}/categories`;
  try {
    catSnap = await getDocs(collection(db, 'workspaces', workspaceId, 'categories'));
  } catch (err) {
    return {
      error: formatFirestoreStepError(
        'baca workspace',
        categoriesPath,
        err,
        'Gagal membaca daftar kategori ruang.'
      ),
    };
  }

  const members: WorkspaceMember[] = membersSnap.docs.map((d) => {
    const m = d.data();
    return {
      userId: d.id,
      username: String(m.username || String(m.email || '').split('@')[0] || d.id.slice(0, 6)),
      displayName: String(m.displayName || 'Anggota'),
      email: m.email ? String(m.email) : undefined,
      photoURL: m.photoURL ? String(m.photoURL) : undefined,
      role: (m.role || 'anggota') as WorkspaceRole,
      bidangId: m.bidangId ? String(m.bidangId) : undefined,
      joinedAt: String(m.joinedAt || new Date().toISOString()),
    };
  });

  const divisions: Bidang[] = divSnap.docs
    .map((d) => {
      const b = d.data();
      return {
        id: d.id,
        name: String(b.name || 'Bidang'),
        color: (b.color || 'purple') as BidangColor,
        icon: String(b.icon || 'Layers'),
        picName: String(b.picName || 'Koordinator'),
        picUserId: b.picUserId ? String(b.picUserId) : undefined,
        description: b.description ? String(b.description) : undefined,
        order: typeof b.order === 'number' ? b.order : 999,
      };
    })
    .sort((a, b) => a.order - b.order)
    .map(({ order: _o, ...rest }) => rest);

  const categories: string[] = catSnap.docs
    .map((d) => ({
      name: String(d.data().name || d.id),
      order: typeof d.data().order === 'number' ? d.data().order : 999,
    }))
    .sort((a, b) => a.order - b.order)
    .map((c) => c.name);

  return {
    workspace: hydrateWorkspaceFromParts(
      workspaceId,
      wsSnap.data() as Record<string, unknown>,
      members,
      divisions,
      categories
    ),
  };
}

export async function fetchWorkspaceFull(workspaceId: string): Promise<Workspace | null> {
  const res = await fetchWorkspaceFullWithDiagnostics(workspaceId);
  if ('workspace' in res) return res.workspace;
  return null;
}

export function subscribeUserWorkspaces(
  userId: string,
  onUpdate: (summaries: UserWorkspaceSummary[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  const ref = collection(db, 'users', userId, 'workspaces');
  return onSnapshot(
    ref,
    (snap) => {
      const list: UserWorkspaceSummary[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            workspaceId: String(data.workspaceId || d.id),
            name: String(data.name || 'Ruang Kelompok'),
            description: String(data.description || ''),
            joinCode: String(data.joinCode || ''),
            role: (data.role || 'anggota') as WorkspaceRole,
            joinedAt: String(data.joinedAt || ''),
          };
        })
        .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
      onUpdate(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `users/${userId}/workspaces`);
      onError?.(translateFirebaseError(err, 'Gagal memuat daftar ruang.'));
    }
  );
}

export function subscribeWorkspace(
  workspaceId: string,
  onUpdate: (workspace: Workspace | null) => void,
  onError?: (msg: string) => void
): () => void {
  if (!db) {
    onUpdate(null);
    return () => {};
  }

  let wsData: Record<string, unknown> | null = null;
  let members: WorkspaceMember[] = [];
  let divisions: Bidang[] = [];
  let categories: string[] = [];
  let hasWs = false;
  let hasMembers = false;

  const emitIfReady = () => {
    if (!hasWs || !wsData) {
      if (hasWs && !wsData) onUpdate(null);
      return;
    }
    if (!hasMembers) return;
    onUpdate(hydrateWorkspaceFromParts(workspaceId, wsData, members, divisions, categories));
  };

  const unsubWs = onSnapshot(
    doc(db, 'workspaces', workspaceId),
    (snap) => {
      hasWs = true;
      wsData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
      emitIfReady();
    },
    (err) => {
      onError?.(
        formatFirestoreStepError(
          'baca workspace',
          `workspaces/${workspaceId}`,
          err,
          'Gagal menyinkronkan data ruang.'
        )
      );
    }
  );

  const unsubMembers = onSnapshot(
    collection(db, 'workspaces', workspaceId, 'members'),
    (snap) => {
      hasMembers = true;
      members = snap.docs.map((d) => {
        const m = d.data();
        return {
          userId: d.id,
          username: String(m.username || String(m.email || '').split('@')[0] || d.id.slice(0, 6)),
          displayName: String(m.displayName || 'Anggota'),
          email: m.email ? String(m.email) : undefined,
          photoURL: m.photoURL ? String(m.photoURL) : undefined,
          role: (m.role || 'anggota') as WorkspaceRole,
          bidangId: m.bidangId ? String(m.bidangId) : undefined,
          joinedAt: String(m.joinedAt || new Date().toISOString()),
        };
      });
      emitIfReady();
    },
    (err) => {
      onError?.(
        formatFirestoreStepError(
          'baca workspace',
          `workspaces/${workspaceId}/members`,
          err,
          'Gagal membaca anggota ruang.'
        )
      );
    }
  );

  const unsubDivisions = onSnapshot(
    collection(db, 'workspaces', workspaceId, 'divisions'),
    (snap) => {
      divisions = snap.docs
        .map((d) => {
          const b = d.data();
          return {
            id: d.id,
            name: String(b.name || 'Bidang'),
            color: (b.color || 'purple') as BidangColor,
            icon: String(b.icon || 'Layers'),
            picName: String(b.picName || 'Koordinator'),
            picUserId: b.picUserId ? String(b.picUserId) : undefined,
            description: b.description ? String(b.description) : undefined,
            order: typeof b.order === 'number' ? b.order : 999,
          };
        })
        .sort((a, b) => a.order - b.order)
        .map(({ order: _o, ...rest }) => rest);
      emitIfReady();
    },
    (err) => {
      onError?.(
        formatFirestoreStepError(
          'baca workspace',
          `workspaces/${workspaceId}/divisions`,
          err,
          'Gagal membaca daftar bidang.'
        )
      );
    }
  );

  const unsubCategories = onSnapshot(
    collection(db, 'workspaces', workspaceId, 'categories'),
    (snap) => {
      categories = snap.docs
        .map((d) => ({
          name: String(d.data().name || d.id),
          order: typeof d.data().order === 'number' ? d.data().order : 999,
        }))
        .sort((a, b) => a.order - b.order)
        .map((c) => c.name);
      emitIfReady();
    },
    (err) => {
      onError?.(
        formatFirestoreStepError(
          'baca workspace',
          `workspaces/${workspaceId}/categories`,
          err,
          'Gagal membaca daftar kategori.'
        )
      );
    }
  );

  return () => {
    unsubWs();
    unsubMembers();
    unsubDivisions();
    unsubCategories();
  };
}

export async function createWorkspace(params: {
  name: string;
  description: string;
  templateId: WorkspaceTemplateId;
  creator: User;
  customTerms?: Partial<WorkspaceTerms>;
  customBidangList?: Omit<Bidang, 'id'>[];
}): Promise<{ workspace: Workspace } | { error: string }> {
  if (!db) {
    return { error: 'Firebase belum dikonfigurasi.' };
  }

  const template =
    WORKSPACE_TEMPLATES.find((t) => t.id === params.templateId) ?? WORKSPACE_TEMPLATES[6];
  const now = new Date();
  const sixMonths = new Date(now);
  sixMonths.setMonth(sixMonths.getMonth() + 6);
  const nowIso = now.toISOString();

  const periodId = generateId('prd');
  const initialPeriod: Period = {
    id: periodId,
    name: `Periode ${now.getFullYear()}`,
    startDate: nowIso.slice(0, 10),
    endDate: sixMonths.toISOString().slice(0, 10),
    isActive: true,
  };

  const sourceBidang =
    params.customBidangList && params.customBidangList.length > 0
      ? params.customBidangList
      : template.bidangList;

  const bidangList: Bidang[] = sourceBidang.map((b) => ({
    ...b,
    id: generateId('bdg'),
  }));

  const terms: WorkspaceTerms = {
    ...template.terms,
    ...params.customTerms,
  };

  const wsId = generateId('ws');

  try {
    const finalCode = await runTransaction(db, async (tx) => {
      let chosenCode = '';
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = generateRandomJoinCode(7);
        const codeRef = doc(db!, 'joinCodes', candidate);
        const snap = await tx.get(codeRef);
        if (!snap.exists()) {
          chosenCode = candidate;
          break;
        }
      }
      if (!chosenCode) {
        chosenCode = generateRandomJoinCode(8);
      }

      const wsRef = doc(db!, 'workspaces', wsId);
      const codeRef = doc(db!, 'joinCodes', chosenCode);
      const memberRef = doc(db!, 'workspaces', wsId, 'members', params.creator.id);
      const userWsRef = doc(db!, 'users', params.creator.id, 'workspaces', wsId);

      const cleanName = params.name.trim();
      const cleanDesc = params.description.trim() || template.subtitle;

      tx.set(wsRef, {
        name: cleanName,
        description: cleanDesc,
        template: template.id,
        templateId: template.id,
        joinCode: chosenCode,
        ownerUid: params.creator.id,
        terminology: terms,
        terms,
        themeColor: template.accentTheme,
        accentTheme: template.accentTheme,
        activeQuestion: template.defaultPrompt,
        activePrompt: template.defaultPrompt,
        visibility: 'publik',
        isPublicLinkEnabled: true,
        statuses: [...DEFAULT_STATUSES],
        periods: [initialPeriod],
        activePeriodId: periodId,
        createdAt: nowIso,
      });

      tx.set(codeRef, {
        workspaceId: wsId,
        name: cleanName,
        description: cleanDesc,
        template: template.id,
        joinCode: chosenCode,
        createdAt: nowIso,
      });

      tx.set(memberRef, {
        role: 'admin',
        displayName: params.creator.displayName || params.creator.username,
        username: params.creator.username,
        email: params.creator.email,
        photoURL: params.creator.photoURL || '',
        joinedAt: nowIso,
      });

      bidangList.forEach((b, idx) => {
        tx.set(doc(db!, 'workspaces', wsId, 'divisions', b.id), {
          name: b.name,
          color: b.color,
          icon: b.icon,
          picName: b.picName,
          order: idx,
        });
      });

      template.categories.forEach((cat, idx) => {
        tx.set(doc(db!, 'workspaces', wsId, 'categories', `cat_${idx + 1}`), {
          name: cat,
          order: idx,
        });
      });

      tx.set(userWsRef, {
        workspaceId: wsId,
        name: cleanName,
        description: cleanDesc,
        joinCode: chosenCode,
        role: 'admin',
        joinedAt: nowIso,
      });

      return chosenCode;
    });

    const workspace: Workspace = {
      id: wsId,
      name: params.name.trim(),
      description: params.description.trim() || template.subtitle,
      joinCode: finalCode,
      ownerUid: params.creator.id,
      templateId: template.id,
      accentTheme: template.accentTheme,
      isPublicLinkEnabled: true,
      activePrompt: template.defaultPrompt,
      terms,
      bidangList,
      categories: [...template.categories],
      statuses: [...DEFAULT_STATUSES],
      periods: [initialPeriod],
      activePeriodId: periodId,
      members: [
        {
          userId: params.creator.id,
          username: params.creator.username,
          displayName: params.creator.displayName || params.creator.username,
          email: params.creator.email,
          photoURL: params.creator.photoURL,
          role: 'admin',
          joinedAt: nowIso,
        },
      ],
      createdAt: nowIso,
    };

    return { workspace };
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `workspaces/${wsId}`);
    return { error: translateFirebaseError(err, 'Gagal membuat ruang baru di Firestore.') };
  }
}

export async function joinWorkspaceByCode(params: {
  code: string;
  user: User;
}): Promise<{ workspace: Workspace } | { error: string }> {
  if (!db) {
    return { error: 'Firebase belum dikonfigurasi.' };
  }
  const cleanCode = normalizeJoinCode(params.code);
  if (!cleanCode) {
    return { error: 'Masukkan kode ruang terlebih dahulu.' };
  }

  // Langkah 1: cari joinCodes/{KODE} (single getDoc, bukan query)
  const joinCodePath = `joinCodes/${cleanCode}`;
  let codeSnap;
  try {
    codeSnap = await getDoc(doc(db, 'joinCodes', cleanCode));
  } catch (err) {
    return {
      error: formatFirestoreStepError('cari joinCodes', joinCodePath, err, 'Gagal mencari kode gabung.'),
    };
  }

  if (!codeSnap.exists()) {
    return { error: 'Kode tidak ditemukan' };
  }

  const codeData = codeSnap.data();
  const workspaceId = String(codeData.workspaceId || '');
  if (!workspaceId) {
    return { error: 'Kode tidak ditemukan' };
  }

  // Langkah 2: cek/buat workspaces/{id}/members/{uid} dengan role "anggota" (jangan pernah update dokumen workspaces)
  const memberPath = `workspaces/${workspaceId}/members/${params.user.id}`;
  const memberRef = doc(db, 'workspaces', workspaceId, 'members', params.user.id);
  const nowIso = new Date().toISOString();

  let memberRole: WorkspaceRole = 'anggota';
  let joinedAt = nowIso;
  let alreadyMember = false;

  try {
    const memberSnap = await getDoc(memberRef);
    if (memberSnap.exists()) {
      alreadyMember = true;
      memberRole = (memberSnap.data().role || 'anggota') as WorkspaceRole;
      joinedAt = String(memberSnap.data().joinedAt || nowIso);
    }
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    // Jika aturan lama belum mengizinkan getDoc sebelum menjadi anggota, lanjutkan mencoba create members/{uid}
    if (code !== 'permission-denied') {
      return {
        error: formatFirestoreStepError(
          'tulis members',
          memberPath,
          err,
          'Gagal memeriksa keanggotaan ruang.'
        ),
      };
    }
    console.warn(
      `[IdeaCard Join] getDoc(${memberPath}) ditolak (${code}), mencoba create members/{uid} role="anggota".`,
      err
    );
  }

  if (!alreadyMember) {
    try {
      await setDoc(memberRef, {
        role: 'anggota',
        displayName: params.user.displayName || params.user.username,
        username: params.user.username,
        email: params.user.email,
        photoURL: params.user.photoURL || '',
        joinedAt: nowIso,
      });
    } catch (err) {
      return {
        error: formatFirestoreStepError(
          'tulis members',
          memberPath,
          err,
          'Gagal mendaftarkan keanggotaan di ruang.'
        ),
      };
    }
  }

  // Langkah 3: baca workspaces/{id} setelah members/{uid} ada
  const wsRes = await fetchWorkspaceFullWithDiagnostics(workspaceId);
  if ('error' in wsRes) {
    return { error: wsRes.error };
  }
  if ('notFound' in wsRes) {
    return { error: 'Kode tidak ditemukan (dokumen ruang tidak tersedia).' };
  }
  const ws = wsRes.workspace;

  // Langkah 4: tulis users/{uid}/workspaces/{id}
  const userWsPath = `users/${params.user.id}/workspaces/${workspaceId}`;
  try {
    await setDoc(doc(db, 'users', params.user.id, 'workspaces', workspaceId), {
      workspaceId,
      name: ws.name || String(codeData.name || 'Ruang Kelompok'),
      description: ws.description || String(codeData.description || ''),
      joinCode: ws.joinCode || String(codeData.joinCode || cleanCode),
      role: memberRole,
      joinedAt,
    });
  } catch (err) {
    return {
      error: formatFirestoreStepError(
        'tulis users/workspaces',
        userWsPath,
        err,
        'Gagal menyimpan daftar ruang ke profil Anda.'
      ),
    };
  }

  return { workspace: ws };
}

export async function updateWorkspaceJoinCode(
  workspaceId: string,
  rawNewCode: string,
  currentUserUid?: string
): Promise<{ joinCode: string } | { error: string }> {
  if (!db) {
    return { error: 'Firebase belum dikonfigurasi.' };
  }
  const cleanNew = normalizeJoinCode(rawNewCode);
  if (cleanNew.length < 4 || cleanNew.length > 12) {
    return { error: 'Kode ruang harus terdiri dari 4–12 huruf kapital atau angka.' };
  }

  try {
    await runTransaction(db, async (tx) => {
      const wsRef = doc(db!, 'workspaces', workspaceId);
      const wsSnap = await tx.get(wsRef);
      if (!wsSnap.exists()) {
        throw new Error('Ruang tidak ditemukan.');
      }
      const oldCode = normalizeJoinCode(String(wsSnap.data().joinCode || ''));
      if (oldCode === cleanNew) return;

      const newCodeRef = doc(db!, 'joinCodes', cleanNew);
      const newCodeSnap = await tx.get(newCodeRef);
      if (newCodeSnap.exists()) {
        throw new Error('DUPLICATE_CODE');
      }

      const wsData = wsSnap.data();
      if (oldCode) {
        tx.delete(doc(db!, 'joinCodes', oldCode));
      }
      tx.set(newCodeRef, {
        workspaceId,
        name: String(wsData.name || ''),
        description: String(wsData.description || ''),
        template: String(wsData.template || wsData.templateId || 'kosong'),
        joinCode: cleanNew,
        updatedAt: new Date().toISOString(),
      });
      tx.update(wsRef, { joinCode: cleanNew });
      if (currentUserUid) {
        tx.update(doc(db!, 'users', currentUserUid, 'workspaces', workspaceId), {
          joinCode: cleanNew,
        });
      }
    });

    return { joinCode: cleanNew };
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE_CODE') {
      return { error: 'Kode ruang ini sudah dipakai ruang lain. Pilih kombinasi lain.' };
    }
    logFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`);
    return { error: translateFirebaseError(err, 'Gagal mengubah kode ruang.') };
  }
}

export async function updateWorkspace(
  updated: Workspace,
  options?: { syncDivisions?: boolean; syncCategories?: boolean; currentUserUid?: string }
): Promise<void> {
  if (!db) return;
  try {
    const batch = writeBatch(db);
    const wsRef = doc(db, 'workspaces', updated.id);
    batch.update(wsRef, {
      name: updated.name,
      description: updated.description,
      terminology: updated.terms,
      terms: updated.terms,
      themeColor: updated.accentTheme,
      accentTheme: updated.accentTheme,
      activeQuestion: updated.activePrompt,
      activePrompt: updated.activePrompt,
      visibility: updated.isPublicLinkEnabled ? 'publik' : 'privat',
      isPublicLinkEnabled: updated.isPublicLinkEnabled,
      periods: updated.periods,
      activePeriodId: updated.activePeriodId,
      statuses: updated.statuses,
    });

    if (options?.currentUserUid) {
      batch.set(
        doc(db, 'users', options.currentUserUid, 'workspaces', updated.id),
        {
          name: updated.name,
          description: updated.description,
          joinCode: updated.joinCode,
        },
        { merge: true }
      );
    }

    if (options?.syncDivisions !== false) {
      const existingDivs = await getDocs(collection(db, 'workspaces', updated.id, 'divisions'));
      const keepIds = new Set(updated.bidangList.map((b) => b.id));
      existingDivs.docs.forEach((d) => {
        if (!keepIds.has(d.id)) {
          batch.delete(d.ref);
        }
      });
      updated.bidangList.forEach((b, idx) => {
        batch.set(doc(db!, 'workspaces', updated.id, 'divisions', b.id), {
          name: b.name,
          color: b.color,
          icon: b.icon,
          picName: b.picName,
          ...(b.picUserId ? { picUserId: b.picUserId } : {}),
          ...(b.description ? { description: b.description } : {}),
          order: idx,
        });
      });
    }

    if (options?.syncCategories) {
      const existingCats = await getDocs(collection(db, 'workspaces', updated.id, 'categories'));
      existingCats.docs.forEach((d) => batch.delete(d.ref));
      updated.categories.forEach((cat, idx) => {
        batch.set(doc(db!, 'workspaces', updated.id, 'categories', `cat_${idx + 1}`), {
          name: cat,
          order: idx,
        });
      });
    }

    await batch.commit();
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `workspaces/${updated.id}`);
    throw err;
  }
}

export async function updateMemberRole(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole,
  bidangId?: string
): Promise<void> {
  if (!db) return;
  try {
    const memberRef = doc(db, 'workspaces', workspaceId, 'members', userId);
    await updateDoc(memberRef, {
      role,
      ...(bidangId ? { bidangId } : {}),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/members/${userId}`);
    throw err;
  }
}

export async function createNewPeriod(
  workspace: Workspace,
  name: string,
  startDate: string,
  endDate: string
): Promise<Workspace> {
  const nowIso = new Date().toISOString();
  const newPeriod: Period = {
    id: generateId('prd'),
    name: name.trim(),
    startDate,
    endDate,
    isActive: true,
  };
  const updatedPeriods = workspace.periods.map((p) =>
    p.isActive ? { ...p, isActive: false, archivedAt: p.archivedAt || nowIso } : p
  );
  const updated: Workspace = {
    ...workspace,
    periods: [newPeriod, ...updatedPeriods],
    activePeriodId: newPeriod.id,
  };
  await updateWorkspace(updated, { syncDivisions: false });
  return updated;
}

export async function switchActivePeriod(
  workspace: Workspace,
  periodId: string
): Promise<Workspace> {
  const updated: Workspace = {
    ...workspace,
    activePeriodId: periodId,
    periods: workspace.periods.map((p) => ({ ...p, isActive: p.id === periodId })),
  };
  await updateWorkspace(updated, { syncDivisions: false });
  return updated;
}

export function subscribeBidangProposals(
  workspaceId: string,
  onUpdate: (proposals: BidangProposal[]) => void
): () => void {
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'workspaces', workspaceId, 'bidangProposals'),
    (snap) => {
      const list: BidangProposal[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            workspaceId,
            proposedByUserId: String(data.proposedByUserId || ''),
            proposedByName: String(data.proposedByName || 'Pengelola'),
            name: String(data.name || ''),
            color: (data.color || 'purple') as BidangColor,
            icon: String(data.icon || 'Layers'),
            reason: String(data.reason || ''),
            status: (data.status || 'menunggu') as 'menunggu' | 'disetujui' | 'ditolak',
            createdAt: String(data.createdAt || ''),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onUpdate(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/bidangProposals`);
    }
  );
}

export async function submitBidangProposal(params: {
  workspaceId: string;
  proposedByUserId: string;
  proposedByName: string;
  name: string;
  color: BidangColor;
  icon: string;
  reason: string;
}): Promise<void> {
  if (!db) return;
  const id = generateId('bprop');
  await setDoc(doc(db, 'workspaces', params.workspaceId, 'bidangProposals', id), {
    ...params,
    status: 'menunggu',
    createdAt: new Date().toISOString(),
  });
}

export async function resolveBidangProposal(
  workspace: Workspace,
  proposal: BidangProposal,
  decision: 'disetujui' | 'ditolak'
): Promise<void> {
  if (!db) return;
  await updateDoc(
    doc(db, 'workspaces', workspace.id, 'bidangProposals', proposal.id),
    { status: decision }
  );

  if (decision === 'disetujui') {
    const newBidangId = generateId('bdg');
    await setDoc(doc(db, 'workspaces', workspace.id, 'divisions', newBidangId), {
      name: proposal.name,
      color: proposal.color,
      icon: proposal.icon,
      picName: proposal.proposedByName,
      picUserId: proposal.proposedByUserId,
      description: proposal.reason,
      order: workspace.bidangList.length,
    });
  }
}

export async function leaveOrDeleteJoinedIndex(userId: string, workspaceId: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'users', userId, 'workspaces', workspaceId));
}
