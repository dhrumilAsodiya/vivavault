from __future__ import annotations

import io
import json
import logging
import re
from dataclasses import dataclass

from sarvamai import AsyncSarvamAI

from app.config import (
    DECISIONS_MODEL,
    LANGUAGE_CONFIG,
    LLM_FALLBACK_MODEL,
    LLM_MODEL,
    SARVAM_API_KEY,
    SARVAM_TIMEOUT_SECONDS,
    STT_MODE,
    STT_MODEL,
    TTS_FALLBACK_MODEL,
    TTS_MAX_CHARS,
    TTS_MODEL,
    TTS_SPEAKERS_V3,
    TTS_SPEAKERS_V4,
)

# Verified rubric from vivavault-later/docs/scoring.md (6/6 matched live on sarvam-prism).
PRISM_LABELS: tuple[str, str, str] = (
    "Complete",
    "Partial",
    "Missed Key Concept",
)

PRISM_CRITERIA: dict[str, str] = {
    "Complete": (
        "The student accurately covers all or nearly all expected key points "
        "(roughly 80-100%, or at least 3 of 4 / 4 of 4 key points) with no "
        "major factual errors. Minor wording differences or omitted trivial "
        "details are fine."
    ),
    "Partial": (
        "The student demonstrates real understanding of the topic and covers "
        "some expected key points (roughly 35-75%, e.g. 1-2 of 4 key points), "
        "but misses at least one major concept, mixes up an important detail, "
        "or gives an incomplete explanation."
    ),
    "Missed Key Concept": (
        "The student fails to cover the core idea (0-30% of expected key points), "
        "is factually wrong on the central concept, gives a vague tautology, "
        "answers the wrong question, or says they do not know."
    ),
}

PRISM_INSTRUCTIONS = (
    "Evaluate how accurately and completely student_answer addresses the viva "
    "question using ONLY expected_key_points and note_section as ground truth. "
    "Ignore writing polish or casual spoken grammar; judge conceptual accuracy "
    "and coverage."
)

logger = logging.getLogger(__name__)

MARKDOWN_SYMBOLS_RE = re.compile(r"[#*_`]+")
LIST_BULLET_PREFIX_RE = re.compile(r"(?m)^\s*[-•]\s+")
CODE_FENCE_JSON_RE = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.DOTALL)


class SarvamConfigurationError(RuntimeError):
    """Raised when SARVAM_API_KEY is missing or still set to a placeholder."""


class SarvamServiceError(RuntimeError):
    """Raised when a required Sarvam API call fails or returns an invalid payload."""


@dataclass(frozen=True)
class GeneratedQuestion:
    question: str
    key_points: list[str]
    model_used: str


@dataclass(frozen=True)
class TranscriptResult:
    transcript: str
    language_code: str | None
    model_used: str


@dataclass(frozen=True)
class PrismScoreResult:
    label: str | None
    confidence: float | None
    probabilities: dict[str, float]
    model_used: str | None
    error: str | None = None


@dataclass(frozen=True)
class GeneratedVivaResponse:
    feedback: str
    missed_points: list[str]
    followup_question: str
    followup_key_points: list[str]
    model_used: str


@dataclass(frozen=True)
class SpeechResult:
    audio_base64: str | None
    mime_type: str
    model_used: str | None
    speaker_used: str | None
    error: str | None = None


