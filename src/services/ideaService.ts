import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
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
  AppNotification,
  AppreciationBadge,
  Idea,
  IdeaAddition,
  IdeaComment,
  IdeaStatus,
  ModerationStatus,
  ProposalType,
  ReflectionEntry,
  User,
  ViolationReport,
  WorkspaceRole,
} from '../types/ideacard';

const BLOCKED_WORDS = [
  'bodoh',
  'goblok',
  'tolol',
  'anjing',
  'bangsat',
  'bajingan',
  'bego',
  'idiot',
  'kampret',
  'brengsek',
  'pecundang',
  'sampah',
];

export function checkProfanity(text: string): { clean: boolean; flaggedWords: string[] } {
  const lower = text.toLowerCase();
  const flaggedWords = BLOCKED_WORDS.filter((word) => {
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    return regex.test(lower);
  });
  return { clean: flaggedWords.length === 0, flaggedWords };
}

function mapIdeaDoc(id: string, workspaceId: string, d: Record<string, unknown>): Idea {
  const isAnon = Boolean(d.isAnonymous);
  const authorUid = d.authorUid ? String(d.authorUid) : null;
  const authorName = isAnon
    ? 'Anonim'
    : String(d.authorName || d.authorDisplayName || 'Anggota');

  return {
    id,
    workspaceId,
    periodId: String(d.periodId || ''),
    title: String(d.title || ''),
    content: String(d.body ?? d.content ?? ''),
    category: String(d.category || 'Solusi'),
    bidangId: String(d.divisionId ?? d.bidangId ?? ''),
    proposalType: (d.type ?? d.proposalType ?? 'program') as ProposalType,
    estimatedBenefit: String(d.estimatedBenefit || ''),
    isAnonymous: isAnon,
    showAuthorNameInPublic: isAnon ? true : d.showAuthorNameInPublic !== false,
    authorId: isAnon ? null : authorUid,
    authorDisplayName: authorName,
    wantOralDiscussion: Boolean(d.wantOralDiscussion),
    status: (d.status || 'Baru') as IdeaStatus,
    statusReason: d.statusReason ? String(d.statusReason) : undefined,
    moderationStatus: (d.moderationStatus || 'menunggu') as ModerationStatus,
    themeGroup: String(d.themeGroup || 'Belum Dikelompokkan'),
    votes: Array.isArray(d.votes) ? (d.votes as string[]) : [],
    additions: [],
    comments: [],
    linkedProgramId: d.linkedProgramId ? String(d.linkedProgramId) : undefined,
    createdAt: String(d.createdAt || new Date().toISOString()),
    updatedAt: String(d.updatedAt || d.createdAt || new Date().toISOString()),
  };
}

