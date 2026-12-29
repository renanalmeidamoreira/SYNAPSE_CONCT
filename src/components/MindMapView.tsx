import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ExternalLink,
  Network,
  Copy,
  Plus,
  Trash2,
  Upload,
  Sparkles,
  Loader2,
  Save,
  X,
  ArrowLeft,
  ArrowRight,
  PlayCircle,
  BadgeCheck,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
} from 'lucide-react';
import { CreationFallback, CreationOriginNote, StudyContextBanner, hasStudyBase, publicStudySearchUrl, type StudyCreationContext } from './StationCreationSystem';
import type { CourseData, Flashcard, MaterialItem } from '../types';
import { MapaPorTema } from './MapaPorTema';
import { openCoupledWindow } from '../utils/media';
import { callGeminiAPI } from '../utils/gemini';

/**
 * Mapa mental da estação (visual, 20/12/2026 — pedido de Renan no teste
 * do celular: ver o mapa ao clicar, criar dentro do SY e importar direto).
 *
 * 1) Mapa da estação: nós ligados disciplina → materiais, montado só da
 *    grade real cadastrada, com o progresso privado do aluno. Tocar no
 *    material abre no caminho já validado.
 * 2) Meu mapa: aluno/super admin cria nós e ligações dentro do SY e
 *    importa JSON ou texto estruturado (contorno indentado), com prévia
 *    antes de salvar e erro honesto se o formato não der.
 *    Salvamento hoje: neste aparelho, por estação (localStorage) — gravar
 *    no servidor exigiria regra nova no Firestore, que só entra com o sim
 *    de Renan. A tela diz isso, sem fingir sincronização.
 * NotebookLM: só apoio externo opcional, sem integração fingida.
 */

interface CustomNode {
  id: string;
  label: string;
  parentId: string | null;
}

const storageKey = (courseId: string) => `synapse_mindmap_custom_${courseId}`;

function loadCustom(courseId: string): CustomNode[] {
  try {
    const raw = localStorage.getItem(storageKey(courseId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (n) => n && typeof n.id === 'string' && typeof n.label === 'string'
    );
  } catch {
    return [];
  }
}

interface AiMapCache {
  nodes: CustomNode[];
  generatedAt: number;
  fingerprint: string;
  sourceCount: number;
}
const aiCacheKey = (courseId: string, discipline: string) =>
  `synapse_mindmap_ai_${courseId}_${discipline.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')}`;
function loadAiCache(courseId: string, discipline: string): AiMapCache | null {
  try {
    const raw = localStorage.getItem(aiCacheKey(courseId, discipline));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.nodes) || typeof parsed.fingerprint !== 'string') return null;
    return parsed as AiMapCache;
  } catch { return null; }
}

let seq = 0;
const newId = () => `no-${Date.now()}-${seq++}`;

/** Converte JSON (lista, {nodes} ou aninhado) ou contorno indentado em nós. */
function parseImport(text: string): CustomNode[] {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Nada para importar: cole o JSON ou o texto do mapa.');

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let data: any;
    try {
      data = JSON.parse(trimmed);
    } catch {
      throw new Error('JSON inválido: confira vírgulas e aspas e tente de novo.');
    }
    const out: CustomNode[] = [];
    const walkNested = (node: any, parentId: string | null) => {
      const label = String(node?.label ?? node?.title ?? node?.name ?? '').trim();
      if (!label) return;
      const id = newId();
      out.push({ id, label, parentId });
      const kids = node?.children ?? node?.filhos ?? [];
      if (Array.isArray(kids)) kids.forEach((k: any) => walkNested(k, id));
    };
    if (Array.isArray(data)) {
      const looksNested = data.some((n: any) => Array.isArray(n?.children));
      if (looksNested) {
        data.forEach((n: any) => walkNested(n, null));
      } else {
        // Lista plana: {label, parent} — parent pelo nome do nó pai.
        const byLabel = new Map<string, string>();
        for (const n of data) {
          const label = String(n?.label ?? n?.title ?? n?.name ?? '').trim();
          if (!label) continue;
          const id = newId();
          byLabel.set(label, id);
          const parentLabel = String(n?.parent ?? n?.pai ?? '').trim();
          out.push({ id, label, parentId: parentLabel ? byLabel.get(parentLabel) ?? null : null });
        }
      }
    } else if (Array.isArray(data.nodes)) {
      return parseImport(JSON.stringify(data.nodes));
    } else {
      walkNested(data, null);
    }
    if (out.length === 0) {
      throw new Error('Não encontrei nós nesse JSON. Use {"label":"...","children":[...]} ou uma lista de {"label":"...","parent":"..."}.');
    }
    return out;
  }

  // Texto estruturado: uma linha por nó, indentação = nível.
  const out: CustomNode[] = [];
  const stack: { level: number; id: string }[] = [];
  for (const rawLine of trimmed.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const indent = rawLine.match(/^[\s\t]*/)?.[0].replace(/\t/g, '  ').length ?? 0;
    const label = rawLine.trim().replace(/^[-*•]\s*/, '').trim();
    if (!label) continue;
    const level = Math.floor(indent / 2);
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    const parentId = stack.length ? stack[stack.length - 1].id : null;
    const id = newId();
    out.push({ id, label, parentId });
    stack.push({ level, id });
  }
  if (out.length === 0) throw new Error('Não encontrei nós nesse texto. Uma linha por nó, indentando os filhos.');
  return out;
}

/**
 * Mapa de TÓPICOS por disciplina (20/12/2026, pedido de Renan: "podemos
 * criar os mapas com base nas informações que já existem sobre a matéria").
 * Regra transparente, sem IA inventando conteúdo: o ramo de tema nasce
 * só de palavra-chave/base do título de material já cadastrado. Título
 * sem tema identificável cai em "Outros materiais da disciplina".
 * Disciplina com pouco material mostra a lacuna, sem tópico chutado.
 */
const normalizeTitle = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Palavra-chave presente no título → nome do ramo (o tema já está no título). */
const TOPIC_KEYWORDS: [string, string][] = [
  ['ortografia', 'Ortografia'],
  ['semantica', 'Semântica e Parônimos'],
  ['interpretacao', 'Interpretação de Textos'],
  ['coesao', 'Coesão Textual'],
  ['tipologia', 'Tipologia Textual'],
  ['classes gramaticais', 'Classes Gramaticais'],
  ['tabela verdade', 'Tabela-Verdade'],
  ['tabela-verdade', 'Tabela-Verdade'],
  ['conectivos', 'Conectivos Lógicos'],
  ['contagem', 'Problemas de Contagem'],
  ['correio eletronico', 'Correio Eletrônico'],
  ['internet e intranet', 'Internet, Intranet e Busca na Web'],
  ['direitos e garantias fundamentais', 'Direitos e Garantias Fundamentais'],
  ['direitos politicos', 'Direitos Políticos'],
  ['direitos sociais', 'Direitos Sociais'],
  ['nacionalidade', 'Nacionalidade'],
  ['partidos politicos', 'Partidos Políticos'],
  ['poder executivo', 'Poder Executivo'],
  ['seguranca publica', 'Segurança Pública'],
  ['desarmamento', 'Estatuto do Desarmamento'],
  ['tortura', 'Crime de Tortura'],
  ['abuso de autoridade', 'Abuso de Autoridade'],
  ['drogas', 'Lei de Drogas'],
  ['execucao penal', 'Lei de Execução Penal'],
  ['anticorrupcao', 'Lei Anticorrupção'],
  ['improbidade', 'Improbidade Administrativa'],
  ['declaracao universal', 'Declaração Universal dos Direitos Humanos'],
  ['programa nacional de direitos humanos', 'Programa Nacional de Direitos Humanos'],
  ['regras de mandela', 'Regras de Mandela'],
  ['tratamento dos presos', 'Regras de Mandela'],
  ['inquerito policial', 'Inquérito Policial'],
  ['acao penal', 'Ação Penal'],
  ['prisoes', 'Prisões e Medidas Cautelares'],
  ['poderes administrativos', 'Poderes Administrativos'],
  ['atos administrativos', 'Atos Administrativos'],
  ['responsabilidade civil do estado', 'Responsabilidade Civil do Estado'],
  ['lei organica', 'Lei Orgânica da PCMG'],
  ['psiquiatria forense', 'Psiquiatria Forense'],
  ['cifras criminais', 'Cifras Criminais'],
  ['sociologia criminal', 'Sociologia Criminal'],
  ['crimes contra a administracao', 'Crimes contra a Administração Pública'],
  ['crimes contra a fe publica', 'Crimes contra a Fé Pública'],
  ['crimes contra a pessoa', 'Crimes contra a Pessoa'],
  ['crimes contra o patrimonio', 'Crimes contra o Patrimônio'],
  ['aplicacao da lei penal', 'Aplicação da Lei Penal'],
  ['conceito de direito penal', 'Conceito e Infração Penal'],
];

