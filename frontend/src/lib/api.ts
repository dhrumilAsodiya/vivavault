export type LanguageChoice = "english" | "hindi" | "gujarati" | "hinglish";

export interface ChunkOut {
  id: number;
  heading: string;
  heading_path: string;
  level: number;
  content: string;
  order_index: number;
}

export interface NoteSummary {
  id: number;
  slug: string;
  title: string;
  filename: string;
  source: string;
  chunk_count: number;
  created_at: string;
}

export interface NoteDetail extends NoteSummary {
  chunks: ChunkOut[];
}

export interface PrismScoreOut {
  label: string;
  confidence: number;
  probabilities: Record<string, number>;
  model_used: string;
}

export interface VivaTurnOut {
  id: number;
  turn_index: number;
  chunk_id: number;
  heading: string;
  heading_path: string;
  question: string;
  key_points: string[];
  source_snippet: string;
  user_transcript: string | null;
  prism_label: string | null;
  prism_scores: PrismScoreOut | null;
  feedback: string | null;
  missed_points: string[];
}

export interface VivaSessionResponse {
  session_id: number;
  note_id: number;
  note_title: string;
  language: LanguageChoice;
  language_label: string;
  status: string;
  target_questions: number;
  duration_seconds: number;
  elapsed_seconds: number;
  remaining_seconds: number;
  source_session_id: number | null;
  completed_at: string | null;
  model_used: string | null;
  turns: VivaTurnOut[];
  created_at: string;
}

export interface VivaAnswerResponse {
  session: VivaSessionResponse;
  answered_turn: VivaTurnOut;
  next_turn: VivaTurnOut | null;
  session_completed: boolean;
  input_mode: "audio" | "text";
  detected_language: string | null;
  prism_error: string | null;
  audio_base64: string | null;
  audio_mime_type: string;
  tts_model_used: string | null;
  tts_speaker_used: string | null;
  tts_error: string | null;
}

export interface VivaSummaryCounts {
  complete: number;
  partial: number;
  missed: number;
  unscored: number;
}

export interface VivaSummaryResponse {
  session_id: number;
  note_id: number;
  note_title: string;
  language: LanguageChoice;
  language_label: string;
  status: string;
  target_questions: number;
  answered_count: number;
  duration_seconds: number;
  duration_used_seconds: number;
  mastery_score: number;
  counts: VivaSummaryCounts;
  strengths: VivaTurnOut[];
  weak_spots: VivaTurnOut[];
  weak_chunk_ids: number[];
  turns: VivaTurnOut[];
  source_session_id: number | null;
  created_at: string;
  completed_at: string | null;
}

export interface HealthResponse {
  status: string;
  sarvam_key_configured: boolean;
  models: {
    stt: string;
    decisions: string;
    llm: string;
    tts: string;
  };
}

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"
).replace(/\/$/, "");

async function parseError(response: Response): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (
      typeof data === "object" &&
      data !== null &&
      "detail" in data &&
      typeof (data as { detail: unknown }).detail === "string"
    ) {
      return (data as { detail: string }).detail;
    }
  } catch {
    // Fall back to HTTP status text when body is not JSON.
  }
  return `Request failed (${response.status} ${response.statusText})`;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/api/health`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as HealthResponse;
}

export async function fetchNotes(): Promise<NoteSummary[]> {
  const response = await fetch(`${API_BASE_URL}/api/notes`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as NoteSummary[];
}

export async function fetchNoteDetail(noteId: number): Promise<NoteDetail> {
  const response = await fetch(`${API_BASE_URL}/api/notes/${noteId}`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as NoteDetail;
}

export async function uploadNote(file: File): Promise<NoteDetail> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/api/notes/upload`, {
    method: "POST",
    body: formData,
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as NoteDetail;
}

export async function startVivaSession(
  noteId: number,
  language: LanguageChoice,
  chunkId?: number | null,
  targetQuestions: number = 5
): Promise<VivaSessionResponse> {
  const response = await fetch(`${API_BASE_URL}/api/viva/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      note_id: noteId,
      language,
      chunk_id: chunkId ?? null,
      target_questions: targetQuestions,
      duration_seconds: 300,
    }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as VivaSessionResponse;
}

export async function fetchVivaSummary(
  sessionId: number
): Promise<VivaSummaryResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/viva/summary?session_id=${sessionId}`,
    { cache: "no-store" }
  );
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as VivaSummaryResponse;
}

export async function completeVivaSession(
  sessionId: number
): Promise<VivaSummaryResponse> {
  const response = await fetch(`${API_BASE_URL}/api/viva/${sessionId}/complete`, {
    method: "POST",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as VivaSummaryResponse;
}

export async function retryWeakSpots(
  sessionId: number
): Promise<VivaSessionResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/viva/${sessionId}/retry-weak`,
    { method: "POST" }
  );
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as VivaSessionResponse;
}

export async function fetchVivaSession(
  sessionId: number
): Promise<VivaSessionResponse> {
  const response = await fetch(`${API_BASE_URL}/api/viva/${sessionId}`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as VivaSessionResponse;
}

export interface SubmitVivaAnswerInput {
  sessionId: number;
  audioBlob?: Blob;
  audioFilename?: string;
  textAnswer?: string;
}

export async function submitVivaAnswer(
  input: SubmitVivaAnswerInput
): Promise<VivaAnswerResponse> {
  const formData = new FormData();
  formData.append("session_id", String(input.sessionId));
  if (input.audioBlob) {
    formData.append(
      "audio",
      input.audioBlob,
      input.audioFilename ?? "answer.webm"
    );
  }
  if (input.textAnswer !== undefined && input.textAnswer.trim() !== "") {
    formData.append("text_answer", input.textAnswer.trim());
  }

  const response = await fetch(`${API_BASE_URL}/api/viva/answer`, {
    method: "POST",
    body: formData,
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as VivaAnswerResponse;
}