export function subscribeWorkspaceIdeas(
  workspaceId: string,
  userId: string,
  isManager: boolean,
  onUpdate: (ideas: Idea[], myIdeaIds: Set<string>) => void,
  onError?: (msg: string) => void
): () => void {
  if (!db) {
    onUpdate([], new Set());
    return () => {};
  }

  const baseIdeasMap = new Map<string, Idea>();
  const approvedMap = new Map<string, Idea>();
  const myDirectMap = new Map<string, Idea>();
  const myAnonFetchedMap = new Map<string, Idea>();
  const myIdeaIds = new Set<string>();

  const additionsMap = new Map<string, IdeaAddition[]>();
  const commentsMap = new Map<string, IdeaComment[]>();
  const subUnsubs = new Map<string, () => void>();

  const emit = () => {
    const merged = new Map<string, Idea>();
    if (isManager) {
      baseIdeasMap.forEach((idea, id) => merged.set(id, idea));
    } else {
      myAnonFetchedMap.forEach((idea, id) => merged.set(id, idea));
      myDirectMap.forEach((idea, id) => merged.set(id, idea));
      approvedMap.forEach((idea, id) => merged.set(id, idea));
    }

    // Sync subcollection listeners for active idea IDs
    const activeIds = new Set(merged.keys());
    subUnsubs.forEach((unsub, id) => {
      if (!activeIds.has(id)) {
        unsub();
        subUnsubs.delete(id);
        additionsMap.delete(id);
        commentsMap.delete(id);
      }
    });

    activeIds.forEach((ideaId) => {
      if (subUnsubs.has(ideaId)) return;

      const unsubDev = onSnapshot(
        collection(db!, 'workspaces', workspaceId, 'ideas', ideaId, 'developments'),
        (snap) => {
          const list: IdeaAddition[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ideaId,
                authorId: String(data.authorId || ''),
                authorDisplay: String(data.authorDisplay || 'Anggota'),
                isAnonymous: Boolean(data.isAnonymous),
                content: String(data.content || ''),
                createdAt: String(data.createdAt || ''),
              };
            })
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          additionsMap.set(ideaId, list);
          emitOnlyList();
        },
        (err) => {
          onError?.(
            formatFirestoreStepError(
              'baca ide',
              `workspaces/${workspaceId}/ideas/${ideaId}/developments`,
              err,
              'Gagal membaca tambahan ide.'
            )
          );
        }
      );

      let unsubCmt: () => void;
      const cmtCol = collection(db!, 'workspaces', workspaceId, 'ideas', ideaId, 'comments');
      if (isManager) {
        unsubCmt = onSnapshot(
          cmtCol,
          (snap) => {
            const list: IdeaComment[] = snap.docs
              .map((d) => mapCommentDoc(d.id, ideaId, d.data()))
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            commentsMap.set(ideaId, list);
            emitOnlyList();
          },
          (err) => {
            onError?.(
              formatFirestoreStepError(
                'baca ide',
                `workspaces/${workspaceId}/ideas/${ideaId}/comments`,
                err,
                'Gagal membaca komentar ide.'
              )
            );
          }
        );
      } else {
        const cmtApproved = new Map<string, IdeaComment>();
        const cmtMine = new Map<string, IdeaComment>();
        const mergeCmt = () => {
          const all = new Map<string, IdeaComment>();
          cmtMine.forEach((c, id) => all.set(id, c));
          cmtApproved.forEach((c, id) => all.set(id, c));
          commentsMap.set(
            ideaId,
            Array.from(all.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          );
          emitOnlyList();
        };
        const u1 = onSnapshot(
          query(cmtCol, where('moderationStatus', '==', 'disetujui')),
          (snap) => {
            cmtApproved.clear();
            snap.docs.forEach((d) => cmtApproved.set(d.id, mapCommentDoc(d.id, ideaId, d.data())));
            mergeCmt();
          },
          (err) => {
            onError?.(
              formatFirestoreStepError(
                'baca ide',
                `workspaces/${workspaceId}/ideas/${ideaId}/comments`,
                err,
                'Gagal membaca komentar ide publik.'
              )
            );
          }
        );
        const u2 = onSnapshot(
          query(cmtCol, where('authorId', '==', userId)),
          (snap) => {
            cmtMine.clear();
            snap.docs.forEach((d) => cmtMine.set(d.id, mapCommentDoc(d.id, ideaId, d.data())));
            mergeCmt();
          },
          (err) => {
            onError?.(
              formatFirestoreStepError(
                'baca ide',
                `workspaces/${workspaceId}/ideas/${ideaId}/comments`,
                err,
                'Gagal membaca komentar milik sendiri.'
              )
            );
          }
        );
        unsubCmt = () => {
          u1();
          u2();
        };
      }

      subUnsubs.set(ideaId, () => {
        unsubDev();
        unsubCmt();
      });
    });

    emitOnlyList();
  };

  const emitOnlyList = () => {
    const merged = new Map<string, Idea>();
    if (isManager) {
      baseIdeasMap.forEach((idea, id) => merged.set(id, idea));
    } else {
      myAnonFetchedMap.forEach((idea, id) => merged.set(id, idea));
      myDirectMap.forEach((idea, id) => merged.set(id, idea));
      approvedMap.forEach((idea, id) => merged.set(id, idea));
    }
    const list = Array.from(merged.values())
      .map((idea) => ({
        ...idea,
        additions: additionsMap.get(idea.id) || idea.additions || [],
        comments: commentsMap.get(idea.id) || idea.comments || [],
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    onUpdate(list, new Set(myIdeaIds));
  };

  const unsubs: (() => void)[] = [];

  // Selalu pantau daftar ide milik sendiri (termasuk anonim) di users/{uid}/myIdeas
  const unsubMyRefs = onSnapshot(
    query(collection(db, 'users', userId, 'myIdeas'), where('workspaceId', '==', workspaceId)),
    async (snap) => {
      myIdeaIds.clear();
      const missingIds: string[] = [];
      snap.docs.forEach((d) => {
        myIdeaIds.add(d.id);
        if (!isManager && !approvedMap.has(d.id) && !myDirectMap.has(d.id)) {
          missingIds.push(d.id);
        }
      });

      if (!isManager && missingIds.length > 0) {
        await Promise.all(
          missingIds.map(async (ideaId) => {
            try {
              const docSnap = await getDoc(doc(db!, 'workspaces', workspaceId, 'ideas', ideaId));
              if (docSnap.exists()) {
                myAnonFetchedMap.set(
                  ideaId,
                  mapIdeaDoc(ideaId, workspaceId, docSnap.data() as Record<string, unknown>)
                );
              }
            } catch {
              // Abaikan jika ide sudah dihapus
            }
          })
        );
      }
      emit();
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `users/${userId}/myIdeas`);
    }
  );
  unsubs.push(unsubMyRefs);

  const ideasRef = collection(db, 'workspaces', workspaceId, 'ideas');

  if (isManager) {
    const unsubAll = onSnapshot(
      ideasRef,
      (snap) => {
        baseIdeasMap.clear();
        snap.docs.forEach((d) => {
          baseIdeasMap.set(d.id, mapIdeaDoc(d.id, workspaceId, d.data() as Record<string, unknown>));
        });
        emit();
      },
      (err) => {
        onError?.(
          formatFirestoreStepError(
            'baca ide',
            `workspaces/${workspaceId}/ideas`,
            err,
            'Gagal memuat daftar ide.'
          )
        );
      }
    );
    unsubs.push(unsubAll);
  } else {
    const unsubApproved = onSnapshot(
      query(ideasRef, where('moderationStatus', '==', 'disetujui')),
      (snap) => {
        approvedMap.clear();
        snap.docs.forEach((d) => {
          approvedMap.set(d.id, mapIdeaDoc(d.id, workspaceId, d.data() as Record<string, unknown>));
        });
        emit();
      },
      (err) => {
        onError?.(
          formatFirestoreStepError(
            'baca ide',
            `workspaces/${workspaceId}/ideas`,
            err,
            'Gagal memuat daftar ide publik.'
          )
        );
      }
    );
    const unsubMine = onSnapshot(
      query(ideasRef, where('authorUid', '==', userId)),
      (snap) => {
        myDirectMap.clear();
        snap.docs.forEach((d) => {
          myDirectMap.set(d.id, mapIdeaDoc(d.id, workspaceId, d.data() as Record<string, unknown>));
        });
        emit();
      },
      (err) => {
        onError?.(
          formatFirestoreStepError(
            'baca ide',
            `workspaces/${workspaceId}/ideas`,
            err,
            'Gagal memuat daftar ide pribadi.'
          )
        );
      }
    );
    unsubs.push(unsubApproved, unsubMine);
  }

  return () => {
    unsubs.forEach((u) => u());
    subUnsubs.forEach((u) => u());
    subUnsubs.clear();
  };
}

function mapCommentDoc(id: string, ideaId: string, data: Record<string, unknown>): IdeaComment {
  return {
    id,
    ideaId,
    authorId: String(data.authorId || ''),
    authorDisplay: String(data.authorDisplay || 'Anggota'),
    authorRole: (data.authorRole || 'anggota') as WorkspaceRole,
    isAdvisorNote: Boolean(data.isAdvisorNote),
    content: String(data.content || ''),
    moderationStatus: (data.moderationStatus || 'menunggu') as ModerationStatus,
    createdAt: String(data.createdAt || ''),
  };
}

export function getMyIdeasFromList(ideas: Idea[], userId: string, myIdeaIds: Set<string>): Idea[] {
  return ideas.filter((idea) => idea.authorId === userId || myIdeaIds.has(idea.id));
}

export function getPublicIdeasFromList(ideas: Idea[], periodId?: string): Idea[] {
  return ideas.filter(
    (idea) =>
      (!periodId || idea.periodId === periodId) &&
      idea.moderationStatus === 'disetujui' &&
      (idea.isAnonymous || idea.showAuthorNameInPublic)
  );
}

export async function createIdea(params: {
  workspaceId: string;
  periodId: string;
  user: User;
  title: string;
  content: string;
  category: string;
  bidangId: string;
  proposalType: ProposalType;
  estimatedBenefit: string;
  isAnonymous: boolean;
  showAuthorNameInPublic: boolean;
  wantOralDiscussion: boolean;
  autoApproveModeration?: boolean;
}): Promise<{ idea: Idea } | { error: string }> {
  if (!db) {
    return { error: 'Firebase belum dikonfigurasi.' };
  }
  const profanity = checkProfanity(`${params.title} ${params.content} ${params.estimatedBenefit}`);
  if (!profanity.clean) {
    return {
      error: `Terdapat kata yang kurang pantas (${profanity.flaggedWords.join(', ')}). Mari gunakan bahasa yang saling menghargai.`,
    };
  }

  const now = new Date().toISOString();
  const ideaId = generateId('idea');
  const display = params.isAnonymous
    ? 'Anonim'
    : params.user.displayName || params.user.username;
  const moderationStatus: ModerationStatus = params.autoApproveModeration ? 'disetujui' : 'menunggu';

  try {
    const batch = writeBatch(db);
    const ideaRef = doc(db, 'workspaces', params.workspaceId, 'ideas', ideaId);
    batch.set(ideaRef, {
      title: params.title.trim(),
      body: params.content.trim(),
      content: params.content.trim(),
      category: params.category,
      divisionId: params.bidangId,
      bidangId: params.bidangId,
      type: params.proposalType,
      proposalType: params.proposalType,
      estimatedBenefit: params.estimatedBenefit.trim(),
      isAnonymous: params.isAnonymous,
      showAuthorNameInPublic: params.isAnonymous ? true : params.showAuthorNameInPublic,
      authorUid: params.isAnonymous ? null : params.user.id,
      authorName: display,
      wantOralDiscussion: params.wantOralDiscussion,
      status: 'Baru',
      moderationStatus,
      themeGroup: 'Belum Dikelompokkan',
      votes: [],
      periodId: params.periodId,
      createdAt: now,
      updatedAt: now,
    });

    if (params.isAnonymous) {
      batch.set(doc(db, 'workspaces', params.workspaceId, 'private_authors', ideaId), {
        authorUid: params.user.id,
        authorName: params.user.displayName || params.user.username,
        authorEmail: params.user.email,
        createdAt: now,
      });
    }

    // Simpan referensi di users/{uid}/myIdeas agar riwayat & lencana tetap terhitung walau anonim
    batch.set(doc(db, 'users', params.user.id, 'myIdeas', ideaId), {
      workspaceId: params.workspaceId,
      ideaId,
      isAnonymous: params.isAnonymous,
      createdAt: now,
    });

    await batch.commit();

    const newIdea: Idea = {
      id: ideaId,
      workspaceId: params.workspaceId,
      periodId: params.periodId,
      title: params.title.trim(),
      content: params.content.trim(),
      category: params.category,
      bidangId: params.bidangId,
      proposalType: params.proposalType,
      estimatedBenefit: params.estimatedBenefit.trim(),
      isAnonymous: params.isAnonymous,
      showAuthorNameInPublic: params.isAnonymous ? true : params.showAuthorNameInPublic,
      authorId: params.isAnonymous ? null : params.user.id,
      authorDisplayName: display,
      wantOralDiscussion: params.wantOralDiscussion,
      status: 'Baru',
      moderationStatus,
      themeGroup: 'Belum Dikelompokkan',
      votes: [],
      additions: [],
      comments: [],
      createdAt: now,
      updatedAt: now,
    };

    return { idea: newIdea };
  } catch (err) {
    logFirestoreError(err, OperationType.CREATE, `workspaces/${params.workspaceId}/ideas/${ideaId}`);
    return { error: translateFirebaseError(err, 'Gagal mengirim kartu ide ke server.') };
  }
}

export async function addIdeaExtension(params: {
  workspaceId: string;
  idea: Idea;
  user: User;
  content: string;
  isAnonymous: boolean;
}): Promise<{ ok: true } | { error: string }> {
  if (!db) return { error: 'Firebase belum dikonfigurasi.' };
  const profanity = checkProfanity(params.content);
  if (!profanity.clean) {
    return {
      error: `Tambahan ide mengandung kata yang kurang membangun (${profanity.flaggedWords.join(', ')}). Ingat prinsip brainwriting: tambah & bangun tanpa menyerang.`,
    };
  }

  const devId = generateId('add');
  const now = new Date().toISOString();
  const authorDisplay = params.isAnonymous
    ? 'Pengembang Anonim'
    : params.user.displayName || params.user.username;

  try {
    await setDoc(
      doc(db, 'workspaces', params.workspaceId, 'ideas', params.idea.id, 'developments', devId),
      {
        ideaId: params.idea.id,
        authorId: params.user.id,
        authorDisplay,
        isAnonymous: params.isAnonymous,
        content: params.content.trim(),
        createdAt: now,
      }
    );

    if (params.idea.authorId && params.idea.authorId !== params.user.id) {
      await pushNotification({
        workspaceId: params.workspaceId,
        userId: params.idea.authorId,
        title: 'Idemu dikembangkan!',
        message: `${authorDisplay} menambahkan gagasan lanjutan pada "${params.idea.title}".`,
        type: 'success',
        linkTab: 'detail',
        linkId: params.idea.id,
      });
    }

    return { ok: true };
  } catch (err) {
    logFirestoreError(err, OperationType.CREATE, `workspaces/${params.workspaceId}/ideas/${params.idea.id}/developments`);
    return { error: translateFirebaseError(err, 'Gagal mengirim tambahan ide.') };
  }
}

export async function toggleVoteIdea(
  workspaceId: string,
  ideaId: string,
  userId: string,
  currentlyVoted: boolean
): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'ideas', ideaId), {
      votes: currentlyVoted ? arrayRemove(userId) : arrayUnion(userId),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/ideas/${ideaId}`);
    throw err;
  }
}

export async function addIdeaComment(params: {
  workspaceId: string;
  ideaId: string;
  user: User;
  role: WorkspaceRole;
  content: string;
  isAdvisorNote?: boolean;
  autoApprove?: boolean;
}): Promise<{ ok: true } | { error: string }> {
  if (!db) return { error: 'Firebase belum dikonfigurasi.' };
  const profanity = checkProfanity(params.content);
  if (!profanity.clean) {
    return {
      error: `Komentar terdeteksi mengandung kata yang kurang sopan (${profanity.flaggedWords.join(', ')}).`,
    };
  }

  const cmtId = generateId('cmt');
  try {
    await setDoc(
      doc(db, 'workspaces', params.workspaceId, 'ideas', params.ideaId, 'comments', cmtId),
      {
        ideaId: params.ideaId,
        authorId: params.user.id,
        authorDisplay: params.user.displayName || params.user.username,
        authorRole: params.role,
        isAdvisorNote: Boolean(params.isAdvisorNote),
        content: params.content.trim(),
        moderationStatus: params.autoApprove ? 'disetujui' : 'menunggu',
        createdAt: new Date().toISOString(),
      }
    );
    return { ok: true };
  } catch (err) {
    logFirestoreError(err, OperationType.CREATE, `workspaces/${params.workspaceId}/ideas/${params.ideaId}/comments`);
    return { error: translateFirebaseError(err, 'Gagal mengirim komentar.') };
  }
}

export async function moderateComment(
  workspaceId: string,
  ideaId: string,
  commentId: string,
  decision: ModerationStatus
): Promise<void> {
  if (!db) return;
  await updateDoc(
    doc(db, 'workspaces', workspaceId, 'ideas', ideaId, 'comments', commentId),
    { moderationStatus: decision }
  );
}

export async function updateIdeaStatus(
  workspaceId: string,
  idea: Idea,
  status: IdeaStatus,
  reason?: string,
  linkedProgramId?: string
): Promise<void> {
  if (!db) return;
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'workspaces', workspaceId, 'ideas', idea.id), {
    status,
    statusReason: reason?.trim() || idea.statusReason || '',
    ...(linkedProgramId ? { linkedProgramId } : {}),
    updatedAt: now,
  });

  if (idea.authorId) {
    await pushNotification({
      workspaceId,
      userId: idea.authorId,
      title: `Status ide berubah: ${status}`,
      message: reason
        ? `Ide "${idea.title}" kini berstatus ${status}. Catatan: ${reason}`
        : `Ide "${idea.title}" kini berstatus ${status}.`,
      type: status === 'Ditolak' ? 'warning' : 'info',
      linkTab: 'detail',
      linkId: idea.id,
    });
  }
}

export async function updateIdeaModeration(
  workspaceId: string,
  idea: Idea,
  moderationStatus: ModerationStatus,
  reason?: string
): Promise<void> {
  if (!db) return;
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'workspaces', workspaceId, 'ideas', idea.id), {
    moderationStatus,
    status: moderationStatus === 'ditolak' ? 'Ditolak' : idea.status,
    statusReason: reason || idea.statusReason || '',
    updatedAt: now,
  });

  if (idea.authorId) {
    await pushNotification({
      workspaceId,
      userId: idea.authorId,
      title:
        moderationStatus === 'disetujui'
          ? 'Idemu lolos moderasi!'
          : 'Ide perlu penyesuaian',
      message:
        moderationStatus === 'disetujui'
          ? `Ide "${idea.title}" sudah tampil di Dashboard Publik.`
          : `Ide "${idea.title}" tidak ditayangkan. ${reason || ''}`,
      type: moderationStatus === 'disetujui' ? 'success' : 'warning',
      linkTab: 'detail',
      linkId: idea.id,
    });
  }
}

export async function updateIdeaThemeGroup(
  workspaceId: string,
  idea: Idea,
  themeGroup: string
): Promise<void> {
  if (!db) return;
  const nextStatus: IdeaStatus =
    idea.status === 'Baru' && themeGroup !== 'Belum Dikelompokkan'
      ? 'Dikelompokkan'
      : idea.status;
  await updateDoc(doc(db, 'workspaces', workspaceId, 'ideas', idea.id), {
    themeGroup,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });
}

// Laporan Pelanggaran & Brankas Private Authors (khusus Admin)
export function subscribeWorkspaceReports(
  workspaceId: string,
  userId: string,
  isManager: boolean,
  onUpdate: (reports: ViolationReport[]) => void
): () => void {
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  const col = collection(db, 'workspaces', workspaceId, 'reports');
  const q = isManager ? col : query(col, where('reportedByUserId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const list: ViolationReport[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            workspaceId,
            ideaId: String(data.ideaId || ''),
            reportedByUserId: String(data.reportedByUserId || ''),
            reportedByName: String(data.reportedByName || ''),
            reason: String(data.reason || ''),
            status: (data.status || 'terbuka') as 'terbuka' | 'ditinjau' | 'selesai',
            identityRevealedByAdmin: data.identityRevealedByAdmin
              ? String(data.identityRevealedByAdmin)
              : undefined,
            identityRevealedAt: data.identityRevealedAt
              ? String(data.identityRevealedAt)
              : undefined,
            resolutionNote: data.resolutionNote ? String(data.resolutionNote) : undefined,
            createdAt: String(data.createdAt || ''),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onUpdate(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/reports`);
    }
  );
}

