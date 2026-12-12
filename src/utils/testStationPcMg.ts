import { CourseData, MaterialItem } from '../types';

/**
 * Estação de TESTE PC MG Investigador — Edital nº 04/2024 (anterior e
 * encerrado, NÃO é o edital novo). Cadastrada em 2026-12-12 a pedido de
 * Renan para validar materiais e janela interna.
 * Fontes: pastas do Drive fornecidas por Renan, aulas públicas do YouTube
 * de canais originais e PDFs originais locais (pendentes de hospedagem).
 * Nenhum material inventado: sem URL pública, o PDF entra como aviso.
 */

const drive = (id: string, title: string, category: string): MaterialItem => ({
  id: `pcmg-drive-${id}`,
  title,
  type: 'link',
  provider: 'drive',
  category,
  url: `https://drive.google.com/drive/folders/${id}`,
  completed: false,
});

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

export function buildTestStationPcMg(): CourseData {
  const materials: MaterialItem[] = [
    // Língua Portuguesa — Drive do Renan
    drive('1osBw1qi6YQ2KAlYwUmPzibiDkKiIKL39', 'Drive: Língua Portuguesa Essencial | Guardas Municipais (3 vídeos)', 'Língua Portuguesa'),
    drive('1r1y9xsG-zu4BzROu_v_7boBV_RGNxMXJ', 'Drive: Português — Semântica e Parônimos (3 vídeos)', 'Língua Portuguesa'),
    drive('18WYHf6hcBturwM2KfzRHUuWttSVtKsV1', 'Drive: Língua Portuguesa em Polícia Penal MG - Focus (4 vídeos)', 'Língua Portuguesa'),
    // Informática Básica — Drive
    drive('1jLOPNg2NqdG-ZL56vF19-SbihewdpDFo', 'Drive: Informática (10 vídeos)', 'Informática Básica'),
    // Direito Constitucional — Drive
    drive('10y6YxF1v1MEVdhYFeHExL7ZemdsI6f0T', 'Drive: Direito Constitucional (28 vídeos)', 'Noções de Direito Constitucional'),
    // Direito Penal — Drive
    drive('1j5F379U7GXE3rKG1jA2802VmcVA54boS', 'Drive: Direito Penal (1 vídeo)', 'Noções de Direito Penal'),
    // Legislação Extravagante — Drive
    drive('1LQnMS9TCbH-zZM_fXFxmz-SHa6irLfCf', 'Drive: Legislação Extravagante (4 vídeos)', 'Legislação Penal e Processual Extravagante'),
    drive('1uindBiDxmgdAa9N0UNeKGHKWgWyEDSCz', 'Drive: Leis Extravagantes (7 vídeos)', 'Legislação Penal e Processual Extravagante'),
    drive('1640o43pOQ13lErZxkYj3RIoHh0QYGhmd', 'Drive: Lei de Execução Penal (15 vídeos)', 'Legislação Penal e Processual Extravagante'),
    drive('1qwtcSx38TbVQGfJzr9GbaQZNBtGC54Zb', 'Drive: Legislação Especial — Lei nº 12.846 (2 vídeos)', 'Legislação Penal e Processual Extravagante'),
    drive('1JPCFXRdPdFBFu6m7Q5q7HCrz6ylu5MH9', 'Drive: LEI SECA — Somente PDF (43 arquivos)', 'Legislação Penal e Processual Extravagante'),
    // Direitos Humanos — Drive
    drive('1l_sh_fjfiTaoRvKcv9hUlDOqnrN5MaOE', 'Drive: Direitos Humanos (8 vídeos)', 'Noções de Direitos Humanos'),
    // Direito Administrativo — pasta vazia identificada
    drive('17YtQg4jTr2pjxan-rgG_CTuH_KA1UWwa', 'Drive: Direito Administrativo - full (pasta vazia no inventário de 09/12/2026)', 'Noções de Direito Administrativo'),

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
  ];

  return {
    id: 'estacao-pcmg-teste-042024',
    title: '[Teste] PC MG Investigador — Edital 04/2024 (anterior e encerrado)',
    isDemo: true,
    demoType: 'pcmg-teste',
    source: 'local',
    banca: 'FGV + ACADEPOL (edital 04/2024, encerrado — estação de teste)',
    vagas: 'Edital anterior: 165 vagas de Investigador de Polícia I (04/2024)',
    requisitos: 'Estação de teste identificada. Não é o edital novo da PC MG.',
    carreira: ['Investigador de Polícia I — PC MG (teste com edital 04/2024)'],
    etapas: [
      { nome: 'Teste de validação', caracter: 'Estação de teste', detalhes: 'Validar materiais, links do Drive, aulas do YouTube e janela interna. Edital 04/2024 anterior e encerrado.' },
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
