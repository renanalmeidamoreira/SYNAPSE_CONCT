import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Timestamp,
} from 'firebase/firestore';
import { Flag, Loader2, Lock, MessagesSquare, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { db } from '../lib/firebase';

/**
 * Chat interno por estação (piloto, 30/12/2026).
 * Só aluno cadastrado/liberado (whitelist ativa ou super admin).
 * Sem mensagem privada, sem anexo, texto puro até 500 caracteres,
 * últimas 50 mensagens, denúncia privada e moderação do super admin.
 * As regras do Firestore (banco nomeado) são o gate real: sem elas
 * publicadas, a tela mostra estado honesto de aguardando liberação.
 */

interface ChatMessage {
  id: string;
  authorId: string;
  authorNickname: string;
  authorBadge: 'founder' | 'student' | 'admin';
  topic: string;
  text: string;
  createdAtMs: number | null;
  edited: boolean;
  status: 'visible' | 'hidden' | 'deleted';
}

interface ChatReport {
  id: string;
  stationId: string;
  messageId: string;
  messageAuthorId: string;
  reason: string;
  status: string;
  snapshotText: string;
  snapshotNickname: string;
}

const REPORT_REASONS = [
  'Desrespeito ou assédio',
  'Dado pessoal exposto',
  'Spam ou propaganda',
  'Material protegido',
  'Informação falsa sobre edital',
  'Outro motivo',
];

const RESERVED = ['synapse', 'admin', 'suporte', 'renan', 'moderador', 'sistema'];

export function chatLastReadKey(stationId: string, uid: string) {
  return `synapse:chat:lastRead:${stationId}:${uid}`;
}

function toMs(value: unknown): number | null {
  const ts = value as Timestamp | null | undefined;
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : null;
}

function formatTime(ms: number | null) {
  if (!ms) return 'agora';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

function isPermissionError(err: unknown) {
  const code = (err as { code?: string })?.code || '';
  return code.includes('permission-denied') || code.includes('unauthenticated');
}

export const CommunityChat: React.FC<{
  stationId: string;
  stationTitle: string;
  subjects: string[];
  isGuest: boolean;
  isSuperAdmin: boolean;
  currentUserId?: string;
  userRole?: 'admin' | 'student' | 'guest';
}> = ({ stationId, stationTitle, subjects, isGuest, isSuperAdmin, currentUserId, userRole = 'guest' }) => {
  const liberated = !isGuest && Boolean(currentUserId) && (isSuperAdmin || userRole === 'student' || userRole === 'admin');
  const topics = useMemo(
    () => ['Geral', ...subjects.slice(0, 20), 'Questões', 'Edital', 'TAF'],
    [subjects]
  );
  const [nickname, setNickname] = useState<string | null>(null);
  const [nicknameInput, setNicknameInput] = useState('');
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [gateBlocked, setGateBlocked] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [topicFilter, setTopicFilter] = useState<string | null>(null);
  const [topic, setTopic] = useState('Geral');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reports, setReports] = useState<ChatReport[]>([]);
  const [showReports, setShowReports] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const oldestDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const lastSentRef = useRef(0);
  const lastTextRef = useRef('');
  const listRef = useRef<HTMLDivElement>(null);

  const messagesRef = useMemo(
    () => collection(db, 'stations', stationId, 'chatMessages'),
    [stationId]
  );

  // Perfil/apelido
  useEffect(() => {
    if (!liberated || !currentUserId) { setProfileLoading(false); return; }
    let alive = true;
    getDoc(doc(db, 'chatProfiles', currentUserId))
      .then((snap) => { if (alive) setNickname(snap.exists() ? String(snap.data().nickname || '') : null); })
      .catch((err) => { if (alive && isPermissionError(err)) setGateBlocked(true); })
      .finally(() => { if (alive) setProfileLoading(false); });
    return () => { alive = false; };
  }, [liberated, currentUserId]);

  // Últimas 50, escuta só com a aba aberta
  useEffect(() => {
    if (!liberated || !nickname) return;
    const q = query(messagesRef, orderBy('createdAt', 'desc'), limit(50));
    const unsub = onSnapshot(q, (snap) => {
      const docs = snap.docs;
      oldestDocRef.current = docs.length ? docs[docs.length - 1] : null;
      setHasOlder(docs.length === 50);
      const list = docs.map((d) => {
        const data = d.data() as DocumentData;
        return {
          id: d.id,
          authorId: String(data.authorId || ''),
          authorNickname: String(data.authorNickname || 'Aluno'),
          authorBadge: (data.authorBadge || 'student') as ChatMessage['authorBadge'],
          topic: String(data.topic || 'Geral'),
          text: String(data.text || ''),
          createdAtMs: toMs(data.createdAt),
          edited: Boolean(data.editedAt),
          status: (data.status || 'visible') as ChatMessage['status'],
        };
      }).reverse();
      setMessages(list);
      const newest = list.length ? list[list.length - 1].createdAtMs : null;
      if (newest && currentUserId) {
        try { localStorage.setItem(chatLastReadKey(stationId, currentUserId), String(newest)); } catch { /* aparelho sem storage */ }
      }
      requestAnimationFrame(() => {
        const el = listRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    }, (err) => {
      if (isPermissionError(err)) setGateBlocked(true);
      else setError('Não foi possível carregar a conversa agora.');
    });
    return unsub;
  }, [liberated, nickname, messagesRef, stationId, currentUserId]);

  const loadOlder = async () => {
    if (!oldestDocRef.current) return;
    try {
      const q = query(messagesRef, orderBy('createdAt', 'desc'), startAfter(oldestDocRef.current), limit(50));
      const snap = await getDocs(q);
      if (!snap.docs.length) { setHasOlder(false); return; }
      oldestDocRef.current = snap.docs[snap.docs.length - 1];
      setHasOlder(snap.docs.length === 50);
      const older = snap.docs.map((d) => {
        const data = d.data() as DocumentData;
        return {
          id: d.id, authorId: String(data.authorId || ''),
          authorNickname: String(data.authorNickname || 'Aluno'),
          authorBadge: (data.authorBadge || 'student') as ChatMessage['authorBadge'],
          topic: String(data.topic || 'Geral'), text: String(data.text || ''),
          createdAtMs: toMs(data.createdAt), edited: Boolean(data.editedAt),
          status: (data.status || 'visible') as ChatMessage['status'],
        };
      }).reverse();
      setMessages((prev) => [...older, ...prev]);
    } catch { setError('Não foi possível carregar mensagens anteriores.'); }
  };

  const createNickname = async () => {
    const nick = nicknameInput.trim();
    const lower = nick.toLocaleLowerCase('pt-BR');
    if (!currentUserId) return;
    if (nick.length < 3 || nick.length > 24) { setError('Apelido de 3 a 24 caracteres.'); return; }
    if (!/^[\p{L}\p{N} _.-]+$/u.test(nick)) { setError('Use só letras, números, espaço, ponto, hífen ou underline.'); return; }
    if (RESERVED.some((r) => lower.includes(r))) { setError('Esse apelido é reservado. Escolha outro.'); return; }
    if (!acceptedRules) { setError('Aceite as regras da comunidade para entrar.'); return; }
    setError('');
    try {
      await runTransaction(db, async (tx) => {
        const nickRef = doc(db, 'chatNicknames', lower);
        const existing = await tx.get(nickRef);
        if (existing.exists()) throw new Error('apelido-em-uso');
        tx.set(nickRef, { uid: currentUserId, createdAt: serverTimestamp() });
        tx.set(doc(db, 'chatProfiles', currentUserId), {
          uid: currentUserId, nickname: nick, nicknameLower: lower,
          avatarInitials: nick.slice(0, 2).toUpperCase(),
          rulesAcceptedAt: serverTimestamp(),
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      });
      setNickname(nick);
    } catch (err) {
      if (err instanceof Error && err.message === 'apelido-em-uso') setError('Apelido já em uso. Escolha outro.');
      else if (isPermissionError(err)) setGateBlocked(true);
      else setError('Não foi possível reservar o apelido agora.');
    }
  };

  const validateText = (text: string) => {
    if (!text.trim()) return 'Escreva a mensagem.';
    if (text.length > 500) return 'Máximo de 500 caracteres.';
    const links = text.match(/https?:\/\/\S+/gi) || [];
    if (links.length > 1) return 'No máximo um link por mensagem.';
    if (links.some((l) => l.toLowerCase().startsWith('http://'))) return 'Link só com https.';
    return '';
  };

  const send = async () => {
    const text = draft.trim();
    const invalid = validateText(text);
    if (invalid) { setError(invalid); return; }
    if (Date.now() - lastSentRef.current < 5000) { setError('Aguarde alguns segundos entre mensagens.'); return; }
    if (text === lastTextRef.current) { setError('Mensagem repetida.'); return; }
    if (!currentUserId || !nickname) return;
    setSending(true); setError('');
    try {
      await addDoc(messagesRef, {
        stationId, authorId: currentUserId, authorNickname: nickname,
        authorBadge: isSuperAdmin ? 'admin' : 'student',
        topic, text, status: 'visible',
        createdAt: serverTimestamp(), editedAt: null,
      });
      lastSentRef.current = Date.now();
      lastTextRef.current = text;
      setDraft('');
    } catch (err) {
      if (isPermissionError(err)) setGateBlocked(true);
      else setError('Falha ao enviar. Seu texto continua aqui, tente de novo.');
    } finally { setSending(false); }
  };

  const saveEdit = async (msg: ChatMessage) => {
    const invalid = validateText(editText.trim());
    if (invalid) { setError(invalid); return; }
    try {
      await updateDoc(doc(messagesRef, msg.id), { text: editText.trim(), editedAt: serverTimestamp() });
      setEditingId(null);
    } catch { setError('Não foi possível editar (prazo de 10 minutos).'); }
  };

  const setStatus = async (msg: ChatMessage, status: ChatMessage['status']) => {
    try {
      await updateDoc(doc(messagesRef, msg.id), {
        status,
        deletedAt: status === 'visible' ? null : serverTimestamp(),
        deletedBy: status === 'visible' ? null : currentUserId,
      });
    } catch { setError('Não foi possível alterar a mensagem.'); }
  };

  const report = async (msg: ChatMessage, reason: string) => {
    if (!currentUserId) return;
    try {
      const { setDoc } = await import('firebase/firestore');
      await setDoc(doc(db, 'chatReports', `${stationId}_${msg.id}_${currentUserId}`), {
        stationId, messageId: msg.id, messageAuthorId: msg.authorId,
        reporterId: currentUserId, reason, status: 'open',
        snapshotText: msg.text.slice(0, 500), snapshotNickname: msg.authorNickname,
        createdAt: serverTimestamp(),
      });
      setReportingId(null);
      setError('Denúncia enviada só para a moderação.');
    } catch { setError('Não foi possível denunciar agora.'); }
  };

  const loadReports = async () => {
    try {
      const snap = await getDocs(query(
        collection(db, 'chatReports'),
        where('stationId', '==', stationId), where('status', '==', 'open'), limit(50)
      ));
      setReports(snap.docs.map((d) => {
        const data = d.data() as DocumentData;
        return {
          id: d.id, stationId: String(data.stationId || ''), messageId: String(data.messageId || ''),
          messageAuthorId: String(data.messageAuthorId || ''), reason: String(data.reason || ''),
          status: String(data.status || ''), snapshotText: String(data.snapshotText || ''),
          snapshotNickname: String(data.snapshotNickname || ''),
        };
      }));
      setShowReports(true);
    } catch { setError('Não foi possível carregar denúncias.'); }
  };

  const resolveReport = async (rep: ChatReport, action: 'dismissed' | 'actioned', hide: boolean) => {
    try {
      if (hide) {
        await updateDoc(doc(messagesRef, rep.messageId), {
          status: 'hidden', deletedAt: serverTimestamp(), deletedBy: currentUserId,
        });
      }
      await updateDoc(doc(db, 'chatReports', rep.id), {
        status: action, reviewedAt: serverTimestamp(), reviewedBy: currentUserId,
      });
      setReports((prev) => prev.filter((r) => r.id !== rep.id));
    } catch { setError('Não foi possível resolver a denúncia.'); }
  };

  const muteAuthor = async (uid: string) => {
    try {
      const { setDoc, Timestamp: Ts } = await import('firebase/firestore');
      await setDoc(doc(db, 'chatMutes', uid), {
        uid, mutedUntil: Ts.fromMillis(Date.now() + 24 * 60 * 60 * 1000),
        mutedBy: currentUserId, updatedAt: serverTimestamp(),
      });
      setError('Aluno silenciado por 24 horas.');
    } catch { setError('Não foi possível silenciar.'); }
  };

  if (!liberated) {
    return (
      <div className="syn-empty p-6 text-center">
        <Lock className="mx-auto mb-3 h-8 w-8 text-cyan-300" />
        <h3 className="font-bold text-white">Comunidade só para aluno cadastrado</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-300">
          O chat da estação é reservado a quem foi liberado na plataforma. Visitante continua
          estudando na prévia, sem ler nem enviar mensagem.
        </p>
      </div>
    );
  }

  if (gateBlocked) {
    return (
      <div className="syn-empty p-6 text-center">
        <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-cyan-300" />
        <h3 className="font-bold text-white">Chat aguardando liberação de segurança</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-300">
          A tela está pronta, mas o banco ainda não liberou a conversa. Nada foi enviado e
          nenhuma mensagem fictícia aparece aqui.
        </p>
      </div>
    );
  }

  if (profileLoading) {
    return <div className="syn-empty flex items-center justify-center gap-2 p-8 text-sm"><Loader2 className="h-5 w-5 animate-spin" /> Carregando comunidade…</div>;
  }

  if (!nickname) {
    return (
      <div className="syn-card mx-auto max-w-xl p-5 sm:p-6">
        <div className="mb-1 flex items-center gap-2 text-cyan-300"><MessagesSquare className="h-5 w-5" /><span className="text-[11px] font-extrabold uppercase tracking-[0.18em]">Comunidade da estação</span></div>
        <h3 className="text-lg font-bold text-white">Escolha seu apelido</h3>
        <p className="mt-1 text-sm text-slate-300">Sem nome real, e-mail ou foto. O apelido é único na plataforma.</p>
        <input
          value={nicknameInput} onChange={(e) => setNicknameInput(e.target.value)} maxLength={24}
          placeholder="Ex.: FuturoInvestigador" aria-label="Apelido"
          className="mt-4 min-h-12 w-full rounded-2xl border border-indigo-500/40 bg-slate-950 px-4 text-white outline-none focus:ring-2 focus:ring-cyan-400"
        />
        <div className="mt-4 space-y-1.5 text-xs leading-relaxed text-slate-300">
          <p>Regras: respeito; sem dado pessoal; sem login ou material pago copiado; sem spam ou propaganda; fato sobre edital só com fonte oficial; nada de resposta durante prova ou teste valendo. A moderação pode ocultar mensagem, silenciar e retirar acesso em repetição ou caso grave.</p>
        </div>
        <label className="mt-3 flex min-h-11 items-center gap-2 text-sm text-slate-200">
          <input type="checkbox" checked={acceptedRules} onChange={(e) => setAcceptedRules(e.target.checked)} className="h-5 w-5" />
          Li e aceito as regras da comunidade
        </label>
        {error && <p className="mt-2 text-sm text-rose-300" role="alert">{error}</p>}
        <button onClick={createNickname} className="mt-4 min-h-12 w-full rounded-2xl bg-indigo-600 font-bold text-white">Entrar na comunidade</button>
      </div>
    );
  }

  const visible = messages.filter((m) =>
    (m.status === 'visible' || isSuperAdmin || m.authorId === currentUserId) &&
    (!topicFilter || m.topic === topicFilter)
  );

  return (
    <div className="syn-card min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-300">Chat dos alunos</p>
          <h3 className="truncate font-bold text-white">{stationTitle}</h3>
        </div>
        {isSuperAdmin && (
          <button onClick={loadReports} className="min-h-11 rounded-full border border-amber-400/40 px-4 text-xs font-bold text-amber-200">
            Denúncias
          </button>
        )}
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Filtrar por assunto">
        {topics.map((t) => (
          <button key={t} onClick={() => setTopicFilter(topicFilter === t ? null : t)}
            className={`min-h-10 shrink-0 rounded-full px-3 text-xs font-bold ${topicFilter === t ? 'bg-cyan-500 text-slate-950' : 'border border-indigo-500/40 text-slate-200'}`}>
            {t}
          </button>
        ))}
      </div>

      {showReports && isSuperAdmin && (
        <div className="syn-inner mt-3 space-y-3 p-4">
          <p className="text-sm font-bold text-white">Fila de denúncias ({reports.length})</p>
          {reports.length === 0 && <p className="text-sm text-slate-300">Nenhuma denúncia aberta nesta estação.</p>}
          {reports.map((rep) => (
            <div key={rep.id} className="rounded-2xl border border-amber-400/30 p-3 text-sm">
              <p className="text-amber-200">{rep.reason} · {rep.snapshotNickname}</p>
              <p className="mt-1 break-words text-slate-200">{rep.snapshotText}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button onClick={() => resolveReport(rep, 'dismissed', false)} className="min-h-10 rounded-full border border-slate-500 px-3 text-xs font-bold text-white">Manter mensagem</button>
                <button onClick={() => resolveReport(rep, 'actioned', true)} className="min-h-10 rounded-full bg-amber-500 px-3 text-xs font-bold text-slate-950">Ocultar mensagem</button>
                <button onClick={() => muteAuthor(rep.messageAuthorId)} className="min-h-10 rounded-full border border-rose-400/50 px-3 text-xs font-bold text-rose-200">Silenciar 24h</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {hasOlder && (
        <button onClick={loadOlder} className="mt-3 min-h-11 w-full rounded-2xl border border-indigo-500/40 text-xs font-bold text-cyan-200">
          Carregar mensagens anteriores
        </button>
      )}

      <div ref={listRef} className="mt-3 max-h-[52vh] space-y-3 overflow-y-auto overscroll-contain pr-1" aria-live="polite">
        {visible.length === 0 && (
          <p className="syn-empty p-5 text-center text-sm">Nenhuma mensagem ainda. Comece com uma dúvida da estação.</p>
        )}
        {visible.map((msg) => {
          const mine = msg.authorId === currentUserId;
          const canEdit = mine && msg.status === 'visible' && msg.createdAtMs !== null && Date.now() - msg.createdAtMs < 10 * 60 * 1000;
          return (
            <article key={msg.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`min-w-0 max-w-[88%] rounded-3xl border p-3 sm:max-w-[75%] ${mine ? 'border-cyan-400/40 bg-cyan-500/10' : 'border-indigo-500/30 bg-slate-950/70'}`}>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-extrabold text-white">
                    {msg.authorNickname.slice(0, 2).toUpperCase()}
                  </span>
                  <strong className="text-white">{msg.authorNickname}</strong>
                  <span className="rounded-full border border-cyan-400/30 px-2 py-0.5 text-cyan-200">
                    {msg.authorBadge === 'admin' ? 'Admin' : msg.authorBadge === 'founder' ? 'Fundador' : 'Aluno'}
                  </span>
                  <span className="text-slate-400">{msg.topic} · {formatTime(msg.createdAtMs)}{msg.edited ? ' · editada' : ''}</span>
                </div>
                {msg.status !== 'visible' ? (
                  <p className="mt-2 text-sm italic text-slate-400">
                    {msg.status === 'hidden' ? 'Mensagem ocultada pela moderação.' : 'Mensagem apagada.'}
                    {isSuperAdmin && msg.text ? <span className="mt-1 block not-italic text-slate-300">{msg.text}</span> : null}
                  </p>
                ) : editingId === msg.id ? (
                  <div className="mt-2">
                    <textarea value={editText} onChange={(e) => setEditText(e.target.value)} maxLength={500} rows={3}
                      className="w-full rounded-2xl border border-indigo-500/40 bg-slate-950 p-3 text-sm text-white" />
                    <div className="mt-2 flex gap-2">
                      <button onClick={() => saveEdit(msg)} className="min-h-10 rounded-full bg-cyan-500 px-4 text-xs font-bold text-slate-950">Salvar</button>
                      <button onClick={() => setEditingId(null)} className="min-h-10 rounded-full border border-slate-500 px-4 text-xs font-bold text-white">Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-100">{msg.text}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-bold">
                  {canEdit && <button onClick={() => { setEditingId(msg.id); setEditText(msg.text); }} className="min-h-9 rounded-full border border-slate-500 px-3 text-slate-200">Editar</button>}
                  {mine && msg.status === 'visible' && (
                    <button onClick={() => setStatus(msg, 'deleted')} className="flex min-h-9 items-center gap-1 rounded-full border border-rose-400/40 px-3 text-rose-200"><Trash2 className="h-3.5 w-3.5" /> Apagar</button>
                  )}
                  {!mine && msg.status === 'visible' && (
                    <button onClick={() => setReportingId(reportingId === msg.id ? null : msg.id)} className="flex min-h-9 items-center gap-1 rounded-full border border-amber-400/40 px-3 text-amber-200"><Flag className="h-3.5 w-3.5" /> Denunciar</button>
                  )}
                  {isSuperAdmin && msg.status === 'visible' && (
                    <button onClick={() => setStatus(msg, 'hidden')} className="min-h-9 rounded-full border border-amber-400/50 px-3 text-amber-200">Ocultar</button>
                  )}
                  {isSuperAdmin && msg.status !== 'visible' && (
                    <button onClick={() => setStatus(msg, 'visible')} className="min-h-9 rounded-full border border-cyan-400/50 px-3 text-cyan-200">Restaurar</button>
                  )}
                </div>
                {reportingId === msg.id && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {REPORT_REASONS.map((reason) => (
                      <button key={reason} onClick={() => report(msg, reason)} className="min-h-10 rounded-full bg-amber-500/15 px-3 text-[11px] font-bold text-amber-100">{reason}</button>
                    ))}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {error && <p className="mt-3 text-sm text-amber-200" role="alert">{error}</p>}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <select value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Assunto da mensagem"
          className="min-h-12 shrink-0 rounded-2xl border border-indigo-500/40 bg-slate-950 px-3 text-sm text-white sm:max-w-44">
          {topics.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} rows={2}
          placeholder="Dúvida ou discussão dos estudos… (máx. 500 caracteres, sem anexo)"
          aria-label="Mensagem"
          className="min-h-12 min-w-0 flex-1 resize-none rounded-2xl border border-indigo-500/40 bg-slate-950 p-3 text-sm text-white outline-none focus:ring-2 focus:ring-cyan-400" />
        <button onClick={send} disabled={sending}
          className="flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 font-bold text-white disabled:opacity-60">
          {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />} Enviar
        </button>
      </div>
      <p className="mt-2 text-[11px] text-slate-400">{draft.length}/500 · sem mensagem privada · um link https no máximo</p>
    </div>
  );
};