export async function submitViolationReport(params: {
  workspaceId: string;
  ideaId: string;
  reportedByUserId: string;
  reportedByName: string;
  reason: string;
}): Promise<void> {
  if (!db) return;
  const rptId = generateId('rpt');
  await setDoc(doc(db, 'workspaces', params.workspaceId, 'reports', rptId), {
    ...params,
    status: 'terbuka',
    createdAt: new Date().toISOString(),
  });
}

export async function revealAnonymousAuthorForReport(
  workspaceId: string,
  report: ViolationReport,
  adminDisplayName: string
): Promise<{ authorName: string } | { error: string }> {
  if (!db) return { error: 'Firebase belum dikonfigurasi.' };
  try {
    const vaultSnap = await getDoc(
      doc(db, 'workspaces', workspaceId, 'private_authors', report.ideaId)
    );
    if (!vaultSnap.exists()) {
      return { error: 'Data pengirim anonim tidak tersedia untuk kartu ide ini.' };
    }
    const vaultData = vaultSnap.data();
    const authorName = String(
      vaultData.authorName || vaultData.authorEmail || vaultData.authorUid || 'Tidak diketahui'
    );
    await updateDoc(doc(db, 'workspaces', workspaceId, 'reports', report.id), {
      status: 'ditinjau',
      identityRevealedByAdmin: adminDisplayName,
      identityRevealedAt: new Date().toISOString(),
    });
    return { authorName };
  } catch (err) {
    logFirestoreError(err, OperationType.GET, `workspaces/${workspaceId}/private_authors/${report.ideaId}`);
    return {
      error: translateFirebaseError(
        err,
        'Hanya Admin ruang yang diizinkan membaca brankas identitas anonim.'
      ),
    };
  }
}

