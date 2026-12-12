import { CourseData, MaterialItem } from '../types';

/**
 * Estação de TESTE PC MG Investigador — Edital nº 04/2024 (anterior e
 * encerrado, NÃO é o edital novo). Cadastrada em 2026-12-12 a pedido de
 * Renan para validar materiais e janela interna.
 * Fontes: arquivos do Drive fornecidos por Renan (inventário somente
 * leitura de 2026-12-12, aula a aula), aulas públicas do YouTube de
 * canais originais e PDFs originais locais (pendentes de hospedagem).
 * Nenhum material inventado: sem link direto verificado, a aula do Drive
 * entra como aviso identificado, nunca com URL presumida.
 */

/** Versão do conteúdo semeado. Sobe quando a estação de teste já salva
 *  precisa receber materiais novos (migração em storage.ts, preservando
 *  o progresso do aluno e materiais criados por ele). */
export const TEST_STATION_PCMG_SEED_VERSION = 3;

/**
 * Aula individual do Drive. Com link direto coletado em somente leitura
 * em 12/12/2026, abre como link do Drive na janela interna. Sem link
 * correspondente verificado, entra como aviso identificado, nunca com
 * URL presumida.
 */
const driveAula = (
  n: number,
  title: string,
  kind: string,
  category: string,
  folderName: string,
  folderUrl: string,
  directUrl?: string
): MaterialItem =>
  directUrl
    ? {
        id: `pcmg-drive-aula-${String(n).padStart(3, '0')}`,
        title: `Drive: ${title}`,
        type: 'link',
        provider: 'drive',
        category,
        url: directUrl,
        completed: false,
      }
    : {
        id: `pcmg-drive-aula-${String(n).padStart(3, '0')}`,
        title: `${title} — link direto pendente de conferência`,
        type: 'text',
        provider: 'drive',
        category,
        data:
          `Arquivo do Drive do Renan (${kind}), inventariado em 12/12/2026.\n\n` +
          `Link direto pendente de conferência: na coleta somente leitura de 12/12/2026 não foi localizado arquivo correspondente com este título na pasta, então nenhum link foi inventado aqui.\n\n` +
          `Pasta de origem (referência, não é o link direto da aula): ${folderName}\n${folderUrl}`,
        completed: false,
      };

const yt = (videoId: string, title: string, category: string): MaterialItem => ({
  id: `pcmg-yt-${videoId}`,
  title,
  type: 'link',
  provider: 'youtube',
  category,
  url: `https://www.youtube.com/watch?v=${videoId}`,
  completed: false,
});

const pdfPending = (file: string, discipline: string): MaterialItem => ({
  id: `pcmg-pdf-${file}`,
  title: `[PDF pendente de hospedagem] ${discipline} — material original de teste`,
  type: 'text',
  provider: 'text',
  category: discipline,
  data: `PDF original criado para a estação de teste (${file}).\n\nAinda não tem URL pública: para abrir na janela interna, ele precisa ser hospedado no Drive compartilhado do Renan e o link cadastrado aqui. Nada foi inventado no lugar dele.`,
  completed: false,
});

/**
 * Estrutura do simulado completo FGV 2024 (Investigador), 70 questões.
 * O modelo de simulado (SimuladoItem) exige questões reais para iniciar
 * a prova; como os PDFs oficiais da prova/gabarito não foram baixados
 * nesta checagem, NÃO há questão nem gabarito inventados. A estrutura
 * entra como material identificado, com a distribuição oficial e o
 * link da fonte oficial, aguardando a importação da prova oficial.
 */
const simuladoFgv2024Estrutura = (): MaterialItem => ({
  id: 'pcmg-simulado-fgv2024-estrutura',
  title: '[Estrutura — questões aguardam importação] Simulado completo FGV 2024 Investigador (70 questões)',
  type: 'text',
  provider: 'link',
  category: 'Simulado FGV 2024 — Investigador',
  url: 'https://conhecimento.fgv.br/concursos/pcmg24/04',
  data:
    'Estrutura do simulado completo da prova FGV 2024 de Investigador de Polícia I (Edital nº 04/2024, anterior e encerrado) — 70 questões, distribuição oficial por disciplina:\n\n' +
    '• Língua Portuguesa: 10 questões\n' +
    '• Raciocínio Lógico-Matemático: 6 questões\n' +
    '• Informática Básica: 8 questões\n' +
    '• Lei Orgânica da PCMG: 6 questões\n' +
    '• Noções de Direito Administrativo: 6 questões\n' +
    '• Noções de Direito Constitucional: 6 questões\n' +
    '• Noções de Direito Penal: 5 questões\n' +
    '• Noções de Direito Processual Penal: 5 questões\n' +
    '• Legislação Penal e Processual Extravagante: 4 questões\n' +
    '• Noções de Direitos Humanos: 4 questões\n' +
    '• Noções de Medicina Legal: 5 questões\n' +
    '• Noções de Criminologia: 5 questões\n' +
    'Total: 70 questões.\n\n' +
    'Questões aguardam importação da prova oficial: em 12/12/2026 o download dos PDFs oficiais da prova Tipo 1 e do gabarito definitivo foi bloqueado (HTTP 403), então nenhuma questão ou gabarito foi inventado e isto ainda não é uma prova jogável no SYNAPSE.\n\n' +
    'Fonte oficial (FGV): https://conhecimento.fgv.br/concursos/pcmg24/04',
  completed: false,
});

