import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  Minus,
  Plus,
  X,
  Zap,
} from 'lucide-react';
import { CourseData, Flashcard } from '../types';
import { newFlashcardFsrs } from '../utils/flashcardFsrs';

/**
 * Resumo Relâmpago (aprovado por Renan em 20/12/2026, começando pelas
 * lacunas): resumo original por disciplina, ao lado da Prova Comentada,
 * leitura no mesmo leitor em canvas já validado, revisão certo/errado
 * com erro virando flashcard FSRS. Primeiro lote: Direito Penal,
 * Lei Orgânica e Medicina Legal. As demais disciplinas aparecem como
 * "em produção", sem inventar conteúdo.
 */

type ResumoId =
  | 'direito-penal'
  | 'lei-organica'
  | 'medicina-legal'
  | 'lingua-portuguesa'
  | 'informatica-basica'
  | 'raciocinio-logico-matematico';

interface QuestaoCE {
  afirmacao: string;
  certo: boolean;
  correcao: string;
}

const RESUMOS: Record<
  ResumoId,
  { disciplina: string; detalhe: string; paginas: number; download: string; revisao: QuestaoCE[] }
> = {
  'direito-penal': {
    disciplina: 'Direito Penal',
    detalhe: 'Princípios, elementos do crime, concurso de pessoas, ação penal e crimes em espécie',
    paginas: 5,
    download: 'resumo-relampago-direito-penal-pc-mg.pdf',
    revisao: [
      { afirmacao: 'Lei penal nova mais grave pode retroagir se o processo ainda não transitou em julgado.', certo: false, correcao: 'Lei mais grave nunca retroage; só a mais benéfica retroage.' },
      { afirmacao: 'Para o tempo do crime, vale o momento da ação ou omissão, ainda que o resultado venha depois.', certo: true, correcao: 'Teoria da atividade (Código Penal, art. 4º).' },
      { afirmacao: 'Legítima defesa é causa excludente da culpabilidade.', certo: false, correcao: 'Legítima defesa exclui a ilicitude (art. 23), não a culpabilidade.' },
      { afirmacao: 'Crime culposo só existe quando a lei prevê expressamente a forma culposa.', certo: true, correcao: 'Sem previsão expressa, só há forma dolosa.' },
      { afirmacao: 'No roubo, a subtração ocorre sem violência ou grave ameaça.', certo: false, correcao: 'Sem violência é furto; com violência ou grave ameaça, roubo.' },
      { afirmacao: 'Corrupção passiva é crime do particular que oferece vantagem ao funcionário.', certo: false, correcao: 'Passiva é do funcionário (art. 317); ativa, do particular (art. 333).' },
      { afirmacao: 'Menor de 18 anos é penalmente inimputável.', certo: true, correcao: 'Art. 27 do Código Penal.' },
      { afirmacao: 'Na ação penal privada, a decadência é, em regra, de 6 meses do conhecimento da autoria.', certo: true, correcao: 'Art. 103 do Código Penal.' },
    ],
  },
  'lei-organica': {
    disciplina: 'Lei Orgânica da PCMG',
    detalhe: 'LC 129/2013 e regime disciplinar da Lei 5.406/1969, com pegadinhas reais Q25–Q30',
    paginas: 4,
    download: 'resumo-relampago-lei-organica-pcmg.pdf',
    revisao: [
      { afirmacao: 'A PCMG apura infrações penais militares no âmbito estadual.', certo: false, correcao: 'Infrações militares ficam fora da apuração da polícia civil.' },
      { afirmacao: 'São cinco as carreiras policiais civis previstas na LC 129/2013.', certo: true, correcao: 'Delegado, Médico Legista, Perito Criminal, Escrivão e Investigador.' },
      { afirmacao: 'O ingresso nas carreiras policiais civis pode ocorrer por indicação, sem concurso.', certo: false, correcao: 'Ingresso só por concurso público, com formação na ACADEPOL.' },
      { afirmacao: 'A Corregedoria-Geral é o órgão de controle interno da PCMG.', certo: true, correcao: 'Controle interno e apuração de transgressões.' },
      { afirmacao: 'Pena disciplinar pode ser aplicada sem contraditório e ampla defesa.', certo: false, correcao: 'Contraditório e ampla defesa são obrigatórios.' },
      { afirmacao: 'A ACADEPOL é responsável pela formação dos policiais civis.', certo: true, correcao: 'Formação e aperfeiçoamento são atribuições da Academia.' },
      { afirmacao: 'Exercer atividade remunerada durante licença para tratamento de saúde pode gerar demissão.', certo: true, correcao: 'Hipótese de demissão cobrada na Q26 da FGV 2024.' },
      { afirmacao: 'A competência de polícia judiciária da PCMG não tem ressalva quanto à União.', certo: false, correcao: 'Há ressalva expressa da competência da União.' },
    ],
  },
  'medicina-legal': {
    disciplina: 'Medicina Legal',
    detalhe: 'Perícia, tanatologia, traumatologia, asfixias e identificação',
    paginas: 5,
    download: 'resumo-relampago-medicina-legal-pc-mg.pdf',
    revisao: [
      { afirmacao: 'A confissão do acusado supre a falta do exame de corpo de delito.', certo: false, correcao: 'Em crime que deixa vestígio, o exame de corpo de delito é indispensável.' },
      { afirmacao: 'Livores cadavéricos indicam a posição em que o corpo permaneceu após a morte.', certo: true, correcao: 'O sangue se deposita nas partes baixas do corpo.' },
      { afirmacao: 'Equimose e livor cadavérico são o mesmo fenômeno.', certo: false, correcao: 'Equimose é lesão em vida; livor é fenômeno cadavérico.' },
      { afirmacao: 'No enforcamento, a compressão do pescoço ocorre pelo peso do próprio corpo.', certo: true, correcao: 'É o que diferencia do estrangulamento.' },
      { afirmacao: 'Esganadura é a compressão do pescoço feita com laço acionado por terceiro.', certo: false, correcao: 'Esganadura é com as mãos; com laço e força externa é estrangulamento.' },
      { afirmacao: 'O orifício de saída de projétil é, em geral, maior e mais irregular que o de entrada.', certo: true, correcao: 'Entrada menor e regular; saída maior e irregular, em regra.' },
      { afirmacao: 'Morte violenta pode ser homicídio, suicídio ou acidente.', certo: true, correcao: 'São os três tipos jurídicos da morte violenta.' },
      { afirmacao: 'Impressões digitais mudam ao longo da vida e não servem à identificação.', certo: false, correcao: 'São perenes e imutáveis, base da datiloscopia.' },
    ],
  },
  'lingua-portuguesa': {
    disciplina: 'Língua Portuguesa',
    detalhe: 'Leitura e inferência, tipos de texto, sentido das palavras e coesão, com pegadinhas reais Q1–Q10',
    paginas: 4,
    download: 'resumo-relampago-lingua-portuguesa-pc-mg.pdf',
    revisao: [
      { afirmacao: 'Inferência válida pode acrescentar fato provável que o texto não menciona.', certo: false, correcao: 'Sem ponte lógica com o texto, é extrapolação (Q6).' },
      { afirmacao: 'Verbo no imperativo é pista típica de texto injuntivo.', certo: true, correcao: 'Injuntivo manda/aconselha; imperativo denuncia (Q3).' },
      { afirmacao: 'No discurso indireto, a fala vem com travessão, exatamente como foi dita.', certo: false, correcao: 'Indireto relata com palavras do narrador, sem travessão (Q4).' },
      { afirmacao: 'Linguagem figurada é a palavra usada fora do sentido literal.', certo: true, correcao: 'Figurado é sentido não literal (Q2).' },
      { afirmacao: 'Trocar "cansado" por sinônimo de mesmo nível já é intensificação.', certo: false, correcao: 'Intensificar exige aumentar a força, não só trocar (Q8).' },
      { afirmacao: 'Em "mesa arranhada", o adjetivo expressa estado resultante.', certo: true, correcao: 'Particípio como adjetivo indica estado (Q5).' },
      { afirmacao: 'Quem expõe um cartaz é sempre quem produziu a mensagem dele.', certo: false, correcao: 'Expositor e produtor podem ser pessoas diferentes (Q7).' },
      { afirmacao: 'Reduzir oração a substantivo deve preservar o sentido original.', certo: true, correcao: 'Redução adequada encurta sem mudar o sentido (Q10).' },
    ],
  },
  'informatica-basica': {
    disciplina: 'Informática Básica',
    detalhe: 'Redes, Word/Writer, Excel/Calc, segurança e licenças, com pegadinhas reais Q17–Q24',
    paginas: 4,
    download: 'resumo-relampago-informatica-basica-pc-mg.pdf',
    revisao: [
      { afirmacao: 'O IPv6 foi criado porque os endereços IPv4 ficaram insuficientes.', certo: true, correcao: 'Escassez do IPv4 (32 bits); IPv6 tem 128 bits (Q17).' },
      { afirmacao: 'Wi-Fi é melhor que rede cabeada em todos os critérios.', certo: false, correcao: 'Wi-Fi ganha em mobilidade; cabo, em estabilidade (Q18).' },
      { afirmacao: 'Em questão "à exceção de uma", quatro alternativas são verdadeiras.', certo: true, correcao: 'Procure a única falsa (Q19).' },
      { afirmacao: 'Excel e Calc usam a mesma linguagem de macro.', certo: false, correcao: 'Excel usa VBA; Calc usa Basic (Q20).' },
      { afirmacao: 'Worm se espalha sozinho pela rede, sem precisar de hospedeiro.', certo: true, correcao: 'É o que diferencia o worm do vírus (Q21).' },
      { afirmacao: 'E-mail urgente com link para página idêntica pedindo senha é phishing.', certo: true, correcao: 'Urgência + página idêntica + senha = phishing (Q22).' },
      { afirmacao: 'Para sigilo, cifra-se a mensagem com a chave privada de quem recebe.', certo: false, correcao: 'Sigilo usa a pública de quem recebe (Q23).' },
      { afirmacao: 'Na licença BSD, o derivado pode ser redistribuído com código fechado.', certo: true, correcao: 'BSD é permissiva; GPL exige reciprocidade (Q24).' },
    ],
  },
  'raciocinio-logico-matematico': {
    disciplina: 'Raciocínio Lógico-Matemático',
    detalhe: 'Porcentagem, probabilidade, proporção, sequências e mediana, com pegadinhas reais Q11–Q16',
    paginas: 4,
    download: 'resumo-relampago-raciocinio-logico-matematico-pc-mg.pdf',
    revisao: [
      { afirmacao: '55% de 600 é igual a 330.', certo: true, correcao: '0,55 × 600 = 330 (base da Q11).' },
      { afirmacao: 'Percentual de percentual pode ser somado direto.', certo: false, correcao: 'Multiplica-se etapa por etapa, sobre a base nova (Q11).' },
      { afirmacao: '"Sabendo-se que é procedente" reduz o denominador da probabilidade.', certo: true, correcao: 'O universo passa a ser só o grupo da condição (Q12).' },
      { afirmacao: 'Em grandezas inversamente proporcionais, o produto é constante.', certo: true, correcao: 'Policiais × tempo = total fixo de trabalho (Q14).' },
      { afirmacao: 'Mais policiais para a mesma investigação significa mais tempo.', certo: false, correcao: 'É inversa: mais policiais, menos tempo (Q14).' },
      { afirmacao: 'Mediana de quantidade par é a média dos dois valores centrais.', certo: true, correcao: 'Ordene e tire a média dos dois centrais (Q16).' },
      { afirmacao: 'Um valor extremo puxa a mediana tanto quanto puxa a média.', certo: false, correcao: 'A média é puxada; a mediana resiste (Q16).' },
      { afirmacao: 'A negação de "todos" é "nenhum".', certo: false, correcao: 'Negação de "todos" é "algum não".' },
    ],
  },
};

