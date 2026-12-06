// Prompts compartilhados entre server.ts e api/** para síntese de estudo e
// resumo de URL. É síntese do SYNAPSE com Gemini — não é o NotebookLM do
// Google, e o texto não deve prometer isso.
import { ApiError, assertShortString } from './security';

export const SYNTHESIS_CONTENT_MAX_CHARS = 60_000;

export function buildSynthesisPrompt(body: any): string {
  const { title, content, sourceType } = body || {};
  if (!content || typeof content !== 'string' || !content.trim()) {
    throw new ApiError(400, 'INVALID_PARAM', 'O conteúdo de origem para sintetizar é obrigatório.');
  }
  if (content.length > SYNTHESIS_CONTENT_MAX_CHARS) {
    throw new ApiError(
      413,
      'PAYLOAD_TOO_LARGE',
      'Conteúdo longo demais para sintetizar de uma vez. Divida a fonte em partes menores.'
    );
  }
  const safeTitle = assertShortString(title, 'title', 200) || 'Fonte de Estudo';
  const safeSourceType = assertShortString(sourceType, 'sourceType', 50) || 'Documento/Texto';

  return `Você é o motor de síntese de estudos do SYNAPSE. Sua função é processar fontes de estudo (documentos, tarefas, slides, PDFs ou notas) e gerar um caderno de estudo sintetizado com artefatos fundamentais:

Título da Fonte: "${safeTitle}"
Tipo de Fonte: "${safeSourceType}"

Conteúdo da Fonte:
"""
${content}
"""

Sua resposta DEVE SER ESTRITAMENTE UM OBJETO JSON com a seguinte estrutura válida:
{
  "summary": "Um resumo executivo conciso e articulado do conteúdo (máximo 3 parágrafos em markdown).",
  "keyTakeaways": ["Item chave 1", "Item chave 2", "Item chave 3", "Item chave 4", "Item chave 5"],
  "faq": [
    { "question": "Pergunta 1 importante sobre o tema?", "answer": "Resposta clara e objetiva com base no texto." },
    { "question": "Pergunta 2 conceitual?", "answer": "Resposta fundamentada." }
  ],
  "audioOverviewScript": [
    { "speaker": "Alex", "line": "Apresentação entusiasmada sobre os aspectos principais da matéria e descobertas." },
    { "speaker": "Sam", "line": "Comentário analítico aprofundando o ponto chave e dando um exemplo prático." },
    { "speaker": "Alex", "line": "Síntese dos pontos vitais para fixação do estudante." }
  ],
  "flashcards": [
    { "frente": "Conceito Chave 1?", "verso": "Definição precisa e explicação." },
    { "frente": "Conceito Chave 2?", "verso": "Definição precisa e aplicação em provas." }
  ]
}
`;
}

export function parseSynthesisResponse(text: string): any {
  try {
    const cleaned = text.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('shape');
    return parsed;
  } catch {
    throw new ApiError(
      502,
      'AI_INVALID_RESPONSE',
      'A IA retornou uma síntese em formato inválido. Tente novamente.'
    );
  }
}

export function extractPageText(rawHtml: string): string {
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12_000);
}

export function buildSummarizePrompt(finalUrl: string, pageText: string): string {
  return `Você é o Assistente de Estudos do Synapse. Analise o seguinte conteúdo de concurso/edital e gere um resumo estruturado para o caderno do aluno. Use apenas o conteúdo fornecido; se algo não estiver no texto, escreva "não informado na página" em vez de inventar.

URL: ${finalUrl}
Conteúdo: ${pageText}

Gere um resumo em Markdown organizado com tópicos:
1. 📌 **Órgão e Cargo**
2. 💰 **Vagas e Remuneração**
3. 🏢 **Banca Organizadora**
4. 📅 **Datas Importantes e Inscrições**
5. 📚 **Disciplinas Principais / Requisitos**
6. 🎯 **Dica Estratégica de Estudo no Synapse**`;
}
