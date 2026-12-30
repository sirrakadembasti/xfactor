import { useState, useEffect, useRef, useCallback } from 'react';
import { applyNodeChanges, applyEdgeChanges } from 'reactflow';
import {
  LayoutDashboard,
  Plus,
  Play,
  Pause,
  CheckCircle2,
  AlertCircle,
  Clock
} from 'lucide-react';
import { api, buildActionRequestOptions, buildWebSocketUrl, requestVerifiedArtifactDownload, ApiError, formatChatError } from './services/api';
import { mergeProjectLogs, MAX_LOGS } from './utils/projectLogs';
import { computeHierarchicalDAG } from './utils/dagLayout';
import LoginView from './components/LoginView';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import ChatView from './components/ChatView';
import DAGFlowView from './components/DAGFlowView';
import LogsView from './components/LogsView';
import DashboardView from './components/DashboardView';
import CreateProjectDialog from './components/CreateProjectDialog';

// XFactor Modular Dashboard: Supports pending_approval ('Planı Onayla ve Başlat') and ReactFlow DAG view.
export const createActionId = action =>
  `${action}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`}`;
export default function App() {
  const [authStatus, setAuthStatus] = useState('checking');
  const [currentUser, setCurrentUser] = useState(null);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginTotp, setLoginTotp] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [projects, setProjects] = useState([]);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [mobileProjectsOpen, setMobileProjectsOpen] = useState(null);
  const showMobileProjects = mobileProjectsOpen ?? !activeProjectId;
  const mobileProjectsButton = useRef(null);
  const [uiError, setUiError] = useState('');
  const isPollingRef = useRef(false);
  // Active project reference for WebSocket message filtering without reconnecting
  const activeProjectRef = useRef(activeProjectId);
  useEffect(() => {
    activeProjectRef.current = activeProjectId;
  }, [activeProjectId]);
  const uiErrorRef = useRef(null);
  const uiErrorTriggerRef = useRef(null);
  const rememberUiErrorTrigger = useCallback(trigger => {
    const candidate = trigger?.currentTarget
      || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (candidate && candidate !== document.body) uiErrorTriggerRef.current = candidate;
  }, []);
  const dismissUiError = useCallback(() => {
    setUiError('');
    const trigger = uiErrorTriggerRef.current;
    uiErrorTriggerRef.current = null;
    if (trigger?.isConnected) trigger.focus();
  }, []);
  useEffect(() => {
    if (uiError) uiErrorRef.current?.focus();
  }, [uiError]);

  const [projectState, setProjectState] = useState(null);
  const projectStateRef = useRef(projectState);
  useEffect(() => {
    projectStateRef.current = projectState;
  }, [projectState]);
  const [chatDraft, setChatDraft] = useState(null);
  const chatInput = chatDraft?.projectId === activeProjectId ? chatDraft.text : '';
  const setChatInput = text => setChatDraft({ projectId: activeProjectId, text });
  const [isThinking, setIsThinking] = useState(false);
  const [activeMenuProjectId, setActiveMenuProjectId] = useState(null);

  // React Flow state (Algoritmik hiyerarşik başlangıç)
  const [nodes, setNodes] = useState(computeHierarchicalDAG([]).nodes);
  const [edges, setEdges] = useState(computeHierarchicalDAG([]).edges);
  const [logs, setLogs] = useState([]);

  // WebSocket state machine
  const [wsState, setWsState] = useState('disconnected');
  const ws = useRef(null);
  const reconnectTimerRef = useRef(null);
  const reconnectAttemptRef = useRef(0);

  // Request cancellation ref for project switches
  const projectAbortRef = useRef(null);

  const authEpochRef = useRef(0);
  const projectEpochRef = useRef(0);
  const requestSeqRef = useRef(new Map());
  const logoutPendingRef = useRef(null);
  const [logoutPending, setLogoutPending] = useState(false);
  const wsBatchRef = useRef(null);
  const beginRequest = useCallback(key => {
    const next = (requestSeqRef.current.get(key) || 0) + 1;
    requestSeqRef.current.set(key, next);
    return next;
  }, []);
  const isCurrentRequest = useCallback(({ authEpoch, projectId, key, sequence }) => (
    authEpoch === authEpochRef.current
    && projectId === activeProjectRef.current
    && requestSeqRef.current.get(key) === sequence
  ), []);
  const captureRequest = useCallback((key, projectId = activeProjectRef.current) => ({
    authEpoch: authEpochRef.current,
    projectId,
    key,
    sequence: beginRequest(key)
  }), [beginRequest]);


  // View state: 'chat' | 'dashboard' | 'flow' | 'logs'
  const [viewMode, setViewMode] = useState(() => window.location.pathname === '/dashboard' ? 'dashboard' : 'chat');
  useEffect(() => {
    const handleNavigation = () => setViewMode(window.location.pathname === '/dashboard' ? 'dashboard' : 'chat');
    window.addEventListener('popstate', handleNavigation);
    return () => window.removeEventListener('popstate', handleNavigation);
  }, []);

  const clearAccountState = useCallback(() => {
    authEpochRef.current += 1;
    projectEpochRef.current += 1;
    requestSeqRef.current.clear();
    if (projectAbortRef.current) {
      projectAbortRef.current.abort();
      projectAbortRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsBatchRef.current) {
      clearTimeout(wsBatchRef.current.timer);
      wsBatchRef.current = null;
    }
    if (ws.current) {
      ws.current.close();
      ws.current = null;
    }
    setWsState('disconnected');
    activeProjectRef.current = null;
    setProjects([]);
    setCreateProjectOpen(false);
    setSearchQuery('');
    setActiveProjectId(null);
    setProjectState(null);
    setChatDraft(null);
    setMobileProjectsOpen(null);
    setIsThinking(false);
    setActiveMenuProjectId(null);
    const emptyDag = computeHierarchicalDAG([]);
    setNodes(emptyDag.nodes);
    setEdges(emptyDag.edges);
    setLogs([]);
    setViewMode('chat');
    setUiError('');
    setLoginPassword('');
    setLoginUsername('');
    setLoginTotp('');
    setMfaRequired(false);
    setLoginError('');
  }, []);

  const becomeAnonymous = useCallback(() => {
    clearAccountState();
    setCurrentUser(null);
    setAuthStatus('anonymous');
  }, [clearAccountState]);

  useEffect(() => {
    let active = true;
    const identity = captureRequest('session', null);
    api.getSession()
      .then(data => {
        if (!active || !isCurrentRequest(identity)) return;
        setCurrentUser(data.user);
        setAuthStatus('authenticated');
      })
      .catch(() => {
        if (active && isCurrentRequest(identity)) becomeAnonymous();
      });
    return () => {
      active = false;
    };
  }, [becomeAnonymous, captureRequest, isCurrentRequest]);

  // Close context menu on outside click
  useEffect(() => {
    const handleOutsideClick = () => setActiveMenuProjectId(null);
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, []);

  // Projeleri çek (F-01 Fix: selected-project reconciliation without stale closure)
  // Projeleri çek (F-01 Fix: selected-project reconciliation without stale closure, non-overlapping polling)
  const fetchProjects = useCallback(async () => {
    if (authStatus !== 'authenticated' || isPollingRef.current) return;
    const identity = {
      authEpoch: authEpochRef.current,
      projectId: activeProjectRef.current,
      key: 'projects',
      sequence: beginRequest('projects')
    };
    isPollingRef.current = true;
    try {
      const data = await api.getProjects();
      if (!isCurrentRequest(identity)) return;
      const list = Array.isArray(data) ? data : [];
      setProjects(list);
      setActiveProjectId(currentId => {
        if (identity.authEpoch !== authEpochRef.current) return currentId;
        if (currentId && list.some(p => p.id === currentId)) return currentId;
        return list.length > 0 ? list[0].id : null;
      });
    } catch (e) {
      if (!isCurrentRequest(identity)) return;
      if (e instanceof ApiError && e.status === 401) becomeAnonymous();
    } finally {
      isPollingRef.current = false;
    }
  }, [authStatus, beginRequest, becomeAnonymous, isCurrentRequest]);
  const [isSyncingProjects, setIsSyncingProjects] = useState(false);
  const handleSyncProjects = useCallback(async () => {
    if (isSyncingProjects) return;
    const actedOnProjectId = activeProjectRef.current;
    const identity = captureRequest('sync', actedOnProjectId);
    setIsSyncingProjects(true);
    try {
      await api.syncProjects({
        activeProjectId: actedOnProjectId || undefined,
        ...buildActionRequestOptions(createActionId('sync'))
      });
      if (!isCurrentRequest(identity)) return;
      await fetchProjects();
      if (
        actedOnProjectId
        && activeProjectRef.current === actedOnProjectId
        && isCurrentRequest(identity)
      ) {
        await fetchProjectState(actedOnProjectId);
      }
    } catch (err) {
      if (isCurrentRequest(identity)) console.error('Disk sync error:', err);
    } finally {
      setIsSyncingProjects(false);
    }
  }, [captureRequest, fetchProjects, isCurrentRequest, isSyncingProjects]);

  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    fetchProjects();
    const interval = setInterval(fetchProjects, 4000);
    return () => clearInterval(interval);
  }, [authStatus, fetchProjects]);

  // Aktif proje değiştiğinde durumu çek (F-03 Fix: Request cancellation & sequence identity)
  const fetchProjectState = useCallback(async (id, signal) => {
    const identity = {
      authEpoch: authEpochRef.current,
      projectId: id,
      key: 'projectState',
      sequence: beginRequest('projectState')
    };
    try {
      const data = await api.getProject(id, { signal });
      if (!isCurrentRequest(identity)) return null;
      setProjectState(data);
      return data;
    } catch (e) {
      if (e.name === 'AbortError' || !isCurrentRequest(identity)) return null;
      if (e instanceof ApiError && e.status === 401) becomeAnonymous();
      return null;
    }
  }, [beginRequest, becomeAnonymous, isCurrentRequest]);

  // FE-4: Saf DAG düğüm/kenar türetimi (setLogs içindeki yan etkilerden arındırıldı)
  useEffect(() => {
    const { nodes: computedNodes, edges: computedEdges } = computeHierarchicalDAG(logs, projectState?.plan);
    setNodes(computedNodes);
    setEdges(computedEdges);
  }, [logs, projectState?.plan]);

  // Recover a missed state-change notification using the polled active status.
  useEffect(() => {
    if (authStatus !== 'authenticated' || !activeProjectId) return;
    const listedProject = projects.find(project => project.id === activeProjectId);
    const currentProject = projectStateRef.current;
    if (
      currentProject?.id === activeProjectId
      && listedProject?.status
      && listedProject.status !== currentProject.status
    ) {
      fetchProjectState(activeProjectId);
    }
  }, [projects, activeProjectId, authStatus, fetchProjectState]);

  useEffect(() => {
    projectEpochRef.current += 1;
    if (projectAbortRef.current) projectAbortRef.current.abort();
    projectAbortRef.current = null;
    if (wsBatchRef.current) {
      clearTimeout(wsBatchRef.current.timer);
      wsBatchRef.current = null;
    }

    setProjectState(null);
    setIsThinking(false);
    setLogs([]);
    const emptyDag = computeHierarchicalDAG([]);
    setNodes(emptyDag.nodes);
    setEdges(emptyDag.edges);

    if (!activeProjectId) return;

    const controller = new AbortController();
    projectAbortRef.current = controller;
    const authEpoch = authEpochRef.current;
    const projectId = activeProjectId;
    const logIdentity = {
      authEpoch,
      projectId,
      key: 'logs',
      sequence: beginRequest('logs')
    };
    setViewMode(window.location.pathname === '/dashboard' ? 'dashboard' : 'chat');
    fetchProjectState(projectId, controller.signal);

    api.getProjectLogs(projectId, { signal: controller.signal })
      .then(data => {
        if (!Array.isArray(data) || !isCurrentRequest(logIdentity)) return;
        const sortedLogs = data.slice(-MAX_LOGS).reverse();
        setLogs(currentLogs => mergeProjectLogs(sortedLogs, currentLogs));
      })
      .catch(e => {
        if (e.name !== 'AbortError' && isCurrentRequest(logIdentity)) console.error('Logs error:', e);
      });

    return () => {
      controller.abort();
      if (projectAbortRef.current === controller) projectAbortRef.current = null;
    };
  }, [activeProjectId, beginRequest, fetchProjectState, isCurrentRequest]);

  // WebSocket Canlı Akışı (F-05: State Machine & Bounded Backoff)
  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    let isSubscribed = true;

    const subscribeToActiveProject = socket => {
      const projectId = activeProjectRef.current;
      if (projectId && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'subscribe', projectId }));
      }
    };

    const connectWs = () => {
      if (!isSubscribed) return;
      if (ws.current && (ws.current.readyState === WebSocket.CONNECTING || ws.current.readyState === WebSocket.OPEN)) {
        return;
      }

      setWsState(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');
      const wsUrl = buildWebSocketUrl();
      const socket = new WebSocket(wsUrl);
      ws.current = socket;

      socket.onopen = () => {
        if (!isSubscribed) {
          socket.close();
          return;
        }
        reconnectAttemptRef.current = 0;
        setWsState('connected');
        subscribeToActiveProject(socket);
      };

      socket.onerror = () => {};

      const flushPendingLogs = () => {
        const batch = wsBatchRef.current;
        wsBatchRef.current = null;
        if (!batch) return;
        if (
          batch.authEpoch !== authEpochRef.current
          || batch.projectEpoch !== projectEpochRef.current
          || batch.projectId !== activeProjectRef.current
        ) return;

        setLogs(prev => {
          if (
            batch.authEpoch !== authEpochRef.current
            || batch.projectEpoch !== projectEpochRef.current
            || batch.projectId !== activeProjectRef.current
          ) return prev;
          return mergeProjectLogs([...batch.items].reverse(), prev);
        });
      };

      socket.onmessage = event => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'subscribed') return;
          if (data.type === 'error') {
            console.error(`WS protocol error: ${data.code}`);
            return;
          }
          const projectId = activeProjectRef.current;
          if (data.projectId !== activeProjectRef.current) return;
          if (data.type === 'project_state_updated') {
            if (projectId) {
              fetchProjectState(projectId).then(state => {
                if (state?.status === 'verification_failed' || ((state?.status === 'paused' || state?.status === 'artifact_verified') && state?.last_error)) {
                  setViewMode('chat');
                }
              });
              fetchProjects();
            }
            return;
          }

          // pendingLogBatch queue
          let batch = wsBatchRef.current;
          if (
            !batch
            || batch.authEpoch !== authEpochRef.current
            || batch.projectEpoch !== projectEpochRef.current
            || batch.projectId !== projectId
          ) {
            if (batch) clearTimeout(batch.timer);
            batch = {
              authEpoch: authEpochRef.current,
              projectEpoch: projectEpochRef.current,
              projectId,
              items: [],
              timer: null
            };
            wsBatchRef.current = batch;
          }
          batch.items.push(data);
          if (!batch.timer) {
            batch.timer = setTimeout(flushPendingLogs, 100);
          }

          if (data.action === 'finish' || data.action === 'error' || data.action === 'start') {
            if (projectId) fetchProjectState(projectId);
            fetchProjects();
          }
        } catch (err) {
          console.error('WS Parse Error:', err);
        }
      };

      socket.onclose = () => {
        setWsState('disconnected');
        if (isSubscribed) {
          reconnectAttemptRef.current += 1;
          const delay = Math.min(1000 * Math.pow(1.5, reconnectAttemptRef.current), 16000);
          reconnectTimerRef.current = setTimeout(connectWs, delay);
        }
      };
    };

    connectWs();

    return () => {
      isSubscribed = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsBatchRef.current) {
        clearTimeout(wsBatchRef.current.timer);
        wsBatchRef.current = null;
      }
      if (ws.current) {
        if (ws.current.readyState === WebSocket.OPEN) {
          ws.current.close();
        } else if (ws.current.readyState === WebSocket.CONNECTING) {
          const socketToClose = ws.current;
          socketToClose.onopen = () => socketToClose.close();
        }
        ws.current = null;
      }
    };
  }, [authStatus, fetchProjectState, fetchProjects]);

  useEffect(() => {
    const socket = ws.current;
    if (authStatus === 'authenticated' && activeProjectId && socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'subscribe', projectId: activeProjectId }));
    }
  }, [activeProjectId, authStatus]);

  const onNodesChange = useCallback(changes => setNodes(nds => applyNodeChanges(changes, nds)), []);
  const onEdgesChange = useCallback(changes => setEdges(eds => applyEdgeChanges(changes, eds)), []);

  const cancelMfa = useCallback(() => {
    setLoginPassword('');
    setLoginTotp('');
    setMfaRequired(false);
    setLoginError('');
  }, []);

  const handleLogin = async e => {
    e.preventDefault();
    if (logoutPendingRef.current) return;
    const identity = captureRequest('login', null);
    setLoginError('');
    try {
      const data = await api.login(loginUsername, loginPassword, loginTotp);
      if (!isCurrentRequest(identity)) return;
      if (data.mfaRequired) {
        setLoginTotp('');
        setMfaRequired(true);
        return;
      }
      authEpochRef.current += 1;
      setLoginPassword('');
      setLoginTotp('');
      setMfaRequired(false);
      setCurrentUser(data.user);
      setAuthStatus('authenticated');
    } catch (err) {
      if (isCurrentRequest(identity)) setLoginError(err.message);
    }
  };

  const handleLogout = async () => {
    const token = Symbol('logout');
    logoutPendingRef.current = token;
    setLogoutPending(true);
    becomeAnonymous();
    try {
      await api.logout();
    } catch {
      // Logout is best-effort; local state was invalidated before the request.
    } finally {
      if (logoutPendingRef.current === token) {
        logoutPendingRef.current = null;
        setLogoutPending(false);
      }
    }
  };

  const handleCreateProject = () => setCreateProjectOpen(true);

  const submitCreateProject = async title => {
    const identity = captureRequest('createProject');
    try {
      const newProj = await api.createProject(title.trim());
      if (!isCurrentRequest(identity)) return;
      await fetchProjects();
      if (isCurrentRequest(identity)) setActiveProjectId(newProj.id);
    } catch (e) {
      if (isCurrentRequest(identity)) throw e;
    }
  };

  const handleTogglePin = async (id, currentPinState, e) => {
    e?.stopPropagation();
    setActiveMenuProjectId(null);
    const identity = captureRequest('togglePin');
    try {
      await api.updateProject(
        id,
        { is_pinned: !currentPinState },
        buildActionRequestOptions(createActionId(currentPinState ? 'unpin' : 'pin'))
      );
      if (identity.authEpoch !== authEpochRef.current) return;
      await fetchProjects();
      if (activeProjectRef.current === id && isCurrentRequest(identity)) {
        await fetchProjectState(id);
      }
    } catch (err) {
      if (isCurrentRequest(identity)) alert('Sabitleme hatası: ' + err.message);
    }
  };

  const handleRenameProject = async (id, currentTitle, e) => {
    e?.stopPropagation();
    setActiveMenuProjectId(null);
    const newTitle = prompt('Yeni Proje Başlığı:', currentTitle);
    if (!newTitle || !newTitle.trim() || newTitle === currentTitle) return;
    const identity = captureRequest('renameProject');

    try {
      await api.updateProject(id, { title: newTitle.trim() });
      if (!isCurrentRequest(identity)) return;
      await fetchProjects();
      if (isCurrentRequest(identity) && activeProjectRef.current === id) fetchProjectState(id);
    } catch (err) {
      if (isCurrentRequest(identity)) alert('Yeniden adlandırma hatası: ' + err.message);
    }
  };

  const handleDeleteProject = async (id, projectTitle, e) => {
    e?.stopPropagation();
    setActiveMenuProjectId(null);
    if (!confirm(`"${projectTitle}" projesini ve tüm dosyalarını silmek istediğinize emin misiniz?`)) return;
    const identity = captureRequest('deleteProject');

    try {
      await api.deleteProject(id);
      if (!isCurrentRequest(identity)) return;
      if (activeProjectRef.current === id) setActiveProjectId(null);
      fetchProjects();
    } catch (err) {
      if (isCurrentRequest(identity)) alert('Silme hatası: ' + err.message);
    }
  };

  const handleDownloadProjectZip = async (id, event) => {
    rememberUiErrorTrigger(event);
    setActiveMenuProjectId(null);
    const identity = captureRequest('downloadProject');
    try {
      await requestVerifiedArtifactDownload({
        projectId: id,
        activeProjectId,
        projectState,
        getProject: api.getProject,
        actionId: createActionId('download'),
        download: api.downloadArtifact,
        navigate: window.location.assign.bind(window)
      });
      if (
        activeProjectRef.current === id
        && isCurrentRequest(identity)
      ) {
        await fetchProjectState(id);
      }
    } catch {
      if (isCurrentRequest(identity)) setUiError('Bu proje için doğrulanmış ZIP artefaktı bulunmuyor.');
    }
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || !activeProjectId || isThinking) return;
    const message = chatInput;
    const identity = captureRequest('chat', activeProjectId);
    const optimisticId = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    setChatInput('');
    setIsThinking(true);
    setProjectState(prev => ({
      ...prev,
      chatHistory: [...(prev?.chatHistory || []), { role: 'user', optimisticId, parts: [{ text: message }] }]
    }));

    try {
      const data = await api.sendChatMessage(activeProjectId, message);
      if (isCurrentRequest(identity)) setProjectState(data);
    } catch (error) {
      if (isCurrentRequest(identity)) {
        setProjectState(prev => {
          const newHistory = (prev?.chatHistory || []).filter(msg => msg.optimisticId !== optimisticId);
          newHistory.push({ role: 'user', parts: [{ text: message }] });
          newHistory.push({ role: 'model', isError: true, parts: [{ text: `⚠️ ${formatChatError(error)}` }] });
          return { ...prev, chatHistory: newHistory };
        });
      }
    } finally {
      if (isCurrentRequest(identity)) {
        setIsThinking(false);
        fetchProjects();
      }
    }
  };

  const handleApprove = async event => {
    if (!activeProjectId) return;
    rememberUiErrorTrigger(event);
    const identity = captureRequest('approve', activeProjectId);
    try {
      const data = await api.approveProject(
        activeProjectId,
        buildActionRequestOptions(createActionId('approve'))
      );
      if (isCurrentRequest(identity)) {
        setProjectState(data);
        setViewMode('flow');
        fetchProjects();
      }
    } catch (err) {
      if (isCurrentRequest(identity)) setUiError('Başlatma hatası: ' + err.message);
    }
  };

  const handleRejectDraft = async event => {
    const draft = projectState?.pendingContract;
    if (!activeProjectId || !draft) return;
    const confirmed = window.confirm(`Sözleşme taslağı ${draft.revision} reddedilecek ve bir daha onaylanamayacak. `
      + 'Onaylı sözleşme, kaynaklar ve üretim kayıtları değişmez. Devam edilsin mi?');
    if (!confirmed) return;
    rememberUiErrorTrigger(event);
    const identity = captureRequest('reject-draft', activeProjectId);
    try {
      const data = await api.rejectContractDraft(activeProjectId, draft.revision, draft.id,
        buildActionRequestOptions(createActionId('reject-draft')));
      if (isCurrentRequest(identity)) {
        setProjectState(data);
        fetchProjects();
      }
    } catch (err) {
      if (isCurrentRequest(identity)) setUiError('Taslak reddedilemedi: ' + err.message);
    }
  };

  const handleReverify = async event => {
    if (!activeProjectId || !projectState?.reverification?.available) return;
    rememberUiErrorTrigger(event);
    const identity = captureRequest('reverify', activeProjectId);
    try {
      const data = await api.reverifyProject(activeProjectId, projectState.reverification.contractId,
        buildActionRequestOptions(createActionId('reverify')));
      if (isCurrentRequest(identity)) {
        setProjectState(data);
        fetchProjects();
      }
    } catch (err) {
      if (isCurrentRequest(identity)) setUiError('Yeniden doğrulama hatası: ' + err.message);
    }
  };

  const handlePrepareRepair = async event => {
    if (!activeProjectId || !projectState?.repairPreparation?.available || isThinking) return;
    rememberUiErrorTrigger(event);
    const identity = captureRequest('repair-proposal', activeProjectId);
    setIsThinking(true);
    try {
      const data = await api.prepareProjectRepair(activeProjectId, projectState.repairPreparation.contractId,
        buildActionRequestOptions(createActionId('repair-proposal')));
      if (isCurrentRequest(identity)) { setProjectState(data); fetchProjects(); }
    } catch (err) {
      if (isCurrentRequest(identity)) setUiError('Onarım önerisi hazırlanamadı: ' + err.message);
    } finally {
      if (isCurrentRequest(identity)) setIsThinking(false);
    }
  };

  const handleStartRepair = async event => {
    const proposal = projectState?.workflow?.controlledRepair?.proposal;
    if (!activeProjectId || !proposal?.ready || isThinking) return;
    rememberUiErrorTrigger(event);
    const identity = captureRequest('repair', activeProjectId);
    try {
      const data = await api.startProjectRepair(activeProjectId, proposal.contractId, proposal.planHash,
        buildActionRequestOptions(createActionId('repair')));
      if (isCurrentRequest(identity)) { setProjectState(data); fetchProjects(); }
    } catch (err) {
      if (isCurrentRequest(identity)) setUiError('Onarım başlatılamadı: ' + err.message);
    }
  };

  const handleReviewRepair = async event => {
    const review = projectState?.repairSemanticReview;
    const repair = projectState?.workflow?.controlledRepair;
    if (!activeProjectId || !review?.available || repair?.phase !== 'patched'
      || !repair.proposal?.contractId || !review.planHash || isThinking) return;
    rememberUiErrorTrigger(event);
    const identity = captureRequest('repair-review', activeProjectId);
    const projectEpoch = projectEpochRef.current;
    const isCurrentReview = () => isCurrentRequest(identity) && projectEpoch === projectEpochRef.current;
    setIsThinking(true);
    try {
      const data = await api.reviewProjectRepair(activeProjectId, repair.proposal.contractId, review.planHash,
        buildActionRequestOptions(createActionId('repair-review')));
      if (isCurrentReview()) { setProjectState(data); fetchProjects(); }
    } catch (err) {
      if (isCurrentReview()) setUiError('Düzeltmelerin incelemesi başlatılamadı. Lütfen yeniden deneyin.');
    } finally {
      if (isCurrentReview()) setIsThinking(false);
    }
  };

  const handleResume = async event => {
    if (!activeProjectId) return;
    rememberUiErrorTrigger(event);
    const identity = captureRequest('resume', activeProjectId);
    try {
      const data = await api.resumeProject(
        activeProjectId,
        buildActionRequestOptions(createActionId('resume'))
      );
      if (isCurrentRequest(identity)) {
        setProjectState(data);
        fetchProjects();
      }
    } catch (err) {
      if (isCurrentRequest(identity)) setUiError('Devam ettirme hatası: ' + err.message);
    }
  };

  const handlePause = async event => {
    if (!activeProjectId) return;
    rememberUiErrorTrigger(event);
    const identity = captureRequest('pause', activeProjectId);
    try {
      const data = await api.pauseProject(
        activeProjectId,
        buildActionRequestOptions(createActionId('pause'))
      );
      if (isCurrentRequest(identity)) {
        setProjectState(data);
        fetchProjects();
      }
    } catch (err) {
      if (isCurrentRequest(identity)) setUiError('Durdurma hatası: ' + err.message);
    }
  };
  const getStatusBadge = status => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            <CheckCircle2 size={12} /> Tamamlandı
          </span>
        );
      case 'running':
      case 'implementing':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 animate-pulse">
            <Play size={12} /> Üretiliyor
          </span>
        );
      case 'implementation_finished':
      case 'verification_pending':
      case 'verification_running':
      case 'build_verified':
      case 'runtime_verified':
      case 'acceptance_verified':
      case 'artifact_verified':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
            <Clock size={12} /> Kalite kontrolü
          </span>
        );
      case 'paused':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
            <Pause size={12} /> Durduruldu
          </span>
        );
      case 'pending_approval':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-600 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
            <AlertCircle size={12} /> Onay Bekliyor
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
            <AlertCircle size={12} /> Hata / Durduruldu
          </span>
        );
      case 'verification_failed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
            <AlertCircle size={12} /> Doğrulama Başarısız
          </span>
        );
      case 'capability_blocked':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
            <AlertCircle size={12} /> Yetenek Engeli
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">
            <Clock size={12} /> Planlama
          </span>
        );
    }
  };

  const getActionBadge = action => {
    const act = (action || '').toLowerCase();
    switch (act) {
      case 'start':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-100 text-purple-700 border border-purple-200">START</span>;
      case 'write':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700 border border-emerald-200">WRITE</span>;
      case 'delegate':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-700 border border-amber-200">DELEGATE</span>;
      case 'feedback':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-orange-100 text-orange-700 border border-orange-200">FEEDBACK</span>;
      case 'skip':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-100 text-sky-700 border border-sky-200">SKIP</span>;
      case 'finish':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-green-100 text-green-700 border border-green-200">FINISH</span>;
      case 'veto':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 text-rose-800 border border-rose-300">VETO</span>;
      case 'error':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-red-100 text-red-700 border border-red-200">ERROR</span>;
      default:
    }
  };

  if (authStatus === 'checking') {
    return (
      <div className="flex h-screen items-center justify-center bg-cream-100 text-sm font-semibold text-stone-600">
        Oturum doğrulanıyor…
      </div>
    );
  }

  if (authStatus === 'anonymous') {
    return (
      <LoginView
        loginUsername={loginUsername}
        setLoginUsername={setLoginUsername}
        loginPassword={loginPassword}
        setLoginPassword={setLoginPassword}
        loginError={loginError}
        handleLogin={handleLogin}
        mfaRequired={mfaRequired}
        loginTotp={loginTotp}
        setLoginTotp={setLoginTotp}
        cancelMfa={cancelMfa}
        logoutPending={logoutPending}
      />
    );
  }

  return (
    <div className="flex flex-col sm:flex-row h-dvh bg-cream-100 font-sans text-stone-800">
      {createProjectOpen && (
        <CreateProjectDialog onCreate={submitCreateProject} onClose={() => setCreateProjectOpen(false)} />
      )}
      <button ref={mobileProjectsButton} type="button" aria-controls="project-sidebar" aria-expanded={showMobileProjects}
        onClick={() => setMobileProjectsOpen(!showMobileProjects)}
        className="sm:hidden shrink-0 self-start m-2 px-3 py-1.5 text-sm font-semibold rounded border border-cream-300 bg-cream-50">Projeler</button>
      <Sidebar
        projects={projects}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        activeProjectId={activeProjectId}
        setActiveProjectId={id => {
          setActiveProjectId(id);
          setMobileProjectsOpen(false);
          if (showMobileProjects) mobileProjectsButton.current?.focus();
        }}
        showOnNarrowScreen={showMobileProjects}
        activeMenuProjectId={activeMenuProjectId}
        setActiveMenuProjectId={setActiveMenuProjectId}
        handleCreateProject={handleCreateProject}
        handleSyncProjects={handleSyncProjects}
        isSyncing={isSyncingProjects}
        handleTogglePin={handleTogglePin}
        handleRenameProject={handleRenameProject}
        handleDeleteProject={handleDeleteProject}
        handleDownloadZip={handleDownloadProjectZip}
        handleDownloadProjectZip={handleDownloadProjectZip}
        loginUsername={currentUser?.username || loginUsername}
        isAdmin={currentUser?.isAdmin === true}
        handleLogout={handleLogout}
        getStatusBadge={getStatusBadge}
        readOnly={viewMode === 'dashboard'}
      />

      {/* MAIN AREA */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {uiError && (
          <div
            ref={uiErrorRef}
            role="alert"
            tabIndex="-1"
            className="flex items-center justify-between gap-3 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <span>{uiError}</span>
            <button type="button" onClick={dismissUiError} className="font-semibold underline">
              Kapat
            </button>
          </div>
        )}
        {!projectState ? (
          <div className="flex-1 flex items-center justify-center text-stone-400 flex-col bg-cream-50">
            <LayoutDashboard size={56} className="mb-4 text-indigo-300" />
            <h3 className="text-lg font-bold text-gray-700 mb-1">XFactor AI Orkestrasyon Platformu</h3>
            <p className="text-sm text-gray-500 mb-4">Sol menüden bir proje seçin veya yeni bir proje başlatın.</p>
            {viewMode !== 'dashboard' && (
              <button
                onClick={handleCreateProject}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-lg flex items-center gap-2 shadow-sm transition"
              >
                <Plus size={16} /> Yeni Proje Başlat
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Top Header */}
            <Header
              projectState={projectState}
              activeProjectId={activeProjectId}
              viewMode={viewMode}
              setViewMode={setViewMode}
              fetchProjectState={fetchProjectState}
              handlePause={handlePause}
              handleResume={handleResume}
              handleDownloadProjectZip={handleDownloadProjectZip}
              getStatusBadge={getStatusBadge}
              wsState={wsState}
            />

            {/* Content Area */}
            <div className="flex-1 overflow-hidden flex flex-col relative">
              {viewMode === 'chat' && (
                <ChatView
                  projectState={projectState}
                  chatInput={chatInput}
                  setChatInput={setChatInput}
                  handleSendMessage={handleSendMessage}
                  handleApprove={handleApprove}
                  handleRejectDraft={handleRejectDraft}
                  handleResume={handleResume}
                  handleReverify={handleReverify}
                  handlePrepareRepair={handlePrepareRepair}
                  handleStartRepair={handleStartRepair}
                  handleReviewRepair={handleReviewRepair}
                  setViewMode={setViewMode}
                  isThinking={isThinking}
                />
              )}

              {viewMode === 'flow' && (
                <DAGFlowView
                  nodes={nodes}
                  edges={edges}
                  onNodesChange={onNodesChange}
                  onEdgesChange={onEdgesChange}
                  projectId={activeProjectId}
                />
              )}

              {viewMode === 'logs' && (
                <LogsView
                  logs={logs}
                  projectState={projectState}
                  handleResume={handleResume}
                  wsReady={ws.current?.readyState === 1}
                  getActionBadge={getActionBadge}
                />
              )}
              {viewMode === 'dashboard' && (
                <DashboardView
                  projectId={activeProjectId}
                  projectTitle={projectState.title}
                  projectStatus={projectState.status}
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
