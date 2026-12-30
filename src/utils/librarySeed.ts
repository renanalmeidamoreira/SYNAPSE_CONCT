import { buildTestStationPcMg } from './testStationPcMg';
import type { LibraryEntry } from './commerceSupport';

/**
 * Biblioteca-base semeada (20/12/2026): catálogo de metadados derivado
 * dos materiais REAIS já cadastrados na prévia PC MG (142 materiais),
 * referenciando os links já existentes — nada é movido, apagado ou
 * teve permissão alterada no Drive. Materiais sem link direto
 * verificado (6 títulos de lei seca pendentes) NÃO entram: sem link,
 * sem inventar. Os 6 PDFs originais de lacunas já estão entre os 142
 * (ids pcmg-pdf-*) e entram marcados como material original.
 * Os lotes Prova Comentada Q1–Q10, Q11–Q20, Q21–Q30, Q31–Q40, Q41–Q50, Q51–Q60 e Q61–Q70 entram como assets do próprio app.
 *
 * Limite honesto: este catálogo vive no código/aparelho. A estrutura
 * (LibraryEntry) já é a do documento `library/{id}` proposto para o
 * servidor; publicar a coleção exige regra nova aprovada por Renan.
 */
export function buildLibrarySeed(): LibraryEntry[] {
  const station = buildTestStationPcMg();
  const entries: LibraryEntry[] = [];
  for (const m of station.materials || []) {
    if (!m.url) continue; // sem link direto verificado: não cataloga
    const isOriginalPdf = m.id.startsWith('pcmg-pdf-');
    const origemLicenca = isOriginalPdf
      ? 'Material original SYNAPSE (PDF de lacuna hospedado no Drive do Renan)'
      : m.provider === 'youtube'
        ? 'Aula pública do YouTube, canal original'
        : m.provider === 'drive'
          ? 'Drive do Renan, já cadastrado na prévia PC MG — conferir licença antes de reuso comercial'
          : 'Fonte oficial pública';
    entries.push({
      id: `biblioteca-seed-${m.id}`,
      titulo: m.title.replace(/^Drive: /, '').replace(/^YouTube: /, ''),
      disciplina: m.category || 'Sem disciplina',
      nivel: isOriginalPdf ? 'completo' : undefined,
      urlExterna: m.url,
      origemLicenca,
      fonte: isOriginalPdf ? 'original' : m.provider === 'youtube' ? 'youtube' : 'drive',
      stationId: station.id,
      materialId: m.id,
      createdAt: 0,
    });
  }
  // Resumo Relâmpago, primeiro lote das lacunas (20/12/2026) e segundo
  // lote (30/12/2026: Português, Informática, RLM) e terceiro lote (30/12/2026: Administrativo, Constitucional, Processual Penal, Extravagante, Direitos Humanos, Criminologia — 12 de 12): resumos originais
  // nossos, assets do próprio app, reaproveitáveis nas próximas estações.
  for (const [slug, disciplina] of [
    ['direito-penal', 'Direito Penal'],
    ['lei-organica', 'Lei Orgânica da PCMG'],
    ['medicina-legal', 'Medicina Legal'],
    ['lingua-portuguesa', 'Língua Portuguesa'],
    ['informatica-basica', 'Informática Básica'],
    ['raciocinio-logico-matematico', 'Raciocínio Lógico-Matemático'],
    ['direito-administrativo', 'Direito Administrativo'],
    ['direito-constitucional', 'Direito Constitucional'],
    ['direito-processual-penal', 'Direito Processual Penal'],
    ['legislacao-extravagante', 'Legislação Extravagante'],
    ['direitos-humanos', 'Direitos Humanos'],
    ['criminologia', 'Criminologia'],
  ] as const) {
    entries.push({
      id: `biblioteca-seed-resumo-relampago-${slug}`,
      titulo: `Resumo Relâmpago — ${disciplina} (material original SYNAPSE)`,
      disciplina: 'Resumo Relâmpago',
      nivel: 'completo',
      urlExterna: `/resumo-relampago/${slug}.pdf`,
      origemLicenca: 'Resumo original SYNAPSE, da lei seca oficial e dos tópicos do Edital 04/2024',
      fonte: 'original',
      stationId: station.id,
      createdAt: 0,
    });
  }
  entries.push({
    id: 'biblioteca-seed-prova-comentada-piloto-q1-q10',
    titulo: 'Prova Comentada FGV 2024 Investigador PC MG — Q1–Q70 (70 de 70 comentadas, 69 corrigíveis + Q59 anulada)',
    disciplina: 'Prova Comentada',
    nivel: 'completo',
    urlExterna: '/prova-comentada/fgv-2024-investigador-pc-mg-tipo1-q1-q10.pdf',
    origemLicenca: 'Comentário original SYNAPSE, gabarito oficial definitivo conferido',
    fonte: 'original',
    stationId: station.id,
    createdAt: 0,
  });
  return entries;
}