function topicOf(item: MaterialItem): string {
  const raw = item.title || '';
  const norm = normalizeTitle(raw);
  for (const [keyword, topic] of TOPIC_KEYWORDS) {
    if (norm.includes(keyword)) return topic;
  }
  // Base do título: sem prefixo de fonte, extensão, canal e número da parte.
  let base = raw
    .replace(/^(Drive|YouTube|Focus|PDF):\s*/i, '')
    .replace(/\.(mp4|pdf|mp3|docx?|pptx?)\s*$/i, '')
    .split(/\s+—\s+/)[0]
    .replace(/^[IVX]+\s*[-–]\s*/, '')
    .replace(/^(quest[õo]es|aul[ãa]o|curso completo|gabaritando)\s+(de\s+|aocp\s+de\s+)?/i, '')
    .replace(/\s*[-–]\s*\d+\s*$/, '')
    .split(/\s+[-–]\s+/)[0]
    .trim();
  if (base.length > 64) base = base.split(',')[0].trim();
  if (!base || /^aviso!?$/i.test(base) || /^lei seca/i.test(base)) {
    return 'Outros materiais da disciplina';
  }
  return base.charAt(0).toUpperCase() + base.slice(1);
}

interface TopicBranch {
  topic: string;
  items: MaterialItem[];
  done: number;
}

function topicBranches(items: MaterialItem[]): TopicBranch[] {
  const byTopic = new Map<string, MaterialItem[]>();
  for (const item of items) {
    const topic = topicOf(item);
    byTopic.set(topic, [...(byTopic.get(topic) || []), item]);
  }
  return [...byTopic.entries()]
    .map(([topic, list]) => ({
      topic,
      items: list,
      done: list.filter((m) => m.completed).length,
    }))
    .sort((a, b) => {
      if (a.topic === 'Outros materiais da disciplina') return 1;
      if (b.topic === 'Outros materiais da disciplina') return -1;
      return b.items.length - a.items.length || a.topic.localeCompare(b.topic, 'pt-BR');
    });
}

const BRANCH_COLORS = [
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-cyan-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-violet-600',
  'bg-blue-600',
  'bg-teal-600',
];

const BRANCH_HEX = ['#4f46e5','#059669','#0891b2','#d97706','#e11d48','#7c3aed','#2563eb','#0d9488','#db2777','#65a30d','#9333ea','#ea580c'];

/** Palavra-chave curta do ramo (regra clássica do mapa mental: nó curto,
 *  detalhe só ao tocar). Só encurta o nome já cadastrado, não inventa. */
function shortKeyword(name: string): string {
  const map: Record<string,string> = {
    'Língua Portuguesa':'Português','Raciocínio Lógico-Matemático':'RLM',
    'Informática Básica':'Informática','Lei Orgânica da PCMG':'Lei Orgânica',
    'Direito Administrativo':'Administrativo','Direito Constitucional':'Constitucional',
    'Direito Penal':'Penal','Direito Processual Penal':'Proc. Penal',
    'Legislação Penal e Processual Penal Especial':'Leg. Extravagante',
    'Legislação Extravagante':'Leg. Extravagante','Medicina Legal':'Medicina Legal',
  };
  if (map[name]) return map[name];
  const short = name.replace(/^Direito\s+/,'').replace(/\s+Básica$/,'');
  return short.length > 24 ? short.slice(0,23).trimEnd() + '…' : short;
}

interface RadialBranch {
  id: string; label: string; badge?: string; colorIdx: number;
  selected?: boolean; /** Progresso real 0–100; acende o nó, nunca inventado. */
  progress?: number; icon?: string;
}

/** Ícone genérico por palavra-chave já cadastrada — só leitura visual. */
function iconForLabel(label: string): string {
  const n = normalizeTitle(label);
  if (/portugues|lingua|ortografia|interpretacao|coesao|semantica/.test(n)) return '✎';
  if (/rlm|raciocinio|logica|contagem|tabela/.test(n)) return '∑';
  if (/informatica|internet|correio/.test(n)) return '</>';
  if (/lei organica|legislacao|desarmamento|drogas|tortura|abuso/.test(n)) return '§';
  if (/constitucional|direitos|nacionalidade|partidos/.test(n)) return '⚖';
  if (/penal|pris|inquerito|acao penal|crim/.test(n)) return '⬢';
  if (/administrativo|poder|atos|improbidade|responsabilidade/.test(n)) return '▦';
  if (/medicina|psiquiatria/.test(n)) return '✚';
  if (/humanos|mandela|declaracao/.test(n)) return '◎';
  return '◆';
}

/**
 * Mapa em imagem desenhado no aparelho (SVG): formato genérico clássico
 * de mapa mental — centro forte, ramos coloridos curvos, palavra-chave
 * curta, ícone, hierarquia clara e leitura em paisagem/zoom. Nenhuma
 * imagem ou conteúdo de terceiro é copiado: cada ramo nasce só da
 * grade/material real já cadastrado, e o nó acende conforme o
 * progresso real do aluno. SVG custa zero token de imagem.
 */
