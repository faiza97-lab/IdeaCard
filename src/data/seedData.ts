import { doc, writeBatch } from 'firebase/firestore';
import {
  OperationType,
  db,
  generateId,
  logFirestoreError,
  translateFirebaseError,
} from '../firebase';
import {
  Idea,
  Program,
  User,
  Workspace,
} from '../types/ideacard';

export function getGuestSampleData(): {
  workspace: Workspace;
  ideas: Idea[];
  programs: Program[];
} {
  const workspace: Workspace = {
    id: 'ws_osis_sma_tamu',
    name: 'OSIS SMA Nusantara',
    description:
      'Kotak ide kolaboratif seluruh siswa SMA Nusantara untuk menampung aspirasi sebelum rapat pleno OSIS.',
    joinCode: 'CONTOH1',
    ownerUid: 'tamu_owner',
    templateId: 'osis_sma',
    accentTheme: 'indigo',
    isPublicLinkEnabled: true,
    activePrompt:
      'Kegiatan jeda tengah semester atau perbaikan fasilitas sekolah apa yang paling kamu butuhkan bulan ini?',
    terms: {
      programSingular: 'Proker',
      programPlural: 'Proker',
      bidangSingular: 'Sekbid',
      memberSingular: 'Siswa',
      meetingName: 'Rapat Pleno',
    },
    bidangList: [
      {
        id: 'bdg_agama',
        name: 'Keagamaan & Karakter',
        color: 'mint',
        icon: 'HeartHandshake',
        picName: 'Dimas Arya',
      },
      {
        id: 'bdg_disiplin',
        name: 'Bela Negara & Kedisiplinan',
        color: 'sky',
        icon: 'Shield',
        picName: 'Rizky Ramadhan',
      },
      {
        id: 'bdg_akademik',
        name: 'Akademik & Literasi',
        color: 'purple',
        icon: 'BookOpen',
        picName: 'Larasati Dewi',
      },
      {
        id: 'bdg_seni',
        name: 'Seni, Olahraga & Bakat',
        color: 'orange',
        icon: 'Palette',
        picName: 'Salsaabila Putri',
      },
      {
        id: 'bdg_humas',
        name: 'Humas & Media Kreatif',
        color: 'coral',
        icon: 'Megaphone',
        picName: 'Fajar Nugroho',
      },
      {
        id: 'bdg_lingkungan',
        name: 'Lingkungan & Kewirausahaan',
        color: 'amber',
        icon: 'Leaf',
        picName: 'Tiara Ayu',
      },
    ],
    categories: ['Pertanyaan', 'Solusi', 'Pendapat', 'Aspirasi Fasilitas'],
    statuses: [
      'Baru',
      'Dikelompokkan',
      'Dibahas',
      'Disetujui',
      'Dijadikan Program',
      'Ditunda',
      'Ditolak',
    ],
    periods: [
      {
        id: 'prd_osis_2026',
        name: 'Semester Ganjil 2026/2027',
        startDate: '2026-07-15',
        endDate: '2026-12-20',
        isActive: true,
      },
    ],
    activePeriodId: 'prd_osis_2026',
    members: [
      {
        userId: 'tamu_owner',
        username: 'rafli_admin',
        displayName: 'Rafli Pratama',
        role: 'admin',
        joinedAt: '2026-08-01T08:00:00.000Z',
      },
      {
        userId: 'tamu_salsa',
        username: 'salsa_inti',
        displayName: 'Salsaabila Putri',
        role: 'pengelola',
        bidangId: 'bdg_seni',
        joinedAt: '2026-08-01T08:15:00.000Z',
      },
      {
        userId: 'tamu_nadia',
        username: 'nadia_siswa',
        displayName: 'Nadia Kusuma',
        role: 'anggota',
        joinedAt: '2026-08-02T09:05:00.000Z',
      },
    ],
    createdAt: '2026-08-01T08:00:00.000Z',
  };

  const ideas: Idea[] = [
    {
      id: 'sample_idea_1',
      workspaceId: workspace.id,
      periodId: 'prd_osis_2026',
      title: 'Sudut Baca Santai & Tukar Buku di Selasar Perpustakaan',
      content:
        'Banyak teman-teman yang suka baca novel atau komik edukasi tapi sungkan masuk ruang baca yang terlalu sunyi. Kalau ada rak tukar buku di selasar dengan beanbag sederhana, suasana istirahat bisa lebih hidup.',
      category: 'Solusi',
      bidangId: 'bdg_akademik',
      proposalType: 'program',
      estimatedBenefit:
        'Meningkatkan minat baca tanpa terasa kaku dan memanfaatkan buku lama yang menumpuk di rumah.',
      isAnonymous: true,
      showAuthorNameInPublic: true,
      authorId: null,
      authorDisplayName: 'Anonim',
      wantOralDiscussion: false,
      status: 'Dijadikan Program',
      moderationStatus: 'disetujui',
      themeGroup: 'Literasi & Ruang Nyaman',
      votes: ['tamu_owner', 'tamu_salsa', 'tamu_nadia', 'tamu_bima'],
      linkedProgramId: 'sample_prg_1',
      additions: [
        {
          id: 'sample_add_1',
          ideaId: 'sample_idea_1',
          authorId: 'tamu_salsa',
          authorDisplay: 'Salsaabila Putri',
          isAnonymous: false,
          content:
            'Tambahan ide: kita bisa buat sistem kupon "1 Buku Masuk = 1 Kupon Tukar" supaya jumlah buku selalu terjaga.',
          createdAt: '2026-09-12T10:20:00.000Z',
        },
        {
          id: 'sample_add_2',
          ideaId: 'sample_idea_1',
          authorId: 'tamu_bima',
          authorDisplay: 'Pengembang Anonim',
          isAnonymous: true,
          content:
            'Setuju! Bisa ditambah kotak saran judul buku yang paling diinginkan siswa untuk pengadaan perpustakaan berikutnya.',
          createdAt: '2026-09-13T14:05:00.000Z',
        },
      ],
      comments: [
        {
          id: 'sample_cmt_1',
          ideaId: 'sample_idea_1',
          authorId: 'tamu_hendra',
          authorDisplay: 'Hendra Wijaya, S.Pd',
          authorRole: 'pengamat',
          isAdvisorNote: true,
          content:
            'Catatan Pembina: Ibu Pustakawan sangat mendukung konsep rak tukar buku ini selama ada piket penataan mingguan.',
          moderationStatus: 'disetujui',
          createdAt: '2026-09-14T09:00:00.000Z',
        },
      ],
      createdAt: '2026-09-10T08:30:00.000Z',
      updatedAt: '2026-09-15T11:00:00.000Z',
    },
    {
      id: 'sample_idea_2',
      workspaceId: workspace.id,
      periodId: 'prd_osis_2026',
      title: 'Jumat Akustik & Panggung Ekspresi Siswa Pemalu',
      content:
        'Selama ini yang tampil di acara sekolah hanya band yang sudah terkenal. Bagaimana kalau dibuat sesi 20 menit setiap dua minggu sekali saat istirahat kedua untuk solo gitar, puisi, atau stand-up ringan tanpa audisi berat?',
      category: 'Solusi',
      bidangId: 'bdg_seni',
      proposalType: 'acara',
      estimatedBenefit: 'Memberi panggung ramah bagi siswa yang ingin mencoba tampil tanpa tekanan kompetisi.',
      isAnonymous: false,
      showAuthorNameInPublic: true,
      authorId: 'tamu_nadia',
      authorDisplayName: 'Nadia Kusuma',
      wantOralDiscussion: true,
      status: 'Dijadikan Program',
      moderationStatus: 'disetujui',
      themeGroup: 'Kreativitas & Apresiasi Siswa',
      votes: ['tamu_owner', 'tamu_salsa', 'tamu_nadia'],
      linkedProgramId: 'sample_prg_2',
      additions: [
        {
          id: 'sample_add_3',
          ideaId: 'sample_idea_2',
          authorId: 'tamu_owner',
          authorDisplay: 'Rafli Pratama',
          isAnonymous: false,
          content:
            'Tambahan: Sekbid Humas bisa siapkan mikrofon dan kotak apresiasi kertas biar penonton menulis pujian tulus untuk penampil.',
          createdAt: '2026-10-03T11:15:00.000Z',
        },
      ],
      comments: [],
      createdAt: '2026-10-02T09:00:00.000Z',
      updatedAt: '2026-10-05T15:00:00.000Z',
    },
    {
      id: 'sample_idea_3',
      workspaceId: workspace.id,
      periodId: 'prd_osis_2026',
      title: 'Stasiun Isi Ulang Air Minum & Bank Botol Guna Ulang',
      content:
        'Harga air mineral kemasan di kantin cukup menguras uang saku dan menghasilkan banyak sampah plastik. Usul pengadaan 2 dispenser galon isi ulang bersubsidi kas OSIS/koperasi di dekat lapangan.',
      category: 'Aspirasi Fasilitas',
      bidangId: 'bdg_lingkungan',
      proposalType: 'perbaikan',
      estimatedBenefit: 'Mengurangi sampah botol plastik hingga 40% dan menghemat pengeluaran harian siswa.',
      isAnonymous: true,
      showAuthorNameInPublic: true,
      authorId: null,
      authorDisplayName: 'Anonim',
      wantOralDiscussion: true,
      status: 'Dibahas',
      moderationStatus: 'disetujui',
      themeGroup: 'Sekolah Hijau & Fasilitas',
      votes: ['tamu_owner', 'tamu_nadia', 'tamu_salsa', 'tamu_bima', 'tamu_hendra'],
      additions: [
        {
          id: 'sample_add_4',
          ideaId: 'sample_idea_3',
          authorId: 'tamu_nadia',
          authorDisplay: 'Nadia Kusuma',
          isAnonymous: false,
          content:
            'Bisa kerja sama dengan piket Sekbid Lingkungan untuk cek kebersihan keran dispenser setiap pagi dan siang.',
          createdAt: '2026-10-20T12:10:00.000Z',
        },
      ],
      comments: [],
      createdAt: '2026-10-18T13:45:00.000Z',
      updatedAt: '2026-10-22T10:00:00.000Z',
    },
    {
      id: 'sample_idea_4',
      workspaceId: workspace.id,
      periodId: 'prd_osis_2026',
      title: 'Kapan Jadwal Perbaikan Loker Parkir Sepeda & Helm?',
      content:
        'Beberapa gantungan helm di area parkir barat sudah berkarat dan patah sehingga helm sering jatuh saat hujan. Apakah ada rencana perbaikan sebelum musim hujan makin sering?',
      category: 'Pertanyaan',
      bidangId: 'bdg_disiplin',
      proposalType: 'perbaikan',
      estimatedBenefit: 'Helm siswa tetap aman dan tidak basah saat diparkir.',
      isAnonymous: true,
      showAuthorNameInPublic: true,
      authorId: null,
      authorDisplayName: 'Anonim',
      wantOralDiscussion: false,
      status: 'Disetujui',
      moderationStatus: 'disetujui',
      themeGroup: 'Sekolah Hijau & Fasilitas',
      votes: ['tamu_nadia', 'tamu_bima'],
      additions: [],
      comments: [],
      createdAt: '2026-11-02T07:50:00.000Z',
      updatedAt: '2026-11-04T09:00:00.000Z',
    },
    {
      id: 'sample_idea_5',
      workspaceId: workspace.id,
      periodId: 'prd_osis_2026',
      title: 'Podcast Mingguan "Suara Lorong" Bahas Tips Ujian & Kesehatan Mental',
      content:
        'Membuat rekaman audio 10 menit di ruang studio OSIS yang diputar saat jam istirahat atau diunggah ke mading QR code sekolah, berisi curhatan anonim yang dijawab guru BK dan kakak kelas.',
      category: 'Solusi',
      bidangId: 'bdg_humas',
      proposalType: 'program',
      estimatedBenefit:
        'Siswa yang bingung soal jurusan kuliah atau stres tugas punya tempat bertanya yang terasa dekat.',
      isAnonymous: false,
      showAuthorNameInPublic: true,
      authorId: 'tamu_salsa',
      authorDisplayName: 'Salsaabila Putri',
      wantOralDiscussion: true,
      status: 'Dibahas',
      moderationStatus: 'disetujui',
      themeGroup: 'Kreativitas & Apresiasi Siswa',
      votes: ['tamu_owner', 'tamu_nadia'],
      additions: [],
      comments: [],
      createdAt: '2026-11-05T11:20:00.000Z',
      updatedAt: '2026-11-07T08:00:00.000Z',
    },
    {
      id: 'sample_idea_6',
      workspaceId: workspace.id,
      periodId: 'prd_osis_2026',
      title: 'Bazar Seragam Layak Pakai & Buku Bekas Akhir Semester',
      content:
        'Daripada seragam olahraga atau buku paket kelas X menganggur di lemari, bisa dikumpulkan untuk bazar murah atau hibah bagi adik kelas yang membutuhkan.',
      category: 'Pendapat',
      bidangId: 'bdg_agama',
      proposalType: 'acara',
      estimatedBenefit: 'Membantu meringankan biaya perlengkapan siswa baru dengan cara yang bermartabat.',
      isAnonymous: false,
      showAuthorNameInPublic: true,
      authorId: 'tamu_bima',
      authorDisplayName: 'Bima Mahendra',
      wantOralDiscussion: false,
      status: 'Dikelompokkan',
      moderationStatus: 'disetujui',
      themeGroup: 'Kepedulian & Sosial',
      votes: ['tamu_owner', 'tamu_salsa', 'tamu_nadia'],
      additions: [],
      comments: [],
      createdAt: '2026-11-09T14:00:00.000Z',
      updatedAt: '2026-11-10T10:00:00.000Z',
    },
  ];

  const programs: Program[] = [
    {
      id: 'sample_prg_1',
      workspaceId: workspace.id,
      periodId: 'prd_osis_2026',
      bidangId: 'bdg_akademik',
      name: 'Sudut Baca & Rak Tukar Buku Selasar',
      background:
        'Lahir dari ide siswa yang menginginkan suasana membaca santai dan akses pertukaran buku antar angkatan.',
      objective: 'Menghadirkan ruang baca santai di selasar perpustakaan dengan minimal 60 buku rotasi.',
      targetAudience: 'Seluruh siswa SMA Nusantara kelas X–XII',
      scheduleDate: '2026-10-05',
      endDate: '2026-11-28',
      budgetPlanned: 650000,
      budgetRealized: 590000,
      picName: 'Larasati Dewi',
      teamMembers: ['Larasati Dewi', 'Nadia Kusuma', 'Salsaabila Putri'],
      status: 'Berjalan',
      progressPercent: 75,
      indicators: [
        {
          id: 'sample_ind_1',
          label: 'Koleksi buku donasi & tukar terkumpul',
          target: '60 judul buku layak baca',
          realization: '74 judul buku terkumpul',
          achieved: true,
        },
      ],
      tasks: [
        {
          id: 'sample_tsk_1',
          title: 'Koordinasi izin lokasi dengan Kepala Perpustakaan',
          picName: 'Larasati Dewi',
          dueDate: '2026-10-10',
          done: true,
        },
        {
          id: 'sample_tsk_2',
          title: 'Pengadaan 3 beanbag dan rak kayu lipat',
          picName: 'Rafli Pratama',
          dueDate: '2026-10-20',
          done: true,
        },
      ],
      documentation: [],
      linkedIdeaIds: ['sample_idea_1'],
      createdAt: '2026-09-20T08:00:00.000Z',
      updatedAt: '2026-11-05T10:00:00.000Z',
    },
    {
      id: 'sample_prg_2',
      workspaceId: workspace.id,
      periodId: 'prd_osis_2026',
      bidangId: 'bdg_seni',
      name: 'Jumat Akustik & Panggung Ekspresi Tanpa Audisi',
      background:
        'Memberikan wadah tampil yang ramah bagi siswa yang ingin mencoba musik, puisi, atau monolog.',
      objective: 'Menyelenggarakan 2 sesi panggung ekspresi per bulan dengan suasana saling mendukung.',
      targetAudience: 'Siswa peminat seni, sastra, dan penonton umum',
      scheduleDate: '2026-11-06',
      endDate: '2026-11-27',
      budgetPlanned: 400000,
      budgetRealized: 325000,
      picName: 'Salsaabila Putri',
      teamMembers: ['Salsaabila Putri', 'Fajar Nugroho'],
      status: 'Berjalan',
      progressPercent: 50,
      indicators: [],
      tasks: [],
      documentation: [],
      linkedIdeaIds: ['sample_idea_2'],
      createdAt: '2026-10-12T08:00:00.000Z',
      updatedAt: '2026-11-08T10:00:00.000Z',
    },
  ];

  return { workspace, ideas, programs };
}

