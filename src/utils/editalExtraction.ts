import { CourseEtapa, QuestionStructure, TafConfig, TafTestConfig } from '../types';

/**
 * Extração de edital — regras anti-fusão e anti-invenção (17/12/2026).
 *
 * Falha que originou a correção (teste com Edital PC MG 04/2024):
 * a IA fundiu disciplinas (Lei Orgânica virou tópico de Administrativo;
 * Medicina Legal + Criminologia viraram uma), pôs peso 5.0 em tudo e
 * ignorou o TAF. Correção em três camadas:
 * 1. Prompt com schema explícito: UMA linha por disciplina da tabela do
 *    edital, nome copiado, questões da tabela, peso só se explícito e
 *    seção própria do TAF com os testes nomeados no edital.
 * 2. Validação determinística: duplicata exata é removida, nome que
 *    junta duas disciplinas conhecidas gera aviso (não é aceito em
 *    silêncio), soma das questões é conferida com o total declarado e
 *    o peso relativo é calculado pelas questões — nunca inventado.
 * 3. Prévia editável: nada é salvo sem o aluno conferir/editar e
 *    confirmar. Sem TAF no texto, hasTaf=false e nenhum teste é criado.
 */

export interface EditalExtraction {
  cargo?: string;
  banca?: string;
  vagas?: string;
  remuneracao?: string;
  requisitos?: string;
  resumoIA?: string;
  etapas: CourseEtapa[];
  questoes: QuestionStructure[];
  /** Total de questões declarado no edital (null = não localizado). */
  totalQuestoesDeclarado: number | null;
  taf: TafConfig;
  /** Avisos honestos para a prévia (fusão suspeita, soma divergente...). */
  avisos: string[];
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Pares que a IA já fundiu e que nunca devem virar uma disciplina só. */
const PARES_QUE_NAO_FUNDEM: Array<[string, string]> = [
  ['medicina legal', 'criminologia'],
  ['lei organica', 'direito administrativo'],
  ['direito penal', 'direito processual penal'],
  ['direito constitucional', 'direitos humanos'],
  ['lingua portuguesa', 'raciocinio logico'],
  ['informatica', 'raciocinio logico'],
];

export function buildEditalExtractionPrompt(sourceText: string): string {
  return `Analise o texto do edital de concurso abaixo e extraia a estrutura EXATAMENTE como está no edital.

REGRAS OBRIGATÓRIAS:
1. UMA entrada em "disciplinas" para CADA disciplina da tabela de prova do edital, na mesma ordem. NUNCA junte/funda duas disciplinas numa entrada só (ex.: "Medicina Legal e Criminologia" são DUAS entradas; "Lei Orgânica" é disciplina própria, nunca tópico de Direito Administrativo). Copie o nome da disciplina como está no edital.
2. "questoes" é a quantidade de questões daquela disciplina na tabela do edital. Se a tabela não trouxer a quantidade de alguma disciplina, use null — nunca estime.
3. "peso" é o valor/peso de CADA questão somente se o edital declarar explicitamente (ex.: "cada questão vale 2 pontos"). Se não declarar, use null. NUNCA atribua peso igual para todas nem peso inventado.
4. "totalQuestoes" é o total de questões da prova objetiva declarado no edital, ou null se não estiver no texto.
5. TAF é seção PRÓPRIA, separada das disciplinas: liste em "taf.testes" cada teste físico nomeado no edital (ex.: flexão de braços em 1 minuto, corrida de 50 metros, impulsão horizontal, corrida de 12 minutos), com índices mínimos masculino/feminino SOMENTE se o edital declarar os números; sem número no texto, use null. Se o edital não tiver TAF, "taf": { "hasTaf": false, "testes": [] }. Nunca acrescente teste que não esteja no edital (ex.: não invente abdominal).
6. Não invente cargo, banca, vagas, remuneração, requisitos nem etapas: campo sem informação no texto = null ou lista vazia.
7. Tópicos do conteúdo programático NÃO são disciplinas: não crie entrada para tópico.
8. Unidade do TAF sem conversão de escala: distância em metros fica em metros (ex.: edital "2.400 metros" = minM 2400, unidade "m" — NUNCA 2.4 com unidade "m"). Só use unidade "km" se o edital escrever quilômetros, mantendo o número como está.

Texto do Edital:
"""
${sourceText.slice(0, 150000)}
"""

Responda ESTRITAMENTE em JSON válido, sem markdown, neste schema:
{
  "cargo": "string ou null",
  "banca": "string ou null",
  "vagas": "string ou null",
  "remuneracao": "string ou null",
  "requisitos": "string ou null",
  "resumoIA": "resumo curto só com o que está no texto, ou null",
  "totalQuestoes": 70,
  "etapas": [{ "nome": "Prova objetiva", "caracter": "Eliminatória e classificatória", "detalhes": "string ou null" }],
  "disciplinas": [{ "materia": "Nome exato da disciplina", "questoes": 10, "peso": null }],
  "taf": {
    "hasTaf": true,
    "testes": [{ "nome": "Flexão de braços em 1 minuto", "unidade": "rep", "minM": null, "minF": null, "maiorMelhor": true, "detalhes": "string ou null" }]
  }
}`;
}

function parseJsonObject(raw: string): any {
  const clean = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error('A IA não retornou a estrutura do edital em JSON. Nada foi alterado.');
  }
  try {
    return JSON.parse(clean.slice(start, end + 1));
  } catch {
    throw new Error('A IA retornou JSON inválido. Nada foi alterado; tente novamente.');
  }
}