const RadialMap: React.FC<{
  svgId: string; centerLabel: string; centerSub?: string; branches: RadialBranch[];
  onSelect: (id: string) => void;
}> = ({ svgId, centerLabel, centerSub, branches, onSelect }) => {
  const W = 960, H = 620, cx = W / 2, cy = H / 2, rx = 335, ry = 232;
  const words = centerLabel.split(/\s+/).filter(Boolean);
  const centerLines = words.length > 2
    ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
    : [centerLabel];
  const anySelected = branches.some((b) => b.selected);
  return (
    <svg id={svgId} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Mapa mental: ${centerLabel}`}>
      <defs>
        <radialGradient id={`${svgId}-bg`} cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="#172554" />
          <stop offset="55%" stopColor="#020617" />
          <stop offset="100%" stopColor="#020617" />
        </radialGradient>
        <linearGradient id={`${svgId}-center`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4338ca" />
          <stop offset="100%" stopColor="#0891b2" />
        </linearGradient>
        <filter id={`${svgId}-glow`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="7" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <rect width={W} height={H} rx={30} fill={`url(#${svgId}-bg)`} />
      {/* rede de sinapses de fundo, só textura */}
      {[[120,90],[250,60],[720,70],[850,130],[90,500],[220,560],[760,555],[880,470],[480,55],[480,570]].map(([x,y],i)=>(
        <g key={i} opacity={0.5}><circle cx={x} cy={y} r={3} fill="#22d3ee" /><circle cx={x} cy={y} r={9} fill="none" stroke="#6366f1" strokeWidth={1} /></g>
      ))}
      {branches.map((b, i) => {
        const angle = (i / Math.max(branches.length, 1)) * Math.PI * 2 - Math.PI / 2;
        const x = Math.min(W - 112, Math.max(112, cx + Math.cos(angle) * rx));
        const y = Math.min(H - 44, Math.max(44, cy + Math.sin(angle) * ry));
        const mx = cx + Math.cos(angle) * rx * 0.42, my = cy + Math.sin(angle) * ry * 0.42;
        const color = BRANCH_HEX[b.colorIdx % BRANCH_HEX.length];
        const progress = Math.max(0, Math.min(100, b.progress ?? 0));
        const lit = progress > 0 || !!b.selected;
        const label = b.label.length > 21 ? b.label.slice(0, 20).trimEnd() + '…' : b.label;
        const pillW = Math.min(216, Math.max(132, label.length * 10 + 58));
        const icon = b.icon ?? iconForLabel(b.label);
        // ponto médio da curva quadrática, onde o nó acende com progresso
        const qx = 0.25 * cx + 0.5 * mx + 0.25 * x;
        const qy = 0.25 * cy + 0.5 * my + 0.25 * y;
        return (
          <g key={b.id} onClick={() => onSelect(b.id)} className="cursor-pointer"
             opacity={anySelected && !b.selected ? 0.58 : 1}>
            <title>{`${b.label}${b.badge ? ` — ${b.badge}` : ''}`}</title>
            <path d={`M ${cx} ${cy} Q ${mx} ${my} ${x} ${y}`} fill="none" stroke={color}
              strokeWidth={b.selected ? 13 : 8} strokeLinecap="round"
              opacity={lit ? 0.95 : 0.55} filter={lit ? `url(#${svgId}-glow)` : undefined} />
            <path d={`M ${cx} ${cy} Q ${mx} ${my} ${x} ${y}`} fill="none" stroke="#020617"
              strokeWidth={2} strokeLinecap="round" opacity={0.35} />
            {/* subnós da hierarquia ao longo do ramo */}
            {[0.34, 0.58, 0.8].map((t, di) => {
              const px = (1-t)*(1-t)*cx + 2*(1-t)*t*mx + t*t*x;
              const py = (1-t)*(1-t)*cy + 2*(1-t)*t*my + t*t*y;
              return <circle key={di} cx={px} cy={py} r={di === 1 ? 5 : 3.5} fill={color} stroke="#020617" strokeWidth={1.5} opacity={lit ? 1 : 0.6} />;
            })}
            <circle cx={qx} cy={qy} r={lit ? 8 + progress / 18 : 5} fill={color}
              stroke="#ffffff" strokeWidth={lit ? 2.5 : 1} opacity={lit ? 1 : 0.65}
              filter={lit ? `url(#${svgId}-glow)` : undefined} />
            <rect x={x - pillW / 2} y={y - 27} width={pillW} height={54} rx={27} fill={color}
              stroke={b.selected ? '#ffffff' : 'rgba(255,255,255,0.35)'} strokeWidth={b.selected ? 3.5 : 1.5}
              filter={lit ? `url(#${svgId}-glow)` : undefined} />
            <circle cx={x - pillW / 2 + 24} cy={y - 4} r={15} fill="rgba(2,6,23,0.38)" />
            <text x={x - pillW / 2 + 24} y={y + 2} textAnchor="middle" fontSize={icon.length > 1 ? 11 : 15}
              fontWeight={900} fill="#ffffff" fontFamily="system-ui, sans-serif">{icon}</text>
            <text x={x + 16} y={y - 3} textAnchor="middle" fontSize={17} fontWeight={850}
              fill="#ffffff" fontFamily="system-ui, sans-serif">{label}</text>
            {b.badge && (
              <text x={x + 16} y={y + 16} textAnchor="middle" fontSize={12.5} fontWeight={700}
                fill="#ffffff" opacity={0.94} fontFamily="system-ui, sans-serif">{b.badge}</text>
            )}
            {/* barra de progresso real dentro do nó */}
            <rect x={x - pillW / 2 + 14} y={y + 20} width={pillW - 28} height={4} rx={2} fill="rgba(2,6,23,0.45)" />
            <rect x={x - pillW / 2 + 14} y={y + 20} width={Math.max(0, (pillW - 28) * progress / 100)} height={4} rx={2} fill="#ffffff" opacity={0.95} />
          </g>
        );
      })}
      {/* centro forte: escudo-sinapse */}
      <g filter={`url(#${svgId}-glow)`}>
        <path d={`M ${cx} ${cy - 92} L ${cx + 74} ${cy - 62} V ${cy + 18} C ${cx + 74} ${cy + 66} ${cx + 38} ${cy + 88} ${cx} ${cy + 102} C ${cx - 38} ${cy + 88} ${cx - 74} ${cy + 66} ${cx - 74} ${cy + 18} V ${cy - 62} Z`}
          fill={`url(#${svgId}-center)`} stroke="#67e8f9" strokeWidth={3.5} />
        <path d={`M ${cx} ${cy - 78} L ${cx + 60} ${cy - 52} V ${cy + 16} C ${cx + 60} ${cy + 56} ${cx + 31} ${cy + 74} ${cx} ${cy + 86} C ${cx - 31} ${cy + 74} ${cx - 60} ${cy + 56} ${cx - 60} ${cy + 16} V ${cy - 52} Z`}
          fill="rgba(2,6,23,0.55)" stroke="rgba(255,255,255,0.35)" strokeWidth={1.5} />
      </g>
      {[[cx-34,cy-48],[cx+30,cy-56],[cx,cy-28],[cx-40,cy+2],[cx+38,cy-4]].map(([x,y],i)=>(
        <g key={i}><line x1={cx} y1={cy-28} x2={x} y2={y} stroke="#67e8f9" strokeWidth={1.6} opacity={0.8} /><circle cx={x} cy={y} r={4.5} fill="#a5f3fc" /></g>
      ))}
      <circle cx={cx} cy={cy - 28} r={7} fill="#ffffff" />
      {centerLines.map((line, i) => (
        <text key={i} x={cx} y={cy + 18 + i * 24} textAnchor="middle" fontSize={20} fontWeight={900}
          fill="#ffffff" fontFamily="system-ui, sans-serif">{line}</text>
      ))}
      {centerSub && (
        <text x={cx} y={cy + 18 + centerLines.length * 24} textAnchor="middle" fontSize={12.5}
          fontWeight={700} fill="#a5f3fc" fontFamily="system-ui, sans-serif">{centerSub}</text>
      )}
    </svg>
  );
};

/** Leitura do mapa: zoom no celular e paisagem em tela cheia quando o
 *  aparelho permite; sem fullscreen, a dica de girar continua honesta. */
const RadialMapViewport: React.FC<{ children: React.ReactNode; label: string }> = ({ children, label }) => {
  const [zoom, setZoom] = useState(1);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const goLandscape = async () => {
    try {
      await boxRef.current?.requestFullscreen?.();
      const orientation = (screen as any)?.orientation;
      await orientation?.lock?.('landscape').catch(() => undefined);
    } catch { /* aparelho sem fullscreen: zoom continua valendo */ }
  };
  const btn = 'inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-indigo-500/50 bg-slate-950/70 px-2.5 py-2 text-[11px] font-bold text-indigo-100';
  return (
    <div ref={boxRef} className="min-w-0 rounded-[28px] bg-[#020617] p-1.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="text-[11px] font-bold text-cyan-200">{label}</span>
        <span className="flex flex-wrap gap-1.5">
          <button type="button" aria-label="Diminuir zoom do mapa" className={btn} onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}><ZoomOut className="h-3.5 w-3.5" /></button>
          <span className="inline-flex min-h-[40px] items-center px-1 font-mono text-[11px] font-bold text-slate-300">{Math.round(zoom * 100)}%</span>
          <button type="button" aria-label="Aumentar zoom do mapa" className={btn} onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}><ZoomIn className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label="Voltar zoom do mapa ao normal" className={btn} onClick={() => setZoom(1)}><RotateCcw className="h-3.5 w-3.5" /></button>
          <button type="button" className={btn} onClick={goLandscape}><Maximize2 className="h-3.5 w-3.5" /> Paisagem</button>
        </span>
      </div>
      <div className="max-h-[78dvh] overflow-auto overscroll-contain rounded-[24px]" style={{ WebkitOverflowScrolling: 'touch' }}>
        <div style={{ width: `${zoom * 100}%`, minWidth: zoom > 1 ? `${zoom * 100}%` : undefined }}>{children}</div>
      </div>
      <p className="px-1 pb-1 pt-1.5 text-[11px] text-slate-400">Toque num ramo para aprofundar. Zoom e paisagem só mudam a leitura — o conteúdo continua o da grade real.</p>
    </div>
  );
};

/** Baixa o mapa como imagem PNG desenhada no aparelho, sem IA/token. */
function downloadMapPng(svgId: string, filename: string) {
  const svg = document.getElementById(svgId);
  if (!svg) return;
  const xml = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1920; canvas.height = 1240;
    const ctx = canvas.getContext('2d');
    if (!ctx) { URL.revokeObjectURL(url); return; }
    ctx.fillStyle = '#020617'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png'); a.download = filename; a.click();
  };
  img.src = url;
}

/**
 * Guia animado "Como criar meu mapa" (21/12/2026 — pedido de Renan):
 * passo a passo leve em CSS/SVG, sem vídeo, mostrando só o fluxo real
 * que já existe na aba. Fecha e reabre quando o aluno quiser.
 */
const GUIDE_STEPS: { title: string; text: string; highlight: number }[] = [
  {
    title: 'Abra a estação e toque em Mapa Mental',
    text: 'Dentro da estação, toque na aba Mapa Mental. É aqui que o mapa nasce, sem sair do SYNAPSE.',
    highlight: 0,
  },
  {
    title: 'Toque na disciplina',
    text: 'A imagem mostra todas as matérias ao redor do centro. Toque num ramo para aprofundar naquela disciplina.',
    highlight: 1,
  },
  {
    title: 'Toque no tema e no material',
    text: 'Cada tema mostra os materiais ligados a ele. Toque no material para estudar, e o check marca seu progresso.',
    highlight: 2,
  },
  {
    title: 'Gere com a IA do SYNAPSE',
    text: 'Aluno cadastrado pode tocar em "Gerar mapa com IA" na disciplina, conferir a prévia e salvar em Meu mapa.',
    highlight: 3,
  },
  {
    title: 'Crie ou importe o seu',
    text: 'Em Meu mapa, crie nós manualmente ou importe arquivo/texto estruturado. Sempre confira a prévia antes de salvar.',
    highlight: 4,
  },
  {
    title: 'NotebookLM é opcional',
    text: 'Se souber usar, adicione as fontes primeiro, copie o comando, execute lá e importe o resultado de volta para o SYNAPSE.',
    highlight: 5,
  },
];

const GUIDE_NODES = [
  { label: 'Estação', x: 50, y: 50 },
  { label: 'Disciplina', x: 50, y: 14 },
  { label: 'Tema', x: 86, y: 34 },
  { label: 'IA do SY', x: 82, y: 72 },
  { label: 'Meu mapa', x: 20, y: 74 },
  { label: 'NotebookLM', x: 14, y: 30 },
];

/**
 * Mapa-modelo verificado de Informática Básica (21/12/2026 — pedido de
 * Renan: uma matéria de base conferida, depois de gerar no NotebookLM
 * copiando/colando sem verificação e com a banca errada).
 * Fontes conferidas, nada copiado do NotebookLM: as 10 videoaulas
 * cadastradas da prévia PC MG (Internet/Intranet e busca na Web,
 * Correio Eletrônico), as 8 questões de Informática da prova FGV 2024
 * Tipo 1 (Q17–Q24) com gabarito oficial definitivo, e os comentários
 * já publicados de Q21–Q24. Banca correta: FGV/ACADEPOL, Edital
 * 04/2024 (anterior, prévia). O texto abaixo é o mesmo do arquivo
 * mapa-mental-modelo-informatica-pc-mg.txt e entra direto no importar.
 */