export function buildTestStationPcMg(): CourseData {
  const materials: MaterialItem[] = [
    // Drive do Renan, aula a aula (128 arquivos inventariados em
    // 12/12/2026; Direito Administrativo: pasta vazia, 0 arquivos).
    // Substituem os 13 materiais de pasta anteriores.
    // Língua Portuguesa — 10 arquivo(s) do Drive, aula a aula
    driveAula(1, 'Classes Gramaticais e suas funções sintáticas.mp4', 'vídeo', 'Língua Portuguesa', 'Língua Portuguesa Essencial | Guardas Municipais', 'https://drive.google.com/drive/folders/1osBw1qi6YQ2KAlYwUmPzibiDkKiIKL39', 'https://drive.google.com/file/d/1Pta-WjtAlCQZzB0Bb5UpuZr3ZBf-1mYT/view'),
    driveAula(2, 'Ortografia.mp4', 'vídeo', 'Língua Portuguesa', 'Língua Portuguesa Essencial | Guardas Municipais', 'https://drive.google.com/drive/folders/1osBw1qi6YQ2KAlYwUmPzibiDkKiIKL39', 'https://drive.google.com/file/d/1jmAjWP9ziCah3lE1u1Tyf8g4P6siKi0w/view'),
    driveAula(3, 'Questões de Ortografia.mp4', 'vídeo', 'Língua Portuguesa', 'Língua Portuguesa Essencial | Guardas Municipais', 'https://drive.google.com/drive/folders/1osBw1qi6YQ2KAlYwUmPzibiDkKiIKL39', 'https://drive.google.com/file/d/1duLwQCQmrsgdsuj0k4DT5GW6WLbJJAkX/view'),
    driveAula(4, 'Semântica e Parônimos -3.mp4', 'vídeo', 'Língua Portuguesa', 'Português', 'https://drive.google.com/drive/folders/1r1y9xsG-zu4BzROu_v_7boBV_RGNxMXJ', 'https://drive.google.com/file/d/1qasuBn7gMK1eC_sJTJIIpjeFIyeIRBYs/view'),
    driveAula(5, 'Semântica e Parônimos -4.mp4', 'vídeo', 'Língua Portuguesa', 'Português', 'https://drive.google.com/drive/folders/1r1y9xsG-zu4BzROu_v_7boBV_RGNxMXJ', 'https://drive.google.com/file/d/1LYcp9wkujllHF3lY-u4MKp794_aTNt9r/view'),
    driveAula(6, 'Semântica e Parônimos -5.mp4', 'vídeo', 'Língua Portuguesa', 'Português', 'https://drive.google.com/drive/folders/1r1y9xsG-zu4BzROu_v_7boBV_RGNxMXJ', 'https://drive.google.com/file/d/1vCbuHK4wdRrYQQed6zVWtN4HFixX7UqR/view'),
    driveAula(7, 'Coesao Textual.mp4', 'vídeo', 'Língua Portuguesa', 'Língua Portuguesa (Policia Penal MG - Focus)', 'https://drive.google.com/drive/folders/18WYHf6hcBturwM2KfzRHUuWttSVtKsV1', 'https://drive.google.com/file/d/1V5REOMfnIofufl49mSls8M65Yeg7EeCL/view'),
    driveAula(8, 'Compreensao e Interpretacao de Textos.mp4', 'vídeo', 'Língua Portuguesa', 'Língua Portuguesa (Policia Penal MG - Focus)', 'https://drive.google.com/drive/folders/18WYHf6hcBturwM2KfzRHUuWttSVtKsV1', 'https://drive.google.com/file/d/1V4hKLX3K8ugJYohmwhCuq8zVMsVpWwdb/view'),
    driveAula(9, 'Questoes AOCP de Interpretacao de Textos.mp4', 'vídeo', 'Língua Portuguesa', 'Língua Portuguesa (Policia Penal MG - Focus)', 'https://drive.google.com/drive/folders/18WYHf6hcBturwM2KfzRHUuWttSVtKsV1', 'https://drive.google.com/file/d/1rkVSBxSmdE9oEffHqse220DMdfWVkBXw/view'),
    driveAula(10, 'Tipologia textual.mp4', 'vídeo', 'Língua Portuguesa', 'Língua Portuguesa (Policia Penal MG - Focus)', 'https://drive.google.com/drive/folders/18WYHf6hcBturwM2KfzRHUuWttSVtKsV1', 'https://drive.google.com/file/d/1fAsJ6CFfl8KFh_7UYV5OfH9NOfa4jFRT/view'),
    // Informática Básica — 10 arquivo(s) do Drive, aula a aula
    driveAula(11, 'Conceitos de tecnologias relacionadas à Internet e Intranet, busca e pesquisa na Web, mecanismos de busca na Web -1.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/1gGJMjjL8Lrj_YfbanDdcCn6ikA1Dbv-E/view'),
    driveAula(12, 'Conceitos de tecnologias relacionadas à Internet e Intranet, busca e pesquisa na Web, mecanismos de busca na Web -2.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/1UH_z33ZPX87gawU2vtED5mztLI0iRXD_/view'),
    driveAula(13, 'Conceitos de tecnologias relacionadas à Internet e Intranet, busca e pesquisa na Web, mecanismos de busca na Web -3.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/1VYKmZF0Kd2EYqZi--JshTUBEsPmG8ivs/view'),
    driveAula(14, 'Conceitos de tecnologias relacionadas à Internet e Intranet, busca e pesquisa na Web, mecanismos de busca na Web -4.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/1lEgR_oZcGtaAw74U9r-OArLln4COi-7a/view'),
    driveAula(15, 'Conceitos de tecnologias relacionadas à Internet e Intranet, busca e pesquisa na Web, mecanismos de busca na Web -5.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/1aAp_Ep7WL1KM42P8m-tuSJeeHkbFVq66/view'),
    driveAula(16, 'Conceitos de tecnologias relacionadas à Internet e Intranet, busca e pesquisa na Web, mecanismos de busca na Web -6.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/1jUMUjY0SJbsS0Q432Nm2a5_4WkUvpyEu/view'),
    driveAula(17, 'Conceitos de tecnologias relacionadas à Internet e Intranet, busca e pesquisa na Web, mecanismos de busca na Web -7.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/109niFfEcPDxFPI1F2IO9Pdc_zi56zQeC/view'),
    driveAula(18, 'Conceitos de tecnologias relacionadas à Internet e Intranet, busca e pesquisa na Web, mecanismos de busca na Web -8.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/1ACzJ32GK4OlzKw4hvg3tvYuub3eBXDpA/view'),
    driveAula(19, 'Correio Eletrônico -1.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/1HR7wt3vgps4AvOLOHKpIy2ygD1pc4Qv3/view'),
    driveAula(20, 'Correio Eletrônico -2.mp4', 'vídeo', 'Informática Básica', 'Informática', 'https://drive.google.com/drive/folders/1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'https://drive.google.com/file/d/18Wt0-4ldAh9hkjE4qUvkDlqrme7b3i4q/view'),
    // Noções de Direito Constitucional — 28 arquivo(s) do Drive, aula a aula
    driveAula(21, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -1.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/11Go3azukrYZk2s7OLIYsWiHSUPF8T8th/view'),
    driveAula(22, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -3.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1x3ljkCq64mb8k7lNN9LZHqZhGxKu2Jxw/view'),
    driveAula(23, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -4.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1HDWHnQ8pr8g7HrxLCXPaGaNXeMdiDhST/view'),
    driveAula(24, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -5.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1CRydYmFUcgX_qaSg_mY8X5hyz1N8jKyZ/view'),
    driveAula(25, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -6.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1xmZXxRU1P7IFJSA62V__W1oZubNihsNy/view'),
    driveAula(26, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -7.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1EH_AfENeHVW1PavxJtxK8a0iG0EA-10-/view'),
    driveAula(27, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -8.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1kWz0cQ0DjqL8JBI4YancyE3QiONBTru2/view'),
    driveAula(28, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -9.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1VmpR9Hy05A4Zm7m4jBJUnYKy3PZ8-JOe/view'),
    driveAula(29, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -10.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1cuqfsr15BZiJeYWy7DmTBcKsS4Lk_sfZ/view'),
    driveAula(30, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -11.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1K7rqzh_rCt3kNDis_716PQI6-prDwZx5/view'),
    driveAula(31, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -12.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1Fy3QTNimBGbQ6iQtgBbZ-XMLqmC6_oIG/view'),
    driveAula(32, 'Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos -13.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1xdIANRvUdC2JXosbvan7H0l6tzw7FaHK/view'),
    driveAula(33, 'Direitos Politícos -1.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/10uLNicKgToSMToAxUxGTlghTH0IQm5yE/view'),
    driveAula(34, 'Direitos Politicos -2.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1WglTPd5ZY9et5hrG5OGjGnTA7DSUQUxy/view'),
    driveAula(35, 'Direitos Sociais -1.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1ngdn-R0S64OzevA6cH7t73Um616DAd8m/view'),
    driveAula(36, 'Direitos Sociais -2.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1cOIaCY5yAmYHSf1zf3fgBwLzsYe6uaBT/view'),
    driveAula(37, 'Direitos Sociais -3.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1cyixUfiExyjfoclOZT5fA4gLpQxn4-ld/view'),
    driveAula(38, 'Direitos Sociais -4.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1G1mJcdxQ4l7u4AbEBMx6L1Aw0PTljB1u/view'),
    driveAula(39, 'Nacionalidade - Nato -1.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1ucXB-KTCYEUQMgBICBLKqYSUmlhq3i_q/view'),
    driveAula(40, 'Nacionalidade - Nato -2.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1N_nQ7fIYsP3VgmbOYlVrtS5FnwsnzaVp/view'),
    driveAula(41, 'Nacionalidade - Nato -3.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1iu1HF_N26ahclXE3ow459qyMWYmgV-ym/view'),
    driveAula(42, 'Partidos Politicos.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/14m2lVT2PESMSJPEzIeozsSNU_0MswqYW/view'),
    driveAula(43, 'Poder Executivo Atribuições do Presidente da Republica -1.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/17pOiYIoEYNmegGTwWqws_spzckw0oxCs/view'),
    driveAula(44, 'Poder Executivo Atribuições do Presidente da Republica -2.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1Ws1kzKF9Fyd9_ChF1sGbGTcMANn55YXc/view'),
    driveAula(45, 'Poder Executivo Atribuições do Presidente da Republica -3.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1-JnMzBCAw5-XdJ1_hni8jTsA3kap0q5_/view'),
    driveAula(46, 'Segurança Publica - Art 144.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1SNDrwrw3IUx3XX21FDpq0iO4MpdbM6Z0/view'),
    driveAula(47, 'Segurança Pública.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1vUWs-Mx5tCua308-grYyOpyG6i2QaYlp/view'),
    driveAula(48, 'VII- Direitos e Garantias Fundamentais - Direitos e Deveres Individuais e Coletivos.mp4', 'vídeo', 'Noções de Direito Constitucional', 'Direito Constitucional', 'https://drive.google.com/drive/folders/10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'https://drive.google.com/file/d/1qxkZbsscqYgvh_5PBewiP4u5VofuhMZR/view'),
    // Noções de Direito Penal — 1 arquivo(s) do Drive, aula a aula
    driveAula(49, 'I - Conceito de Direito Penal - Infração Penal - Sujeito ativo e Sujeito passivo.mp4', 'vídeo', 'Noções de Direito Penal', 'Direito Penal', 'https://drive.google.com/drive/folders/1j5F379U7GXE3rKG1jA2802VmcVA54boS', 'https://drive.google.com/file/d/1xdWx7jnW2CuxzpsAZjtf7d9YHeuGTvn9/view'),
    // Legislação Penal e Processual Extravagante — 71 arquivo(s) do Drive, aula a aula
    driveAula(50, 'Estatuto do Desarmamento - Lei 10.826 -1.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Legislação Extravagante', 'https://drive.google.com/drive/folders/1LQnMS9TCbH-zZM_fXFxmz-SHa6irLfCf', 'https://drive.google.com/file/d/1X7HZM02AXzW8fvVHYxTjRkBVPRW9iwvY/view'),
    driveAula(51, 'Lei 9.455 - Crime de Tortura.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Legislação Extravagante', 'https://drive.google.com/drive/folders/1LQnMS9TCbH-zZM_fXFxmz-SHa6irLfCf', 'https://drive.google.com/file/d/1BuTFEw9Egqlob78H2STQnMcivwGUmQ2T/view'),
    driveAula(52, 'Lei 13.869-19 Abuso de Autoridade -1.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Legislação Extravagante', 'https://drive.google.com/drive/folders/1LQnMS9TCbH-zZM_fXFxmz-SHa6irLfCf', 'https://drive.google.com/file/d/1K4zmzMFdNxpfaeEcLONnsZjixXcMNNpT/view'),
    driveAula(53, 'Lei 13.869-19 Abuso de Autoridade -2.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Legislação Extravagante', 'https://drive.google.com/drive/folders/1LQnMS9TCbH-zZM_fXFxmz-SHa6irLfCf', 'https://drive.google.com/file/d/18oV64FbQCiVV888_Ik2dFGT_ZzMYmr0I/view'),
    driveAula(54, 'Estatuto do Desermamento Lei 10.826 -2.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Leis Extravagantes', 'https://drive.google.com/drive/folders/1uindBiDxmgdAa9N0UNeKGHKWgWyEDSCz', 'https://drive.google.com/file/d/1Ec6rTF5urS0NCKGq1BoEyPwTK15cnomv/view'),
    driveAula(55, 'Estatuto do Desermamento Lei 10.826 -3.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Leis Extravagantes', 'https://drive.google.com/drive/folders/1uindBiDxmgdAa9N0UNeKGHKWgWyEDSCz', 'https://drive.google.com/file/d/10KjT2a1FHLS1Rlw_cf3_9XmeKTrY4e-o/view'),
    driveAula(56, 'Estatuto do Desermamento Lei 10.826 -4.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Leis Extravagantes', 'https://drive.google.com/drive/folders/1uindBiDxmgdAa9N0UNeKGHKWgWyEDSCz', 'https://drive.google.com/file/d/1qRh4NdVmfVv_AX1gRVR6aMxN10CH_gzB/view'),
    driveAula(57, 'Lei de Drgas Lei 11.343.2006 -1.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Leis Extravagantes', 'https://drive.google.com/drive/folders/1uindBiDxmgdAa9N0UNeKGHKWgWyEDSCz', 'https://drive.google.com/file/d/1vfXkP__rfXWLgLO_1tgf7Lde9MxUA4H2/view'),
    driveAula(58, 'Lei de Drgas Lei 11.343.2006 -2.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Leis Extravagantes', 'https://drive.google.com/drive/folders/1uindBiDxmgdAa9N0UNeKGHKWgWyEDSCz', 'https://drive.google.com/file/d/1TYuoyBZGYWvVGh3sYHO-E_CX9HcFnX8M/view'),
    driveAula(59, 'Lei de Drgas Lei 11.343.2006 -3.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Leis Extravagantes', 'https://drive.google.com/drive/folders/1uindBiDxmgdAa9N0UNeKGHKWgWyEDSCz', 'https://drive.google.com/file/d/1WqBQ2u-0t-jNyig20YZw4YIEddUG5kI5/view'),
    driveAula(60, 'Lei de Drgas Lei 11.343.2006 -4.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Leis Extravagantes', 'https://drive.google.com/drive/folders/1uindBiDxmgdAa9N0UNeKGHKWgWyEDSCz', 'https://drive.google.com/file/d/13A9gl3YCa6W8zGX5YXpTdK6y3tEXnKOP/view'),
    driveAula(61, 'Lei de Execução Penal -1..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1W500cgGYguTk-ICD3R9zs7lVMA0PIzZn/view'),
    driveAula(62, 'Lei de Execução Penal -2..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/15e-pj3WC1NzBkRXZKE0m3OK-Tg_cHmhr/view'),
    driveAula(63, 'Lei de Execução Penal -3..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1tXGZ7Lj2zqA3evAzKVt2HTOD2FeykK26/view'),
    driveAula(64, 'Lei de Execução Penal -4..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1eoftaFtFGJ7LqoJeOJeVXhSG5tirkdTs/view'),
    driveAula(65, 'Lei de Execução Penal -5..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1fqpVWs8dMhPWBQvjJnUb8DzylpbulZ6z/view'),
    driveAula(66, 'Lei de Execução Penal -6..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/11ntnGNOEx8QSLMf-_llzt63K1vR26_aj/view'),
    driveAula(67, 'Lei de Execução Penal -7..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1TfwrWiGTxVqM7QaZ7xwQpuEsl0Nrivvw/view'),
    driveAula(68, 'Lei de Execução Penal -8..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1b1cU3z4lAyeyyHuoLgChVRXAJN_hTrcj/view'),
    driveAula(69, 'Lei de Execução Penal -9..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1dWTsGuV5jQa_GX3BEOqd8QeSSiB9iym8/view'),
    driveAula(70, 'Lei de Execução Penal -10..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1LNErpuxqtMsmi-jF6lgHaS8WaOW083mm/view'),
    driveAula(71, 'Lei de Execução Penal -11..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1hmQG4LU5NUubPKJlQN96pcfNlLxz4jvu/view'),
    driveAula(72, 'Lei de Execução Penal -12..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1z3Du4KCDCtT1HKwMwxgZ-d4NS_35MV9F/view'),
    driveAula(73, 'Lei de Execução Penal -13..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1q5ubiOfGWqKtinIysg3Kti1WkbgPrXO7/view'),
    driveAula(74, 'Lei de Execução Penal -14..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1ch6JT0QnXoH9WSWv1qPN9x7ABPj8x7ub/view'),
    driveAula(75, 'Lei de Execução Penal -15..mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Lei de Execução Penal', 'https://drive.google.com/drive/folders/1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'https://drive.google.com/file/d/1kOzcXE6FY1BV6UTpKcBwcdt9Ty4uTs2D/view'),
    driveAula(76, 'Lei nº 12.846 2013 e Suas Alterações - Lei Anticorrupção -1.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Legislação Especial', 'https://drive.google.com/drive/folders/1qwtcSx38TbVQGfJzr9GbaQZNBtGC54Zb', 'https://drive.google.com/file/d/1mVqHuZfvoOqXq3o0pZw6D_-o4ASXIpvd/view'),
    driveAula(77, 'Lei nº 12.846 2013 e Suas Alterações - Lei Anticorrupção -2.mp4', 'vídeo', 'Legislação Penal e Processual Extravagante', 'Legislação Especial', 'https://drive.google.com/drive/folders/1qwtcSx38TbVQGfJzr9GbaQZNBtGC54Zb', 'https://drive.google.com/file/d/1Vl9r2BtX_G-aC5kQkBr8FSOlUG8cEPhX/view'),
    driveAula(78, 'AVISO!', 'arquivo sem extensão', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1cc7L_Y4Flffdvw3nNXAHqwCzJKCxoZrN/view'),
    driveAula(79, 'lei nº 8.429 1992 e suas alterações (improbidade administrava) - pp mg 2021.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1vrjCYSpluVuvUzODICDDUUkEhcH2nH8l/view'),
    driveAula(80, 'lei nº 9.455 1997 e suas alterações (antitortura) - pp mg 2021 att.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/19Z0AcfKklwnMurxgkrRqSW-1txkkc-dz/view'),
    driveAula(81, 'lei nº 10.826 2003 e suas alterações (estatuto do desarmamento) - pp mg 2021.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1QFhcmDXXF4DRl8rgxjdcCbtpDamr2fl_/view'),
    driveAula(82, 'lei nº 12.846 2013 e suas alterações (anticorrupção). - lei seca pp mg.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1KdbsSDIg83XOgXZpyalRqn4K5hissSAp/view'),
    driveAula(83, 'lei nº 13.869 2019 (abuso de autoridade). - lei seca pp mg.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1fPwJvlz-QLgjqxQOswB7pTTMAsP5JgSb/view'),
    driveAula(84, 'lei seca - d. cons - d. sociais (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1T1lkEJBnjE1vHIGAsc-ACNx16EOj9rLr/view'),
    driveAula(85, 'lei seca - d. cons - d. sociais.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1JBIl_zI_YzVa-9-P_JNs8OmkjIw1qK43/view'),
    driveAula(86, 'lei seca - d. e garant, fundamentais pp mg.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1uYbIETX1q_82zoAyOJB06P_E0dLogqWk/view'),
    driveAula(87, 'lei seca - d. e garant, fundamentais pp mg.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1tYI6PCcqKGUSveCTCLvrhTG489rSYJm_/view'),
    driveAula(88, 'lei seca - d. penal pp mg - do crime (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(89, 'lei seca - d. penal pp mg - do crime.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(90, 'lei seca pp mg - crimes contra a administração pública (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(91, 'lei seca pp mg - crimes contra a administração pública.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(92, 'lei seca pp mg - crimes contra a fé pública. (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(93, 'lei seca pp mg - crimes contra a fé pública..pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(94, 'lei seca pp mg - crimes contra a pessoa d. penal (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(95, 'lei seca pp mg - crimes contra a pessoa d. penal.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(96, 'lei seca pp mg - crimes contra o patrimônio (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(97, 'lei seca pp mg - crimes contra o patrimônio.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(98, 'lei seca pp mg - d. penal aplicação da lei penal (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(99, 'lei seca pp mg - d. penal aplicação da lei penal.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9'),
    driveAula(100, 'lei seca pp mg - declaração universal do d h (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/18jCcbsPjxwYrFsqRoYf9TxlD__1FrGep/view'),
    driveAula(101, 'lei seca pp mg - declaração universal do d h.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1_A_pvAHzKTB1XHGNHnpbmpDVrvre4wq1/view'),
    driveAula(102, 'lei seca pp mg - decreto de regulamentação nº 9.489 2018..pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1OG3YBvoLXEn0wk7l72dlVWYdTkzz9209/view'),
    driveAula(103, 'lei seca pp mg - decreto nº 7.037.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1ADfPjO6VTdRRiJFfXnBNwIXwDPdC_wVy/view'),
    driveAula(104, 'lei seca pp mg - lei estadual n.º 11.404, de 25 de janeiro de 1994 (contém normas de execução penal);.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1-0KgN88sQhNbBNMD6bOwdFtsqNM7p6c4/view'),
    driveAula(105, 'lei seca pp mg - lei estadual nº 14.695, de 30 de julho de 2.003.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1074tlozYzl4dgt8nmxqQxnMetG6aMVal/view'),
    driveAula(106, 'lei seca pp mg - lei estadual nº 869, de 05 de julho de 1.952.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1QtXxV-RXrIIgpMfR_1ccLGFQN3v1e_r4/view'),
    driveAula(107, 'lei seca pp mg - lei nº 7.210 1984 (lei de execução penal)..pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1Vgsa4RMI-YUL_J35qgOcWayFuChaNLm7/view'),
    driveAula(108, 'lei seca pp mg - lei nº 13.675 2018.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/13npmbH26Hv6DsiQTXZXiSIsyG2h7id8-/view'),
    driveAula(109, 'lei seca pp mg - lei nº 13964 - 2019 (aperfeiçoa a legislação penal e processual penal)..pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1U6v_lQ4jRyAMnJMSld8CxuSAteNnlFi1/view'),
    driveAula(110, 'lei seca pp mg - regras de mandela.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1GZ1CaTnXjX5tVwOFYQ60Vmxil7tBE7ve/view'),
    driveAula(111, 'lei seca pp mg - renp.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1k4o8wSQ6SZMdwzlQjNzbUGqsjftfmnul/view'),
    driveAula(112, 'noções de direito constitucional - lei seca pp mg - defesa do estado e das instituiç (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/123YN5592o5YbPCoI69z3zoPH-RIiRduA/view'),
    driveAula(113, 'noções de direito constitucional - lei seca pp mg - defesa do estado e das instituiç.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/11UACn8SEdMjZXbg21uuJmedVLhQMXM1g/view'),
    driveAula(114, 'noções de direito constitucional - lei seca pp mg - nacionalidade (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/18gC7ZCdVUyW88SO5a4jgvh6kiU5CWNXj/view'),
    driveAula(115, 'noções de direito constitucional - lei seca pp mg - nacionalidade.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1rjjdVeSqscAY6q1ZQoHobficl90C44zc/view'),
    driveAula(116, 'noções de direito constitucional - lei seca pp mg -direitos políticos (1).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1qQiDUfA6KUNg4SQlUl-fcc8X3Kjnfnkb/view'),
    driveAula(117, 'noções de direito constitucional - lei seca pp mg -direitos políticos (2).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1NMGtzp7IAsySBIdNLC799v0mHhMv3ibE/view'),
    driveAula(118, 'noções de direito constitucional - lei seca pp mg -direitos políticos (3).pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1TNzaUb1G3viZ2Uy7NLYQhZPtRpmvHtAs/view'),
    driveAula(119, 'noções de direito constitucional - lei seca pp mg -direitos políticos.pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/15bt-0vfG1DHytbZlHpc55IgqWSy5dHw9/view'),
    driveAula(120, 'pp mg lei seca lei nº 11.3432006 e suas alterações (lei de drogas)..pdf', 'PDF', 'Legislação Penal e Processual Extravagante', 'LEI SECA - Somente PDF', 'https://drive.google.com/drive/folders/1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'https://drive.google.com/file/d/1aUPWmnqX0aGfGFbPm9B25qUkfEWxtqWA/view'),
    // Noções de Direitos Humanos — 8 arquivo(s) do Drive, aula a aula
    driveAula(121, 'Declaração Universal dos Direitos Humanos -3.mp4', 'vídeo', 'Noções de Direitos Humanos', 'Direitos Humanos', 'https://drive.google.com/drive/folders/1l_sh_fjfiTaoRvKcv9hUlDOqnrN5MaOE', 'https://drive.google.com/file/d/1LZVA55kq2waew9192RjuBW80TzCIfEph/view'),
    driveAula(122, 'Declaração Universal dos Direitos Humanos -4.mp4', 'vídeo', 'Noções de Direitos Humanos', 'Direitos Humanos', 'https://drive.google.com/drive/folders/1l_sh_fjfiTaoRvKcv9hUlDOqnrN5MaOE', 'https://drive.google.com/file/d/1ci1i6CVZOjrUhF2P0f7bn4qVfik7qiO4/view'),
    driveAula(123, 'Programa Nacional de Direitos Humanos - Decreto nº 7.037 2009 e Suas Alterações -1.mp4', 'vídeo', 'Noções de Direitos Humanos', 'Direitos Humanos', 'https://drive.google.com/drive/folders/1l_sh_fjfiTaoRvKcv9hUlDOqnrN5MaOE', 'https://drive.google.com/file/d/16tPpwv0Wgfxldub7CeAs-oGdH-RuSSI4/view'),
    driveAula(124, 'Programa Nacional de Direitos Humanos - Decreto nº 7.037 2009 e Suas Alterações -2.mp4', 'vídeo', 'Noções de Direitos Humanos', 'Direitos Humanos', 'https://drive.google.com/drive/folders/1l_sh_fjfiTaoRvKcv9hUlDOqnrN5MaOE', 'https://drive.google.com/file/d/1tQLOkqR-ulb2fpiaMCmD9vidtEVYJq9A/view'),
    driveAula(125, 'Programa Nacional de Direitos Humanos - Decreto nº 7.037 2009 e Suas Alterações -4.mp4', 'vídeo', 'Noções de Direitos Humanos', 'Direitos Humanos', 'https://drive.google.com/drive/folders/1l_sh_fjfiTaoRvKcv9hUlDOqnrN5MaOE', 'https://drive.google.com/file/d/1KBroa-MtXGq0oPta7t9jRnbePm-uf-xs/view'),
    driveAula(126, 'Programa Nacional de Direitos Humanos - Decreto nº 7.037 2009 e Suas Alterações -5.mp4', 'vídeo', 'Noções de Direitos Humanos', 'Direitos Humanos', 'https://drive.google.com/drive/folders/1l_sh_fjfiTaoRvKcv9hUlDOqnrN5MaOE', 'https://drive.google.com/file/d/12eIlxhoRH2soYfP-7t3RzPEUasF6ZD81/view'),
    driveAula(127, 'Regras Mínimas das Nações Unidas Para o Tratamento dos Presos - Regras de Mandela -1.mp4', 'vídeo', 'Noções de Direitos Humanos', 'Direitos Humanos', 'https://drive.google.com/drive/folders/1l_sh_fjfiTaoRvKcv9hUlDOqnrN5MaOE', 'https://drive.google.com/file/d/1006XeIapLA0A9r0GC7yEEboynzWapVq6/view'),
    driveAula(128, 'Regras Mínimas das Nações Unidas Para o Tratamento dos Presos - Regras de Mandela -2.mp4', 'vídeo', 'Noções de Direitos Humanos', 'Direitos Humanos', 'https://drive.google.com/drive/folders/1l_sh_fjfiTaoRvKcv9hUlDOqnrN5MaOE', 'https://drive.google.com/file/d/1sO8wmVmBBk92VNUBeNspsBhTv5130Bz5/view'),

    // PDFs originais das lacunas (pendentes de hospedagem)
    pdfPending('01-raciocinio-logico-matematico-pc-mg.pdf', 'Raciocínio Lógico-Matemático'),
    pdfPending('02-lei-organica-pcmg.pdf', 'Lei Orgânica da PCMG'),
    pdfPending('03-direito-administrativo-pc-mg.pdf', 'Noções de Direito Administrativo'),
    pdfPending('04-direito-processual-penal-pc-mg.pdf', 'Noções de Direito Processual Penal'),
    pdfPending('05-medicina-legal-pc-mg.pdf', 'Noções de Medicina Legal'),
    pdfPending('06-criminologia-pc-mg.pdf', 'Noções de Criminologia'),

    // YouTube público curado (21 aulas)
    yt('9cq5MZu8Pxs', 'YouTube: Conectivos Lógicos e Tabela Verdade — Professora Angela Matemática', 'Raciocínio Lógico-Matemático'),
    yt('GqLr00D8YvQ', 'YouTube: Todo o edital de Raciocínio Lógico FGV — Prof. Maicon Roque', 'Raciocínio Lógico-Matemático'),
    yt('1lARMNyox2s', 'YouTube: Tabela-Verdade, questões comentadas — Central dos Números', 'Raciocínio Lógico-Matemático'),
    yt('hciJ-ZBa3R0', 'YouTube: FGV PC MG Problemas de Contagem — Ivan Chagas', 'Raciocínio Lógico-Matemático'),
    yt('F08P1twqxls', 'YouTube: Lei Orgânica da PCMG (LC 129/2013) Aula Completa — Thalisson Faleiro', 'Lei Orgânica da PCMG'),
    yt('xJSebu8vx_s', 'YouTube: Gabaritando Lei Orgânica PCMG — Prof. Pedro Ernesto', 'Lei Orgânica da PCMG'),
    yt('DN1tx_42t_o', 'YouTube: Direito Administrativo do Básico — Nova Concursos', 'Noções de Direito Administrativo'),
    yt('jnY2o_1oeug', 'YouTube: Poderes Administrativos e Poder de Polícia — Gran Cursos Online', 'Noções de Direito Administrativo'),
    yt('L2lXiq54qno', 'YouTube: Atos Administrativos (Resumo) — Cíntia Brunelli', 'Noções de Direito Administrativo'),
    yt('fS0LrjO5Wfs', 'YouTube: Responsabilidade Civil do Estado — Profª. Flávia Campos', 'Noções de Direito Administrativo'),
    yt('7uAbaxauVJw', 'YouTube: Aulão de Inquérito Policial — Gran Cursos Online', 'Noções de Direito Processual Penal'),
    yt('ZsP1nrO804Y', 'YouTube: Ação Penal com Vidal — AlfaCon', 'Noções de Direito Processual Penal'),
    yt('MepwlJoYi-8', 'YouTube: Prisões e Medidas Cautelares, Aula 1 — Auriney Brito', 'Noções de Direito Processual Penal'),
    yt('4tz6KRBiCwo', 'YouTube: Curso Completo de Inquérito Policial, Aula 01 — Evaldo Rodrigues', 'Noções de Direito Processual Penal'),
    yt('-XSRdCrsnrc', 'YouTube: Medicina Legal, Questões Comentadas — Francisco Helmer', 'Noções de Medicina Legal'),
    yt('lF8NgIFyVzw', 'YouTube: Psiquiatria Forense e Imputabilidade — Delta Concurso', 'Noções de Medicina Legal'),
    yt('vfJ-Amr6y0w', 'YouTube: 67 Questões de Medicina Legal — Delta Concurso', 'Noções de Medicina Legal'),
    yt('xsRIyWybAYo', 'YouTube: Criminologia — Conceito, métodos e objetos — Prof. Diego Pureza', 'Noções de Criminologia'),
    yt('qv3PflHTbS4', 'YouTube: Cifras Criminais — Prof. Diego Pureza', 'Noções de Criminologia'),
    yt('kZoOCEANhD8', 'YouTube: Sociologia Criminal — Chicago, Sutherland, Merton — Delta Concurso', 'Noções de Criminologia'),
    yt('zXbg4qgpe-M', 'YouTube: 54 Questões de Criminologia — Delta Concurso', 'Noções de Criminologia'),

    // Estrutura do simulado completo FGV 2024 (sem questões inventadas)
    simuladoFgv2024Estrutura(),
  ];

  return {
    id: 'estacao-pcmg-teste-042024',
    title: '[Teste] PC MG Investigador — Edital 04/2024 (anterior e encerrado)',
    isDemo: true,
    demoType: 'pcmg-teste',
    source: 'local',
    seedVersion: TEST_STATION_PCMG_SEED_VERSION,
    banca: 'FGV + ACADEPOL (edital 04/2024, encerrado — estação de teste)',
    vagas: 'Edital anterior: 165 vagas de Investigador de Polícia I (04/2024)',
    requisitos: 'Estação de teste identificada. Não é o edital novo da PC MG.',
    carreira: ['Investigador de Polícia I — PC MG (teste com edital 04/2024)'],
    etapas: [
      { nome: 'Teste de validação', caracter: 'Estação de teste', detalhes: 'Validar materiais aula a aula do Drive com link direto (116 de 128; 12 pendentes de conferência de título), aulas do YouTube, janela interna e a estrutura do simulado FGV 2024 (70 questões; questões aguardam importação da prova oficial, download bloqueado em 12/12/2026). Edital 04/2024 anterior e encerrado.' },
    ],
    disciplines: [
      'Língua Portuguesa',
      'Raciocínio Lógico-Matemático',
      'Informática Básica',
      'Lei Orgânica da PCMG',
      'Noções de Direito Administrativo',
      'Noções de Direito Constitucional',
      'Noções de Direito Penal',
      'Noções de Direito Processual Penal',
      'Legislação Penal e Processual Extravagante',
      'Noções de Direitos Humanos',
      'Noções de Medicina Legal',
      'Noções de Criminologia',
    ].map((name, i) => ({ id: `pcmg-disc-${i + 1}`, name })),
    materials,
    progress: 0,
    updatedAt: Date.now(),
  };
}

/**
 * Atualiza uma estação de teste PC MG já salva para o conteúdo semeado
 * atual, sem apagar o trabalho do aluno: preserva `completed` dos
 * materiais semeados que continuam existindo e mantém materiais criados
 * pelo aluno (ids fora do prefixo `pcmg-`). Materiais semeados antigos
 * que saíram do conteúdo (ex.: as 13 pastas do Drive) são removidos.
 */
export function mergeTestStationPcMg(existing: CourseData): CourseData {
  const fresh = buildTestStationPcMg();
  const completedById = new Map(
    (existing.materials || []).map((m) => [m.id, Boolean(m.completed)])
  );
  const seeded = (fresh.materials || []).map((m) => ({
    ...m,
    completed: completedById.get(m.id) || false,
  }));
  const userMaterials = (existing.materials || []).filter(
    (m) => !m.id.startsWith('pcmg-')
  );
  const materials = [...seeded, ...userMaterials];
  const completedCount = materials.filter((m) => m.completed).length;
  return {
    ...fresh,
    id: existing.id,
    materials,
    progress:
      materials.length > 0
        ? Math.round((completedCount / materials.length) * 100)
        : 0,
    updatedAt: Date.now(),
  };
}