def _clean_spoken_text(text: str) -> str:
    cleaned = LIST_BULLET_PREFIX_RE.sub("", text)
    cleaned = MARKDOWN_SYMBOLS_RE.sub("", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _parse_json_object(raw_content: str, context: str) -> dict[str, object]:
    text = raw_content.strip()
    fence_match = CODE_FENCE_JSON_RE.search(text)
    if fence_match:
        text = fence_match.group(1).strip()

    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise SarvamServiceError(
            f"Sarvam LLM returned non-JSON output while {context}: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise SarvamServiceError(f"Sarvam LLM returned an unexpected JSON shape while {context}.")
    return data


def _clean_string_list(raw: object) -> list[str]:
    if not isinstance(raw, list):
        return []
    return [
        _clean_spoken_text(str(item))
        for item in raw
        if isinstance(item, str) and str(item).strip()
    ]


def _get_client() -> AsyncSarvamAI:
    if not SARVAM_API_KEY or SARVAM_API_KEY == "<PASTE THE KEY HERE>":
        raise SarvamConfigurationError(
            "SARVAM_API_KEY is not configured. Set it in backend/.env."
        )
    return AsyncSarvamAI(
        api_subscription_key=SARVAM_API_KEY,
        timeout=SARVAM_TIMEOUT_SECONDS,
    )


async def transcribe_audio(
    audio_bytes: bytes,
    filename: str = "answer.webm",
    language_code: str | None = None,
) -> TranscriptResult:
    """Transcribe spoken answer using Saaras v4 in codemix mode."""
    client = _get_client()
    buf = io.BytesIO(audio_bytes)
    buf.name = filename or "answer.webm"

    # Use "unknown" so Saaras auto-detects EN/HI/GU/code-mixed speech reliably.
    requested_lang = language_code if language_code in ("en-IN", "hi-IN", "gu-IN") else "unknown"

    try:
        response = await client.speech_to_text.transcribe(
            file=buf,
            model=STT_MODEL,
            mode=STT_MODE,
            language_code=requested_lang,
        )
    except Exception as exc:
        raise SarvamServiceError(f"Failed calling {STT_MODEL}: {exc}") from exc

    transcript = str(getattr(response, "transcript", "") or "").strip()
    detected_lang_raw = getattr(response, "language_code", None)
    detected_lang = str(detected_lang_raw).strip() if detected_lang_raw else None

    return TranscriptResult(
        transcript=transcript,
        language_code=detected_lang,
        model_used=STT_MODEL,
    )


async def _call_llm_json(
    *,
    system_prompt: str,
    user_prompt: str,
    max_tokens: int,
    context: str,
) -> tuple[dict[str, object], str]:
    """Call primary Sarvam LLM (sarvam-105b-conversations), falling back once to sarvam-105b."""
    client = _get_client()
    last_error = ""

    for model_id in (LLM_MODEL, LLM_FALLBACK_MODEL):
        try:
            response = await client.chat.completions(
                model=model_id,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.4,
                max_tokens=max_tokens,
                response_format={"type": "json_object"},
            )
            choices = getattr(response, "choices", None)
            if not choices or not choices[0].message.content:
                raise SarvamServiceError(f"{model_id} returned an empty message.")
            parsed = _parse_json_object(choices[0].message.content, context)
            return parsed, model_id
        except Exception as exc:
            last_error = f"{model_id}: {exc}"
            logger.warning("LLM call failed while %s (%s)", context, last_error)

    raise SarvamServiceError(f"Failed calling Sarvam LLM while {context} ({last_error})")


async def generate_viva_question(
    heading_path: str,
    note_chunk: str,
    language: str,
) -> GeneratedQuestion:
    """Ask Sarvam 105B Conversations to craft one spoken-friendly viva question and 3-5 key points."""
    lang_info = LANGUAGE_CONFIG.get(language, LANGUAGE_CONFIG["english"])

    system_prompt = (
        "You are a sharp, encouraging viva examiner for a student studying from their own Markdown notes. "
        "Generate exactly ONE concise, spoken-friendly viva question grounded strictly in the provided note section, "
        "plus 3 to 5 concise ground-truth key points the student should mention to answer it completely. "
        f"{lang_info['prompt_instruction']} "
        "Keep the question natural to speak aloud (under 2 sentences) with NO Markdown symbols (no *, **, #, -, backticks). "
        'Respond strictly with valid JSON in this exact shape: {"question": "...", "key_points": ["...", "...", "..."]}.'
    )

    user_prompt = (
        f"Section: {heading_path}\n\n"
        f"Study Note Content:\n{note_chunk[:3500]}"
    )

    data, used_model = await _call_llm_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        max_tokens=450,
        context="generating a question",
    )
    question = _clean_spoken_text(str(data.get("question", "")))
    key_points = _clean_string_list(data.get("key_points"))

    if not question:
        raise SarvamServiceError("Sarvam LLM did not include a 'question' field.")
    if len(key_points) < 3:
        raise SarvamServiceError(
            "Sarvam LLM returned fewer than 3 key points for the generated question."
        )

    return GeneratedQuestion(
        question=question,
        key_points=key_points[:5],
        model_used=used_model,
    )


async def score_explanation(
    heading_path: str,
    note_chunk: str,
    question: str,
    expected_key_points: list[str],
    user_transcript: str,
) -> PrismScoreResult:
    """Classify answer mastery via Sarvam Prism (sarvam-prism decisions API).

    Never raises: on failure, returns label=None and populates error so the caller
    still delivers LLM feedback and the follow-up question.
    """
    try:
        client = _get_client()
    except SarvamConfigurationError as exc:
        return PrismScoreResult(
            label=None,
            confidence=None,
            probabilities={},
            model_used=None,
            error=str(exc),
        )

    state = {
        "section": heading_path,
        "note_section": note_chunk[:3500],
        "question": question,
        "expected_key_points": expected_key_points,
        "student_answer": user_transcript,
    }

    try:
        response = await client.decisions.create(
            model=DECISIONS_MODEL,
            state=state,
            questions={
                "mastery": {
                    "type": "choice",
                    "instructions": PRISM_INSTRUCTIONS,
                    "criteria": PRISM_CRITERIA,
                }
            },
        )
        answer = response.answers["mastery"]
        label = str(answer.choice)
        confidence = round(float(answer.confidence), 4)
        raw_probs = dict(answer.probabilities)
        probabilities = {
            option: round(float(raw_probs.get(option, 0.0)), 4)
            for option in PRISM_LABELS
        }
        return PrismScoreResult(
            label=label,
            confidence=confidence,
            probabilities=probabilities,
            model_used=str(getattr(response, "model", None) or DECISIONS_MODEL),
            error=None,
        )
    except Exception as exc:
        logger.warning("Prism scoring failed (%s): %s", DECISIONS_MODEL, exc)
        return PrismScoreResult(
            label=None,
            confidence=None,
            probabilities={},
            model_used=None,
            error=f"Scoring unavailable ({exc})",
        )


async def generate_viva_response(
    heading_path: str,
    note_chunk: str,
    previous_question: str,
    expected_key_points: list[str],
    user_transcript: str,
    language: str,
    prism_result: PrismScoreResult | None = None,
) -> GeneratedVivaResponse:
    """Generate concise spoken-friendly examiner feedback, missed points, and 1 grounded follow-up question."""
    lang_info = LANGUAGE_CONFIG.get(language, LANGUAGE_CONFIG["english"])

    system_prompt = (
        "You are a sharp, encouraging viva examiner coaching a student from their own Markdown study notes. "
        "Evaluate the student's spoken answer strictly against expected_key_points and the note section. "
        f"{lang_info['prompt_instruction']} "
        "Rules:\n"
        "1. feedback: 2 to 3 concise, natural spoken sentences praising what was accurate and briefly pointing out the main gap or misconception. NO Markdown symbols (no *, **, #, -, backticks).\n"
        "2. missed_points: array of 0 to 4 concise bullet strings describing key concepts the student missed or got wrong (empty array if they covered everything well).\n"
        "3. followup_question: exactly 1 concise, spoken-friendly follow-up question grounded in the note section (either probing a missed concept or going one level deeper). Under 2 sentences, NO Markdown symbols.\n"
        "4. followup_key_points: 3 to 5 concise ground-truth key points expected for followup_question.\n"
        'Respond strictly with valid JSON in this exact shape: {"feedback": "...", "missed_points": ["..."], "followup_question": "...", "followup_key_points": ["...", "...", "..."]}.'
    )

    prism_block = ""
    if prism_result and prism_result.label:
        probs_summary = ", ".join(
            f"{k}: {v:.2f}" for k, v in prism_result.probabilities.items()
        )
        prism_block = (
            f"\n\nAutomated Mastery Score (Sarvam Prism): {prism_result.label} "
            f"({probs_summary}). Align the tone and depth of your feedback and follow-up accordingly."
        )

    points_block = "\n".join(f"- {point}" for point in expected_key_points)
    user_prompt = (
        f"Section: {heading_path}\n\n"
        f"Study Note Content:\n{note_chunk[:3500]}\n\n"
        f"Question Asked:\n{previous_question}\n\n"
        f"Expected Key Points:\n{points_block}\n\n"
        f"Student Answer:\n{user_transcript}"
        f"{prism_block}"
    )

    data, used_model = await _call_llm_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        max_tokens=700,
        context="generating viva feedback",
    )
    feedback = _clean_spoken_text(str(data.get("feedback", "")))
    missed_points = _clean_string_list(data.get("missed_points"))
    followup_question = _clean_spoken_text(str(data.get("followup_question", "")))
    followup_key_points = _clean_string_list(data.get("followup_key_points"))

    if not feedback:
        raise SarvamServiceError("Sarvam LLM did not include a 'feedback' field.")
    if not followup_question:
        raise SarvamServiceError("Sarvam LLM did not include a 'followup_question' field.")
    if len(followup_key_points) < 3:
        raise SarvamServiceError(
            "Sarvam LLM returned fewer than 3 key points for the follow-up question."
        )

    return GeneratedVivaResponse(
        feedback=feedback,
        missed_points=missed_points[:4],
        followup_question=followup_question,
        followup_key_points=followup_key_points[:5],
        model_used=used_model,
    )