const MODEL_MAP_INFORMATICA = `Informática Básica — modelo verificado (PC MG Investigador, prévia Edital 04/2024, FGV/ACADEPOL)
  Na prova
    8 questões: Q17 a Q24
    Q21 a Q24 já comentadas na estação
  Internet, Intranet e busca na Web (8 videoaulas)
    Conceitos de tecnologias relacionadas à Internet
    Conceitos de tecnologias relacionadas à Intranet
    Busca e pesquisa na Web
    Mecanismos de busca na Web
  Correio eletrônico (2 videoaulas)
    Correio Eletrônico — parte 1
    Correio Eletrônico — parte 2
    Pegadinha Q22: e-mail falso pedindo senha é phishing
  Redes e protocolos (prova FGV 2024)
    Q17 IPv4 x IPv6
      IPv4: endereços de 32 bits
      IPv6: endereços de 128 bits
      IPv6: segurança e mobilidade nativas (gabarito D)
    Q18 Ethernet x Wi-Fi
      Com fio: estabilidade, largura de banda e segurança física
      Sem fio: mobilidade e flexibilidade de implantação (gabarito B)
  Editores de texto e planilhas (prova FGV 2024)
    Q19 Word x Writer
      Comum aos dois: tabelas, estilos, mala direta e exportar PDF
      Exceção: colaboração em tempo real nativa (gabarito D)
    Q20 Excel x Calc
      Comum aos dois: gráficos, filtros, tabela dinâmica e importar CSV
      Exceção: macros em Python nativas (gabarito D)
  Segurança da informação (Q21 a Q23 comentadas)
    Q21 Worm x cavalo de Troia
      Worm: replica-se e se espalha pela rede sozinho
      Cavalo de Troia: entra disfarçado de programa legítimo, instalado pelo usuário
    Q22 Phishing
      E-mail fraudulento leva a página falsa e captura credenciais
    Q23 Criptografia assimétrica
      Criptografa com a chave pública do destinatário
      Só a chave privada do destinatário descriptografa
  Licenças de software (Q24 comentada)
    BSD: licença permissiva, não obriga redistribuir sob a mesma licença
    GPLv2 e GPLv3: modificações compartilhadas sob a GPL
    GPLv3: cláusulas adicionais contra práticas como DRM (gabarito B)
  Lacuna honesta
    As 10 videoaulas cobrem Internet/Intranet, busca na Web e correio eletrônico
    Redes, editores, segurança e licenças entram pelo que a prova FGV cobrou`;