const asPositiveNumber = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const asString = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;


/** Formata índice do TAF com unidade clara: 2400 -> "2.400 m". */
export function formatTafValue(value: number, unidade?: string): string {
  const unit = (unidade || '').trim();
  const formatted = value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  return unit ? `${formatted} ${unit}` : formatted;
}

/**
 * Normaliza distância do TAF para metros, sem confusão de escala.
 * IA já retornou 2.4 com unidade "m" para edital "2.400 metros":
 * em corrida/Cooper, valor < 20 em "m" é km disfarçado -> 2400 m,
 * com aviso para conferir na prévia. Impulsão/salto (2,4 m reais)
 * não são tocados.
 */
function normalizeTafDistance(
  nome: string,
  unidadeRaw: string,
  minM: number | null,
  minF: number | null,
  avisos: string[]
): { unidade: string; minM: number | null; minF: number | null } {
  const unitNorm = normalize(unidadeRaw);
  const isKm = unitNorm === 'km' || unitNorm.startsWith('quilometro');
  const isMeters = unitNorm === 'm' || unitNorm.startsWith('metro');
  if (isKm) {
    avisos.push(
      `"${nome}": distância convertida de km para metros na prévia (ex.: 2,4 km = 2.400 m). Confira no edital.`
    );
    return {
      unidade: 'm',
      minM: minM === null ? null : Math.round(minM * 1000),
      minF: minF === null ? null : Math.round(minF * 1000),
    };
  }
  if (isMeters) {
    const nameNorm = normalize(nome);
    const isRun = nameNorm.includes('corrida') || nameNorm.includes('cooper');
    const looksLikeKm = (v: number | null) => v !== null && v > 0 && v < 20;
    if (isRun && (looksLikeKm(minM) || looksLikeKm(minF))) {
      avisos.push(
        `"${nome}": índice de corrida veio em escala de km com unidade "m"; ajustado para metros na prévia (ex.: 2,4 -> 2.400 m). Confira no edital antes de confirmar.`
      );
      return {
        unidade: 'm',
        minM: looksLikeKm(minM) ? Math.round((minM as number) * 1000) : minM,
        minF: looksLikeKm(minF) ? Math.round((minF as number) * 1000) : minF,
      };
    }
    return { unidade: 'm', minM, minF };
  }
  return { unidade: unidadeRaw, minM, minF };
}

/**
 * Valida e normaliza a resposta da IA. Peso ausente vira 1 ponto por
 * questão APENAS como base de cálculo, e o peso relativo exibido vem
 * das questões (questoes/total) — ver pesoRelativoPercentual.
 */
