/**
 * Extração de texto de PDF no navegador (pdfjs carregado sob demanda).
 * Erro é explícito: PDF escaneado/sem camada de texto NÃO vira texto inventado.
 */
export async function extractTextFromPDF(file: File): Promise<string> {
  if (!file) throw new Error('Nenhum arquivo PDF selecionado.');
  const looksPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!looksPdf) {
    throw new Error(`"${file.name}" não parece um PDF. Selecione o arquivo PDF do edital/gabarito.`);
  }
  if (file.size === 0) throw new Error(`"${file.name}" está vazio (0 bytes).`);

  // Import dinâmico: pdfjs é pesado e só é necessário neste clique.
  const pdfjsLib: any = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

  let pdf: any;
  try {
    const buffer = await file.arrayBuffer();
    pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  } catch (err: any) {
    throw new Error(
      `Não foi possível abrir "${file.name}" como PDF (${err?.message || 'arquivo corrompido ou protegido'}). ` +
        'Nada foi importado.'
    );
  }

  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let line = '';
    let lastY: number | null = null;
    for (const item of content.items as any[]) {
      if (!item || typeof item.str !== 'string') continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) {
        pages.push(line.trim());
        line = '';
      }
      line += item.str + ' ';
      if (y !== null) lastY = y;
    }
    if (line.trim()) pages.push(line.trim());
  }

  const fullText = pages.filter(Boolean).join('\n').trim();
  if (fullText.length < 20) {
    throw new Error(
      `"${file.name}" não tem texto extraível (provável PDF escaneado/imagem). ` +
        'O edital NÃO foi lido: cole o texto manualmente ou use um PDF com camada de texto.'
    );
  }
  return fullText;
}

/**
 * Lê gabarito no formato "1 - A", "1. A", "1: A", "1) A" ou "1 A".
 * Só aceita número de questão plausível (1–300). Conflitos mantêm a primeira
 * leitura; a revisão manual no modal é a fonte final — nada é inventado aqui.
 */
export function parseGabarito(text: string): Record<number, number> {
  const answers: Record<number, number> = {};
  const letterToIndex: Record<string, number> = { A: 0, B: 1, C: 2, D: 3, E: 4 };
  if (!text) return answers;

  const withSeparator = /(?:^|[\s;|])(\d{1,3})\s*[-.:)]\s*([A-E])(?=$|[\s;|])/gim;
  for (const match of text.matchAll(withSeparator)) {
    const qNum = parseInt(match[1], 10);
    if (qNum < 1 || qNum > 300) continue;
    if (!(qNum in answers)) answers[qNum] = letterToIndex[match[2].toUpperCase()];
  }

  // Formato em tabela sem separador ("1 A 2 B ..."): só usa se o formato
  // com separador não encontrou nada, para reduzir falso positivo.
  if (Object.keys(answers).length === 0) {
    const bare = /(?:^|[\s;|])(\d{1,3})\s+([A-E])(?=$|[\s;|])/gim;
    for (const match of text.matchAll(bare)) {
      const qNum = parseInt(match[1], 10);
      if (qNum < 1 || qNum > 300) continue;
      if (!(qNum in answers)) answers[qNum] = letterToIndex[match[2].toUpperCase()];
    }
  }
  return answers;
}