const EM_PRODUCAO = [
  'Direito Administrativo',
  'Direito Constitucional',
  'Direito Processual Penal',
  'Legislação Extravagante',
  'Direitos Humanos',
  'Criminologia',
];

const PdfPage: React.FC<{ pdf: any; pageNumber: number; zoom: number; titulo: string }> = ({
  pdf,
  pageNumber,
  zoom,
  titulo,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let renderTask: any = null;
    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvasRef.current || !wrapRef.current) return;
        const base = page.getViewport({ scale: 1 });
        const available = wrapRef.current.clientWidth || 360;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const scale = (available / base.width) * zoom * dpr;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
        if (!cancelled) setRendered(true);
      } catch {
        /* página isolada falhou: as outras continuam */
      }
    })();
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        /* noop */
      }
    };
  }, [pdf, pageNumber, zoom]);

  return (
    <div ref={wrapRef} className="min-w-0">
      <div className="mb-1 text-center text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Página {pageNumber}
      </div>
      <div className="flex justify-center overflow-x-auto rounded-xl bg-white p-1 shadow">
        <canvas
          ref={canvasRef}
          aria-label={`${titulo}, página ${pageNumber}`}
          className={rendered ? 'block max-w-none' : 'block min-h-[420px] w-full max-w-none bg-white'}
        />
      </div>
    </div>
  );
};

