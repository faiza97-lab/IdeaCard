import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  generateId,
  logFirestoreError,
  translateFirebaseError,
} from '../firebase';
import {
  DocumentationProof,
  Idea,
  MonthlyMonevNote,
  PostActivityEvaluation,
  Program,
  ProgramStatus,
  ProgramTask,
  SuccessIndicator,
} from '../types/ideacard';
import { updateIdeaStatus } from './ideaService';

export interface ProgramTemplate {
  id: string;
  name: string;
  description: string;
  background: string;
  objective: string;
  targetAudience: string;
  defaultIndicators: { label: string; target: string }[];
  defaultTasks: string[];
}

export const PROGRAM_TEMPLATES: ProgramTemplate[] = [
  {
    id: 'tpl_acara',
    name: 'Acara / Kegiatan Bersama',
    description: 'Template acara sekolah, pentas, seminar, atau lomba.',
    background: 'Berawal dari aspirasi anggota untuk menghadirkan kegiatan kolaboratif yang inklusif.',
    objective: 'Meningkatkan kebersamaan dan partisipasi aktif seluruh anggota kelompok.',
    targetAudience: 'Seluruh anggota / siswa',
    defaultIndicators: [
      { label: 'Tingkat kehadiran peserta', target: 'Minimal 80% target peserta hadir' },
      { label: 'Skor kepuasan kegiatan', target: 'Rata-rata minimal 4.0 / 5.0' },
    ],
    defaultTasks: [
      'Menyusun panitia kecil dan pembagian tugas',
      'Mengajukan izin tempat dan jadwal',
      'Publikasi dan pendaftaran peserta',
      'Menyiapkan perlengkapan dan konsumsi',
      'Dokumentasi dan evaluasi pasca kegiatan',
    ],
  },
  {
    id: 'tpl_perbaikan',
    name: 'Perbaikan Fasilitas / Sistem',
    description: 'Menindaklanjuti keluhan atau usulan perbaikan fasilitas & alur kerja.',
    background: 'Menjawab masukan berulang terkait kenyamanan fasilitas atau kejelasan aturan.',
    objective: 'Mewujudkan lingkungan yang lebih nyaman, bersih, dan adil.',
    targetAudience: 'Pengguna fasilitas / seluruh anggota',
    defaultIndicators: [
      { label: 'Penyelesaian perbaikan fisik/sistem', target: '100% sesuai daftar kebutuhan' },
      { label: 'Umpan balik pasca perbaikan', target: 'Minimal 85% menyatakan lebih nyaman' },
    ],
    defaultTasks: [
      'Survei kondisi lapangan dan daftar kebutuhan',
      'Koordinasi dengan pembina / penanggung jawab terkait',
      'Pelaksanaan perbaikan atau pengadaan',
      'Uji coba dan sosialisasi aturan baru',
    ],
  },
  {
    id: 'tpl_edukasi',
    name: 'Kampanye / Literasi & Edukasi',
    description: 'Gerakan rutin, mading, pojok baca, atau kampanye kesadaran.',
    background: 'Membangun kebiasaan positif secara konsisten dengan pendekatan kreatif.',
    objective: 'Meningkatkan kesadaran dan keterlibatan rutin anggota.',
    targetAudience: 'Anggota ruang dan lingkungan sekitar',
    defaultIndicators: [
      { label: 'Rilis konten / sesi edukasi', target: '4 kali dalam 1 bulan' },
      { label: 'Partisipasi aktif anggota', target: 'Minimal 30 kontribusi/tanggapan' },
    ],
    defaultTasks: [
      'Menentukan tema dan materi utama',
      'Membuat desain poster / media publikasi',
      'Pelaksanaan kampanye mingguan',
      'Rekap dampak dan refleksi bulanan',
    ],
  },
];

export type TrafficSignal = 'hijau' | 'kuning' | 'merah';

export interface SignalInfo {
  signal: TrafficSignal;
  label: string;
}

