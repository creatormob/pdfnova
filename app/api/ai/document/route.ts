import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_ACTIONS = new Set([
  'summarize',
  'key_points',
  'chat',
  'translate',
  'extract_tables',
]);

const MAX_DOCUMENT_CHARS = 100_000;
const MAX_QUESTION_CHARS = 2_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;

// In-memory sliding window rate limiter (best-effort per server instance)
const ipHitLog = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (ipHitLog.get(ip) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipHitLog.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  ipHitLog.set(ip, timestamps);
  // Keep map bounded
  if (ipHitLog.size > 1000) {
    const oldestKey = ipHitLog.keys().next().value;
    if (oldestKey) ipHitLog.delete(oldestKey);
  }
  return false;
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'local';
}

function getConfiguredApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

export async function GET() {
  const configured = Boolean(getConfiguredApiKey());
  return NextResponse.json({
    configured,
    mode: configured ? 'active' : 'unconfigured',
  });
}

export async function POST(req: NextRequest) {
  const clientIp = getClientIp(req);
  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      {
        error: 'Rate limit exceeded. Please wait a minute before sending another AI request.',
      },
      { status: 429 }
    );
  }

  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    return NextResponse.json(
      {
        configured: false,
        error:
          'AI features are currently unavailable because no GEMINI_API_KEY is configured on the server. All 23 core PDF tools remain fully functional locally in your browser.',
      },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
  }

  const action = typeof body.action === 'string' ? body.action : '';
  const documentText = typeof body.text === 'string' ? body.text.trim() : '';
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  const summaryStyle = typeof body.summaryStyle === 'string' ? body.summaryStyle : 'executive';
  const targetLanguage =
    typeof body.targetLanguage === 'string' && body.targetLanguage.trim().length > 0
      ? body.targetLanguage.trim().slice(0, 40)
      : 'Spanish';
  const rawHistory = Array.isArray(body.history) ? body.history : [];

  if (!ALLOWED_ACTIONS.has(action)) {
    return NextResponse.json({ error: 'Unsupported AI document action.' }, { status: 400 });
  }

  if (!documentText) {
    return NextResponse.json(
      { error: 'No extracted document text provided. Upload a text-based PDF first.' },
      { status: 400 }
    );
  }

  if (action === 'chat' && !question) {
    return NextResponse.json({ error: 'Enter a question to ask about your PDF.' }, { status: 400 });
  }

  const clippedDoc = documentText.slice(0, MAX_DOCUMENT_CHARS);
  const clippedQuestion = question.slice(0, MAX_QUESTION_CHARS);
  const wasTruncated = documentText.length > MAX_DOCUMENT_CHARS;

  let systemInstruction =
    'You are PDFNova Document Analyst. Answer strictly based on the provided PDF text. Do not invent facts not present in the document. Cite page numbers (e.g., Page 2) whenever referencing specific details. Use clear, well-structured Markdown.';
  let userPrompt = '';

  if (action === 'summarize') {
    const styleNote =
      summaryStyle === 'brief'
        ? 'Write a concise 1-paragraph executive overview followed by 5 crisp bullet points.'
        : summaryStyle === 'detailed'
        ? 'Write a comprehensive section-by-section summary with clear headings, key findings, numbers, and conclusions.'
        : 'Write a clear executive summary (2-3 short paragraphs) plus key highlights.';
    userPrompt = `Task: Summarize the following PDF document.\nStyle: ${styleNote}\n\nDocument Text:\n${clippedDoc}`;
  } else if (action === 'key_points') {
    userPrompt = `Task: Extract the most important points, decisions, figures, dates, and action items from the following PDF document. Group them under clear Markdown headings.\n\nDocument Text:\n${clippedDoc}`;
  } else if (action === 'translate') {
    userPrompt = `Task: Translate the following PDF document text accurately into ${targetLanguage}, preserving headings, lists, and meaning. Keep technical terms or proper nouns clear.\n\nDocument Text:\n${clippedDoc}`;
  } else if (action === 'extract_tables') {
    systemInstruction =
      'You are PDFNova Table Extractor. Identify any structured tabular data, schedules, financial figures, or lists of records in the provided PDF text. Return each table cleanly formatted in GitHub-Flavored Markdown table syntax (| Col 1 | Col 2 |). If no tabular data exists, state that clearly without fabricating rows.';
    userPrompt = `Task: Extract all tables or structured datasets from this PDF document into clean Markdown tables.\n\nDocument Text:\n${clippedDoc}`;
  } else if (action === 'chat') {
    const safeHistory = rawHistory
      .slice(-8)
      .filter(
        (m): m is { role: string; content: string } =>
          typeof m === 'object' &&
          m !== null &&
          typeof (m as Record<string, unknown>).role === 'string' &&
          typeof (m as Record<string, unknown>).content === 'string'
      )
      .map(
        (m) =>
          `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.slice(0, 1500)}`
      )
      .join('\n');

    userPrompt = `Document Text:\n${clippedDoc}\n\n${
      safeHistory ? `Previous Conversation:\n${safeHistory}\n\n` : ''
    }User Question: ${clippedQuestion}\n\nAnswer clearly and concisely grounded only in the document text. If the document does not contain the answer, say so explicitly.`;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: userPrompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const resultText = response.text?.trim();
    if (!resultText) {
      return NextResponse.json(
        { error: 'The AI service returned an empty response. Please try again.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      configured: true,
      result: resultText,
      truncated: wasTruncated,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Upstream AI service error.';
    if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(message)) {
      return NextResponse.json(
        {
          configured: false,
          error:
            'The configured Gemini API key was rejected. Check your server GEMINI_API_KEY configuration.',
        },
        { status: 502 }
      );
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
      return NextResponse.json(
        {
          error: 'AI quota temporarily exceeded. Please wait a moment and try again.',
        },
        { status: 429 }
      );
    }
    return NextResponse.json(
      { error: 'AI processing failed. Please try again shortly.' },
      { status: 502 }
    );
  }
}