const ResumoReader: React.FC<{ resumo: ResumoId; onClose: () => void }> = ({ resumo, onClose }) => {
  const { disciplina, download } = RESUMOS[resumo];
  const titulo = `Resumo Relâmpago · ${disciplina}`;
  const [pdf, setPdf] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjs: any = await import('pdfjs-dist');
        const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const loaders: Record<ResumoId, () => Promise<{ default: string }>> = {
          'direito-penal': () =>
            import('../assets/resumo-relampago/direito-penal-pc-mg.pdf.b64.txt?raw'),
          'lei-organica': () =>
            import('../assets/resumo-relampago/lei-organica-pcmg.pdf.b64.txt?raw'),
          'medicina-legal': () =>
            import('../assets/resumo-relampago/medicina-legal-pc-mg.pdf.b64.txt?raw'),
          'lingua-portuguesa': () =>
            import('../assets/resumo-relampago/lingua-portuguesa-pc-mg.pdf.b64.txt?raw'),
          'informatica-basica': () =>
            import('../assets/resumo-relampago/informatica-basica-pc-mg.pdf.b64.txt?raw'),
          'raciocinio-logico-matematico': () =>
            import('../assets/resumo-relampago/raciocinio-logico-matematico-pc-mg.pdf.b64.txt?raw'),
        };
        const mod = await loaders[resumo]();
        const b64 = (mod.default as string).replace(/\s/g, '');
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        setPdfUrl(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })));
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        if (cancelled) return;
        setPdf(doc);
        setNumPages(doc.numPages);
      } catch {
        if (!cancelled) {
          setError(
            'Não foi possível carregar as páginas aqui dentro. Use o botão do PDF original abaixo — ele abre o arquivo completo.'
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resumo]);

  return (
    <section
      aria-label={titulo}
      className="syn-card min-w-0 p-3 shadow-xl sm:p-4"
    >
      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2">
        <h4 className="min-w-0 flex-1 break-words text-sm font-bold text-slate-800 dark:text-white">
          {titulo}
        </h4>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Diminuir zoom"
            onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.2).toFixed(2)))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-[44px] text-center font-mono text-[11px] text-slate-600 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Aumentar zoom"
            onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(2)))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Fechar leitura"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-white dark:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          {error}
        </p>
      ) : !pdf ? (
        <p className="flex items-center justify-center gap-2 py-10 text-xs font-bold text-slate-600 dark:text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando as páginas do resumo…
        </p>
      ) : (
        <div className="space-y-4">
          {Array.from({ length: numPages }, (_, i) => (
            <PdfPage key={i + 1} pdf={pdf} pageNumber={i + 1} zoom={zoom} titulo={titulo} />
          ))}
        </div>
      )}

      <div className="mt-4 flex min-w-0 flex-wrap gap-2">
        <a
          href={pdfUrl ?? undefined}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 sm:flex-none"
        >
          <ExternalLink className="h-4 w-4 shrink-0" />
          Abrir PDF original
        </a>
        <a
          href={pdfUrl ?? undefined}
          download={download}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 sm:flex-none"
        >
          <Download className="h-4 w-4 shrink-0" />
          Baixar PDF
        </a>
      </div>
    </section>
  );
};