async def synthesize_speech(
    text: str,
    language_code: str,
    speaker: str | None = None,
) -> SpeechResult:
    """Synthesize examiner speech via Bulbul v4 Flash with automatic fallback to Bulbul v3.

    Never raises: on failure, returns audio_base64=None and populates error so text
    feedback is still delivered cleanly during a live demo.
    """
    cleaned = _clean_spoken_text(text)[:TTS_MAX_CHARS].strip()
    if not cleaned:
        return SpeechResult(
            audio_base64=None,
            mime_type="audio/wav",
            model_used=None,
            speaker_used=None,
            error="No spoken text to synthesize.",
        )

    try:
        client = _get_client()
    except SarvamConfigurationError as exc:
        return SpeechResult(
            audio_base64=None,
            mime_type="audio/wav",
            model_used=None,
            speaker_used=None,
            error=str(exc),
        )

    target_lang = language_code if language_code in TTS_SPEAKERS_V4 else "en-IN"
    candidates = [
        (TTS_MODEL, speaker or TTS_SPEAKERS_V4[target_lang]),
        (TTS_FALLBACK_MODEL, TTS_SPEAKERS_V3[target_lang]),
    ]

    last_error = ""
    for model_id, candidate_speaker in candidates:
        try:
            response = await client.text_to_speech.convert(
                text=cleaned,
                language_code=target_lang,
                model=model_id,
                speaker=candidate_speaker,
            )
            audios = getattr(response, "audios", None) or []
            if not audios or not audios[0]:
                raise RuntimeError(f"{model_id} returned empty audio output.")
            return SpeechResult(
                audio_base64=str(audios[0]),
                mime_type="audio/wav",
                model_used=model_id,
                speaker_used=candidate_speaker,
                error=None,
            )
        except Exception as exc:
            last_error = f"{model_id} ({candidate_speaker}): {exc}"
            logger.warning("TTS synthesis attempt failed: %s", last_error)

    return SpeechResult(
        audio_base64=None,
        mime_type="audio/wav",
        model_used=None,
        speaker_used=None,
        error=f"Audio synthesis unavailable ({last_error})",
    )
