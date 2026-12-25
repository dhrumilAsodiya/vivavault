from __future__ import annotations

import json
import re
from dataclasses import dataclass

from sarvamai import AsyncSarvamAI

from app.config import (
    LANGUAGE_CONFIG,
    LLM_MODEL,
    SARVAM_API_KEY,
    SARVAM_TIMEOUT_SECONDS,
)

MARKDOWN_SYMBOLS_RE = re.compile(r"[#*_`]+")
CODE_FENCE_JSON_RE = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.DOTALL)


class SarvamConfigurationError(RuntimeError):
    """Raised when SARVAM_API_KEY is missing or still set to a placeholder."""


class SarvamServiceError(RuntimeError):
    """Raised when a Sarvam API call fails or returns an invalid payload."""


@dataclass(frozen=True)
class GeneratedQuestion:
    question: str
    key_points: list[str]
    model_used: str


def _clean_spoken_text(text: str) -> str:
    cleaned = MARKDOWN_SYMBOLS_RE.sub("", text)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _parse_question_payload(raw_content: str) -> tuple[str, list[str]]:
    text = raw_content.strip()
    fence_match = CODE_FENCE_JSON_RE.search(text)
    if fence_match:
        text = fence_match.group(1).strip()

    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise SarvamServiceError(
            f"Sarvam LLM returned non-JSON output while generating a question: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise SarvamServiceError("Sarvam LLM returned an unexpected JSON shape.")

    question = _clean_spoken_text(str(data.get("question", "")))
    raw_points = data.get("key_points", [])
    key_points = [
        _clean_spoken_text(str(point))
        for point in raw_points
        if isinstance(point, str) and str(point).strip()
    ] if isinstance(raw_points, list) else []

    if not question:
        raise SarvamServiceError("Sarvam LLM did not include a 'question' field.")
    if len(key_points) < 3:
        raise SarvamServiceError(
            "Sarvam LLM returned fewer than 3 key points for the generated question."
        )

    return question, key_points[:5]


def _get_client() -> AsyncSarvamAI:
    if not SARVAM_API_KEY or SARVAM_API_KEY == "<PASTE THE KEY HERE>":
        raise SarvamConfigurationError(
            "SARVAM_API_KEY is not configured. Set it in backend/.env or project root .env."
        )
    return AsyncSarvamAI(
        api_subscription_key=SARVAM_API_KEY,
        timeout=SARVAM_TIMEOUT_SECONDS,
    )


async def generate_viva_question(
    heading_path: str,
    note_chunk: str,
    language: str,
) -> GeneratedQuestion:
    """Ask Sarvam 105B Conversations to craft one spoken-friendly viva question and 3-5 key points."""
    lang_info = LANGUAGE_CONFIG.get(language, LANGUAGE_CONFIG["english"])
    client = _get_client()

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

    try:
        response = await client.chat.completions(
            model=LLM_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.4,
            max_tokens=450,
            response_format={"type": "json_object"},
        )
    except Exception as exc:
        raise SarvamServiceError(f"Failed calling {LLM_MODEL}: {exc}") from exc

    choices = getattr(response, "choices", None)
    if not choices:
        raise SarvamServiceError(f"{LLM_MODEL} returned no choices.")

    content = choices[0].message.content
    if not content:
        raise SarvamServiceError(f"{LLM_MODEL} returned an empty message.")

    question, key_points = _parse_question_payload(content)
    return GeneratedQuestion(
        question=question,
        key_points=key_points,
        model_used=LLM_MODEL,
    )