const MindMapGuide: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [step, setStep] = useState(0);
  const current = GUIDE_STEPS[step];
  const last = step === GUIDE_STEPS.length - 1;
  return (
    <div className="syn-card min-w-0 p-4 sm:p-5">
      <style>{`
        @keyframes synapse-guide-pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.12); } }
        @keyframes synapse-guide-ring { 0% { opacity: .9; transform: scale(.8); } 100% { opacity: 0; transform: scale(1.7); } }
        @keyframes synapse-guide-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .synapse-guide-node { transform-box: fill-box; transform-origin: center; }
        .synapse-guide-active { animation: synapse-guide-pulse 1.6s ease-in-out infinite; }
        .synapse-guide-ring { transform-box: fill-box; transform-origin: center; animation: synapse-guide-ring 1.6s ease-out infinite; }
        .synapse-guide-step { animation: synapse-guide-in .35s ease-out; }
        @media (prefers-reduced-motion: reduce) {
          .synapse-guide-active, .synapse-guide-ring, .synapse-guide-step { animation: none; }
        }
      `}</style>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <p className="min-w-0 text-xs font-bold text-slate-800 dark:text-white">
          Como criar meu mapa
          <span className="ml-2 font-semibold text-slate-500 dark:text-slate-400">
            Passo {step + 1} de {GUIDE_STEPS.length}
          </span>
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar guia"
          className="shrink-0 rounded-full border border-slate-300 p-1 text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mx-auto mt-2 w-full max-w-[320px]" aria-hidden>
        <svg viewBox="0 0 100 88" className="w-full">
          {GUIDE_NODES.slice(1).map((n) => (
            <line
              key={n.label}
              x1={GUIDE_NODES[0].x}
              y1={GUIDE_NODES[0].y}
              x2={n.x}
              y2={n.y}
              stroke="currentColor"
              strokeWidth={0.7}
              className="text-slate-300 dark:text-slate-700"
            />
          ))}
          {GUIDE_NODES.map((n, i) => {
            const active = current.highlight === i;
            return (
              <g key={n.label} className="synapse-guide-node">
                {active && (
                  <circle cx={n.x} cy={n.y} r={9} fill="none" stroke="#6366f1" strokeWidth={1.4} className="synapse-guide-ring" />
                )}
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={i === 0 ? 10 : 8}
                  fill={active ? '#4f46e5' : i === 0 ? '#0f172a' : '#334155'}
                  stroke={active ? '#a5b4fc' : 'none'}
                  strokeWidth={1.2}
                  className={active ? 'synapse-guide-active' : undefined}
                />
                <text
                  x={n.x}
                  y={n.y + 1.6}
                  textAnchor="middle"
                  fontSize={i === 0 ? 4.4 : 3.6}
                  fontWeight={700}
                  fill="#ffffff"
                >
                  {n.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div key={step} className="synapse-guide-step min-w-0 text-center">
        <p className="text-sm font-bold text-slate-800 dark:text-white">{current.title}</p>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {current.text}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden>
        {GUIDE_STEPS.map((s, i) => (
          <span
            key={s.title}
            className={`h-1.5 rounded-full transition-all ${i === step ? 'w-6 bg-indigo-500' : 'w-1.5 bg-slate-300 dark:bg-slate-700'}`}
          />
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Anterior
        </button>
        <button
          type="button"
          onClick={() => (last ? onClose() : setStep((s) => s + 1))}
          className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-[11px] font-bold text-white"
        >
          {last ? 'Concluir' : 'Próximo'} {!last && <ArrowRight className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
};

export const MindMapView: React.FC<{
  course: CourseData;
  onOpenMedia: (item: MaterialItem) => void;
  isGuest?: boolean;
  creationContext?: StudyCreationContext | null;
  creationNonce?: number;
  onClearCreationContext?: () => void;
  flashcards?: Flashcard[];
  onUpdateFlashcards?: (updated: Flashcard[]) => void;
  onOpenProvaComentada?: () => void;
}> = ({ course, onOpenMedia, isGuest = false, creationContext = null, creationNonce = 0, onClearCreationContext, flashcards = [], onUpdateFlashcards, onOpenProvaComentada }) => {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [openTopics, setOpenTopics] = useState<Set<string>>(new Set());
  const [custom, setCustom] = useState<CustomNode[]>(() => loadCustom(course.id));
  const [newLabel, setNewLabel] = useState('');
  const [newParent, setNewParent] = useState<string>('');
  const [importText, setImportText] = useState('');
  const [preview, setPreview] = useState<CustomNode[] | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [showTools, setShowTools] = useState(false);
  const [nbDiscipline, setNbDiscipline] = useState('');
  const [copied, setCopied] = useState<'command' | 'sources' | 'model' | null>(null);
  const [modelSaved, setModelSaved] = useState(false);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<Record<string, string>>({});
  const [aiMaps, setAiMaps] = useState<Record<string, AiMapCache>>({});
  const [aiSaved, setAiSaved] = useState<Record<string, boolean>>({});
  const [showGuide, setShowGuide] = useState(false);
  const [showNotebook, setShowNotebook] = useState(false);
  const [allocatedNotice, setAllocatedNotice] = useState('');
  const [fallbackReason, setFallbackReason] = useState('');
  const autoCreatedNonce = useRef(0);

  useEffect(() => {
    setCustom(loadCustom(course.id));
    setPreview(null);
    setImportError(null);
  }, [course.id]);

  const saveCustom = (nodes: CustomNode[]) => {
    setCustom(nodes);
    try {
      localStorage.setItem(storageKey(course.id), JSON.stringify(nodes));
    } catch {
      /* aparelho sem espaço: mapa continua na tela nesta sessão */
    }
  };

  const nodes = useMemo(() => {
    const materials = course.materials || [];
    const names: string[] = [];
    for (const d of course.disciplines || []) {
      if (d.name && !names.includes(d.name)) names.push(d.name);
    }
    for (const m of materials) {
      const name = m.category?.trim() || 'Sem disciplina';
      if (!names.includes(name)) names.push(name);
    }
    return names.map((name) => {
      const items = materials.filter(
        (m) => (m.category?.trim() || 'Sem disciplina') === name
      );
      const questao = (course.questoes || []).find(
        (q) => q.materia?.trim().toLowerCase() === name.trim().toLowerCase()
      );
      return {
        name,
        items,
        done: items.filter((m) => m.completed).length,
        questoes: questao?.questoes,
      };
    });
  }, [course]);

  const toggle = (name: string) => {
    setNbDiscipline(name);
    setOpen((prev) => (prev.has(name) ? new Set<string>() : new Set([name])));
  };

  const openPublicSearch = () => {
    if (!creationContext) return;
    onOpenMedia({
      id: `busca-publica-${Date.now()}`,
      title: `Buscar arquivo público · ${creationContext.materialTitle || creationContext.discipline}`,
      type: 'link',
      provider: 'link',
      category: creationContext.discipline,
      url: publicStudySearchUrl(creationContext),
    });
  };

  const openGuidedManual = () => {
    if (creationContext) {
      setNewLabel(creationContext.materialTitle || creationContext.discipline);
      setNbDiscipline(creationContext.discipline);
    }
    setShowTools(true);
    requestAnimationFrame(() =>
      document.getElementById('synapse-my-map')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    );
  };

  // Um toque na matéria/material já cria o mapa determinístico, aloca em
  // Meu mapa e abre nesta aba para ver/acompanhar. Só títulos reais entram.
  useEffect(() => {
    if (!creationContext || creationNonce === 0) return;
    setAllocatedNotice('');
    setFallbackReason('');
    const match = nodes.find(
      (n) => n.name.trim().toLowerCase() === creationContext.discipline.trim().toLowerCase()
    );
    if (match) {
      setNbDiscipline(match.name);
      setOpen(new Set([match.name]));
      if (creationContext.materialId) {
        const branch = topicBranches(match.items).find((b) =>
          b.items.some((i) => i.id === creationContext.materialId)
        );
        if (branch) setOpenTopics(new Set([`${match.name}::${branch.topic}`]));
      }
    }
    if (!creationContext.autoCreate || autoCreatedNonce.current === creationNonce) return;
    autoCreatedNonce.current = creationNonce;

    const sourceItems = match?.items || [];
    const focusedItem = creationContext.materialId
      ? sourceItems.find((i) => i.id === creationContext.materialId)
      : undefined;
    if (!hasStudyBase(creationContext) || sourceItems.length === 0) {
      setFallbackReason(
        'Esta matéria/material ainda não tem base real cadastrada na estação para montar o mapa sem inventar tópico.'
      );
      return;
    }

    const signature = [
      creationContext.discipline,
      creationContext.materialId || 'disciplina',
      sourceItems.map((i) => i.id).join(','),
    ].join('|');
    const signatureKey = `synapse_mindmap_allocated_${course.id}`;
    let signatures: string[] = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(signatureKey) || '[]');
      if (Array.isArray(parsed)) signatures = parsed.filter((x) => typeof x === 'string');
    } catch { /* segue sem assinatura anterior */ }
    if (signatures.includes(signature)) {
      setAllocatedNotice(
        `Mapa de ${creationContext.materialTitle || creationContext.discipline} já estava criado e alocado em Meu mapa nesta aba.`
      );
      return;
    }

    const created: CustomNode[] = [];
    const addCreated = (label: string, parentId: string | null) => {
      const node = { id: newId(), label: label.slice(0, 140), parentId };
      created.push(node);
      return node.id;
    };
    if (focusedItem) {
      const rootId = addCreated(focusedItem.title, null);
      const disciplineId = addCreated(`Matéria: ${creationContext.discipline}`, rootId);
      addCreated(`Tema do título: ${topicOf(focusedItem)}`, disciplineId);
      addCreated(`Material em estudo: ${focusedItem.title}`, rootId);
      if (focusedItem.type) addCreated(`Tipo cadastrado: ${focusedItem.type}`, rootId);
      const related = sourceItems.filter((i) => i.id !== focusedItem.id).slice(0, 12);
      if (related.length) {
        const relatedId = addCreated('Outros materiais reais da matéria', rootId);
        related.forEach((item) => addCreated(item.title, relatedId));
      }
    } else {
      const rootId = addCreated(creationContext.discipline, null);
      topicBranches(sourceItems).slice(0, 16).forEach((branch) => {
        const branchId = addCreated(branch.topic, rootId);
        branch.items.slice(0, 16).forEach((item) => addCreated(item.title, branchId));
      });
    }
    saveCustom([...loadCustom(course.id), ...created]);
    try {
      localStorage.setItem(signatureKey, JSON.stringify([...signatures, signature]));
    } catch { /* mapa salvo; assinatura é só anti-duplicação */ }
    setAllocatedNotice(
      `Mapa de ${creationContext.materialTitle || creationContext.discipline} criado da base real e alocado em Meu mapa nesta aba para ver e acompanhar.`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creationNonce]);

  const fingerprintOf = (items: MaterialItem[]) =>
    items.map((m) => `${m.title}|${m.url || ''}`).join('\n');

  const cachedAiMap = (name: string, items: MaterialItem[]): AiMapCache | null => {
    const inState = aiMaps[name];
    if (inState && inState.fingerprint === fingerprintOf(items)) return inState;
    const cached = loadAiCache(course.id, name);
    return cached && cached.fingerprint === fingerprintOf(items) ? cached : null;
  };

  const generateAiMap = async (node: { name: string; items: MaterialItem[]; questoes?: number }) => {
    if (isGuest) return;
    setAiBusy(node.name);
    setAiError((prev) => ({ ...prev, [node.name]: '' }));
    try {
      const branches = topicBranches(node.items)
        .map((b) => `- ${b.topic}: ${b.items.map((m) => m.title).join('; ')}`)
        .join('\n');
      const materials = node.items.slice(0, 60)
        .map((m, i) => `${i + 1}. ${m.title}${m.url ? ` (${m.url})` : ''}`)
        .join('\n');
      const prompt = [
        `Crie um mapa mental de estudos da disciplina "${node.name}" da estação "${course.title}"${course.banca ? ` (banca/órgão registrado: ${course.banca})` : ''}.`,
        node.questoes ? `Questões desta disciplina na prova registrada na estação: ${node.questoes}.` : '',
        'FONTES PERMITIDAS — use somente isto:',
        '1) Os títulos/links dos materiais reais cadastrados abaixo e os agrupamentos de temas já derivados desses títulos.',
        '2) Nenhuma outra fonte. Você NÃO leu o conteúdo interno dos vídeos/arquivos: trabalhe só com o que os títulos dizem.',
        'REGRAS: não invente artigo, inciso, lei, tópico ou pegadinha que não esteja escrito nos títulos abaixo. Se um título não disser o subtema, agrupe pelo tema do título sem detalhar conteúdo. Não inclua URL na saída.',
        `Temas já derivados dos títulos:\n${branches || '- Nenhum tema derivado.'}`,
        `Materiais cadastrados (${node.items.length}):\n${materials || '- Nenhum material cadastrado.'}`,
        'SAÍDA: somente texto estruturado indentado, uma linha por nó, dois espaços por nível, no máximo 4 níveis, nós curtos. Primeira linha: nome da disciplina. Segundo nível: temas. Terceiro nível: subtemas ou materiais (use o título resumido do material). Quarto nível, só se o título sustentar: ponto de estudo. Sem introdução, sem explicação fora da estrutura, sem markdown.',
      ].filter(Boolean).join('\n\n');
      const text = await callGeminiAPI(
        prompt,
        'Você organiza mapas mentais de estudo somente a partir das fontes passadas, sem inventar conteúdo fora delas.',
        undefined,
        undefined,
        { model: 'gemini-3.1-flash-lite', maxRetries: 1 }
      );
      const cleaned = text.replace(/```[a-z]*|```/gi, '').trim();
      let nodesParsed: CustomNode[];
      try {
        nodesParsed = parseImport(cleaned);
      } catch {
        throw new Error('A IA respondeu fora do formato de mapa. Nada foi salvo; tente gerar novamente.');
      }
      nodesParsed = nodesParsed
        .map((n) => ({ ...n, label: n.label.replace(/https?:\/\/\S+/g, '').trim().slice(0, 120) }))
        .filter((n) => n.label.length > 0);
      if (nodesParsed.length < 3 || nodesParsed.length > 140) {
        throw new Error('A IA gerou um mapa fora do tamanho esperado. Nada foi salvo; tente gerar novamente.');
      }
      const cache: AiMapCache = {
        nodes: nodesParsed,
        generatedAt: Date.now(),
        fingerprint: fingerprintOf(node.items),
        sourceCount: node.items.length,
      };
      try { localStorage.setItem(aiCacheKey(course.id, node.name), JSON.stringify(cache)); } catch { /* segue na tela */ }
      setAiMaps((prev) => ({ ...prev, [node.name]: cache }));
    } catch (e: any) {
      setAiError((prev) => ({
        ...prev,
        [node.name]: e?.message || 'Não foi possível gerar o mapa com IA agora. O mapa de tópicos acima continua valendo.',
      }));
    } finally {
      setAiBusy(null);
    }
  };

  const saveAiToMyMap = (name: string, cache: AiMapCache) => {
    const remap = new Map<string, string>();
    const copiedNodes = cache.nodes.map((n) => {
      const id = newId();
      remap.set(n.id, id);
      return { id, label: n.label, parentId: n.parentId };
    }).map((n) => ({ ...n, parentId: n.parentId ? remap.get(n.parentId) ?? null : null }));
    saveCustom([...custom, ...copiedNodes]);
    setAiSaved((prev) => ({ ...prev, [name]: true }));
  };

  const addNode = () => {
    const label = newLabel.trim();
    if (!label) return;
    saveCustom([...custom, { id: newId(), label, parentId: newParent || null }]);
    setNewLabel('');
  };

  const removeNode = (id: string) => {
    const drop = new Set<string>([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const n of custom) {
        if (n.parentId && drop.has(n.parentId) && !drop.has(n.id)) {
          drop.add(n.id);
          grew = true;
        }
      }
    }
    saveCustom(custom.filter((n) => !drop.has(n.id)));
  };

  const runPreview = (text: string) => {
    try {
      setPreview(parseImport(text));
      setImportError(null);
    } catch (e: any) {
      setPreview(null);
      setImportError(e?.message || 'Formato não reconhecido.');
    }
  };

  const notebookMaterials = useMemo(
    () =>
      (course.materials || [])
        .filter(
          (m) =>
            !nbDiscipline ||
            (m.category?.trim() || 'Sem disciplina') === nbDiscipline
        )
        .slice(0, 40),
    [course.materials, nbDiscipline]
  );

  const notebookSourceLines = () =>
    notebookMaterials.map((m) => {
      const url = m.url?.trim();
      return url
        ? `- ${m.title}\n  ${url}`
        : `- ${m.title} (sem link direto cadastrado: adicione o arquivo/fonte que você tem)`;
    });

  const notebookSourcesText = () =>
    [
      `Fontes para adicionar ao caderno do NotebookLM — ${course.title}${
        nbDiscipline ? ` · ${nbDiscipline}` : ''
      }`,
      '',
      ...(notebookMaterials.length
        ? notebookSourceLines()
        : ['- Nenhum material cadastrado nesta seleção.']),
      '',
      'Adicione cada fonte no NotebookLM pelo link, Drive ou arquivo. Se for Drive/Focus com seu login, use o arquivo/link que você já tem acesso e nunca compartilhe sua senha.',
    ].join('\n');

  const notebookPrompt = () => {
    const disc = nbDiscipline || 'todas as disciplinas da estação';
    const sourceLines = notebookSourceLines();
    return [
      `Crie um mapa mental de estudos para o concurso/estação "${course.title}", focado em: ${disc}.`,
      [
        'PASSO 1 — FONTES ANTES DE EXECUTAR:',
        'Antes de gerar o mapa, use as fontes que eu adicionar a este caderno. As fontes previstas são os materiais reais abaixo; se alguma ainda não estiver no caderno, não finja que leu o conteúdo dela.',
        ...(sourceLines.length
          ? sourceLines
          : ['- Nenhum material cadastrado nesta seleção.']),
        'Se um link for de Drive/Focus com meu login, considere somente o arquivo/fonte que eu efetivamente adicionar ao caderno. Nunca peça nem use minha senha.',
      ].join('\n'),
      [
        'PASSO 2 — SE NÃO HOUVER FONTES NO CADERNO:',
        'Se eu não adicionar fontes, pesquise somente fontes oficiais sobre os tópicos do edital desta disciplina/estação: edital e página oficial da banca/órgão (por exemplo FGV/ACADEPOL quando for PC MG) e lei seca em fonte oficial (Planalto ou órgão responsável). Não use blog, cursinho, resumo de terceiro ou memória sem fonte.',
        'Cite a fonte oficial de cada ramo principal no próprio nó, no formato [fonte: nome oficial ou URL]. Não invente tópico, artigo, inciso, número ou pegadinha. Se não confirmar um ramo em fonte oficial, deixe esse ramo fora do mapa e inclua ao final o nó "Faltou confirmar" com os itens não confirmados.',
      ].join('\n'),
      [
        'PASSO 3 — SAÍDA IMPORTÁVEL:',
        'Entregue somente o mapa em texto estruturado indentado, uma linha por nó e dois espaços por nível, pronto para importar em outra plataforma. Nós curtos, no máximo 4 níveis: disciplina > temas > subtemas > pontos de prova. Sem introdução, sem explicação longa e sem texto fora da estrutura.',
        'Exemplo:',
        `${nbDiscipline || 'Disciplina'} [fonte: fonte oficial ou material do caderno]`,
        '  Tema principal',
        '    Subtema',
        '      Ponto de prova',
      ].join('\n'),
    ].join('\n\n');
  };

  const copyText = async (text: string, kind: 'command' | 'sources' | 'model') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2500);
    } catch {
      alert(
        kind === 'command'
          ? 'Não foi possível copiar automaticamente. Selecione o comando na caixa abaixo e copie manualmente.'
          : kind === 'model'
            ? 'Não foi possível copiar automaticamente. Selecione o texto do mapa-modelo na caixa abaixo e copie manualmente.'
            : 'Não foi possível copiar automaticamente. Selecione os links das fontes abaixo e copie manualmente.'
      );
    }
  };

  const modelMapNodes = useMemo(() => {
    try {
      return parseImport(MODEL_MAP_INFORMATICA);
    } catch {
      return [];
    }
  }, []);

  const saveModelToMyMap = () => {
    const remap = new Map<string, string>();
    const copiedNodes = modelMapNodes
      .map((n) => {
        const id = newId();
        remap.set(n.id, id);
        return { id, label: n.label, parentId: n.parentId };
      })
      .map((n) => ({ ...n, parentId: n.parentId ? remap.get(n.parentId) ?? null : null }));
    saveCustom([...custom, ...copiedNodes]);
    setModelSaved(true);
  };

  const copyNotebookPrompt = () => copyText(notebookPrompt(), 'command');
  const copyNotebookSources = () => copyText(notebookSourcesText(), 'sources');

  const renderCustomTree = (list: CustomNode[], parentId: string | null, depth: number, deletable = true): React.ReactNode => {
    const kids = list.filter((n) => n.parentId === parentId);
    if (kids.length === 0) return null;
    return (
      <ul className={depth === 0 ? 'space-y-2' : 'ml-3 mt-1.5 space-y-1.5 border-l border-slate-300 pl-3 dark:border-slate-700 sm:ml-5 sm:pl-4'}>
        {kids.map((n, i) => (
          <li key={n.id} className="relative min-w-0">
            {depth > 0 && (
              <span className="absolute -left-3 top-4 h-px w-3 bg-slate-300 dark:bg-slate-700 sm:-left-4 sm:w-4" aria-hidden />
            )}
            <span
              className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-white ${BRANCH_COLORS[(depth + i) % BRANCH_COLORS.length]}`}
            >
              <span className="min-w-0 break-words">{n.label}</span>
              {deletable && (<button
                type="button"
                aria-label={`Excluir nó ${n.label}`}
                onClick={() => removeNode(n.id)}
                className="shrink-0 rounded-full bg-black/25 p-0.5"
              >
                <Trash2 className="h-3 w-3" />
              </button>)}
            </span>
            {renderCustomTree(list, n.id, depth + 1, deletable)}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="min-w-0 space-y-4">
      {creationContext && (
        <StudyContextBanner context={creationContext} kind="mapa" onClear={onClearCreationContext} />
      )}
      {allocatedNotice && (
        <p className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-emerald-100" role="status">
          {allocatedNotice}
        </p>
      )}
      {creationContext && fallbackReason && (
        <CreationFallback
          context={creationContext}
          kind="mapa"
          reason={fallbackReason}
          onSearchPublic={openPublicSearch}
          onManual={openGuidedManual}
        />
      )}
      <div className="syn-card min-w-0 p-4 sm:p-6">
        <div className="mb-4 flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
              <Network className="h-4 w-4 shrink-0 text-indigo-500" />
              Mapa da estação
            </h3>
            <p className="mt-1 max-w-xl text-xs text-slate-600 dark:text-slate-400">
              Todas as matérias numa imagem só. Toque num ramo para
              aprofundar; o detalhe abre embaixo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            aria-expanded={showGuide}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-[11px] font-bold text-white"
          >
            <PlayCircle className="h-3.5 w-3.5" />
            Como criar meu mapa
          </button>
        </div>

        {showGuide && (
          <div className="mb-4" id="synapse-mindmap-guide">
            <MindMapGuide onClose={() => setShowGuide(false)} />
          </div>
        )}

        {nodes.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-600 dark:text-slate-400">
            Ainda não há grade para montar o mapa desta estação. Quando as
            disciplinas e os materiais forem cadastrados, o mapa nasce da
            grade real — sem tópico inventado.
          </p>
        ) : (
          <>
            <RadialMapViewport label="Mapa da estação · centro no edital">
              <RadialMap
                svgId="synapse-radial-station"
                centerLabel={course.title.replace(/^\[Prévia\]\s*/i,'').split(/\s+—\s+/)[0]}
                centerSub="centro do edital"
                branches={nodes.map((n, i) => ({
                  id: n.name,
                  label: shortKeyword(n.name),
                  badge: n.items.length ? `${Math.round((n.done/n.items.length)*100)}% · ${n.items.length} materiais` : 'sem material ainda',
                  colorIdx: i,
                  selected: open.has(n.name),
                  progress: n.items.length ? Math.round((n.done/n.items.length)*100) : 0,
                  icon: iconForLabel(n.name),
                }))}
                onSelect={toggle}
              />
            </RadialMapViewport>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => downloadMapPng('synapse-radial-station','mapa-mental-estacao.png')} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">
                Baixar imagem do mapa
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Imagem desenhada no aparelho, sem gastar token.</span>
            </div>
            {open.size === 0 && (
              <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">Toque numa matéria para ver os temas dela.</p>
            )}
            <ul className="mt-4 space-y-2.5">
              {nodes.filter((n) => open.has(n.name)).map((node) => { const idx = nodes.indexOf(node);
                const isOpen = open.has(node.name);
                const percent =
                  node.items.length > 0 ? Math.round((node.done / node.items.length) * 100) : 0;
                return (
                  <li key={node.name} className="relative min-w-0">
                    <button
                      type="button"
                      onClick={() => toggle(node.name)}
                      aria-expanded={isOpen}
                      className={`flex w-full min-w-0 items-center gap-2 rounded-full px-3 py-2 text-left text-white shadow ${BRANCH_COLORS[idx % BRANCH_COLORS.length]}`}
                    >
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 shrink-0" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-xs font-bold">{node.name}</span>
                        <span className="block text-[11px] opacity-90">
                          {node.items.length} materiais · {node.done} concluídos
                          {node.questoes ? ` · ${node.questoes} questões na prova` : ''}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-black/25 px-2 py-0.5 font-mono text-[11px] font-bold">
                        {percent}%
                      </span>
                    </button>
                    {isOpen && (
                      <div className="ml-3 mt-2 min-w-0 sm:ml-5">
                        {node.items.length > 0 && node.items.length <= 4 && (
                          <p className="mb-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                            Lacuna honesta: só {node.items.length}{' '}
                            {node.items.length === 1 ? 'material' : 'materiais'} nesta
                            disciplina por enquanto. O mapa mostra só o que já
                            existe, sem tópico inventado.
                          </p>
                        )}
                        {node.items.length === 0 ? (
                          <p className="py-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Nenhum material cadastrado nesta disciplina ainda,
                            então ainda não há mapa de tópicos dela.
                          </p>
                        ) : (
                          <>
                          <RadialMapViewport label={`Mapa de ${shortKeyword(node.name)} · temas da grade real`}>
                            <RadialMap
                              svgId={`synapse-radial-${idx}`}
                              centerLabel={shortKeyword(node.name)}
                              centerSub="matéria em estudo"
                              branches={topicBranches(node.items).slice(0,8).map((b, bi) => ({
                                id: `${node.name}::${b.topic}`,
                                label: shortKeyword(b.topic),
                                badge: `${b.items.length ? Math.round((b.done/b.items.length)*100) : 0}% · ${b.items.length} ${b.items.length===1?'material':'materiais'}`,
                                colorIdx: idx + bi,
                                selected: openTopics.has(`${node.name}::${b.topic}`),
                                progress: b.items.length ? Math.round((b.done/b.items.length)*100) : 0,
                                icon: iconForLabel(b.topic),
                              }))}
                              onSelect={(key) => setOpenTopics((prev) => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; })}
                            />
                          </RadialMapViewport>
                          <details className="mt-3 min-w-0">
                            <summary className="cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">Todos os temas e materiais ({topicBranches(node.items).length})</summary>
                          <ul className="mt-2 space-y-1.5 border-l border-slate-300 pl-3 dark:border-slate-700 sm:pl-4">
                            {topicBranches(node.items).map((branch) => {
                              const key = `${node.name}::${branch.topic}`;
                              const branchOpen = openTopics.has(key);
                              const branchPercent = branch.items.length
                                ? Math.round((branch.done / branch.items.length) * 100)
                                : 0;
                              return (
                                <li key={key} className="relative min-w-0">
                                  <span className="absolute -left-3 top-4 h-px w-3 bg-slate-300 dark:bg-slate-700 sm:-left-4 sm:w-4" aria-hidden />
                                  <button
                                    type="button"
                                    aria-expanded={branchOpen}
                                    onClick={() =>
                                      setOpenTopics((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(key)) next.delete(key);
                                        else next.add(key);
                                        return next;
                                      })
                                    }
                                    className="flex w-full min-w-0 items-center gap-2 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-left text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                  >
                                    {branchOpen ? (
                                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                                    )}
                                    <span className="min-w-0 flex-1 break-words">
                                      {branch.topic}
                                      <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                        {branch.items.length}{' '}
                                        {branch.items.length === 1 ? 'material' : 'materiais'} ·{' '}
                                        {branch.done} concluídos
                                      </span>
                                    </span>
                                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                      {branchPercent}%
                                    </span>
                                  </button>
                                  {branchOpen && (
                                    <ul className="ml-3 mt-1.5 space-y-1.5 border-l border-slate-300 pl-3 dark:border-slate-700 sm:ml-5 sm:pl-4">
                                      {branch.items.map((item) => (
                                        <li key={item.id} className="relative min-w-0">
                                          <span className="absolute -left-3 top-4 h-px w-3 bg-slate-300 dark:bg-slate-700 sm:-left-4 sm:w-4" aria-hidden />
                                          <button
                                            type="button"
                                            onClick={() => onOpenMedia(item)}
                                            className={`flex w-full min-w-0 items-center gap-2 rounded-full border px-3 py-1.5 text-left text-xs ${
                                              creationContext?.materialId === item.id
                                                ? 'border-cyan-400 bg-cyan-950/60 font-bold text-cyan-100'
                                                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                                            }`}
                                          >
                                            {item.completed ? (
                                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                                            ) : (
                                              <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                                            )}
                                            <span className="min-w-0 flex-1 break-words">{item.title}</span>
                                          </button>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                          </details>
                          </>
                        )}
                        {course.demoType === 'pcmg-teste' && node.name === 'Informática Básica' && (
                          <div className="mt-3 min-w-0 rounded-2xl border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/40">
                            <p className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-800 dark:text-white">
                              <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              Mapa-modelo verificado — Informática Básica
                              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                conferido nas fontes, para adaptar
                              </span>
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                              Modelo conferido para você ter uma base e
                              adaptar do seu jeito — diferente de mapa
                              gerado sem verificação. Fontes: as 10
                              videoaulas cadastradas desta disciplina, as 8
                              questões de Informática da prova FGV 2024
                              (Q17–Q24) com gabarito oficial e os
                              comentários já publicados de Q21–Q24. Banca
                              do Edital 04/2024: FGV/ACADEPOL.
                            </p>
                            <div className="mt-3 min-w-0">
                              {renderCustomTree(modelMapNodes, null, 0, false)}
                            </div>
                            <div className="mt-3 flex min-w-0 flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => copyText(MODEL_MAP_INFORMATICA, 'model')}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white"
                              >
                                <Copy className="h-4 w-4" />
                                {copied === 'model' ? 'Texto copiado!' : 'Copiar texto importável'}
                              </button>
                              <button
                                type="button"
                                onClick={saveModelToMyMap}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-200"
                              >
                                <Save className="h-4 w-4" />
                                {modelSaved ? 'Salvo em Meu mapa' : 'Usar em Meu mapa'}
                              </button>
                            </div>
                            <textarea
                              readOnly
                              value={MODEL_MAP_INFORMATICA}
                              rows={6}
                              aria-label="Texto importável do mapa-modelo de Informática Básica"
                              className="mt-3 w-full min-w-0 rounded-xl border border-emerald-200 bg-white px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:border-emerald-900 dark:bg-slate-950 dark:text-slate-300"
                            />
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                              O texto acima entra direto em “Criar /
                              importar” de Meu mapa, para colar e editar.
                              “Usar em Meu mapa” copia o modelo para lá de
                              uma vez, sem apagar o que você já tiver.
                            </p>
                          </div>
                        )}
                        {(() => {
                          const aiCache = cachedAiMap(node.name, node.items);
                          const busy = aiBusy === node.name;
                          return (
                            <div className="mt-3 min-w-0 rounded-2xl border border-indigo-300 bg-indigo-50 p-3 dark:border-indigo-800 dark:bg-indigo-950/40">
                              <p className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-800 dark:text-white">
                                <Sparkles className="h-4 w-4 shrink-0 text-indigo-500" />
                                Mapa gerado com IA do SYNAPSE
                                {aiCache && (
                                  <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                    gerado por IA a partir dos materiais da estação — confira
                                  </span>
                                )}
                              </p>
                              <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                                A imagem do mapa é desenhada no aparelho, sem
                                token de imagem. A IA só organiza o texto dos
                                temas a partir dos títulos cadastrados, fica
                                em cache neste aparelho e não lê o conteúdo
                                interno dos vídeos.
                              </p>
                              {isGuest ? (
                                <p className="mt-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                  IA leve para visitante: o mapa de tópicos
                                  acima já está aberto. Gerar o mapa completo
                                  com IA é só para aluno cadastrado.
                                </p>
                              ) : (
                                <div className="mt-2 flex min-w-0 flex-wrap gap-2">
                                  <button
                                    type="button"
                                    disabled={busy || node.items.length === 0}
                                    onClick={() => generateAiMap(node)}
                                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
                                  >
                                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                    {busy ? 'Gerando mapa…' : aiCache ? 'Gerar de novo com IA' : 'Gerar mapa com IA'}
                                  </button>
                                  {aiCache && (
                                    <button
                                      type="button"
                                      onClick={() => saveAiToMyMap(node.name, aiCache)}
                                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-indigo-400 px-4 py-2.5 text-xs font-bold text-indigo-700 dark:text-indigo-200"
                                    >
                                      <Save className="h-4 w-4" />
                                      {aiSaved[node.name] ? 'Salvo em Meu mapa' : 'Salvar em Meu mapa'}
                                    </button>
                                  )}
                                </div>
                              )}
                              {aiError[node.name] && (
                                <div className="mt-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-[11px] leading-relaxed text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                                  <p>{aiError[node.name]}</p>
                                  <p className="mt-1 font-bold">Você não fica no meio do caminho: o mapa de tópicos acima continua valendo. Alternativa agora: gerar no NotebookLM com fontes primeiro e comando pronto.</p>
                                  <div className="mt-2 flex flex-wrap gap-2">
                                    <button type="button" onClick={() => { setNbDiscipline(node.name); setShowNotebook(true); requestAnimationFrame(() => document.getElementById('synapse-notebooklm')?.scrollIntoView({ behavior:'smooth', block:'start' })); }} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-[11px] font-bold text-white">
                                      <ExternalLink className="h-3.5 w-3.5" /> Usar NotebookLM
                                    </button>
                                    <button type="button" onClick={() => generateAiMap(node)} className="inline-flex min-h-[40px] items-center rounded-xl border border-rose-400 px-3 py-2 text-[11px] font-bold">Tentar IA de novo</button>
                                  </div>
                                </div>
                              )}
                              {aiCache && (
                                <div className="mt-3 min-w-0">
                                  <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
                                    Prévia gerada de {aiCache.sourceCount} materiais
                                    cadastrados, guardada neste aparelho para não
                                    gerar de novo à toa. Confira antes de estudar
                                    por ela; salvar copia para “Meu mapa”.
                                  </p>
                                  {renderCustomTree(aiCache.nodes, null, 0, false)}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {(course.demoType === 'pcmg-teste' || course.id.startsWith('estacao-pcmg-teste-')) && onUpdateFlashcards && (
        <MapaPorTema
          courseId={course.id}
          flashcards={flashcards}
          onUpdateFlashcards={onUpdateFlashcards}
          isGuest={isGuest}
          onOpenProvaComentada={onOpenProvaComentada}
        />
      )}

      <div id="synapse-my-map" className="syn-card min-w-0 scroll-mt-24 p-4 sm:p-6">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white">Meu mapa</h3>
          <button
            type="button"
            onClick={() => {
              setShowGuide(true);
              requestAnimationFrame(() =>
                document
                  .getElementById('synapse-mindmap-guide')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              );
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-400 px-3 py-2 text-[11px] font-bold text-indigo-700 dark:border-indigo-700 dark:text-indigo-300"
          >
            <PlayCircle className="h-3.5 w-3.5" />
            Como criar meu mapa
          </button>
          <button
            type="button"
            onClick={() => setShowTools((v) => !v)}
            aria-expanded={showTools}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-[11px] font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Criar / importar
          </button>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Crie nós e ligações aqui dentro ou importe um mapa pronto. Por
          enquanto ele fica salvo neste aparelho, nesta estação — salvar na
          sua conta entra quando a regra do servidor for aprovada.
        </p>
        <div className="mt-3"><CreationOriginNote compact /></div>

        <div id="synapse-notebooklm" className="mt-4 min-w-0 rounded-2xl border border-slate-300 p-3 dark:border-slate-700">
          <button type="button" onClick={() => setShowNotebook((v)=>!v)} aria-expanded={showNotebook} className="flex w-full min-w-0 items-center justify-between gap-2 text-left">
            <span className="text-xs font-bold text-slate-800 dark:text-white">NotebookLM (opcional, alternativa se a IA parar)</span>
            {showNotebook ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
          </button>
          {showNotebook && (<>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            O NotebookLM não tem integração oficial para executar sozinho a
            partir do SYNAPSE. Sem fontes no caderno ele não consegue ler os
            materiais, então siga nesta ordem: primeiro adicione as fontes,
            depois cole o comando. Criar e importar dentro do SY continua
            sendo o caminho principal.
          </p>
          <div className="mt-2 flex min-w-0 flex-wrap gap-2">
            <select
              value={nbDiscipline}
              onChange={(e) => setNbDiscipline(e.target.value)}
              aria-label="Disciplina para o comando do NotebookLM"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="">Todas as disciplinas</option>
              {nodes.map((n) => (
                <option key={n.name} value={n.name}>{n.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                if (!openCoupledWindow('https://notebooklm.google.com')) {
                  alert('Não foi possível abrir o NotebookLM: pop-ups bloqueados. Permita pop-ups e tente de novo.');
                }
              }}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir NotebookLM
            </button>
          </div>

          <div className="mt-3 min-w-0 rounded-xl bg-white/70 p-3 dark:bg-slate-950/60">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-slate-800 dark:text-white">
                1) Adicione as fontes ao caderno
              </p>
              <button
                type="button"
                onClick={copyNotebookSources}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied === 'sources' ? 'Links copiados!' : 'Copiar links das fontes'}
              </button>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
              No NotebookLM, use “Adicionar fonte” com os links/arquivos
              abaixo. Se for Drive/Focus com seu login, adicione pelo
              arquivo/link que você tem acesso e nunca compartilhe sua senha.
              Sem fonte adicionada, o comando manda pesquisar só fontes
              oficiais e citar cada ramo.
            </p>
            {notebookMaterials.length > 0 ? (
              <ul className="mt-2 max-h-44 space-y-2 overflow-y-auto pr-1">
                {notebookMaterials.map((m) => (
                  <li key={m.id} className="min-w-0 text-[11px] leading-relaxed">
                    <span className="block break-words font-bold text-slate-700 dark:text-slate-200">
                      {m.title}
                    </span>
                    {m.url?.trim() ? (
                      <a
                        href={m.url.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block break-all text-indigo-600 underline dark:text-indigo-300"
                      >
                        {m.url.trim()}
                      </a>
                    ) : (
                      <span className="block text-slate-500 dark:text-slate-400">
                        Sem link direto cadastrado: adicione o arquivo/fonte que você tem.
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Nenhum material cadastrado nesta seleção.
              </p>
            )}
          </div>

          <div className="mt-3 min-w-0">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-slate-800 dark:text-white">
                2) Cole o comando no NotebookLM
              </p>
              <button
                type="button"
                onClick={copyNotebookPrompt}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-[11px] font-bold text-white"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied === 'command' ? 'Comando copiado!' : 'Copiar comando'}
              </button>
            </div>
            <textarea
              readOnly
              value={notebookPrompt()}
              rows={7}
              aria-label="Comando para o NotebookLM"
              className="mt-2 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Depois que ele responder, copie o texto estruturado e cole em
              “Criar / importar” aqui para o mapa entrar no SY.
            </p>
          </div>
          </>)}
        </div>

        {custom.length > 0 ? (
          <div className="mt-4 min-w-0">{renderCustomTree(custom, null, 0)}</div>
        ) : (
          <p className="mt-3 rounded-2xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Nenhum nó seu ainda. Toque em “Criar / importar” para começar.
          </p>
        )}

        {showTools && (
          <div className="mt-4 min-w-0 space-y-4">
            <div className="min-w-0 space-y-2">
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Novo nó
              </label>
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Ex.: Princípios da Administração"
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <div className="flex min-w-0 flex-wrap gap-2">
                <select
                  value={newParent}
                  onChange={(e) => setNewParent(e.target.value)}
                  aria-label="Ligar ao nó"
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="">Ligar na raiz do mapa</option>
                  {custom.map((n) => (
                    <option key={n.id} value={n.id}>
                      Ligar em: {n.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addNode}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Adicionar
                </button>
              </div>
            </div>

            <div className="min-w-0 space-y-2">
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Importar mapa (JSON ou texto indentado)
              </label>
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={6}
                placeholder={'Direito Constitucional\n  Direitos fundamentais\n  Organização do Estado\nDireito Penal\n  Crimes contra a pessoa'}
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <div className="flex min-w-0 flex-wrap gap-2">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">
                  <Upload className="h-4 w-4" />
                  Arquivo .json / .txt
                  <input
                    type="file"
                    accept=".json,.txt,application/json,text/plain"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const text = await file.text();
                      setImportText(text);
                      runPreview(text);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => runPreview(importText)}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white"
                >
                  Ver prévia
                </button>
              </div>
              {importError && (
                <p className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs leading-relaxed text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                  {importError}
                </p>
              )}
              {preview && (
                <div className="min-w-0 rounded-2xl border border-slate-300 p-3 dark:border-slate-700">
                  <p className="mb-2 text-xs font-bold text-slate-800 dark:text-white">
                    Prévia: {preview.length} nós. Salvar substitui o seu mapa atual desta estação.
                  </p>
                  <div className="min-w-0">{renderCustomTree(preview, null, 0, false)}</div>
                  <div className="mt-3 flex min-w-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        saveCustom(preview);
                        setPreview(null);
                      }}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white sm:flex-none"
                    >
                      Salvar este mapa
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreview(null)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 sm:flex-none"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {custom.length > 0 && (
              <button
                type="button"
                onClick={() => saveCustom([])}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-300 px-3 py-2 text-[11px] font-bold text-rose-700 dark:border-rose-800 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Apagar meu mapa desta estação
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
