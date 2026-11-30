import { useEffect, useRef, useState } from 'react';
import { getGuestSampleData } from './data/seedData';
import {
  isFirebaseConfigured,
  signOutUser,
  subscribeToAuthState,
} from './services/authService';
import {
  markAllNotificationsRead,
  subscribeUserNotifications,
  subscribeUserReflections,
  subscribeWorkspaceIdeas,
  subscribeWorkspaceReports,
} from './services/ideaService';
import {
  getOverdueRemindersFromList,
  subscribeMonthlyNotes,
  subscribeWorkspacePrograms,
} from './services/monevService';
import { readThemePreference, writeThemePreference } from './services/storageService';
import {
  getMemberRole,
  joinWorkspaceByCode,
  normalizeJoinCode,
  subscribeBidangProposals,
  subscribeUserWorkspaces,
  subscribeWorkspace,
} from './services/workspaceService';
import {
  AppNotification,
  BidangProposal,
  Idea,
  MonthlyMonevNote,
  Program,
  ReflectionEntry,
  User,
  UserWorkspaceSummary,
  ViolationReport,
  Workspace,
} from './types/ideacard';
import { LandingPage } from './components/auth/LandingPage';
import { AuthView } from './components/auth/AuthView';
import { WorkspaceSelector } from './components/workspace/WorkspaceSelector';
import { ActiveTab, AppShell } from './components/layout/AppShell';
import { PersonalDashboard } from './components/dashboard/PersonalDashboard';
import { PublicDashboard } from './components/dashboard/PublicDashboard';
import { IdeaFormModal } from './components/ideas/IdeaFormModal';
import { IdeaDetailView } from './components/ideas/IdeaDetailView';
import { GroupingBoard } from './components/ideas/GroupingBoard';
import { ProgramManager } from './components/monev/ProgramManager';
import { MonthlyMonevView } from './components/monev/MonthlyMonevView';
import { ModerationView } from './components/admin/ModerationView';
import { WorkspaceSettings } from './components/settings/WorkspaceSettings';