export function getTaskHealthSignal(task: ProgramTask, referenceDate = new Date()): SignalInfo {
  if (task.done) {
    return { signal: 'hijau', label: 'Selesai' };
  }
  const due = new Date(`${task.dueDate}T23:59:59`);
  const diffDays = Math.ceil((due.getTime() - referenceDate.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { signal: 'merah', label: `Terlambat ${Math.abs(diffDays)} hari` };
  }
  if (diffDays <= 3) {
    return { signal: 'kuning', label: diffDays === 0 ? 'Tenggat hari ini' : `${diffDays} hari lagi` };
  }
  return { signal: 'hijau', label: 'Sesuai jadwal' };
}

export function getProgramHealthSignal(program: Program, referenceDate = new Date()): SignalInfo {
  if (program.status === 'Selesai') {
    return { signal: 'hijau', label: 'Selesai Terlaksana' };
  }
  if (program.status === 'Dibatalkan') {
    return { signal: 'merah', label: 'Dibatalkan' };
  }
  if (program.status === 'Tertunda') {
    return { signal: 'kuning', label: 'Tertunda' };
  }
  const hasOverdueTask = program.tasks.some(
    (t) => getTaskHealthSignal(t, referenceDate).signal === 'merah'
  );
  const end = new Date(`${program.endDate}T23:59:59`);
  if (hasOverdueTask || end.getTime() < referenceDate.getTime()) {
    return { signal: 'merah', label: 'Ada Tugas Terlambat' };
  }
  const hasSoonTask = program.tasks.some(
    (t) => getTaskHealthSignal(t, referenceDate).signal === 'kuning'
  );
  if (hasSoonTask || (program.budgetPlanned > 0 && program.budgetRealized > program.budgetPlanned)) {
    return { signal: 'kuning', label: 'Perlu Perhatian' };
  }
  return { signal: 'hijau', label: 'Berjalan Lancar' };
}

export function computeProgressFromTasks(program: Program): number {
  if (program.status === 'Selesai') return 100;
  if (program.tasks.length === 0) return program.progressPercent;
  const doneCount = program.tasks.filter((t) => t.done).length;
  return Math.round((doneCount / program.tasks.length) * 100);
}

export function createEmptyProgram(params: {
  workspaceId: string;
  periodId: string;
  bidangId: string;
  template?: ProgramTemplate;
  linkedIdeaIds?: string[];
  initialName?: string;
  initialBackground?: string;
}): Program {
  const now = new Date();
  const nextWeek = new Date(now);
  nextWeek.setDate(nextWeek.getDate() + 14);
  const tpl = params.template;

  return {
    id: generateId('prg'),
    workspaceId: params.workspaceId,
    periodId: params.periodId,
    bidangId: params.bidangId,
    name: params.initialName || tpl?.name || '',
    background: params.initialBackground || tpl?.background || '',
    objective: tpl?.objective || '',
    targetAudience: tpl?.targetAudience || '',
    scheduleDate: now.toISOString().slice(0, 10),
    endDate: nextWeek.toISOString().slice(0, 10),
    budgetPlanned: 0,
    budgetRealized: 0,
    picName: '',
    teamMembers: [],
    status: 'Perencanaan' as ProgramStatus,
    progressPercent: 0,
    indicators: (tpl?.defaultIndicators || []).map((ind) => ({
      id: generateId('ind'),
      label: ind.label,
      target: ind.target,
      realization: '',
      achieved: false,
    })),
    tasks: (tpl?.defaultTasks || []).map((title, i) => {
      const due = new Date(now);
      due.setDate(due.getDate() + (i + 1) * 3);
      return {
        id: generateId('tsk'),
        title,
        picName: '',
        dueDate: due.toISOString().slice(0, 10),
        done: false,
      };
    }),
    documentation: [],
    linkedIdeaIds: params.linkedIdeaIds || [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

function mapProgramDoc(id: string, workspaceId: string, d: Record<string, unknown>): Program {
  return {
    id,
    workspaceId,
    periodId: String(d.periodId || ''),
    bidangId: String(d.bidangId || ''),
    name: String(d.name || ''),
    background: String(d.background || ''),
    objective: String(d.objective || ''),
    targetAudience: String(d.targetAudience || ''),
    scheduleDate: String(d.scheduleDate || ''),
    endDate: String(d.endDate || ''),
    budgetPlanned: Number(d.budgetPlanned || 0),
    budgetRealized: Number(d.budgetRealized || 0),
    picName: String(d.picName || ''),
    teamMembers: Array.isArray(d.teamMembers) ? (d.teamMembers as string[]) : [],
    status: (d.status || 'Perencanaan') as ProgramStatus,
    progressPercent: Number(d.progressPercent || 0),
    indicators: Array.isArray(d.indicators) ? (d.indicators as SuccessIndicator[]) : [],
    tasks: Array.isArray(d.tasks) ? (d.tasks as ProgramTask[]) : [],
    documentation: Array.isArray(d.documentation) ? (d.documentation as DocumentationProof[]) : [],
    linkedIdeaIds: Array.isArray(d.linkedIdeaIds) ? (d.linkedIdeaIds as string[]) : [],
    evaluation: d.evaluation ? (d.evaluation as PostActivityEvaluation) : undefined,
    createdAt: String(d.createdAt || new Date().toISOString()),
    updatedAt: String(d.updatedAt || new Date().toISOString()),
  };
}

export function subscribeWorkspacePrograms(
  workspaceId: string,
  onUpdate: (programs: Program[]) => void,
  onError?: (msg: string) => void
): () => void {
  if (!db) {
    onUpdate([]);
    return () => {};
  }

  const programMap = new Map<string, Program>();
  const tasksMap = new Map<string, ProgramTask[]>();
  const evalMap = new Map<string, PostActivityEvaluation | undefined>();
  const subUnsubs = new Map<string, () => void>();

  const emitList = () => {
    const list = Array.from(programMap.values())
      .map((prg) => ({
        ...prg,
        tasks: tasksMap.get(prg.id) ?? prg.tasks,
        evaluation: evalMap.has(prg.id) ? evalMap.get(prg.id) : prg.evaluation,
      }))
      .sort((a, b) => a.scheduleDate.localeCompare(b.scheduleDate));
    onUpdate(list);
  };

  const unsubPrograms = onSnapshot(
    collection(db, 'workspaces', workspaceId, 'programs'),
    (snap) => {
      programMap.clear();
      const activeIds = new Set<string>();
      snap.docs.forEach((d) => {
        activeIds.add(d.id);
        programMap.set(d.id, mapProgramDoc(d.id, workspaceId, d.data() as Record<string, unknown>));
      });

      subUnsubs.forEach((unsub, pid) => {
        if (!activeIds.has(pid)) {
          unsub();
          subUnsubs.delete(pid);
          tasksMap.delete(pid);
          evalMap.delete(pid);
        }
      });

      activeIds.forEach((pid) => {
        if (subUnsubs.has(pid)) return;
        const uTasks = onSnapshot(
          collection(db!, 'workspaces', workspaceId, 'programs', pid, 'tasks'),
          (taskSnap) => {
            if (!taskSnap.empty) {
              const tList: ProgramTask[] = taskSnap.docs
                .map((td) => {
                  const data = td.data();
                  return {
                    id: td.id,
                    title: String(data.title || ''),
                    picName: String(data.picName || ''),
                    dueDate: String(data.dueDate || ''),
                    done: Boolean(data.done),
                    order: typeof data.order === 'number' ? data.order : 999,
                  };
                })
                .sort((a, b) => a.order - b.order)
                .map(({ order: _o, ...rest }) => rest);
              tasksMap.set(pid, tList);
              emitList();
            }
          }
        );

        const uEvals = onSnapshot(
          collection(db!, 'workspaces', workspaceId, 'programs', pid, 'evaluations'),
          (evalSnap) => {
            if (!evalSnap.empty) {
              const eData = evalSnap.docs[0].data() as PostActivityEvaluation;
              evalMap.set(pid, eData);
              emitList();
            }
          }
        );

        subUnsubs.set(pid, () => {
          uTasks();
          uEvals();
        });
      });

      emitList();
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/programs`);
      onError?.(translateFirebaseError(err, 'Gagal memuat daftar program.'));
    }
  );

  return () => {
    unsubPrograms();
    subUnsubs.forEach((u) => u());
    subUnsubs.clear();
  };
}

export async function saveProgram(
  program: Program,
  workspaceIdeas: Idea[] = []
): Promise<Program> {
  if (!db) {
    throw new Error('Firebase belum dikonfigurasi.');
  }

  const now = new Date().toISOString();
  const computedProgress = computeProgressFromTasks(program);
  const finalProgram: Program = {
    ...program,
    progressPercent: program.status === 'Selesai' ? 100 : computedProgress,
    updatedAt: now,
  };

  const batch = writeBatch(db);
  const progRef = doc(db, 'workspaces', program.workspaceId, 'programs', finalProgram.id);
  const { evaluation, tasks, ...programDocFields } = finalProgram;

  batch.set(progRef, {
    ...programDocFields,
    tasks,
    ...(evaluation ? { evaluation } : {}),
  });

  // Sinkronkan subkoleksi tasks
  const existingTasks = await getDocs(
    collection(db, 'workspaces', program.workspaceId, 'programs', finalProgram.id, 'tasks')
  );
  const keepTaskIds = new Set(tasks.map((t) => t.id));
  existingTasks.docs.forEach((td) => {
    if (!keepTaskIds.has(td.id)) batch.delete(td.ref);
  });
  tasks.forEach((t, idx) => {
    batch.set(
      doc(db!, 'workspaces', program.workspaceId, 'programs', finalProgram.id, 'tasks', t.id),
      {
        title: t.title,
        picName: t.picName,
        dueDate: t.dueDate,
        done: t.done,
        order: idx,
      }
    );
  });

  // Sinkronkan subkoleksi evaluations
  if (evaluation) {
    batch.set(
      doc(db, 'workspaces', program.workspaceId, 'programs', finalProgram.id, 'evaluations', 'latest'),
      evaluation
    );
  }

  await batch.commit();

  // Sinkronkan status ide asal jika ditautkan
  for (const ideaId of finalProgram.linkedIdeaIds) {
    const linked = workspaceIdeas.find((i) => i.id === ideaId);
    if (linked && linked.status !== 'Dijadikan Program') {
      await updateIdeaStatus(
        program.workspaceId,
        linked,
        'Dijadikan Program',
        undefined,
        finalProgram.id
      );
    }
  }

  return finalProgram;
}

export function getOverdueRemindersFromList(programs: Program[]): {
  programId: string;
  programName: string;
  taskTitle: string;
  dueDate: string;
  daysLate: number;
}[] {
  const now = new Date();
  const reminders: {
    programId: string;
    programName: string;
    taskTitle: string;
    dueDate: string;
    daysLate: number;
  }[] = [];

  programs.forEach((p) => {
    if (p.status === 'Selesai' || p.status === 'Dibatalkan') return;
    p.tasks.forEach((t) => {
      if (t.done) return;
      const due = new Date(`${t.dueDate}T23:59:59`);
      const diffDays = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        reminders.push({
          programId: p.id,
          programName: p.name,
          taskTitle: t.title,
          dueDate: t.dueDate,
          daysLate: Math.abs(diffDays),
        });
      }
    });
  });

  return reminders;
}

export function subscribeMonthlyNotes(
  workspaceId: string,
  onUpdate: (notes: MonthlyMonevNote[]) => void
): () => void {
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'workspaces', workspaceId, 'monthlyNotes'),
    (snap) => {
      const list: MonthlyMonevNote[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          workspaceId,
          monthKey: String(data.monthKey || d.id),
          evaluationSummary: String(data.evaluationSummary || ''),
          followUpPlan: String(data.followUpPlan || ''),
          updatedBy: String(data.updatedBy || ''),
          updatedAt: String(data.updatedAt || ''),
        };
      });
      onUpdate(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/monthlyNotes`);
    }
  );
}

export async function saveMonthlyMonevNote(params: {
  workspaceId: string;
  monthKey: string;
  evaluationSummary: string;
  followUpPlan: string;
  updatedBy: string;
}): Promise<MonthlyMonevNote> {
  if (!db) {
    throw new Error('Firebase belum dikonfigurasi.');
  }
  const note: MonthlyMonevNote = {
    id: params.monthKey,
    ...params,
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'workspaces', params.workspaceId, 'monthlyNotes', params.monthKey), note);
  return note;
}

export function getMonthlySummaryFromLists(
  programs: Program[],
  ideas: Idea[],
  monthKey: string
) {
  const monthIdeas = ideas.filter((i) => i.createdAt.slice(0, 7) === monthKey);
  const monthPrograms = programs.filter(
    (p) =>
      p.scheduleDate.slice(0, 7) === monthKey ||
      p.endDate.slice(0, 7) === monthKey ||
      (p.scheduleDate.slice(0, 7) <= monthKey && p.endDate.slice(0, 7) >= monthKey)
  );

  const plannedCount = monthPrograms.length;
  const completedCount = monthPrograms.filter((p) => p.status === 'Selesai').length;
  const totalTasks = monthPrograms.reduce((acc, p) => acc + p.tasks.length, 0);
  const doneTasks = monthPrograms.reduce(
    (acc, p) => acc + p.tasks.filter((t) => t.done).length,
    0
  );
  const totalBudgetPlanned = monthPrograms.reduce((acc, p) => acc + p.budgetPlanned, 0);
  const totalBudgetRealized = monthPrograms.reduce((acc, p) => acc + p.budgetRealized, 0);

  return {
    monthIdeasCount: monthIdeas.length,
    plannedCount,
    completedCount,
    totalTasks,
    doneTasks,
    taskRate: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
    totalBudgetPlanned,
    totalBudgetRealized,
    budgetAbsorptionRate:
      totalBudgetPlanned > 0
        ? Math.round((totalBudgetRealized / totalBudgetPlanned) * 100)
        : 0,
    monthPrograms,
    monthIdeas,
  };
}
