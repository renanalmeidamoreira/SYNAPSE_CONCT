import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, GenerateVideosOperation } from '@google/genai';
import dotenv from 'dotenv';
import { handleAIChat } from './api/ai/chat';
import { handleYouTubeProxy } from './api/youtube-proxy';
import {
  ApiError,
  GEMINI_MODELS,
  RATE_LIMITS,
  applyCors,
  assertIdPattern,
  assertShortString,
  authenticate,
  buildGeminiRequest,
  enforceRateLimit,
  fetchPublicText,
  geminiApiKey,
  mapGeminiError,
  sendApiError,
  youtubeApiKey,
} from './api/_lib/security';
import {
  buildSummarizePrompt,
  buildSynthesisPrompt,
  extractPageText,
  parseSynthesisResponse,
} from './api/_lib/synthesis';
import {
  extractVideoId,
  optionalGoogleOAuthToken,
  requireGoogleOAuthToken,
  searchMusic,
  validateEmbeddable,
} from './api/_lib/youtube';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // CORS restrito (same-origin; APP_URL/localhost) para toda a API.
  app.use('/api', (req, res, next) => {
    if (applyCors(req, res)) return;
    next();
  });
  // Corpo JSON enxuto; a única exceção é a transcrição de áudio (base64),
  // com parser próprio de 10mb na rota e autenticação obrigatória.
  const jsonParser = express.json({ limit: '1mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/gemini/transcribe-audio') return next();
    return jsonParser(req, res, next);
  });
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));
  app.use((err: any, _req: any, res: any, next: any) => {
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      return sendApiError(
        res,
        new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Corpo da requisição acima do tamanho permitido.')
      );
    }
    if (err && err.type === 'entity.parse.failed') {
      return sendApiError(res, new ApiError(400, 'INVALID_JSON', 'JSON inválido no corpo da requisição.'));
    }
    return next(err);
  });

  // Initialize Gemini AI client server-side with fallback support and clear diagnostics
  let ai: GoogleGenAI | null = null;
  function getGeminiClient(): GoogleGenAI | null {
    const apiKey = geminiApiKey();
    if (!apiKey) {
      console.error('[SYNAPSE Server] Nenhuma chave de IA encontrada. Configure GEMINI_API_KEY nas variáveis de ambiente da Vercel/Render.');
      return null;
    }
    if (!ai) {
      ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
    return ai;
  }

  // API Health Check
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      hasGeminiKey: Boolean(geminiApiKey()),
      hasYouTubeKey: Boolean(youtubeApiKey()),
    });
  });

  // Chamada Gemini com uma única retentativa transitória no modelo leve.
  // O modelo já vem resolvido pela allowlist (buildGeminiRequest); grounding
  // nunca é removido em silêncio para fingir sucesso sem busca.
  async function callGeminiWithResilience(
    aiClient: GoogleGenAI,
    params: { model: string; contents: any; config?: any }
  ): Promise<{ text: string; rawResponse?: any; groundingMetadata?: any }> {
    const candidates =
      params.model === GEMINI_MODELS.lite ? [params.model] : [params.model, GEMINI_MODELS.lite];
    let lastErr: any = null;
    for (let attempt = 0; attempt < candidates.length; attempt++) {
      try {
        const response = await aiClient.models.generateContent({
          model: candidates[attempt],
          contents: params.contents,
          config: params.config,
        });
        return {
          text: response.text || '',
          rawResponse: response,
          groundingMetadata: response.candidates?.[0]?.groundingMetadata,
        };
      } catch (err: any) {
        lastErr = err;
        const mapped = mapGeminiError(err);
        const transient = mapped.code === 'AI_UNAVAILABLE';
        if (!transient || attempt === candidates.length - 1) throw mapped;
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
    throw mapGeminiError(lastErr);
  }

  // Gemini texto: visitante só barato (modelo leve, sem grounding, teto de
  // entrada e rate-limit por IP/dispositivo); caro exige Firebase ID Token.
  app.post('/api/gemini', async (req, res) => {
    try {
      const auth = await authenticate(req, { required: false });
      const request = buildGeminiRequest(req.body || {}, auth);
      enforceRateLimit(
        req,
        res,
        `gemini-${request.tier}`,
        auth,
        request.tier === 'expensive' ? RATE_LIMITS.expensive : RATE_LIMITS.cheapText
      );
      const aiClient = getGeminiClient();
      if (!aiClient) {
        throw new ApiError(500, 'CONFIG_ERROR', 'Chave GEMINI_API_KEY não configurada no ambiente do servidor.');
      }
      const response = await callGeminiWithResilience(aiClient, {
        model: request.model,
        contents: request.contents,
        config: request.config,
      });
      if (!response.text) {
        throw new ApiError(502, 'AI_EMPTY_RESPONSE', 'A IA não retornou texto. Tente novamente.');
      }
      return res.json({
        success: true,
        text: response.text,
        message: response.text,
        groundingMetadata: response.groundingMetadata,
        data: { text: response.text, groundingMetadata: response.groundingMetadata },
      });
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  // Stream do tutor: mesmo custo/classificação do texto. Falha vira evento
  // de erro explícito no SSE (ou JSON antes dos headers), nunca texto
  // enlatado disfarçado de resposta da IA.
  app.post('/api/gemini/stream', async (req, res) => {
    try {
      const auth = await authenticate(req, { required: false });
      const request = buildGeminiRequest(req.body || {}, auth);
      enforceRateLimit(
        req,
        res,
        `gemini-stream-${request.tier}`,
        auth,
        request.tier === 'expensive' ? RATE_LIMITS.expensive : RATE_LIMITS.cheapText
      );
      const aiClient = getGeminiClient();
      if (!aiClient) {
        throw new ApiError(500, 'CONFIG_ERROR', 'Chave GEMINI_API_KEY não configurada no servidor.');
      }

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      if (typeof res.flushHeaders === 'function') res.flushHeaders();

      const candidates =
        request.model === GEMINI_MODELS.lite
          ? [request.model]
          : [request.model, GEMINI_MODELS.lite];
      let streamedAny = false;
      let lastErr: any = null;
      for (const candidate of candidates) {
        try {
          const stream = await aiClient.models.generateContentStream({
            model: candidate,
            contents: request.contents,
            config: request.config,
          });
          for await (const chunk of stream) {
            const chunkText = chunk.text || '';
            if (chunkText) {
              streamedAny = true;
              res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
            }
          }
          if (streamedAny) {
            res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
            res.end();
            return;
          }
          lastErr = new ApiError(502, 'AI_EMPTY_RESPONSE', 'A IA não retornou texto. Tente novamente.');
          break;
        } catch (streamErr: any) {
          lastErr = streamErr;
          if (streamedAny) break;
          if (mapGeminiError(streamErr).code !== 'AI_UNAVAILABLE') break;
        }
      }
      const mapped = lastErr instanceof ApiError ? lastErr : mapGeminiError(lastErr);
      res.write(
        `data: ${JSON.stringify({ error: { code: mapped.code, message: mapped.message }, mensagem: mapped.message, done: true })}\n\n`
      );
      res.end();
      return;
    } catch (err) {
      if (!res.headersSent) return sendApiError(res, err);
      res.end();
      return;
    }
  });

  // Local AI & Llamafile proxy endpoint
  app.post('/api/ai/chat', handleAIChat);

  // Transcrição de áudio: rota cara, exige conta conectada. O corpo base64
  // tem teto próprio (parser de 10mb só aqui; o restante da API fica em 1mb).
  app.post(
    '/api/gemini/transcribe-audio',
    express.json({ limit: '10mb' }),
    async (req, res) => {
      try {
        const auth = await authenticate(req, {
          required: true,
          reason: 'A transcrição de áudio exige conta conectada. Conecte sua conta Google no SYNAPSE.',
        });
        enforceRateLimit(req, res, 'transcribe-audio', auth, RATE_LIMITS.transcribe);
        const aiClient = getGeminiClient();
        if (!aiClient) {
          throw new ApiError(500, 'CONFIG_ERROR', 'Chave GEMINI_API_KEY não configurada no servidor.');
        }
        const { audioBase64, mimeType = 'audio/webm', prompt } = req.body || {};
        if (typeof audioBase64 !== 'string' || !audioBase64) {
          throw new ApiError(400, 'INVALID_PARAM', 'audioBase64 é obrigatório.');
        }
        const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');
        if (cleanBase64.length > 8_000_000 || !/^[A-Za-z0-9+/=\s]+$/.test(cleanBase64)) {
          throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Áudio grande demais ou em formato inválido.');
        }
        const allowedMime = [
          'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav',
          'audio/ogg', 'audio/aac', 'audio/flac', 'audio/x-m4a',
        ];
        const cleanMime = String(mimeType).split(';')[0].trim().toLowerCase();
        if (!allowedMime.includes(cleanMime)) {
          throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Formato de áudio não suportado.');
        }
        const safePrompt = assertShortString(prompt, 'prompt', 2000);
        const response = await callGeminiWithResilience(aiClient, {
          model: GEMINI_MODELS.lite,
          contents: [
            { inlineData: { mimeType: cleanMime, data: cleanBase64 } },
            {
              text:
                safePrompt ||
                'Transcreva com fidelidade o áudio em português, organizando pontuação, parágrafos e destacando termos jurídicos e de concurso se houver.',
            },
          ],
          config: { maxOutputTokens: 8192 },
        });
        if (!response.text) {
          throw new ApiError(502, 'AI_EMPTY_RESPONSE', 'A IA não retornou a transcrição. Tente novamente.');
        }
        return res.json({ success: true, text: response.text, transcription: response.text });
      } catch (err) {
        return sendApiError(res, err);
      }
    }
  );

  // Veo: geração é a rota mais cara da API — conta conectada e limite
  // estrito. Status/download também exigem conta, para ninguém baixar
  // vídeo gerado com a chave do servidor só conhecendo o operationName.
  app.post('/api/generate-video', async (req, res) => {
    try {
      const auth = await authenticate(req, {
        required: true,
        reason: 'Gerar vídeo com IA exige conta conectada. Conecte sua conta Google no SYNAPSE.',
      });
      enforceRateLimit(req, res, 'generate-video', auth, RATE_LIMITS.videoGenerate);
      const aiClient = getGeminiClient();
      if (!aiClient) {
        throw new ApiError(500, 'CONFIG_ERROR', 'Chave GEMINI_API_KEY não configurada no servidor.');
      }
      const { prompt, aspectRatio = '16:9', resolution = '720p' } = req.body || {};
      const safePrompt = assertShortString(prompt, 'prompt', 2000, true).trim();
      if (!safePrompt) {
        throw new ApiError(400, 'INVALID_PARAM', 'Prompt é obrigatório para gerar vídeo.');
      }
      const operation = await aiClient.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: safePrompt,
        config: {
          numberOfVideos: 1,
          aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
          resolution: resolution === '1080p' ? '1080p' : '720p',
        },
      });
      return res.json({ success: true, operationName: operation.name });
    } catch (err) {
      return sendApiError(res, err instanceof ApiError ? err : mapGeminiError(err));
    }
  });

  app.post('/api/video-status', async (req, res) => {
    try {
      const auth = await authenticate(req, { required: true });
      enforceRateLimit(req, res, 'video-status', auth, RATE_LIMITS.videoPoll);
      const aiClient = getGeminiClient();
      if (!aiClient) {
        throw new ApiError(500, 'CONFIG_ERROR', 'Chave GEMINI_API_KEY não configurada.');
      }
      const operationName = assertIdPattern(
        req.body?.operationName,
        'operationName',
        /^[A-Za-z0-9_.\/-]{1,512}$/
      );
      const op = new GenerateVideosOperation();
      op.name = operationName;
      const updated = await aiClient.operations.getVideosOperation({ operation: op });
      return res.json({ success: true, done: !!updated.done, error: updated.error || null });
    } catch (err) {
      return sendApiError(res, err instanceof ApiError ? err : mapGeminiError(err));
    }
  });

  app.post('/api/video-download', async (req, res) => {
    try {
      const auth = await authenticate(req, { required: true });
      enforceRateLimit(req, res, 'video-download', auth, RATE_LIMITS.videoPoll);
      const aiClient = getGeminiClient();
      const activeApiKey = geminiApiKey();
      if (!aiClient || !activeApiKey) {
        throw new ApiError(500, 'CONFIG_ERROR', 'Chave GEMINI_API_KEY não configurada.');
      }
      const operationName = assertIdPattern(
        req.body?.operationName,
        'operationName',
        /^[A-Za-z0-9_.\/-]{1,512}$/
      );
      const op = new GenerateVideosOperation();
      op.name = operationName;
      const updated = await aiClient.operations.getVideosOperation({ operation: op });
      const uri = updated.response?.generatedVideos?.[0]?.video?.uri;
      if (!uri) {
        throw new ApiError(404, 'VIDEO_NOT_FOUND', 'URI do vídeo gerado não encontrada.');
      }
      // A chave do servidor só é enviada para host do Google.
      let videoUrl: URL;
      try {
        videoUrl = new URL(uri);
      } catch {
        throw new ApiError(502, 'VIDEO_NOT_FOUND', 'URI do vídeo gerado inválida.');
      }
      if (
        videoUrl.protocol !== 'https:' ||
        !(videoUrl.hostname === 'googleapis.com' || videoUrl.hostname.endsWith('.googleapis.com'))
      ) {
        throw new ApiError(502, 'VIDEO_NOT_FOUND', 'URI do vídeo gerado fora do domínio esperado.');
      }
      const videoRes = await fetch(videoUrl, {
        headers: { 'x-goog-api-key': activeApiKey },
        signal: AbortSignal.timeout(60000),
      });
      if (!videoRes.ok) {
        throw new ApiError(502, 'VIDEO_DOWNLOAD_ERROR', 'Falha ao baixar vídeo dos servidores do Google.');
      }
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Disposition', 'inline; filename="synapse_video.mp4"');
      const arrayBuffer = await videoRes.arrayBuffer();
      return res.send(Buffer.from(arrayBuffer));
    } catch (err) {
      return sendApiError(res, err instanceof ApiError ? err : mapGeminiError(err));
    }
  });

  // Classroom/Slides: repassa o token OAuth do próprio usuário somente
  // para APIs fixas do Google, com rate-limit e IDs validados. Erro do
  // Google não é ecoado com detalhes internos.
  async function googleApiProxy(req: any, res: any, bucket: string, url: string) {
    const auth = await authenticate(req, { required: false, allowAuthorization: false });
    enforceRateLimit(req, res, bucket, auth, RATE_LIMITS.youtube);
    const token = requireGoogleOAuthToken(req);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError(
        response.status,
        response.status === 401 ? 'AUTH_EXPIRED' : 'GOOGLE_API_ERROR',
        response.status === 401
          ? 'Sessão do Google expirada. Conecte sua conta novamente.'
          : 'Erro ao comunicar com a API do Google.'
      );
    }
    return res.json(data);
  }

  app.get('/api/classroom/courses', async (req, res) => {
    try {
      return await googleApiProxy(
        req, res, 'classroom-courses',
        'https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE'
      );
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  app.get('/api/classroom/coursework', async (req, res) => {
    try {
      const courseId = assertIdPattern(req.query.courseId, 'courseId', /^[A-Za-z0-9_-]{1,128}$/);
      return await googleApiProxy(
        req, res, 'classroom-coursework',
        `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork`
      );
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  app.get('/api/classroom/announcements', async (req, res) => {
    try {
      const courseId = assertIdPattern(req.query.courseId, 'courseId', /^[A-Za-z0-9_-]{1,128}$/);
      return await googleApiProxy(
        req, res, 'classroom-announcements',
        `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements`
      );
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  app.get('/api/slides/presentation', async (req, res) => {
    try {
      const presentationId = assertIdPattern(
        req.query.presentationId, 'presentationId', /^[A-Za-z0-9_-]{1,128}$/
      );
      return await googleApiProxy(
        req, res, 'slides-presentation',
        `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}`
      );
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  // Síntese de estudo do SYNAPSE (Gemini) no caminho histórico
  // /api/notebooklm/synthesize: rota cara, exige conta conectada.
  app.post('/api/notebooklm/synthesize', async (req, res) => {
    try {
      const auth = await authenticate(req, {
        required: true,
        reason: 'A síntese de estudo exige conta conectada. Conecte sua conta Google no SYNAPSE.',
      });
      enforceRateLimit(req, res, 'notebooklm-synthesize', auth, RATE_LIMITS.expensive);
      const prompt = buildSynthesisPrompt(req.body || {});
      const aiClient = getGeminiClient();
      if (!aiClient) {
        throw new ApiError(500, 'CONFIG_ERROR', 'Chave GEMINI_API_KEY não configurada no servidor.');
      }
      const response = await callGeminiWithResilience(aiClient, {
        model: GEMINI_MODELS.lite,
        contents: prompt,
        config: { responseMimeType: 'application/json', maxOutputTokens: 8192 },
      });
      if (!response.text) {
        throw new ApiError(502, 'AI_EMPTY_RESPONSE', 'A IA não retornou a síntese. Tente novamente.');
      }
      return res.json({ success: true, notebook: parseSynthesisResponse(response.text) });
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  // Seed concursos para fallback resiliente quando a cota da IA estiver excedida (Inclui base Concursos no Brasil)
  const SEED_CONCURSOS_FALLBACK = [
    // --- CÂMARAS MUNICIPAIS MG ---
    { orgao: 'Câmara de Augusto de Lima', cargo: 'Cargos Legislativos e Administrativos', banca: 'Banca Local', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 2.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Vagas para o quadro efetivo da Câmara Municipal de Augusto de Lima/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Bom Despacho', cargo: 'Agente Administrativo e Técnico Legislativo', banca: 'Banca Oficial', situacao: 'aberto', vagas: '3 Vagas', remuneracao: 'R$ 2.850,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Oportunidades para níveis médio e superior na Câmara de Bom Despacho/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Capelinha', cargo: 'Diversos Cargos e Níveis', banca: 'Fundação de Apoio', situacao: 'aberto', vagas: '27 Vagas', remuneracao: 'R$ 1.800,00 a R$ 4.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Concurso público da Câmara Municipal de Capelinha no Vale do Jequitinhonha.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Divisa Nova', cargo: 'Auxiliar e Oficial Legislativo', banca: 'Banca Local', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 2.100,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Quadro de servidores da Câmara Municipal de Divisa Nova/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Dom Silvério', cargo: 'Assistente Administrativo e Contábil', banca: 'Banca Oficial', situacao: 'aberto', vagas: '5 Vagas', remuneracao: 'R$ 2.400,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Edital aberto para cargos no legislativo municipal de Dom Silvério/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Dores do Indaiá', cargo: 'Agente Legislativo', banca: 'Banca Local', situacao: 'aberto', vagas: '5 Vagas', remuneracao: 'R$ 2.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Oportunidades em Dores do Indaiá para servidores públicos municipais.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Governador Valadares', cargo: 'Técnico e Analista Legislativo', banca: 'MS Concursos', situacao: 'aberto', vagas: '10 Vagas', remuneracao: 'R$ 3.200,00 a R$ 6.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Excelente concurso para a Câmara Municipal de Governador Valadares/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Ingaí', cargo: 'Secretário e Auxiliar Administrativo', banca: 'Banca Local', situacao: 'aberto', vagas: '1 Vaga', remuneracao: 'R$ 2.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Vaga para quadro efetivo da Câmara de Ingaí/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Itacarambi', cargo: 'Cargos Gerais', banca: 'Banca Local', situacao: 'aberto', vagas: '5 Vagas', remuneracao: 'R$ 1.900,00 a R$ 3.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Processo de seleção pública da Câmara de Itacarambi no Norte de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de João Monlevade', cargo: 'Oficial e Analista Legislativo', banca: 'Fundep', situacao: 'aberto', vagas: '12 Vagas', remuneracao: 'R$ 3.400,00 a R$ 7.100,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Concurso estruturado para a Câmara de João Monlevade na região central.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Passos', cargo: 'Agente Legislativo, Procurador e Técnico', banca: 'IBGP', situacao: 'aberto', vagas: '16 Vagas', remuneracao: 'R$ 3.100,00 a R$ 8.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Vagas na Câmara de Passos no Sudoeste Mineiro.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Pedras de Maria da Cruz', cargo: 'Cargos Administrativos', banca: 'Banca Local', situacao: 'aberto', vagas: '4 Vagas', remuneracao: 'R$ 1.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Quadro efetivo da Câmara Municipal de Pedras de Maria da Cruz/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Prudente de Morais', cargo: 'Agente Legislativo', banca: 'Banca Local', situacao: 'aberto', vagas: '3 Vagas', remuneracao: 'R$ 2.300,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Concurso da Câmara Municipal de Prudente de Morais/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Rio Piracicaba', cargo: 'Técnico e Auxiliar', banca: 'Banca Oficial', situacao: 'aberto', vagas: '5 Vagas', remuneracao: 'R$ 2.600,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Câmara de Rio Piracicaba abre vagas para nível médio e superior.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Santa Juliana', cargo: 'Oficial Administrativo', banca: 'Banca Local', situacao: 'aberto', vagas: '5 Vagas', remuneracao: 'R$ 2.400,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Vagas no Triângulo Mineiro na Câmara de Santa Juliana.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Santa Margarida', cargo: 'Cargos Diversos', banca: 'Banca Oficial', situacao: 'aberto', vagas: '8 Vagas', remuneracao: 'R$ 2.200,00 a R$ 4.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Concurso público aberto na Câmara de Santa Margarida/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Serro', cargo: 'Assistente Legislativo', banca: 'Banca Local', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 2.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Oportunidades na histórica cidade do Serro/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Tombos', cargo: 'Agente e Técnico', banca: 'Banca Oficial', situacao: 'aberto', vagas: '5 Vagas', remuneracao: 'R$ 2.100,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Edital publicado para a Câmara Municipal de Tombos na Zona da Mata.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara do Prata', cargo: 'Oficial Legislativo', banca: 'Banca Local', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 2.700,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Câmara de Prata no Triângulo Mineiro.', fonte: 'Concursos no Brasil' },
    { orgao: 'Câmara de Curvelo', cargo: 'Técnico Legislativo e Analista', banca: 'Fundep', situacao: 'previsto', vagas: '24 Vagas Previstas', remuneracao: 'R$ 3.000,00 a R$ 6.500,00', uf: 'MG', dataLimiteInscricao: 'Edital Iminente', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Concurso previsto para a Câmara de Curvelo/MG.', fonte: 'Concursos no Brasil' },

    // --- AUTARQUIAS, CONSÓRCIOS & ESTADUAIS MG ---
    { orgao: 'CIDASG', cargo: 'Agente de Inspeção e Administrativo', banca: 'Banca Oficial', situacao: 'aberto', vagas: '8 Vagas', remuneracao: 'R$ 2.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Consórcio Intermunicipal de Desenvolvimento Ambiental Sustentável.', fonte: 'Concursos no Brasil' },
    { orgao: 'CIDASSP MG', cargo: 'Cargos Técnicos e Especialistas', banca: 'Banca Local', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 2.800,00 a R$ 5.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Consórcio Intermunicipal de Saúde de MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'CIDES MG', cargo: 'Analista Ambiental e Administrativo', banca: 'Banca Oficial', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 3.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Consórcio Intermunicipal de Desenvolvimento Sustentável.', fonte: 'Concursos no Brasil' },
    { orgao: 'CIGEDAS MG', cargo: 'Técnico em Geoprocessamento e Adm', banca: 'Banca Local', situacao: 'aberto', vagas: '6 Vagas', remuneracao: 'R$ 3.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Consórcio Intermunicipal de Gestão e Desenvolvimento.', fonte: 'Concursos no Brasil' },
    { orgao: 'CISICOM', cargo: 'Agente Comunitário e Técnico', banca: 'Banca Local', situacao: 'aberto', vagas: '1 Vaga', remuneracao: 'R$ 2.400,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Consórcio de Saúde no interior de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'CISMAS', cargo: 'Médico, Enfermeiro e Motorista', banca: 'Banca Oficial', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 2.200,00 a R$ 9.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Consórcio Intermunicipal de Saúde da Microrregião.', fonte: 'Concursos no Brasil' },
    { orgao: 'Colégio Militar de Belo Horizonte', cargo: 'Professor e Especialista', banca: 'Exército Brasileiro', situacao: 'aberto', vagas: '355 Vagas', remuneracao: 'R$ 4.800,00 a R$ 10.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Colégio Militar de Belo Horizonte e seleção de docentes/apoio.', fonte: 'Concursos no Brasil' },
    { orgao: 'DAMAE de São João del-Rei', cargo: 'Operador, Leiturista e Técnico', banca: 'IBGP', situacao: 'aberto', vagas: '11 Vagas', remuneracao: 'R$ 1.900,00 a R$ 3.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Departamento Municipal de Água e Esgoto de São João del-Rei.', fonte: 'Concursos no Brasil' },
    { orgao: 'DMAE de Uberlândia', cargo: 'Agente de Saneamento, Técnico e Engenheiro', banca: 'Fundep', situacao: 'aberto', vagas: '59 Vagas', remuneracao: 'R$ 2.400,00 a R$ 8.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Excelente concurso para a autarquia de água e esgoto de Uberlândia/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'EMATER-MG', cargo: 'Extensionista Agropecuário e Administrativo', banca: 'Fundep', situacao: 'aberto', vagas: '120 Vagas', remuneracao: 'R$ 3.500,00 a R$ 7.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Empresa de Assistência Técnica e Extensão Rural do Estado de Minas Gerais.', fonte: 'Concursos no Brasil' },
    { orgao: 'HOB - Hospital Odilon Behrens', cargo: 'Médico, Enfermeiro, Técnico e Assistente', banca: 'Fundep', situacao: 'aberto', vagas: '230 Vagas', remuneracao: 'R$ 2.600,00 a R$ 11.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Hospital Municipal Odilon Behrens em Belo Horizonte.', fonte: 'Concursos no Brasil' },
    { orgao: 'IFSULDEMINAS', cargo: 'Técnico Administrativo em Educação e Docente', banca: 'Comissão Própria IFSULDEMINAS', situacao: 'aberto', vagas: '21 Vagas', remuneracao: 'R$ 2.667,00 a R$ 10.481,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Instituto Federal do Sul de Minas com lotação nos campi mineiros.', fonte: 'Concursos no Brasil' },
    { orgao: 'ItabiraPrev', cargo: 'Analista Previdenciário e Contador', banca: 'IBGP', situacao: 'aberto', vagas: '5 Vagas', remuneracao: 'R$ 3.800,00 a R$ 6.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Instituto de Previdência dos Servidores de Itabira/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'SAAE de Formiga', cargo: 'Agente Operacional e Técnico', banca: 'Banca Local', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 2.000,00 a R$ 4.100,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Serviço Autônomo de Água e Esgoto de Formiga/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'SEPLAG-MG (Governo de Minas)', cargo: 'Especialista em Políticas Públicas e Gestão Governamental (EPPGG)', banca: 'Fundep', situacao: 'aberto', vagas: '30 Vagas', remuneracao: 'R$ 6.500,00 inicial', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Secretaria de Planejamento e Gestão do Estado de Minas Gerais.', fonte: 'Concursos no Brasil' },
    { orgao: 'Unimontes', cargo: 'Professor Universitário e Técnico Universitário', banca: 'CEPS/Unimontes', situacao: 'aberto', vagas: '17 Vagas', remuneracao: 'R$ 3.800,00 a R$ 9.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Universidade Estadual de Montes Claros/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Epamig', cargo: 'Pesquisador e Técnico Agrícola', banca: 'Fundep', situacao: 'previsto', vagas: '257 Vagas Previstas', remuneracao: 'R$ 3.800,00 a R$ 8.500,00', uf: 'MG', dataLimiteInscricao: 'Autorizado', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Empresa de Pesquisa Agropecuária de Minas Gerais.', fonte: 'Concursos no Brasil' },
    { orgao: 'Corpo de Bombeiros Militar de Minas Gerais (CBM MG)', cargo: 'Soldado Combatente e Oficial Bombeiro', banca: 'Idecan', situacao: 'previsto', vagas: '342 Vagas', remuneracao: 'R$ 4.360,00 a R$ 10.028,00', uf: 'MG', dataLimiteInscricao: 'Autorizado e Iminente', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Exigência de nível superior e TAF. Grande certame de segurança pública em MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Polícia Civil de Minas Gerais (PC MG)', cargo: 'Investigador, Escrivão, Delegado e Perito', banca: 'FGV', situacao: 'previsto', vagas: '255 Vagas Autorizadas', remuneracao: 'R$ 5.890,00 a R$ 14.200,00', uf: 'MG', dataLimiteInscricao: 'Edital Iminente', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Carreiras policiais civis no Estado de Minas Gerais.', fonte: 'Concursos no Brasil' },

    // --- PREFEITURAS MUNICIPAIS MG (100% DAS LISTADAS NO CONCURSOS NO BRASIL) ---
    { orgao: 'Prefeitura de Belo Horizonte (PBH)', cargo: 'Professor, Técnico em Educação e Agente Administrativo', banca: 'Fundep', situacao: 'aberto', vagas: '115 Vagas', remuneracao: 'R$ 3.100,00 a R$ 6.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Concurso da capital mineira com excelente plano de carreira.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Contagem', cargo: 'Guarda Municipal, Agente e Professores', banca: 'Fundep', situacao: 'aberto', vagas: '272 Vagas', remuneracao: 'R$ 2.800,00 a R$ 7.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Grande concurso na Região Metropolitana de Belo Horizonte.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Conceição do Mato Dentro', cargo: 'Diversos Cargos de Nível Fundamental, Médio e Superior', banca: 'IBGP', situacao: 'aberto', vagas: '264 Vagas', remuneracao: 'R$ 1.900,00 a R$ 12.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Excelente oportunidade com altos salários no interior de MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Ipaba', cargo: 'Diversos Cargos', banca: 'Exame Auditores', situacao: 'aberto', vagas: '240 Vagas', remuneracao: 'R$ 1.600,00 a R$ 8.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Concurso geral da Prefeitura de Ipaba no Vale do Aço.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de São João del-Rei', cargo: 'Educação, Saúde e Administração', banca: 'IBGP', situacao: 'aberto', vagas: '245 Vagas', remuneracao: 'R$ 1.800,00 a R$ 9.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Concurso da tradicional cidade histórica mineira.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Belo Vale', cargo: 'Todos os Níveis de Escolaridade', banca: 'Reis & Reis', situacao: 'aberto', vagas: '209 Vagas', remuneracao: 'R$ 1.500,00 a R$ 7.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Belo Vale/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Dores do Indaiá', cargo: 'Saúde, Educação e Obras', banca: 'IBGP', situacao: 'aberto', vagas: '155 Vagas', remuneracao: 'R$ 1.600,00 a R$ 8.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Dores do Indaiá no Centro-Oeste Mineiro.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Pedro Teixeira', cargo: 'Diversos Cargos', banca: 'Auctor Concursos', situacao: 'aberto', vagas: '125 Vagas', remuneracao: 'R$ 1.500,00 a R$ 6.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Pedro Teixeira na Zona da Mata.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de São Sebastião do Rio Preto', cargo: 'Geral', banca: 'Iniciativa Global', situacao: 'aberto', vagas: '124 Vagas', remuneracao: 'R$ 1.500,00 a R$ 6.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de São Sebastião do Rio Preto/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Tombos', cargo: 'Geral e Saúde', banca: 'MS Concursos', situacao: 'aberto', vagas: '132 Vagas', remuneracao: 'R$ 1.600,00 a R$ 7.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Tombos/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Campanário', cargo: 'Diversos Cargos', banca: 'Banca Local', situacao: 'aberto', vagas: '108 Vagas', remuneracao: 'R$ 1.500,00 a R$ 5.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Campanário no Vale do Rio Doce.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Água Comprida', cargo: 'Todos os Níveis', banca: 'Banca Oficial', situacao: 'aberto', vagas: '103 Vagas', remuneracao: 'R$ 1.600,00 a R$ 6.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Água Comprida no Triângulo.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Faria Lemos', cargo: 'Diversos', banca: 'Banca Oficial', situacao: 'aberto', vagas: '111 Vagas', remuneracao: 'R$ 1.500,00 a R$ 5.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Faria Lemos/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Santana de Pirapama', cargo: 'Diversos Cargos', banca: 'Reis & Reis', situacao: 'aberto', vagas: '79 Vagas', remuneracao: 'R$ 1.600,00 a R$ 6.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Santana de Pirapama/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Nova União', cargo: 'Educação e Saúde', banca: 'IBGP', situacao: 'aberto', vagas: '71 Vagas', remuneracao: 'R$ 1.700,00 a R$ 6.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Nova União na RMBH.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Oliveira Fortes', cargo: 'Geral', banca: 'Auctor', situacao: 'aberto', vagas: '67 Vagas', remuneracao: 'R$ 1.500,00 a R$ 5.400,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Oliveira Fortes/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Ponto Chique', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '62 Vagas', remuneracao: 'R$ 1.500,00 a R$ 5.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Ponto Chique no Norte de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de São Félix de Minas', cargo: 'Diversos Cargos', banca: 'Banca Oficial', situacao: 'aberto', vagas: '57 Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de São Félix de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Lagoa da Prata', cargo: 'Agente, Guarda e Professores', banca: 'Fundep', situacao: 'aberto', vagas: '49 Vagas', remuneracao: 'R$ 2.100,00 a R$ 6.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Lagoa da Prata no Centro-Oeste.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Conselheiro Pena', cargo: 'Geral', banca: 'MS Concursos', situacao: 'aberto', vagas: '47 Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Conselheiro Pena/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Itamonte', cargo: 'Saúde e Educação', banca: 'IBGP', situacao: 'aberto', vagas: '47 Vagas', remuneracao: 'R$ 1.700,00 a R$ 6.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Itamonte no Sul de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de São Sebastião do Oeste', cargo: 'Diversos Cargos', banca: 'Banca Local', situacao: 'aberto', vagas: '41 Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de São Sebastião do Oeste.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Coromandel', cargo: 'Administrativo e Saúde', banca: 'Banca Local', situacao: 'aberto', vagas: '37 Vagas', remuneracao: 'R$ 1.800,00 a R$ 6.400,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Coromandel no Alto Paranaíba.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Eugenópolis', cargo: 'Geral', banca: 'Banca Oficial', situacao: 'aberto', vagas: '36 Vagas', remuneracao: 'R$ 1.500,00 a R$ 5.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Eugenópolis na Zona da Mata.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Cláudio', cargo: 'Diversos Cargos', banca: 'IBGP', situacao: 'aberto', vagas: '36 Vagas', remuneracao: 'R$ 1.700,00 a R$ 5.900,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Cláudio/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de São Vicente de Minas', cargo: 'Saúde e Administrativo', banca: 'Banca Local', situacao: 'aberto', vagas: '35 Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de São Vicente de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Delfinópolis', cargo: 'Diversos', banca: 'Banca Oficial', situacao: 'aberto', vagas: '34 Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.400,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Delfinópolis na Serra da Canastra.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Leopoldina', cargo: 'Médico, Professor e Agente', banca: 'Idecan', situacao: 'aberto', vagas: '22 Vagas', remuneracao: 'R$ 1.900,00 a R$ 7.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Leopoldina na Zona da Mata.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Piumhi', cargo: 'Geral', banca: 'IBGP', situacao: 'aberto', vagas: '24 Vagas', remuneracao: 'R$ 1.700,00 a R$ 6.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Piumhi/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Nova Porteirinha', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '23 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Nova Porteirinha no Norte de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Carmo da Mata', cargo: 'Saúde e Apoio', banca: 'Banca Local', situacao: 'aberto', vagas: '21 Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Carmo da Mata.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Barra de Minas', cargo: 'Geral', banca: 'Banca Local', situacao: 'aberto', vagas: '20 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Barra de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Pirapora', cargo: 'Saúde e Administrativo', banca: 'Fundep', situacao: 'aberto', vagas: '38 Vagas', remuneracao: 'R$ 1.800,00 a R$ 7.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Pirapora no Norte de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Mesquita', cargo: 'Diversos', banca: 'Banca Oficial', situacao: 'aberto', vagas: '18 Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Mesquita no Vale do Aço.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Ibiá', cargo: 'Agente e Técnico', banca: 'IBGP', situacao: 'aberto', vagas: '17 Vagas', remuneracao: 'R$ 1.700,00 a R$ 5.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Ibiá no Alto Paranaíba.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Alfenas', cargo: 'Diversos Cargos', banca: 'Fundep', situacao: 'aberto', vagas: '16 Vagas', remuneracao: 'R$ 2.000,00 a R$ 6.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Alfenas no Sul de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de São Sebastião do Rio Verde', cargo: 'Geral', banca: 'Banca Local', situacao: 'aberto', vagas: '15 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de São Sebastião do Rio Verde.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de São João do Paraíso', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '14 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de São João do Paraíso.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Paiva', cargo: 'Geral', banca: 'Banca Local', situacao: 'aberto', vagas: '13 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Paiva/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Berizal', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '12 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Berizal/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de São Geraldo do Baixio', cargo: 'Geral', banca: 'Banca Local', situacao: 'aberto', vagas: '12 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de São Geraldo do Baixio.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Abre Campo', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '11 Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Abre Campo.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Baldim', cargo: 'Apoio e Administrativo', banca: 'Banca Local', situacao: 'aberto', vagas: '10 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Baldim.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Indaiabira', cargo: 'Geral', banca: 'Banca Local', situacao: 'aberto', vagas: '10 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Indaiabira.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Divinópolis', cargo: 'Agente, Saúde e Educação', banca: 'IBGP', situacao: 'aberto', vagas: '8 Vagas + CR', remuneracao: 'R$ 2.200,00 a R$ 7.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Divinópolis no Centro-Oeste.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Itaguara', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '7 Vagas', remuneracao: 'R$ 1.600,00 a R$ 4.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Itaguara/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Barra Longa', cargo: 'Geral', banca: 'Banca Local', situacao: 'aberto', vagas: '7 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Barra Longa/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Santo Antônio do Itambé', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '5 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Santo Antônio do Itambé.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Uruana de Minas', cargo: 'Geral', banca: 'Banca Local', situacao: 'aberto', vagas: '5 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Uruana de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de João Monlevade', cargo: 'Médicos e Especialistas', banca: 'Fundep', situacao: 'aberto', vagas: '4 Vagas', remuneracao: 'R$ 3.500,00 a R$ 12.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de João Monlevade.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Conceição da Barra de Minas', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '4 Vagas', remuneracao: 'R$ 1.600,00 a R$ 4.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Conceição da Barra de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Alto Rio Doce', cargo: 'Apoio e Técnico', banca: 'Banca Local', situacao: 'aberto', vagas: '3 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Alto Rio Doce.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Carrancas', cargo: 'Geral', banca: 'Banca Local', situacao: 'aberto', vagas: '3 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Carrancas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Senador Modestino Gonçalves', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '3 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Senador Modestino Gonçalves.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Guaxupé', cargo: 'Especialistas', banca: 'Banca Local', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 2.500,00 a R$ 6.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Guaxupé.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Curvelo', cargo: 'Saúde e Obras', banca: 'Fundep', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 2.200,00 a R$ 5.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Curvelo.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Diamantina', cargo: 'Técnico e Especialista', banca: 'IBGP', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 2.400,00 a R$ 5.800,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Diamantina.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Córrego Fundo', cargo: 'Geral', banca: 'Banca Local', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 1.600,00 a R$ 4.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Córrego Fundo.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Morro da Garça', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: '2 Vagas', remuneracao: 'R$ 1.500,00 a R$ 4.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Morro da Garça.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Formiga', cargo: 'Diversos Cargos', banca: 'Fundep', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 1.800,00 a R$ 6.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Formiga/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Mariana', cargo: 'Saúde, Educação e Guarda', banca: 'IBGP', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 2.200,00 a R$ 8.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Mariana/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Ponte Nova', cargo: 'Geral', banca: 'Banca Oficial', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 1.800,00 a R$ 7.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Ponte Nova/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Abaeté', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.500,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Abaeté/MG.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Elói Mendes', cargo: 'Saúde e Administrativo', banca: 'Banca Local', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 1.700,00 a R$ 6.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Elói Mendes.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Itanhandu', cargo: 'Diversos', banca: 'Banca Local', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 1.600,00 a R$ 5.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Itanhandu.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Buritis', cargo: 'Técnico', banca: 'Banca Local', situacao: 'aberto', vagas: '1 Vaga', remuneracao: 'R$ 2.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Buritis.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Capitólio', cargo: 'Agente', banca: 'Banca Local', situacao: 'aberto', vagas: '1 Vaga', remuneracao: 'R$ 2.200,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Capitólio.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Guimarânia', cargo: 'Técnico', banca: 'Banca Local', situacao: 'aberto', vagas: '1 Vaga', remuneracao: 'R$ 2.100,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Guimarânia.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Jequitibá', cargo: 'Agente', banca: 'Banca Local', situacao: 'aberto', vagas: '1 Vaga', remuneracao: 'R$ 1.900,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Jequitibá.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Muriaé', cargo: 'Especialista', banca: 'Banca Local', situacao: 'aberto', vagas: '1 Vaga', remuneracao: 'R$ 3.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Muriaé.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Piranguinho', cargo: 'Técnico', banca: 'Banca Local', situacao: 'aberto', vagas: '1 Vaga', remuneracao: 'R$ 2.000,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Piranguinho.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Santo Antônio do Monte', cargo: 'Agente', banca: 'Banca Local', situacao: 'aberto', vagas: '1 Vaga', remuneracao: 'R$ 2.100,00', uf: 'MG', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Santo Antônio do Monte.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Pouso Alegre', cargo: 'Educação, Saúde e Guarda Municipal', banca: 'Fundep', situacao: 'previsto', vagas: '471 Vagas Previstas', remuneracao: 'R$ 2.400,00 a R$ 8.500,00', uf: 'MG', dataLimiteInscricao: 'Comissão Formada', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Grande concurso para o polo do Sul de Minas.', fonte: 'Concursos no Brasil' },
    { orgao: 'Prefeitura de Caparaó', cargo: 'Diversos Cargos', banca: 'Banca Local', situacao: 'previsto', vagas: 'Várias Vagas Previstas', remuneracao: 'R$ 1.800,00 a R$ 5.500,00', uf: 'MG', dataLimiteInscricao: 'Previsto', linkOficial: 'https://concursosnobrasil.com/concursos/mg/', resumo: 'Prefeitura de Caparaó na Zona da Mata.', fonte: 'Concursos no Brasil' },

    // --- CONCURSOS NACIONAIS / FEDERAIS (CONCURSOS NO BRASIL) ---
    { orgao: 'IBGE - Instituto Brasileiro de Geografia e Estatística', cargo: 'Agente Censitário e Analista', banca: 'FGV / Cebraspe', situacao: 'previsto', vagas: '36.946 Vagas Solicitadas', remuneracao: 'R$ 4.500,00 a R$ 9.200,00', uf: 'BR', dataLimiteInscricao: 'Aguardando Aval MGI', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Mega seleção nacional autorizada para todo o território brasileiro.', fonte: 'Concursos no Brasil' },
    { orgao: 'INSS - Instituto Nacional do Seguro Social', cargo: 'Técnico e Analista do Seguro Social', banca: 'Cebraspe', situacao: 'previsto', vagas: '10.000 Vagas Solicitadas', remuneracao: 'R$ 6.593,90 a R$ 9.767,20', uf: 'BR', dataLimiteInscricao: 'Aguardando Aval MGI', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Solicitação formalizada para recomposição do quadro previdenciário.', fonte: 'Concursos no Brasil' },
    { orgao: 'Ministério da Saúde', cargo: 'Diversos Cargos em Saúde Pública e Gestão', banca: 'Cebraspe', situacao: 'previsto', vagas: '7.327 Vagas', remuneracao: 'R$ 4.200,00 a R$ 12.000,00', uf: 'BR', dataLimiteInscricao: 'Autorizado MGI', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Grande concurso federal para a área da saúde pública nacional.', fonte: 'Concursos no Brasil' },
    { orgao: 'FUNAI - Fundação Nacional dos Povos Indígenas', cargo: 'Indigenista Especializado e Agente', banca: 'Cesgranrio (CNU)', situacao: 'aberto', vagas: '900 Vagas', remuneracao: 'R$ 6.987,00 a R$ 8.900,00', uf: 'BR', dataLimiteInscricao: 'Inscrições em Andamento', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Vagas de nível superior e médio distribuídas por todas as regiões.', fonte: 'Concursos no Brasil' },
    { orgao: 'Transpetro', cargo: 'Quadro de Terra e Quadro de Mar', banca: 'Cesgranrio', situacao: 'aberto', vagas: '4.171 Vagas', remuneracao: 'R$ 5.540,00 a R$ 15.416,00', uf: 'BR', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Subsidiária da Petrobras com vagas nacionais e excelente pacote de benefícios.', fonte: 'Concursos no Brasil' },
    { orgao: 'AgSUS - Agência Brasileira de Apoio à Gestão do SUS', cargo: 'Médicos, Gestores e Analistas', banca: 'Idecan', situacao: 'aberto', vagas: 'Várias Vagas', remuneracao: 'R$ 4.500,00 a R$ 18.000,00', uf: 'BR', dataLimiteInscricao: 'Inscrições Abertas', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Seleção para o Programa Médicos pelo Brasil e gestão do SUS.', fonte: 'Concursos no Brasil' },
    { orgao: 'Petrobras', cargo: 'Profissional de Nível Superior e Técnico', banca: 'Cebraspe', situacao: 'previsto', vagas: '1.100 Vagas Previstas', remuneracao: 'R$ 6.200,00 a R$ 14.500,00', uf: 'BR', dataLimiteInscricao: 'Edital Previsto', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Nova seleção para preenchimento de quadro operacional e de engenharia.', fonte: 'Concursos no Brasil' },
    { orgao: 'BACEN - Banco Central do Brasil', cargo: 'Analista do Banco Central', banca: 'Cebraspe', situacao: 'previsto', vagas: '170 Vagas', remuneracao: 'R$ 20.924,80 inicial', uf: 'BR', dataLimiteInscricao: 'Em Andamento/Fase de Provas', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Nível Superior em qualquer área. Brasília, SP e capitais.', fonte: 'Concursos no Brasil' },
    { orgao: 'Receita Federal do Brasil (RFB)', cargo: 'Auditor Fiscal e Analista Tributário', banca: 'FGV', situacao: 'previsto', vagas: '146 Vagas Solicitadas', remuneracao: 'R$ 13.000,00 a R$ 22.900,00', uf: 'BR', dataLimiteInscricao: 'Aguardando Autorização', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Novo pedido de concurso formulado pelo Ministério da Fazenda.', fonte: 'Concursos no Brasil' },
    { orgao: 'Banco do Brasil', cargo: 'Escriturário e Agente de Tecnologia', banca: 'Cesgranrio', situacao: 'previsto', vagas: 'Várias Vagas Previstas', remuneracao: 'R$ 3.800,00 + PLR e Benefícios', uf: 'BR', dataLimiteInscricao: 'Planejamento Interno', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Estudos para novo concurso com foco comercial e de TI.', fonte: 'Concursos no Brasil' },
    { orgao: 'ANPD - Autoridade Nacional de Proteção de Dados', cargo: 'Especialista em Regulação e Analista', banca: 'Cebraspe', situacao: 'previsto', vagas: '50 Vagas Solicitadas', remuneracao: 'R$ 9.800,00 a R$ 16.400,00', uf: 'BR', dataLimiteInscricao: 'Autorizado', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Primeiro concurso efetivo para a ANPD.', fonte: 'Concursos no Brasil' },
    { orgao: 'EMGEPRON', cargo: 'Cargos de Nível Médio e Superior', banca: 'Selecon', situacao: 'previsto', vagas: 'Várias Vagas Previstas', remuneracao: 'R$ 3.200,00 a R$ 9.900,00', uf: 'BR', dataLimiteInscricao: 'Edital Previsto', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Empresa Gerencial de Projetos Navais.', fonte: 'Concursos no Brasil' },
    { orgao: 'CGU - Controladoria-Geral da União', cargo: 'Auditor e Técnico Federal de Finanças', banca: 'FGV', situacao: 'previsto', vagas: '60 Vagas Solicitadas', remuneracao: 'R$ 7.900,00 a R$ 21.000,00', uf: 'BR', dataLimiteInscricao: 'Planejamento Orçamentário', linkOficial: 'https://concursosnobrasil.com/concursos/br/', resumo: 'Carreiras de fiscalização e combate à corrupção na União.', fonte: 'Concursos no Brasil' },
    { orgao: 'Polícia Federal (PF)', cargo: 'Agente, Escrivão, Papiloscopista e Delegado', banca: 'Cebraspe', situacao: 'previsto', vagas: '1.800 Vagas Solicitadas', remuneracao: 'R$ 14.710,00 a R$ 26.300,00', uf: 'BR', dataLimiteInscricao: 'Solicitado ao MGI', linkOficial: 'https://www.gov.br/pf', resumo: 'Porte nacional e carreiras policiais federais.', fonte: 'Polícia Federal' },
    { orgao: 'Polícia Rodoviária Federal (PRF)', cargo: 'Policial Rodoviário Federal', banca: 'Cebraspe', situacao: 'previsto', vagas: '4.900 Vagas Solicitadas', remuneracao: 'R$ 11.114,60 inicial', uf: 'BR', dataLimiteInscricao: 'Aguardando Aval do MGI', linkOficial: 'https://www.gov.br/prf', resumo: 'Nível Superior em qualquer área e CNH B.', fonte: 'PRF Oficial' },
  ];

  function filterFallbackConcursos(filters: {
    estado?: string;
    banca?: string;
    termoCargo?: string;
    status?: string;
  }) {
    let list = [...SEED_CONCURSOS_FALLBACK];

    if (filters.estado && filters.estado !== 'TODOS' && filters.estado !== 'todos') {
      const ufUpper = filters.estado.toUpperCase();
      list = list.filter((c) => c.uf === ufUpper || c.uf === 'BR');
    }

    if (filters.banca && filters.banca !== 'Todas') {
      const bancaLower = filters.banca.toLowerCase();
      list = list.filter((c) => c.banca?.toLowerCase().includes(bancaLower));
    }

    if (filters.status && filters.status !== 'todos') {
      list = list.filter((c) => c.situacao === filters.status);
    }

    if (filters.termoCargo && filters.termoCargo.trim().length > 0) {
      const query = filters.termoCargo.toLowerCase();
      list = list.filter(
        (c) =>
          c.orgao.toLowerCase().includes(query) ||
          c.cargo.toLowerCase().includes(query) ||
          (c.resumo && c.resumo.toLowerCase().includes(query))
      );
    }

    return list.length > 0 ? list : SEED_CONCURSOS_FALLBACK;
  }

  // Live HTML Scraper para Concursos no Brasil (MG & BR)
  async function fetchConcursosNoBrasil(uf: 'mg' | 'br' = 'mg') {
    try {
      const url = `https://concursosnobrasil.com/concursos/${uf}/`;
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) return [];
      const html = await response.text();
      const items: any[] = [];

      // Extrai linhas da tabela com links e órgãos
      const trMatches = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
      for (const tr of trMatches) {
        const aMatch = tr.match(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
        if (aMatch) {
          const rawLink = aMatch[1].startsWith('http') ? aMatch[1] : `https://concursosnobrasil.com${aMatch[1]}`;
          const rawOrgao = aMatch[2].replace(/<[^>]+>/g, '').trim();

          const tdMatches = tr.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
          let vagas = 'Vagas em Edital';
          if (tdMatches.length >= 2) {
            const tdText = tdMatches[1].replace(/<[^>]+>/g, '').trim();
            if (tdText) vagas = tdText.includes('Vaga') || /^\d+$/.test(tdText) ? `${tdText} Vagas` : tdText;
          }

          let remuneracao = 'Consulte o Edital';
          if (tdMatches.length >= 3) {
            const tdRem = tdMatches[2].replace(/<[^>]+>/g, '').trim();
            if (tdRem && (tdRem.includes('R$') || tdRem.includes('Até'))) remuneracao = tdRem;
          }

          const isPrevisto = rawOrgao.toLowerCase().includes('previsto') || tr.toLowerCase().includes('previsto');

          items.push({
            orgao: rawOrgao.replace(/previsto/i, '').trim(),
            cargo: 'Cargos Diversos e Níveis Fundamental, Médio e Superior',
            banca: 'Banca Oficial / Edital',
            situacao: isPrevisto ? 'previsto' : 'aberto',
            vagas,
            remuneracao,
            uf: uf.toUpperCase(),
            dataLimiteInscricao: isPrevisto ? 'Edital Previsto' : 'Inscrições Abertas',
            linkOficial: rawLink,
            resumo: `Edital e informações detalhadas de ${rawOrgao} em ${uf.toUpperCase()} conforme catalogado no portal Concursos no Brasil.`,
            fonte: `Concursos no Brasil (${uf.toUpperCase()})`,
          });
        }
      }
      return items;
    } catch (err) {
      console.warn(`Scraper Concursos no Brasil (${uf}) indisponível:`, err);
      return [];
    }
  }

  // Live RSS Feed Scraper para PCI Concursos
  async function fetchPCIRssConcursos() {
    try {
      const response = await fetch('https://www.pciconcursos.com.br/rss/', {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) return [];
      const xml = await response.text();
      const items: any[] = [];
      const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
      for (const itemXml of itemMatches.slice(0, 15)) {
        const titleMatch = itemXml.match(/<title>([\s\S]*?)<\/title>/i);
        const linkMatch = itemXml.match(/<link>([\s\S]*?)<\/link>/i);
        const descMatch = itemXml.match(/<description>([\s\S]*?)<\/description>/i);

        if (titleMatch && linkMatch) {
          const rawTitle = titleMatch[1].replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '').trim();
          const rawLink = linkMatch[1].replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '').trim();
          const rawDesc = descMatch
            ? descMatch[1].replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '').replace(/<[^>]+>/g, '').trim()
            : '';

          let uf = 'BR';
          const ufMatch = rawTitle.match(/\b(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/i);
          if (ufMatch) uf = ufMatch[1].toUpperCase();

          items.push({
            orgao: rawTitle.split('-')[0]?.trim() || rawTitle,
            cargo: rawTitle.includes('-') ? rawTitle.split('-').slice(1).join('-').trim() : 'Cargos Diversos e Nível Técnico/Superior',
            banca: 'Banca Oficial / PCI',
            situacao: 'aberto',
            vagas: 'Vagas em Edital',
            remuneracao: 'Consulte o Edital',
            uf,
            dataLimiteInscricao: 'Inscrições Abertas',
            linkOficial: rawLink,
            resumo: rawDesc || `Atualização em tempo real do edital ${rawTitle}.`,
            fonte: 'PCI Concursos (Feed Oficial)',
          });
        }
      }
      return items;
    } catch (err) {
      console.warn('Scraper RSS PCI indisponível:', err);
      return [];
    }
  }

  // Concursos Proxy Endpoint - Varredura Concursos no Brasil + PCI + Catálogo Estruturado
  app.post('/api/concursos', async (req, res) => {
    let estado = '';
    let termoCargo = '';
    let banca = '';
    let status = '';
    try {
      const auth = await authenticate(req, { required: false });
      enforceRateLimit(req, res, 'concursos', auth, RATE_LIMITS.concursos);
      estado = assertShortString(req.body?.estado, 'estado', 10);
      termoCargo = assertShortString(req.body?.termoCargo, 'termoCargo', 80);
      banca = assertShortString(req.body?.banca, 'banca', 80);
      status = assertShortString(req.body?.status, 'status', 30);
      const [cnbMg, cnbBr, rssItems] = await Promise.all([
        fetchConcursosNoBrasil('mg'),
        fetchConcursosNoBrasil('br'),
        fetchPCIRssConcursos(),
      ]);

      const coletados = [...cnbMg, ...cnbBr, ...rssItems].map((item: any) => ({
        ...item,
        origem: 'coleta-portal',
      }));
      const seed = SEED_CONCURSOS_FALLBACK.map((item: any) => ({
        ...item,
        origem: 'catalogo-local-seed',
      }));
      let combined = [...coletados, ...seed];

      if (estado && estado !== 'TODOS' && estado !== 'todos') {
        const ufUpper = estado.toUpperCase();
        combined = combined.filter((c) => c.uf === ufUpper || c.uf === 'BR');
      }

      if (banca && banca !== 'Todas') {
        const bancaLower = banca.toLowerCase();
        combined = combined.filter((c) => c.banca?.toLowerCase().includes(bancaLower));
      }

      if (status && status !== 'todos') {
        combined = combined.filter((c) => c.situacao === status);
      }

      if (termoCargo && termoCargo.trim().length > 0) {
        const query = termoCargo.toLowerCase();
        combined = combined.filter(
          (c) =>
            c.orgao.toLowerCase().includes(query) ||
            c.cargo.toLowerCase().includes(query) ||
            (c.resumo && c.resumo.toLowerCase().includes(query))
        );
      }

      // Deduplicate by organ name + UF
      const uniqueMap = new Map<string, any>();
      combined.forEach((item) => {
        const key = `${(item.orgao || '').toLowerCase().trim()}_${item.uf || 'BR'}`;
        if (!uniqueMap.has(key)) {
          uniqueMap.set(key, item);
        }
      });

      const finalData = Array.from(uniqueMap.values());
      const houveColeta = coletados.length > 0;

      return res.json({
        erro: false,
        data: finalData,
        isFallback: !houveColeta,
        contemCatalogoSeed: true,
        fonte: houveColeta
          ? 'Coleta de Concursos no Brasil e PCI Concursos, complementada pelo catálogo local (seed)'
          : 'Catálogo local (seed); a coleta dos portais não retornou itens',
        coletadoEm: houveColeta ? new Date().toISOString() : null,
        mensagem: houveColeta
          ? 'Coleta realizada; itens do catálogo local vêm marcados com origem catalogo-local-seed. Confira sempre o edital oficial.'
          : 'Portais indisponíveis no momento; mostrando apenas o catálogo local de demonstração.',
      });
    } catch (err: any) {
      if (err instanceof ApiError) return sendApiError(res, err);
      console.warn('Erro na busca de concursos:', err);
      const fallbackData = filterFallbackConcursos({ estado, banca, termoCargo, status }).map(
        (item: any) => ({ ...item, origem: 'catalogo-local-seed' })
      );
      return res.json({
        erro: false,
        data: fallbackData,
        isFallback: true,
        isSeed: true,
        fonte: 'Catálogo local (seed); a coleta dos portais falhou',
        coletadoEm: null,
        aviso: 'Lista local de demonstração. Confira sempre o edital no link oficial.',
      });
    }
  });

  // Rota histórica auto-sync-mg-federal: coleta portais fixos e complementa
  // com o catálogo local (seed) rotulado. Sem coleta, syncedAt é null e a
  // resposta se declara fallback — nada de sincronização fingida.
  let autoSyncMGFederalCache: {
    timestamp: number;
    data: any[];
    novosCount: number;
    houveColeta: boolean;
  } | null = null;

  app.get('/api/concursos/auto-sync-mg-federal', async (req, res) => {
    try {
      const auth = await authenticate(req, { required: false });
      enforceRateLimit(req, res, 'concursos-auto-sync', auth, RATE_LIMITS.concursos);

      if (autoSyncMGFederalCache && Date.now() - autoSyncMGFederalCache.timestamp < 30 * 60 * 1000) {
        return res.json({
          erro: false,
          data: autoSyncMGFederalCache.data,
          novosCount: autoSyncMGFederalCache.novosCount,
          fromCache: true,
          isFallback: !autoSyncMGFederalCache.houveColeta,
          contemCatalogoSeed: true,
          fonte: autoSyncMGFederalCache.houveColeta
            ? 'Coleta de Concursos no Brasil e PCI Concursos, complementada pelo catálogo local (seed)'
            : 'Catálogo local (seed); a coleta dos portais não retornou itens',
          coletadoEm: autoSyncMGFederalCache.houveColeta
            ? new Date(autoSyncMGFederalCache.timestamp).toISOString()
            : null,
          syncedAt: autoSyncMGFederalCache.houveColeta
            ? new Date(autoSyncMGFederalCache.timestamp).toISOString()
            : null,
        });
      }

      const [cnbMg, cnbBr, rssItems] = await Promise.all([
        fetchConcursosNoBrasil('mg'),
        fetchConcursosNoBrasil('br'),
        fetchPCIRssConcursos(),
      ]);
      const coletados = [...cnbMg, ...cnbBr, ...rssItems].map((item: any) => ({
        ...item,
        origem: 'coleta-portal',
      }));
      const seed = SEED_CONCURSOS_FALLBACK.map((item: any) => ({
        ...item,
        origem: 'catalogo-local-seed',
      }));
      const houveColeta = coletados.length > 0;
      const allMerged = [...coletados, ...seed];
      const mgAndFederal = allMerged.filter(
        (c) => c.uf === 'MG' || c.uf === 'BR' || (c.orgao && c.orgao.toUpperCase().includes('MINAS GERAIS')) || (c.orgao && c.orgao.includes('MG'))
      );
      const uniqueMap = new Map<string, any>();
      mgAndFederal.forEach((item) => {
        const key = `${(item.orgao || '').toLowerCase().trim()}_${item.uf}`;
        if (!uniqueMap.has(key)) uniqueMap.set(key, item);
      });
      const finalItems = Array.from(uniqueMap.values());
      const novosCount = finalItems.filter((i) => i.situacao === 'aberto' || i.situacao === 'previsto').length;

      autoSyncMGFederalCache = {
        timestamp: Date.now(),
        data: finalItems,
        novosCount,
        houveColeta,
      };

      return res.json({
        erro: false,
        data: finalItems,
        novosCount,
        fromCache: false,
        isFallback: !houveColeta,
        contemCatalogoSeed: true,
        fonte: houveColeta
          ? 'Coleta de Concursos no Brasil e PCI Concursos, complementada pelo catálogo local (seed)'
          : 'Catálogo local (seed); a coleta dos portais não retornou itens',
        coletadoEm: houveColeta ? new Date().toISOString() : null,
        syncedAt: houveColeta ? new Date().toISOString() : null,
        aviso: houveColeta
          ? 'Itens do catálogo local vêm marcados com origem catalogo-local-seed. Confira sempre o edital oficial.'
          : 'Portais indisponíveis; mostrando apenas o catálogo local de demonstração.',
      });
    } catch (err: any) {
      if (err instanceof ApiError) return sendApiError(res, err);
      console.warn('Erro no auto-sync MG & Federal:', err);
      const fallbackList = SEED_CONCURSOS_FALLBACK
        .filter((c) => c.uf === 'MG' || c.uf === 'BR')
        .map((item: any) => ({ ...item, origem: 'catalogo-local-seed' }));
      return res.json({
        erro: false,
        data: fallbackList,
        novosCount: fallbackList.length,
        fromCache: false,
        isFallback: true,
        isSeed: true,
        fonte: 'Catálogo local (seed); a coleta dos portais falhou',
        coletadoEm: null,
        syncedAt: null,
        aviso: 'Lista local de demonstração. Confira sempre o edital no link oficial.',
      });
    }
  });

  // Busca fundamentada de concursos (grounding): rota cara, exige conta
  // conectada. Falha de cota/parse é erro explícito com link de busca
  // manual — nunca seed apresentado como resultado em tempo real.
  const googleSearchCache = new Map<string, { timestamp: number; data: any[]; googleSearchUrl: string }>();

  app.post('/api/concursos/google-search', async (req, res) => {
    try {
      const auth = await authenticate(req, {
        required: true,
        reason: 'A busca fundamentada de concursos exige conta conectada. Conecte sua conta Google no SYNAPSE.',
      });
      enforceRateLimit(req, res, 'concursos-google-search', auth, RATE_LIMITS.expensive);
      const query = assertShortString(req.body?.query, 'query', 200, true).trim();
      const estado = assertShortString(req.body?.estado, 'estado', 10);
      const banca = assertShortString(req.body?.banca, 'banca', 80);
      if (!query) {
        throw new ApiError(400, 'INVALID_PARAM', 'Termo de busca é obrigatório.');
      }
      const googleSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(
        `concurso edital ${query} ${banca && banca !== 'Todas' ? banca : ''} ${estado && estado !== 'TODOS' ? estado : ''}`
      )}`;
      const cacheKey = `${query.toLowerCase()}_${estado || 'all'}_${banca || 'all'}`;
      const cached = googleSearchCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < 60 * 60 * 1000) {
        return res.json({
          erro: false,
          data: cached.data,
          googleSearchUrl: cached.googleSearchUrl,
          isFallback: false,
          fromCache: true,
          coletadoEm: new Date(cached.timestamp).toISOString(),
        });
      }
      const aiClient = getGeminiClient();
      if (!aiClient) {
        throw new ApiError(500, 'CONFIG_ERROR', 'Chave GEMINI_API_KEY não configurada no servidor.', {
          googleSearchUrl,
        });
      }
      const prompt = `Realize uma busca fundamentada sobre editais e notícias de concursos públicos relacionados à seguinte consulta:
Termo de Busca: "${query}"
Filtros adicionais: Estado: "${estado || 'Brasil'}", Banca: "${banca || 'Todas'}"

Retorne APENAS um array JSON de objetos com as vagas encontradas nas fontes. Não invente vagas, datas ou links: se um campo não estiver nas fontes, use "Não informado". Estrutura exigida:
[
  {
    "orgao": "Nome oficial do órgão/entidade",
    "cargo": "Cargos oferecidos ou principais",
    "banca": "Banca organizadora oficial ou 'A definir'",
    "situacao": "aberto" | "em_andamento" | "previsto" | "encerrado",
    "vagas": "Número de vagas ou 'Não informado'",
    "remuneracao": "Salário inicial ou 'Não informado'",
    "uf": "UF do concurso (2 letras) ou 'BR'",
    "dataLimiteInscricao": "Data de término ou 'Não informado'",
    "linkOficial": "URL direta da página oficial encontrada nas fontes",
    "resumo": "Resumo de 2 linhas com base nas fontes",
    "fonte": "Nome da fonte encontrada"
  }
]`;
      let response;
      try {
        response = await callGeminiWithResilience(aiClient, {
          model: GEMINI_MODELS.lite,
          contents: prompt,
          config: { tools: [{ googleSearch: {} }], maxOutputTokens: 4096 },
        });
      } catch (err) {
        if (err instanceof ApiError && !err.extra) err.extra = { googleSearchUrl };
        throw err;
      }
      let parsedItems: any[] = [];
      try {
        const cleaned = (response.text || '').replace(/```json/g, '').replace(/```/g, '').trim();
        const jsonStart = cleaned.indexOf('[');
        const jsonEnd = cleaned.lastIndexOf(']');
        if (jsonStart !== -1 && jsonEnd > jsonStart) {
          parsedItems = JSON.parse(cleaned.substring(jsonStart, jsonEnd + 1));
        }
      } catch {
        parsedItems = [];
      }
      if (!Array.isArray(parsedItems) || parsedItems.length === 0) {
        throw new ApiError(
          502,
          'AI_INVALID_RESPONSE',
          'A busca não retornou resultados estruturados. Use o link de busca manual ou tente outro termo.',
          { googleSearchUrl }
        );
      }
      googleSearchCache.set(cacheKey, { timestamp: Date.now(), data: parsedItems, googleSearchUrl });
      return res.json({
        erro: false,
        data: parsedItems,
        googleSearchUrl,
        isFallback: false,
        fromCache: false,
        coletadoEm: new Date().toISOString(),
      });
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  // In-memory 24h cache for music search
  const musicSearchCache = new Map<string, { timestamp: number; results: any[] }>();

  // Resumo de URL pública: conta conectada + guarda anti-SSRF + erro
  // explícito quando não há texto (nada de resumo inventado).
  app.post('/api/summarize-url', async (req, res) => {
    try {
      const auth = await authenticate(req, {
        required: true,
        reason: 'Resumir uma página exige conta conectada. Conecte sua conta Google no SYNAPSE.',
      });
      enforceRateLimit(req, res, 'summarize-url', auth, RATE_LIMITS.expensive);
      const targetUrl = req.body?.url;
      if (!targetUrl) {
        throw new ApiError(400, 'INVALID_PARAM', 'URL é obrigatória.');
      }
      const page = await fetchPublicText(targetUrl);
      if (page.status < 200 || page.status >= 300) {
        throw new ApiError(
          502,
          'URL_UNREACHABLE',
          `A página respondeu com erro (HTTP ${page.status}). Confira o link e tente novamente.`
        );
      }
      if (
        page.contentType &&
        !page.contentType.includes('text/html') &&
        !page.contentType.includes('text/plain') &&
        !page.contentType.includes('application/xhtml+xml')
      ) {
        throw new ApiError(
          415,
          'URL_UNSUPPORTED_TYPE',
          'Este link não é uma página de texto resumível (PDF/arquivo não é lido por esta rota).'
        );
      }
      const pageText = extractPageText(page.text);
      if (pageText.length < 200) {
        throw new ApiError(
          422,
          'URL_NO_TEXT',
          'Não foi possível extrair texto suficiente desta página para resumir sem inventar conteúdo.'
        );
      }
      const aiClient = getGeminiClient();
      if (!aiClient) {
        throw new ApiError(500, 'CONFIG_ERROR', 'Chave GEMINI_API_KEY não configurada.');
      }
      const response = await callGeminiWithResilience(aiClient, {
        model: GEMINI_MODELS.lite,
        contents: buildSummarizePrompt(page.finalUrl, pageText),
        config: { maxOutputTokens: 4096 },
      });
      const summary = (response.text || '').trim();
      if (!summary) {
        throw new ApiError(502, 'AI_EMPTY_RESPONSE', 'A IA não retornou o resumo. Tente novamente.');
      }
      return res.json({ erro: false, summary, fonte: page.finalUrl });
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  // Busca de música: rate-limit (cota da YouTube Data API), cache de 24h
  // só para resultado real e catálogo curado sempre rotulado.
  app.post('/api/music-search', async (req, res) => {
    try {
      const auth = await authenticate(req, { required: false });
      enforceRateLimit(req, res, 'music-search', auth, RATE_LIMITS.youtube);
      const theme = assertShortString(req.body?.theme, 'theme', 120, true).trim();
      if (!theme) {
        throw new ApiError(400, 'INVALID_PARAM', 'Parâmetro "theme" é obrigatório.');
      }
      const cacheKey = theme.toLowerCase();
      const cached = musicSearchCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < 24 * 60 * 60 * 1000) {
        return res.json({
          success: true,
          erro: false,
          results: cached.results,
          isFallback: false,
          fromCache: true,
          title: cached.results[0]?.titulo,
          url: cached.results[0]
            ? `https://www.youtube.com/watch?v=${cached.results[0].videoId}`
            : undefined,
        });
      }
      const { results, isFallback } = await searchMusic(theme);
      if (!isFallback) {
        musicSearchCache.set(cacheKey, { timestamp: Date.now(), results });
      }
      return res.json({
        success: true,
        erro: false,
        results,
        isFallback,
        ...(isFallback
          ? {
              aviso:
                'Busca do YouTube indisponível ou sem YOUTUBE_API_KEY configurada; mostrando catálogo curado do SYNAPSE.',
            }
          : {}),
        title: results[0]?.titulo,
        url: results[0] ? `https://www.youtube.com/watch?v=${results[0].videoId}` : undefined,
      });
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  app.post('/api/music-validate', async (req, res) => {
    try {
      const auth = await authenticate(req, { required: false });
      enforceRateLimit(req, res, 'music-validate', auth, RATE_LIMITS.youtube);
      const videoId = extractVideoId(req.body?.videoId, req.body?.url);
      const { embeddable, title } = await validateEmbeddable(videoId);
      return res.json({
        erro: false,
        embeddable,
        videoId,
        title,
        ...(embeddable
          ? {}
          : {
              autoSearchQuery: title || 'lofi estudo foco',
              mensagem:
                'Este vídeo não permite reprodução incorporada ou não foi confirmado. Buscando alternativas parecidas...',
            }),
      });
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  // YouTube Playlists & Library Endpoint (OAuth Protected)
  app.get(['/api/youtube-playlists', '/api/youtube-library'], async (req, res) => {
    try {
      const auth = await authenticate(req, { required: false, allowAuthorization: false });
      enforceRateLimit(req, res, 'youtube-library', auth, RATE_LIMITS.youtube);
      const token = requireGoogleOAuthToken(req);
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      };

      // 1. Busca playlists criadas/salvas na biblioteca (playlists.list mine=true)
      let authExpired = false;
      const safeFetch = async (url: string) => {
        try {
          const r = await fetch(url, { headers });
          if (r.status === 401 || r.status === 403) {
            authExpired = true;
            return null;
          }
          if (!r.ok) return null;
          return await r.json();
        } catch {
          return null;
        }
      };

      const [playlistsData, channelData, activitiesData] = await Promise.all([
        safeFetch('https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=50'),
        safeFetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails,statistics&mine=true'),
        safeFetch('https://www.googleapis.com/youtube/v3/activities?part=snippet,contentDetails&mine=true&maxResults=30'),
      ]);

      if (authExpired || (!playlistsData && !channelData && !activitiesData)) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'AUTH_EXPIRED',
            message: 'Sessão do YouTube expirada ou permissão insuficiente (escopo youtube.readonly necessário). Por favor, reconecte sua conta.',
          },
        });
      }

      const channelItem = channelData?.items?.[0];
      const channelThumbnail =
        channelItem?.snippet?.thumbnails?.medium?.url ||
        channelItem?.snippet?.thumbnails?.default?.url;

      // Monta lista de playlists reais da biblioteca
      const realPlaylists: any[] = [];

      // Adiciona o card padrão de "Músicas que gostei" (list=LM no YouTube Music)
      realPlaylists.push({
        id: 'LM',
        title: 'Músicas que gostei',
        description: 'Sua coleção oficial de faixas curtidas no YouTube Music (list=LM)',
        thumbnail:
          channelThumbnail ||
          'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&q=80',
        itemCount: channelItem?.contentDetails?.relatedPlaylists?.likes ? 1 : 0,
        isLikedList: true,
        link: 'https://music.youtube.com/playlist?list=LM',
        deepLink: 'vnd.youtube.music://music.youtube.com/playlist?list=LM',
      });

      if (playlistsData?.items && Array.isArray(playlistsData.items)) {
        for (const item of playlistsData.items) {
          realPlaylists.push({
            id: item.id,
            title: item.snippet?.title || 'Playlist sem título',
            description: item.snippet?.description || '',
            thumbnail:
              item.snippet?.thumbnails?.high?.url ||
              item.snippet?.thumbnails?.medium?.url ||
              item.snippet?.thumbnails?.default?.url ||
              `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
            itemCount: item.contentDetails?.itemCount || 0,
            link: `https://music.youtube.com/playlist?list=${item.id}`,
            deepLink: `vnd.youtube.music://music.youtube.com/playlist?list=${item.id}`,
          });
        }
      }

      // Monta lista de atividades recentes reais
      const realActivities: any[] = [];
      if (activitiesData?.items && Array.isArray(activitiesData.items)) {
        for (const act of activitiesData.items) {
          const videoId =
            act.contentDetails?.upload?.videoId ||
            act.contentDetails?.like?.resourceId?.videoId ||
            act.contentDetails?.playlistItem?.resourceId?.videoId ||
            act.contentDetails?.bulletin?.resourceId?.videoId;
          const playlistId = act.contentDetails?.playlistItem?.playlistId;

          if (videoId || playlistId) {
            realActivities.push({
              id: act.id,
              title: act.snippet?.title || 'Música / Atividade recente',
              description: act.snippet?.description || '',
              publishedAt: act.snippet?.publishedAt,
              type: act.snippet?.type || 'activity',
              channelTitle: act.snippet?.channelTitle || 'YouTube Music',
              thumbnail:
                act.snippet?.thumbnails?.medium?.url ||
                act.snippet?.thumbnails?.default?.url ||
                (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : undefined),
              videoId: videoId || null,
              playlistId: playlistId || null,
              link: videoId
                ? `https://music.youtube.com/watch?v=${videoId}`
                : playlistId
                ? `https://music.youtube.com/playlist?list=${playlistId}`
                : 'https://music.youtube.com/library',
              deepLink: videoId
                ? `vnd.youtube.music://music.youtube.com/watch?v=${videoId}`
                : playlistId
                ? `vnd.youtube.music://music.youtube.com/playlist?list=${playlistId}`
                : 'https://music.youtube.com/library',
            });
          }
        }
      }

      return res.status(200).json({
        success: true,
        playlists: realPlaylists,
        recentActivities: realActivities,
        totalPlaylists: realPlaylists.length,
        totalRecents: realActivities.length,
        channel: channelItem ? {
          title: channelItem.snippet?.title,
          thumbnail: channelThumbnail,
        } : null,
      });
    } catch (err: any) {
      if (err instanceof ApiError) return sendApiError(res, err);
      console.error('Erro na API de biblioteca do YouTube:', err);
      return res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Falha interna ao buscar playlists e atividades recentes.',
        },
      });
    }
  });

  // YouTube Recent Activities Endpoint
  app.get('/api/youtube-recents', async (req, res) => {
    try {
      const auth = await authenticate(req, { required: false, allowAuthorization: false });
      enforceRateLimit(req, res, 'youtube-recents', auth, RATE_LIMITS.youtube);
      const token = requireGoogleOAuthToken(req);
      const ytRes = await fetch(
        'https://www.googleapis.com/youtube/v3/activities?part=snippet,contentDetails&mine=true&maxResults=30',
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
        }
      );

      const data: any = await ytRes.json().catch(() => ({}));
      if (!ytRes.ok) {
        throw new ApiError(
          ytRes.status,
          ytRes.status === 401 ? 'AUTH_EXPIRED' : 'YOUTUBE_API_ERROR',
          ytRes.status === 401
            ? 'Sua sessão do YouTube expirou. Por favor, autorize novamente.'
            : 'Falha ao buscar atividades recentes.'
        );
      }

      const activities = (data.items || []).map((act: any) => {
        const videoId =
          act.contentDetails?.upload?.videoId ||
          act.contentDetails?.like?.resourceId?.videoId ||
          act.contentDetails?.playlistItem?.resourceId?.videoId;
        const playlistId = act.contentDetails?.playlistItem?.playlistId;
        return {
          id: act.id,
          title: act.snippet?.title || 'Atividade Recente',
          channelTitle: act.snippet?.channelTitle || 'YouTube Music',
          publishedAt: act.snippet?.publishedAt,
          type: act.snippet?.type || 'activity',
          thumbnail:
            act.snippet?.thumbnails?.medium?.url ||
            act.snippet?.thumbnails?.default?.url ||
            (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : undefined),
          videoId: videoId || null,
          playlistId: playlistId || null,
          link: videoId
            ? `https://music.youtube.com/watch?v=${videoId}`
            : playlistId
            ? `https://music.youtube.com/playlist?list=${playlistId}`
            : 'https://music.youtube.com/library',
        };
      }).filter((item: any) => Boolean(item.videoId || item.playlistId));

      return res.status(200).json({ success: true, activities });
    } catch (err: any) {
      if (err instanceof ApiError) return sendApiError(res, err);
      return res.status(500).json({ success: false, error: 'Erro ao carregar recentes.' });
    }
  });

  // Itens de playlist: token OAuth do usuário ou YOUTUBE_API_KEY própria,
  // com rate-limit. Sem nenhum dos dois, erro explícito de configuração.
  app.get('/api/youtube-playlist-items', async (req, res) => {
    try {
      const auth = await authenticate(req, { required: false, allowAuthorization: false });
      enforceRateLimit(req, res, 'youtube-playlist-items', auth, RATE_LIMITS.youtube);
      const playlistId = assertIdPattern(
        req.query?.playlistId,
        'playlistId',
        /^[A-Za-z0-9_-]{2,64}$/
      );
      const targetListId = playlistId === 'LM' ? 'LL' : playlistId;
      const headers: Record<string, string> = { Accept: 'application/json' };
      let url =
        'https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails' +
        `&maxResults=50&playlistId=${encodeURIComponent(targetListId)}`;
      const oauthToken = optionalGoogleOAuthToken(req);
      if (oauthToken) {
        headers.Authorization = `Bearer ${oauthToken}`;
      } else {
        const apiKey = youtubeApiKey();
        if (!apiKey) {
          throw new ApiError(
            503,
            'CONFIG_ERROR',
            'YOUTUBE_API_KEY não configurada no servidor e nenhuma conta YouTube conectada.'
          );
        }
        url += `&key=${encodeURIComponent(apiKey)}`;
      }
      const ytRes = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
      const data: any = await ytRes.json().catch(() => ({}));
      if (!ytRes.ok) {
        if (playlistId === 'LM' || playlistId === 'LL') {
          return res.status(200).json({
            success: true,
            useDirectEmbed: true,
            isFallback: true,
            directEmbedUrl: `https://www.youtube.com/embed/videoseries?list=${playlistId}&autoplay=1`,
            tracks: [],
          });
        }
        throw new ApiError(
          ytRes.status,
          ytRes.status === 401 ? 'AUTH_EXPIRED' : 'YOUTUBE_API_ERROR',
          ytRes.status === 401
            ? 'Sua sessão do YouTube expirou. Por favor, autorize novamente.'
            : 'Erro ao carregar faixas da playlist.'
        );
      }
      const tracks = (Array.isArray(data.items) ? data.items : [])
        .map((item: any) => ({
          id: item.id,
          videoId: item.snippet?.resourceId?.videoId || item.contentDetails?.videoId,
          title: item.snippet?.title || 'Faixa de Música',
          channel: item.snippet?.channelTitle || 'YouTube',
          thumbnail:
            item.snippet?.thumbnails?.medium?.url ||
            item.snippet?.thumbnails?.default?.url ||
            `https://i.ytimg.com/vi/${item.snippet?.resourceId?.videoId}/hqdefault.jpg`,
        }))
        .filter(
          (t: any) =>
            Boolean(t.videoId) && t.title !== 'Private video' && t.title !== 'Deleted video'
        );
      return res.status(200).json({
        success: true,
        tracks,
        directEmbedUrl: `https://www.youtube.com/embed/videoseries?list=${playlistId}&autoplay=1`,
      });
    } catch (err) {
      return sendApiError(res, err);
    }
  });

  // YouTube Proxy Endpoint (Secure Server-Side YouTube Data API & Fallback)
  app.get('/api/youtube-proxy', handleYouTubeProxy);
  app.post('/api/youtube-proxy', handleYouTubeProxy);

  // Erros de parser das rotas (ex.: áudio acima de 10mb) também em JSON.
  app.use((err: any, _req: any, res: any, next: any) => {
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      return sendApiError(
        res,
        new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Corpo da requisição acima do tamanho permitido.')
      );
    }
    if (err && err.type === 'entity.parse.failed') {
      return sendApiError(res, new ApiError(400, 'INVALID_JSON', 'JSON inválido no corpo da requisição.'));
    }
    return next(err);
  });

  // Rota de API desconhecida/removida: 404 JSON, nunca o HTML do SPA.
  app.use('/api', (_req, res) => {
    return sendApiError(res, new ApiError(404, 'NOT_FOUND', 'Rota de API não encontrada.'));
  });

  // Vite middleware in development or static serve in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server SYNAPSE running on http://localhost:${PORT}`);
  });
}

startServer();