type AppScreen = 'landing' | 'auth' | 'workspace_select' | 'app';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => readThemePreference());
  const [screen, setScreen] = useState<AppScreen>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isGuest, setIsGuest] = useState(false);

  const [userWorkspaces, setUserWorkspaces] = useState<UserWorkspaceSummary[]>([]);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
  const [workspacesError, setWorkspacesError] = useState('');

  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);
  const [loadingWorkspaceData, setLoadingWorkspaceData] = useState(false);

  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [myIdeaIds, setMyIdeaIds] = useState<Set<string>>(new Set());
  const [programs, setPrograms] = useState<Program[]>([]);
  const [monthlyNotes, setMonthlyNotes] = useState<MonthlyMonevNote[]>([]);
  const [reports, setReports] = useState<ViolationReport[]>([]);
  const [reflections, setReflections] = useState<ReflectionEntry[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [bidangProposals, setBidangProposals] = useState<BidangProposal[]>([]);
  const [syncError, setSyncError] = useState('');

  const [activeTab, setActiveTab] = useState<ActiveTab>('personal');
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(null);
  const [writeModalOpen, setWriteModalOpen] = useState(false);
  const [ideaToConvert, setIdeaToConvert] = useState<Idea | null>(null);
  const [pendingJoinCode, setPendingJoinCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const raw =
      params.get('kode') || params.get('ruang') || params.get('gabung') || '';
    return raw ? normalizeJoinCode(raw) : '';
  });

  const pendingJoinCodeRef = useRef(pendingJoinCode);
  pendingJoinCodeRef.current = pendingJoinCode;

  const isGuestRef = useRef(isGuest);
  isGuestRef.current = isGuest;

  const screenRef = useRef(screen);
  screenRef.current = screen;

  // Bersihkan query ?kode= dari URL setelah dibaca
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('kode') || params.has('ruang') || params.has('gabung')) {
      if (window.history?.replaceState) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      if (!isGuestRef.current) {
        setScreen((prev) => (prev === 'landing' ? 'auth' : prev));
      }
    }
  }, []);

  // Sinkronkan kelas dark Tailwind di <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    writeThemePreference(darkMode);
  }, [darkMode]);

  // Pantau status autentikasi Firebase secara real-time (onAuthStateChanged)
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }

    const unsub = subscribeToAuthState(
      async (user) => {
        setCurrentUser(user);
        setAuthReady(true);

        if (!user) {
          if (!isGuestRef.current) {
            setUserWorkspaces([]);
            setActiveWorkspaceId(null);
            setActiveWorkspace(null);
            setIdeas([]);
            setMyIdeaIds(new Set());
            setPrograms([]);
            setMonthlyNotes([]);
            setReports([]);
            setReflections([]);
            setNotifications([]);
            setBidangProposals([]);
            setSelectedIdeaId(null);
            if (screenRef.current === 'app' || screenRef.current === 'workspace_select') {
              setScreen('landing');
            }
          }
          return;
        }

        setIsGuest(false);

        const codeToJoin = pendingJoinCodeRef.current;
        if (codeToJoin) {
          setPendingJoinCode('');
          const joinRes = await joinWorkspaceByCode({ code: codeToJoin, user });
          if (!('error' in joinRes)) {
            const role = getMemberRole(joinRes.workspace, user.id);
            setActiveWorkspace(joinRes.workspace);
            setActiveWorkspaceId(joinRes.workspace.id);
            setActiveTab(role === 'pengamat' ? 'publik' : 'personal');
            setSelectedIdeaId(null);
            setScreen('app');
            return;
          }
          setSyncError(joinRes.error);
          setScreen('workspace_select');
          return;
        }

        if (screenRef.current === 'landing' || screenRef.current === 'auth') {
          setScreen('workspace_select');
        }
      },
      (errMsg) => {
        setSyncError(errMsg);
        setAuthReady(true);
      }
    );

    return () => unsub();
  }, []);

  // Langganan daftar ruang pengguna (users/{uid}/workspaces)
  useEffect(() => {
    if (!currentUser || isGuest) {
      setUserWorkspaces([]);
      setLoadingWorkspaces(false);
      return;
    }
    setLoadingWorkspaces(true);
    setWorkspacesError('');
    const unsub = subscribeUserWorkspaces(
      currentUser.id,
      (summaries) => {
        setUserWorkspaces(summaries);
        setLoadingWorkspaces(false);
      },
      (msg) => {
        setWorkspacesError(msg);
        setLoadingWorkspaces(false);
      }
    );
    return () => unsub();
  }, [currentUser?.id, isGuest]);

  // Langganan data ruang aktif (workspaces/{id}, members, divisions, categories)
  useEffect(() => {
    if (!currentUser || isGuest || !activeWorkspaceId) return;
    setLoadingWorkspaceData(true);
    setSyncError('');
    const unsub = subscribeWorkspace(
      activeWorkspaceId,
      (ws) => {
        setActiveWorkspace(ws);
        setLoadingWorkspaceData(false);
        if (!ws) {
          setSyncError('Ruang tidak ditemukan atau akses keanggotaan telah dicabut.');
        }
      },
      (msg) => {
        setSyncError(msg);
        setLoadingWorkspaceData(false);
      }
    );
    return () => unsub();
  }, [currentUser?.id, isGuest, activeWorkspaceId]);

  const activeRole = activeWorkspace
    ? getMemberRole(activeWorkspace, currentUser?.id || null)
    : null;

  // Langganan real-time ide, program, catatan monev, laporan, refleksi, notifikasi, dan usulan bidang
  useEffect(() => {
    if (!currentUser || isGuest || !activeWorkspace?.id || !activeRole) return;

    const wsId = activeWorkspace.id;
    const isManager = activeRole === 'admin' || activeRole === 'pengelola';

    const unsubIdeas = subscribeWorkspaceIdeas(
      wsId,
      currentUser.id,
      isManager,
      (list, ownedSet) => {
        setIdeas(list);
        setMyIdeaIds(ownedSet);
      },
      (msg) => setSyncError(msg)
    );

    const unsubPrograms = subscribeWorkspacePrograms(
      wsId,
      (list) => setPrograms(list),
      (msg) => setSyncError(msg)
    );

    const unsubMonthly = subscribeMonthlyNotes(wsId, (notes) => setMonthlyNotes(notes));

    const unsubReports = subscribeWorkspaceReports(wsId, currentUser.id, isManager, (list) =>
      setReports(list)
    );

    const unsubReflections = subscribeUserReflections(wsId, currentUser.id, (entries) =>
      setReflections(entries)
    );

    const unsubNotifs = subscribeUserNotifications(wsId, currentUser.id, (list) =>
      setNotifications(list)
    );

    const unsubBidangProps = isManager
      ? subscribeBidangProposals(wsId, (props) => setBidangProposals(props))
      : () => {};

    if (!isManager) {
      setBidangProposals([]);
    }

    return () => {
      unsubIdeas();
      unsubPrograms();
      unsubMonthly();
      unsubReports();
      unsubReflections();
      unsubNotifs();
      unsubBidangProps();
    };
  }, [currentUser?.id, isGuest, activeWorkspace?.id, activeRole]);

  function handleEnterGuest() {
    const sample = getGuestSampleData();
    setCurrentUser(null);
    setIsGuest(true);
    setSyncError('');
    setActiveWorkspaceId(sample.workspace.id);
    setActiveWorkspace(sample.workspace);
    setIdeas(sample.ideas);
    setMyIdeaIds(new Set());
    setPrograms(sample.programs);
    setMonthlyNotes([]);
    setReports([]);
    setReflections([]);
    setNotifications([]);
    setBidangProposals([]);
    setActiveTab('publik');
    setSelectedIdeaId(null);
    setScreen('app');
  }

  async function handleAuthenticated(user: User) {
    setCurrentUser(user);
    setIsGuest(false);
    setSyncError('');

    if (pendingJoinCode) {
      const code = pendingJoinCode;
      setPendingJoinCode('');
      const joinRes = await joinWorkspaceByCode({ code, user });
      if (!('error' in joinRes)) {
        const role = getMemberRole(joinRes.workspace, user.id);
        setActiveWorkspace(joinRes.workspace);
        setActiveWorkspaceId(joinRes.workspace.id);
        setActiveTab(role === 'pengamat' ? 'publik' : 'personal');
        setSelectedIdeaId(null);
        setScreen('app');
        return;
      }
      setSyncError(joinRes.error);
    }

    setScreen('workspace_select');
  }

  function handleSelectWorkspace(workspaceId: string, preloaded?: Workspace) {
    setPendingJoinCode('');
    setSyncError('');
    setSelectedIdeaId(null);
    setIdeas([]);
    setMyIdeaIds(new Set());
    setPrograms([]);
    setMonthlyNotes([]);
    setReports([]);
    setReflections([]);
    setNotifications([]);
    setBidangProposals([]);

    if (preloaded) {
      setActiveWorkspace(preloaded);
      const role = getMemberRole(preloaded, currentUser?.id || null);
      setActiveTab(role === 'pengamat' ? 'publik' : 'personal');
    } else {
      setActiveWorkspace(null);
      setActiveTab('personal');
    }
    setActiveWorkspaceId(workspaceId);
    setScreen('app');
  }

  async function handleLogout() {
    setPendingJoinCode('');
    setSyncError('');
    setIsGuest(false);
    setActiveWorkspaceId(null);
    setActiveWorkspace(null);
    setIdeas([]);
    setPrograms([]);
    setSelectedIdeaId(null);
    await signOutUser();
    setCurrentUser(null);
    setScreen('landing');
  }

  function handleOpenNotification(notif: AppNotification) {
    if (notif.linkTab === 'detail' && notif.linkId) {
      setSelectedIdeaId(notif.linkId);
    } else if (notif.linkTab === 'moderasi') {
      setSelectedIdeaId(null);
      setActiveTab('moderasi');
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
        <p className="font-display text-sm font-bold">Menyiapkan ruang IdeaCard...</p>
      </div>
    );
  }

  if (screen === 'landing') {
    return (
      <LandingPage
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode(!darkMode)}
        onGoAuth={(mode) => {
          setAuthMode(mode);
          setScreen('auth');
        }}
        onEnterGuest={handleEnterGuest}
      />
    );
  }

  if (screen === 'auth') {
    return (
      <AuthView
        initialMode={authMode}
        pendingJoinCode={pendingJoinCode}
        onBack={() => setScreen('landing')}
        onAuthenticated={handleAuthenticated}
        onEnterGuest={handleEnterGuest}
      />
    );
  }

  if (screen === 'workspace_select' && currentUser) {
    return (
      <WorkspaceSelector
        user={currentUser}
        workspaces={userWorkspaces}
        loadingWorkspaces={loadingWorkspaces}
        workspacesError={workspacesError || syncError}
        darkMode={darkMode}
        initialJoinCode={pendingJoinCode}
        onToggleDarkMode={() => setDarkMode(!darkMode)}
        onSelectWorkspace={handleSelectWorkspace}
        onLogout={handleLogout}
      />
    );
  }

  if (screen === 'app') {
    if (!isGuest && (!activeWorkspace || loadingWorkspaceData)) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
          <p className="font-display text-sm font-bold">Memuat data ruang secara real-time...</p>
          {syncError && (
            <div className="mt-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700">
              {syncError}
            </div>
          )}
          <button
            type="button"
            onClick={() => setScreen('workspace_select')}
            className="mt-2 text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
          >
            Kembali ke Daftar Ruang
          </button>
        </div>
      );
    }

    if (!activeWorkspace) return null;

    const role = activeRole;
    const overdueCount = getOverdueRemindersFromList(programs).length;
    const pendingIdeasCount = ideas.filter((i) => i.moderationStatus === 'menunggu').length;
    const pendingCommentsCount = ideas.reduce(
      (acc, i) => acc + i.comments.filter((c) => c.moderationStatus === 'menunggu').length,
      0
    );
    const selectedIdea = selectedIdeaId
      ? ideas.find((i) => i.id === selectedIdeaId) || null
      : null;

    return (
      <>
        <AppShell
          workspace={activeWorkspace}
          user={currentUser}
          role={role}
          isGuest={isGuest}
          activeTab={activeTab}
          onChangeTab={(tab) => {
            setSelectedIdeaId(null);
            setActiveTab(tab);
          }}
          onOpenWriteIdea={() => setWriteModalOpen(true)}
          onSwitchWorkspace={() => setScreen('workspace_select')}
          onLogout={handleLogout}
          onExitGuestToAuth={() => {
            setIsGuest(false);
            setActiveWorkspaceId(null);
            setActiveWorkspace(null);
            setAuthMode('login');
            setScreen('auth');
          }}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode(!darkMode)}
          notifications={notifications}
          overdueCount={overdueCount}
          pendingModerationCount={pendingIdeasCount + pendingCommentsCount}
          onMarkAllRead={() => {
            if (currentUser && activeWorkspace) {
              markAllNotificationsRead(activeWorkspace.id, currentUser.id).catch(() => {});
            }
          }}
          onOpenNotificationTarget={handleOpenNotification}
        >
          {syncError && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError('')}
                className="underline cursor-pointer shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {selectedIdea ? (
            <IdeaDetailView
              idea={selectedIdea}
              workspace={activeWorkspace}
              user={currentUser}
              role={role}
              isGuest={isGuest}
              onBack={() => setSelectedIdeaId(null)}
              onConvertToProgram={(idea) => {
                setSelectedIdeaId(null);
                setIdeaToConvert(idea);
                setActiveTab('program');
              }}
            />
          ) : (
            <>
              {activeTab === 'personal' && currentUser && role && (
                <PersonalDashboard
                  workspace={activeWorkspace}
                  user={currentUser}
                  role={role}
                  ideas={ideas}
                  myIdeaIds={myIdeaIds}
                  programs={programs}
                  reflections={reflections}
                  onWorkspaceUpdated={(ws) => setActiveWorkspace(ws)}
                  onOpenWriteIdea={() => setWriteModalOpen(true)}
                  onSelectIdea={(idea) => setSelectedIdeaId(idea.id)}
                  onGoPrograms={() => setActiveTab('program')}
                />
              )}

              {activeTab === 'publik' && (
                <PublicDashboard
                  workspace={activeWorkspace}
                  user={currentUser}
                  role={role}
                  isGuest={isGuest}
                  ideas={ideas}
                  programs={programs}
                  onWorkspaceUpdated={(ws) => setActiveWorkspace(ws)}
                  onSelectIdea={(idea) => setSelectedIdeaId(idea.id)}
                />
              )}

              {activeTab === 'kelompok' && (
                <GroupingBoard
                  workspace={activeWorkspace}
                  role={role}
                  ideas={ideas}
                  onSelectIdea={(idea) => setSelectedIdeaId(idea.id)}
                />
              )}

              {activeTab === 'program' && (
                <ProgramManager
                  workspace={activeWorkspace}
                  role={role}
                  programs={programs}
                  ideas={ideas}
                  initialProgramToCreateFromIdea={ideaToConvert}
                  onClearInitialIdea={() => setIdeaToConvert(null)}
                  onSelectIdea={(idea) => setSelectedIdeaId(idea.id)}
                />
              )}

              {activeTab === 'monev_bulanan' && currentUser && role && (
                <MonthlyMonevView
                  workspace={activeWorkspace}
                  user={currentUser}
                  role={role}
                  programs={programs}
                  ideas={ideas}
                  monthlyNotes={monthlyNotes}
                />
              )}

              {activeTab === 'moderasi' && currentUser && role && (
                <ModerationView
                  workspace={activeWorkspace}
                  user={currentUser}
                  role={role}
                  ideas={ideas}
                  reports={reports}
                  bidangProposals={bidangProposals}
                  onSelectIdea={(idea) => setSelectedIdeaId(idea.id)}
                />
              )}

              {activeTab === 'pengaturan' && currentUser && role && (
                <WorkspaceSettings
                  workspace={activeWorkspace}
                  user={currentUser}
                  role={role}
                  onWorkspaceUpdated={(ws) => setActiveWorkspace(ws)}
                  onUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
                />
              )}
            </>
          )}
        </AppShell>

        {writeModalOpen && currentUser && role && (
          <IdeaFormModal
            workspace={activeWorkspace}
            user={currentUser}
            role={role}
            onClose={() => setWriteModalOpen(false)}
            onCreated={() => {}}
            onWorkspaceUpdated={(ws) => setActiveWorkspace(ws)}
          />
        )}
      </>
    );
  }

  return null;
}