export async function resolveReport(
  workspaceId: string,
  reportId: string,
  note: string
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'workspaces', workspaceId, 'reports', reportId), {
    status: 'selesai',
    resolutionNote: note,
  });
}

// Refleksi Kenyamanan
export function subscribeUserReflections(
  workspaceId: string,
  userId: string,
  onUpdate: (entries: ReflectionEntry[]) => void
): () => void {
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'workspaces', workspaceId, 'reflections'),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ReflectionEntry[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          workspaceId,
          userId: String(data.userId || userId),
          ideaId: String(data.ideaId || ''),
          comfortScore: Number(data.comfortScore || 5),
          safetyScore: Number(data.safetyScore || 5),
          createdAt: String(data.createdAt || ''),
        };
      });
      onUpdate(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/reflections`);
    }
  );
}

export async function saveReflection(params: {
  workspaceId: string;
  userId: string;
  ideaId: string;
  comfortScore: number;
  safetyScore: number;
}): Promise<void> {
  if (!db) return;
  const refId = generateId('ref');
  await setDoc(doc(db, 'workspaces', params.workspaceId, 'reflections', refId), {
    ...params,
    createdAt: new Date().toISOString(),
  });
}

// Notifikasi
export function subscribeUserNotifications(
  workspaceId: string,
  userId: string,
  onUpdate: (list: AppNotification[]) => void
): () => void {
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'workspaces', workspaceId, 'notifications'),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: AppNotification[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            workspaceId,
            userId: String(data.userId || userId),
            title: String(data.title || ''),
            message: String(data.message || ''),
            type: (data.type || 'info') as 'info' | 'success' | 'warning',
            linkTab: data.linkTab ? String(data.linkTab) : undefined,
            linkId: data.linkId ? String(data.linkId) : undefined,
            read: Boolean(data.read),
            createdAt: String(data.createdAt || ''),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onUpdate(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}/notifications`);
    }
  );
}