interface ResumoRelampagoViewProps {
  course: CourseData;
  flashcards: Flashcard[];
  onUpdateFlashcards: (updated: Flashcard[]) => void;
  isGuest?: boolean;
}

export const ResumoRelampagoView: React.FC<ResumoRelampagoViewProps> = ({
  course,
  flashcards,
  onUpdateFlashcards,
  isGuest = false,
}) => {
  const [reading, setReading] = useState<ResumoId | null>(null);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [savedCards, setSavedCards] = useState<Record<string, boolean>>({});
  const isPcMgPreview =
    course.demoType === 'pcmg-teste' || course.id.startsWith('estacao-pcmg-teste-');

  const answer = (resumo: ResumoId, index: number, saidCerto: boolean) => {
    const key = `${resumo}-${index}`;
    if (key in answers) return;
    setAnswers((prev) => ({ ...prev, [key]: saidCerto }));
    const questao = RESUMOS[resumo].revisao[index];
    const errou = saidCerto !== questao.certo;
    if (errou && !isGuest) {
      const frente = `Certo ou errado? ${questao.afirmacao}`;
      const jaExiste = flashcards.some((c) => c.frente === frente);
      if (!jaExiste) {
        onUpdateFlashcards([
          ...flashcards,
          {
            id: `resumo-relampago-${resumo}-${index}-${Date.now()}`,
            frente,
            verso: `${questao.certo ? 'Certo' : 'Errado'}. ${questao.correcao}`,
            materia: RESUMOS[resumo].disciplina,
            createdAt: Date.now(),
            fsrs: newFlashcardFsrs(),
          },
        ]);
        setSavedCards((prev) => ({ ...prev, [key]: true }));
      }
    }
  };

  return (
    <div className="min-w-0 space-y-4 animate-in fade-in duration-300">
      <div className="syn-card min-w-0 p-4 shadow-xl sm:p-6">
        <h3 className="flex min-w-0 items-center gap-2 text-xl font-bold text-slate-800 dark:text-white">
          <Zap className="h-5 w-5 shrink-0 text-amber-500" />
          <span className="min-w-0 break-words">Resumo Relâmpago</span>
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Resumo curto e original por disciplina, feito da lei seca oficial e dos tópicos do
          edital. Leia, feche e revise certo/errado: o que você errar vira flashcard de repetição
          espaçada. Ritmo sugerido: 2 a 3 páginas por dia.
        </p>
        {isPcMgPreview && (
          <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            6 de 12 disciplinas prontas · 6 em produção
          </p>
        )}
      </div>

      {isPcMgPreview ? (
        <>
          {(Object.keys(RESUMOS) as ResumoId[]).map((id) => {
            const resumo = RESUMOS[id];
            return (
              <article
                key={id}
                className="syn-card min-w-0 p-4 shadow-xl sm:p-6"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="inline-flex max-w-full items-center rounded-md border border-emerald-300 bg-emerald-100 px-2 py-1 text-[10px] font-bold uppercase leading-tight text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Pronto · {resumo.paginas} páginas
                  </span>
                  <span className="inline-flex max-w-full items-center rounded-md border border-amber-300 bg-amber-100 px-2 py-1 text-[10px] font-bold uppercase leading-tight text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    Material original SYNAPSE
                  </span>
                </div>
                <h4 className="mt-3 min-w-0 break-words text-base font-bold leading-snug text-slate-800 dark:text-white">
                  {resumo.disciplina}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {resumo.detalhe}
                </p>
                <button
                  type="button"
                  onClick={() => setReading((v) => (v === id ? null : id))}
                  aria-expanded={reading === id}
                  className="mt-4 flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500"
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-words">
                    {reading === id ? 'Fechar resumo' : `Ler resumo de ${resumo.disciplina} aqui`}
                  </span>
                </button>

                {reading === id && (
                  <div className="mt-4 space-y-4">
                    <ResumoReader resumo={id} onClose={() => setReading(null)} />
                    <section
                      aria-label={`Revisão certo ou errado de ${resumo.disciplina}`}
                      className="min-w-0 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <h5 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
                        <Layers className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        Revisão certo/errado
                      </h5>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {isGuest
                          ? 'Marque certo ou errado e confira a correção. Entrando com sua conta, o erro vira flashcard automaticamente.'
                          : 'Marque certo ou errado. Se errar, a frase vira flashcard FSRS na hora, com a correção no verso.'}
                      </p>
                      <ol className="mt-3 space-y-3">
                        {resumo.revisao.map((questao, index) => {
                          const key = `${id}-${index}`;
                          const answered = key in answers;
                          const acertou = answered && answers[key] === questao.certo;
                          return (
                            <li
                              key={key}
                              className="min-w-0 rounded-2xl border border-slate-200 p-3 dark:border-slate-800"
                            >
                              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                                {index + 1}. {questao.afirmacao}
                              </p>
                              {!answered ? (
                                <div className="mt-2 flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => answer(id, index, true)}
                                    className="min-h-[40px] flex-1 rounded-xl border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-700 dark:border-emerald-800 dark:text-emerald-300"
                                  >
                                    Certo
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => answer(id, index, false)}
                                    className="min-h-[40px] flex-1 rounded-xl border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:text-rose-300"
                                  >
                                    Errado
                                  </button>
                                </div>
                              ) : (
                                <p
                                  className={`mt-2 flex items-start gap-1.5 text-xs leading-relaxed ${
                                    acertou
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : 'text-rose-700 dark:text-rose-300'
                                  }`}
                                >
                                  {acertou ? (
                                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <X className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                  )}
                                  <span className="min-w-0 break-words">
                                    {acertou ? 'Acertou. ' : 'Errou. '}
                                    {questao.certo ? 'A afirmação é certa. ' : 'A afirmação é errada. '}
                                    {questao.correcao}
                                    {savedCards[key] &&
                                      ' Flashcard criado no seu baralho para revisar depois.'}
                                  </span>
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </section>
                  </div>
                )}
              </article>
            );
          })}

          <article className="syn-empty min-w-0 p-4 sm:p-6">
            <h4 className="text-sm font-bold text-slate-800 dark:text-white">
              Em produção (6 disciplinas)
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {EM_PRODUCAO.join(' · ')}. Entram em lotes conferidos, no mesmo padrão, sem cartão de
              exemplo fingindo resumo pronto.
            </p>
          </article>
        </>
      ) : (
        <div className="syn-empty min-w-0 p-6 text-center sm:p-8">
          <Zap className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-600" />
          <h4 className="text-sm font-bold text-slate-800 dark:text-white">
            Ainda não há resumo nesta estação
          </h4>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Quando os resumos das disciplinas desta carreira forem produzidos e conferidos, eles
            aparecem aqui — sem cartão de exemplo fingindo conteúdo.
          </p>
        </div>
      )}
    </div>
  );
};