export function parseEditalExtraction(raw: string): EditalExtraction {
  const parsed = parseJsonObject(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('A IA retornou formato inesperado. Nada foi alterado.');
  }

  const avisos: string[] = [];
  const stamp = Date.now();
  const seen = new Set<string>();
  const questoes: QuestionStructure[] = [];

  const disciplinasRaw: any[] = Array.isArray(parsed.disciplinas)
    ? parsed.disciplinas
    : Array.isArray(parsed.questoes)
      ? parsed.questoes
      : [];

  disciplinasRaw.forEach((item: any, idx: number) => {
    const materia = asString(item?.materia);
    if (!materia) return;
    const key = normalize(materia);
    if (seen.has(key)) {
      avisos.push(`Disciplina repetida removida da prévia: "${materia}". Confira no edital.`);
      return;
    }
    seen.add(key);

    // Fusão suspeita: nome contém duas disciplinas que não se fundem.
    for (const [a, b] of PARES_QUE_NAO_FUNDEM) {
      if (key.includes(a) && key.includes(b)) {
        avisos.push(
          `"${materia}" parece juntar duas disciplinas. Separe em duas linhas na prévia, como está na tabela do edital.`
        );
        break;
      }
    }

    const qtd = asPositiveNumber(item?.questoes);
    if (qtd === null) {
      avisos.push(
        `"${materia}" veio sem quantidade de questões. Informe pela tabela do edital ou remova a linha — nada foi estimado.`
      );
    }
    const pesoExplicito = asPositiveNumber(item?.peso);
    questoes.push({
      id: `ai-q-${stamp}-${idx}`,
      materia,
      questoes: qtd ?? 0,
      // Sem peso declarado: 1 ponto/questão como base; o peso da
      // disciplina na prova é o percentual de questões.
      peso: pesoExplicito ?? 1,
      pesoDeclarado: pesoExplicito !== null,
    });
  });

  if (questoes.length === 0) {
    throw new Error(
      'Nenhuma disciplina foi extraída. Nada foi alterado — confira se o texto é mesmo o edital.'
    );
  }

  const totalDeclarado = asPositiveNumber(parsed.totalQuestoes);
  const soma = questoes.reduce((acc, q) => acc + q.questoes, 0);
  if (totalDeclarado !== null && soma > 0 && soma !== totalDeclarado) {
    avisos.push(
      `A soma das questões por disciplina (${soma}) difere do total declarado no edital (${totalDeclarado}). Confira a tabela antes de confirmar.`
    );
  }
  if (questoes.some((q) => q.questoes === 0)) {
    avisos.push('Há disciplina sem questões informadas: complete ou remova antes de confirmar.');
  }

  // TAF: só testes nomeados pela extração; índice só se veio número.
  const tafRaw = parsed.taf && typeof parsed.taf === 'object' ? parsed.taf : null;
  const testesRaw: any[] = Array.isArray(tafRaw?.testes) ? tafRaw.testes : [];
  const testes: TafTestConfig[] = [];
  const seenTaf = new Set<string>();
  testesRaw.forEach((t: any, idx: number) => {
    const nome = asString(t?.nome);
    if (!nome) return;
    const key = normalize(nome);
    if (seenTaf.has(key)) return;
    seenTaf.add(key);
    const normalized = normalizeTafDistance(
      nome,
      asString(t?.unidade) || 'rep',
      asPositiveNumber(t?.minM),
      asPositiveNumber(t?.minF),
      avisos
    );
    testes.push({
      id: `ai-taf-${stamp}-${idx}`,
      nome,
      unidade: normalized.unidade,
      minM: normalized.minM ?? undefined,
      minF: normalized.minF ?? undefined,
      higherIsBetter: t?.maiorMelhor !== false && t?.higherIsBetter !== false,
      detalhes: asString(t?.detalhes),
    });
  });
  const hasTaf = Boolean(tafRaw?.hasTaf) && testes.length > 0;
  if (tafRaw?.hasTaf && testes.length === 0) {
    avisos.push(
      'O edital parece ter TAF, mas nenhum teste foi extraído. Cadastre os testes manualmente pelo edital — nenhum foi inventado.'
    );
  }
  if (hasTaf && testes.some((t) => t.minM === undefined && t.minF === undefined)) {
    avisos.push(
      'Teste(s) do TAF sem índice mínimo extraído: confira os números no edital e complete na prévia.'
    );
  }

  const etapas: CourseEtapa[] = (Array.isArray(parsed.etapas) ? parsed.etapas : [])
    .filter((e: any) => asString(e?.nome))
    .map((e: any) => ({
      nome: asString(e.nome) as string,
      caracter: asString(e.caracter) || '',
      detalhes: asString(e.detalhes),
    }));

  return {
    cargo: asString(parsed.cargo),
    banca: asString(parsed.banca),
    vagas: asString(parsed.vagas),
    remuneracao: asString(parsed.remuneracao),
    requisitos: asString(parsed.requisitos),
    resumoIA: asString(parsed.resumoIA),
    etapas,
    questoes,
    totalQuestoesDeclarado: totalDeclarado,
    taf: { hasTaf, tests: hasTaf ? testes : [] },
    avisos,
  };
}

/** Peso da disciplina na prova, calculado pelas questões. */
export function pesoRelativoPercentual(
  item: QuestionStructure,
  todas: QuestionStructure[]
): number {
  const total = todas.reduce((acc, q) => acc + (q.questoes || 0), 0);
  if (total <= 0) return 0;
  return (item.questoes / total) * 100;
}