export async function pushNotification(
  params: Omit<AppNotification, 'id' | 'read' | 'createdAt'>
): Promise<void> {
  if (!db) return;
  const id = generateId('ntf');
  try {
    await setDoc(doc(db, 'workspaces', params.workspaceId, 'notifications', id), {
      ...params,
      read: false,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.CREATE, `workspaces/${params.workspaceId}/notifications`);
  }
}

export async function markAllNotificationsRead(workspaceId: string, userId: string): Promise<void> {
  if (!db) return;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'notifications'),
    where('userId', '==', userId)
  );
  const snap = await getDocs(q);
  const batch = writeBatch(db);
  snap.docs.forEach((d) => {
    if (!d.data().read) {
      batch.update(d.ref, { read: true });
    }
  });
  await batch.commit();
}

export function computeUserBadges(
  ideas: Idea[],
  userId: string,
  myIdeaIds: Set<string>
): AppreciationBadge[] {
  const myIdeas = getMyIdeasFromList(ideas, userId, myIdeaIds);
  const myAdditionsCount = ideas.reduce(
    (acc, idea) => acc + idea.additions.filter((a) => a.authorId === userId).length,
    0
  );
  const myOralCount = myIdeas.filter((i) => i.wantOralDiscussion).length;

  const weekBuckets = new Set<string>();
  myIdeas.forEach((idea) => {
    const d = new Date(idea.createdAt);
    const week = Math.floor(d.getTime() / (7 * 24 * 60 * 60 * 1000));
    weekBuckets.add(String(week));
  });
  ideas.forEach((idea) => {
    idea.additions
      .filter((a) => a.authorId === userId)
      .forEach((a) => {
        const d = new Date(a.createdAt);
        const week = Math.floor(d.getTime() / (7 * 24 * 60 * 60 * 1000));
        weekBuckets.add(String(week));
      });
  });

  const weeksActive = weekBuckets.size;

  return [
    {
      id: 'badge_pemantik',
      name: 'Pemantik Ide',
      description: 'Berani menuliskan gagasan pertama di ruang kelompok.',
      criteriaText: 'Kirim minimal 1 ide (termasuk mode anonim)',
      earned: myIdeas.length >= 1,
      progressText: `${Math.min(myIdeas.length, 1)}/1 ide`,
      color: 'purple',
    },
    {
      id: 'badge_pengembang',
      name: 'Pengembang Ide',
      description: 'Aktif memperkaya ide teman lewat tambahan membangun tanpa mencela.',
      criteriaText: 'Beri minimal 2 Tambahan Ide',
      earned: myAdditionsCount >= 2,
      progressText: `${Math.min(myAdditionsCount, 2)}/2 tambahan`,
      color: 'mint',
    },
    {
      id: 'badge_konsisten',
      name: 'Konsisten 4 Minggu',
      description: 'Terus berpartisipasi secara berkala menjaga kotak ide tetap hidup.',
      criteriaText: 'Aktif berkontribusi di 4 minggu berbeda',
      earned: weeksActive >= 4,
      progressText: `${Math.min(weeksActive, 4)}/4 minggu`,
      color: 'amber',
    },
    {
      id: 'badge_jembatan',
      name: 'Penjembatan Diskusi',
      description: 'Mengajukan ide yang siap dibahas lisan bersama di forum nyata.',
      criteriaText: 'Ajukan 1 ide dengan opsi "Mau dibahas lisan"',
      earned: myOralCount >= 1,
      progressText: `${Math.min(myOralCount, 1)}/1 ajuan`,
      color: 'sky',
    },
  ];
}