export async function seedWorkspaceSampleData(
  workspace: Workspace,
  currentUser: User
): Promise<{ ideasAdded: number; programsAdded: number } | { error: string }> {
  if (!db) {
    return { error: 'Firebase belum dikonfigurasi.' };
  }

  const pickBidangId = (index: number) =>
    workspace.bidangList[index % workspace.bidangList.length]?.id ||
    workspace.bidangList[0]?.id ||
    'bdg_umum';
  const pickCat = (preferred: string) =>
    workspace.categories.includes(preferred)
      ? preferred
      : workspace.categories[0] || 'Solusi';

  const now = new Date();
  const monthKey = now.toISOString().slice(0, 7);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 2);
  const nextWeek = new Date(now);
  nextWeek.setDate(nextWeek.getDate() + 10);

  const authorDisplay = currentUser.displayName || currentUser.username;

  const sampleIdeasSpec = [
    {
      id: generateId('idea'),
      title: 'Sudut Baca Santai & Tukar Buku di Selasar',
      body: 'Banyak anggota suka membaca tapi sungkan masuk ruang baca yang terlalu sunyi. Rak tukar buku santai di selasar bisa menghidupkan minat baca bersama.',
      category: pickCat('Solusi'),
      bidangId: pickBidangId(0),
      type: 'program' as const,
      estimatedBenefit: 'Meningkatkan minat baca dan memanfaatkan buku lama yang menumpuk.',
      isAnonymous: true,
      wantOralDiscussion: false,
      status: 'Dijadikan Program' as const,
      moderationStatus: 'disetujui' as const,
      themeGroup: 'Literasi & Ruang Nyaman',
      additionContent:
        'Tambahan ide: sistem kupon "1 Buku Masuk = 1 Kupon Tukar" agar koleksi selalu berputar adil.',
      commentContent:
        'Catatan pendukung: lokasi selasar dekat lobi cukup teduh dan mudah diawasi piket mingguan.',
    },
    {
      id: generateId('idea'),
      title: 'Panggung Ekspresi Santai Tanpa Audisi',
      body: 'Membuat sesi singkat 20 menit setiap dua minggu saat istirahat untuk musik akustik, puisi, atau cerita ringan agar anggota pemalu berani mencoba tampil.',
      category: pickCat('Solusi'),
      bidangId: pickBidangId(1),
      type: 'acara' as const,
      estimatedBenefit: 'Memberi panggung ramah tanpa tekanan kompetisi.',
      isAnonymous: false,
      wantOralDiscussion: true,
      status: 'Dibahas' as const,
      moderationStatus: 'disetujui' as const,
      themeGroup: 'Kreativitas & Kebersamaan',
      additionContent:
        'Bisa disediakan kotak kartu apresiasi agar penonton menulis pujian tulus untuk penampil.',
      commentContent: null,
    },
    {
      id: generateId('idea'),
      title: 'Stasiun Isi Ulang Air Minum & Pengurangan Plastik',
      body: 'Menyediakan galon isi ulang bersubsidi kas kelompok agar anggota lebih hemat sekaligus menekan sampah botol sekali pakai.',
      category: pickCat('Aspirasi Fasilitas'),
      bidangId: pickBidangId(2),
      type: 'perbaikan' as const,
      estimatedBenefit: 'Mengurangi sampah plastik hingga 40% dan menghemat uang saku harian.',
      isAnonymous: true,
      wantOralDiscussion: true,
      status: 'Disetujui' as const,
      moderationStatus: 'disetujui' as const,
      themeGroup: 'Lingkungan & Fasilitas',
      additionContent: null,
      commentContent: null,
    },
    {
      id: generateId('idea'),
      title: 'Kotak Tanya Jawab Persiapan Ujian & Proyek Bersama',
      body: 'Menambahkan sesi belajar sebaya 45 menit sepulang aktivitas agar teman yang malu bertanya di forum besar tetap mendapat bantuan.',
      category: pickCat('Pertanyaan'),
      bidangId: pickBidangId(0),
      type: 'program' as const,
      estimatedBenefit: 'Tidak ada anggota kelompok yang tertinggal sendirian.',
      isAnonymous: true,
      wantOralDiscussion: false,
      status: 'Baru' as const,
      moderationStatus: 'menunggu' as const,
      themeGroup: 'Belum Dikelompokkan',
      additionContent: null,
      commentContent: null,
    },
  ];

  const prg1Id = generateId('prg');
  const prg2Id = generateId('prg');

  try {
    const batch = writeBatch(db);
    const createdIso = now.toISOString();

    sampleIdeasSpec.forEach((item, index) => {
      const ideaRef = doc(db!, 'workspaces', workspace.id, 'ideas', item.id);
      batch.set(ideaRef, {
        title: item.title,
        body: item.body,
        content: item.body,
        category: item.category,
        divisionId: item.bidangId,
        bidangId: item.bidangId,
        type: item.type,
        proposalType: item.type,
        estimatedBenefit: item.estimatedBenefit,
        isAnonymous: item.isAnonymous,
        showAuthorNameInPublic: true,
        authorUid: item.isAnonymous ? null : currentUser.id,
        authorName: item.isAnonymous ? 'Anonim' : authorDisplay,
        wantOralDiscussion: item.wantOralDiscussion,
        status: item.status,
        moderationStatus: item.moderationStatus,
        themeGroup: item.themeGroup,
        votes: item.moderationStatus === 'disetujui' ? [currentUser.id] : [],
        periodId: workspace.activePeriodId,
        ...(index === 0 ? { linkedProgramId: prg1Id } : {}),
        createdAt: new Date(now.getTime() - (4 - index) * 86400000).toISOString(),
        updatedAt: createdIso,
      });

      if (item.isAnonymous) {
        batch.set(doc(db!, 'workspaces', workspace.id, 'private_authors', item.id), {
          authorUid: currentUser.id,
          authorName: authorDisplay,
          authorEmail: currentUser.email,
          createdAt: createdIso,
        });
      }

      batch.set(doc(db!, 'users', currentUser.id, 'myIdeas', item.id), {
        workspaceId: workspace.id,
        ideaId: item.id,
        isAnonymous: item.isAnonymous,
        createdAt: createdIso,
      });

      if (item.additionContent) {
        const devId = generateId('add');
        batch.set(
          doc(db!, 'workspaces', workspace.id, 'ideas', item.id, 'developments', devId),
          {
            ideaId: item.id,
            authorId: currentUser.id,
            authorDisplay,
            isAnonymous: false,
            content: item.additionContent,
            createdAt: createdIso,
          }
        );
      }

      if (item.commentContent) {
        const cmtId = generateId('cmt');
        batch.set(
          doc(db!, 'workspaces', workspace.id, 'ideas', item.id, 'comments', cmtId),
          {
            ideaId: item.id,
            authorId: currentUser.id,
            authorDisplay,
            authorRole: 'admin',
            isAdvisorNote: false,
            content: item.commentContent,
            moderationStatus: 'disetujui',
            createdAt: createdIso,
          }
        );
      }
    });

    const prg1Tasks = [
      {
        id: generateId('tsk'),
        title: 'Koordinasi izin lokasi rak buku bersama pengelola tempat',
        picName: authorDisplay,
        dueDate: yesterday.toISOString().slice(0, 10),
        done: true,
      },
      {
        id: generateId('tsk'),
        title: 'Pengumpulan gelombang pertama buku tukar & kartu kupon',
        picName: authorDisplay,
        dueDate: yesterday.toISOString().slice(0, 10),
        done: false,
      },
    ];

    batch.set(doc(db, 'workspaces', workspace.id, 'programs', prg1Id), {
      workspaceId: workspace.id,
      periodId: workspace.activePeriodId,
      bidangId: pickBidangId(0),
      name: 'Sudut Baca & Rak Tukar Buku Selasar',
      background:
        'Berawal dari aspirasi anggota yang ingin suasana membaca santai dan akses pertukaran buku.',
      objective: 'Menghadirkan pojok baca dengan minimal 60 judul buku rotasi.',
      targetAudience: `Seluruh ${workspace.terms.memberSingular}`,
      scheduleDate: yesterday.toISOString().slice(0, 10),
      endDate: nextWeek.toISOString().slice(0, 10),
      budgetPlanned: 500000,
      budgetRealized: 325000,
      picName: authorDisplay,
      teamMembers: [authorDisplay],
      status: 'Berjalan',
      progressPercent: 50,
      indicators: [
        {
          id: generateId('ind'),
          label: 'Judul buku layak baca terkumpul',
          target: '60 judul buku',
          realization: '45 judul terkumpul',
          achieved: false,
        },
      ],
      tasks: prg1Tasks,
      documentation: [],
      linkedIdeaIds: [sampleIdeasSpec[0].id],
      createdAt: createdIso,
      updatedAt: createdIso,
    });

    prg1Tasks.forEach((t, idx) => {
      batch.set(doc(db!, 'workspaces', workspace.id, 'programs', prg1Id, 'tasks', t.id), {
        ...t,
        order: idx,
      });
    });

    const prg2Tasks = [
      {
        id: generateId('tsk'),
        title: 'Penyiapan daftar lagu/penampil tanpa audisi',
        picName: authorDisplay,
        dueDate: nextWeek.toISOString().slice(0, 10),
        done: true,
      },
    ];

    batch.set(doc(db, 'workspaces', workspace.id, 'programs', prg2Id), {
      workspaceId: workspace.id,
      periodId: workspace.activePeriodId,
      bidangId: pickBidangId(1),
      name: 'Panggung Ekspresi & Apresiasi Anggota',
      background: 'Memberikan wadah tampil yang aman dan ramah bagi anggota pemalu.',
      objective: 'Menyelenggarakan sesi ekspresi santai dua minggu sekali.',
      targetAudience: `Seluruh ${workspace.terms.memberSingular}`,
      scheduleDate: yesterday.toISOString().slice(0, 10),
      endDate: nextWeek.toISOString().slice(0, 10),
      budgetPlanned: 300000,
      budgetRealized: 280000,
      picName: authorDisplay,
      teamMembers: [authorDisplay],
      status: 'Selesai',
      progressPercent: 100,
      indicators: [
        {
          id: generateId('ind'),
          label: 'Penampil baru yang ikut berpartisipasi',
          target: 'Minimal 4 penampil baru',
          realization: '5 penampil baru tampil perdana',
          achieved: true,
        },
      ],
      tasks: prg2Tasks,
      documentation: [],
      linkedIdeaIds: [sampleIdeasSpec[1].id],
      evaluation: {
        whatWorked: 'Suasana penonton sangat suportif dan kotak apresiasi penuh pujian tulus.',
        obstacles: 'Mikrofon cadangan perlu disiapkan lebih awal.',
        recommendations: 'Buka pendaftaran penampil minimal H-5.',
        satisfactionScore: 5,
        evaluatedAt: createdIso,
      },
      createdAt: createdIso,
      updatedAt: createdIso,
    });

    prg2Tasks.forEach((t, idx) => {
      batch.set(doc(db!, 'workspaces', workspace.id, 'programs', prg2Id, 'tasks', t.id), {
        ...t,
        order: idx,
      });
    });

    batch.set(
      doc(db, 'workspaces', workspace.id, 'programs', prg2Id, 'evaluations', 'latest'),
      {
        whatWorked: 'Suasana penonton sangat suportif dan kotak apresiasi penuh pujian tulus.',
        obstacles: 'Mikrofon cadangan perlu disiapkan lebih awal.',
        recommendations: 'Buka pendaftaran penampil minimal H-5.',
        satisfactionScore: 5,
        evaluatedAt: createdIso,
      }
    );

    batch.set(doc(db, 'workspaces', workspace.id, 'monthlyNotes', monthKey), {
      id: monthKey,
      workspaceId: workspace.id,
      monthKey,
      evaluationSummary:
        'Partisipasi kartu ide meningkat setelah pengenalan mode anonim dan tambahan ide tanpa kritik.',
      followUpPlan:
        'Menindaklanjuti ide fasilitas pada rapat berikutnya dan mempercepat penyelesaian checklist tugas.',
      updatedBy: authorDisplay,
      updatedAt: createdIso,
    });

    await batch.commit();
    return { ideasAdded: sampleIdeasSpec.length, programsAdded: 2 };
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `workspaces/${workspace.id}/seed`);
    return { error: translateFirebaseError(err, 'Gagal mengisi data contoh ke Firestore.') };
  }
}
