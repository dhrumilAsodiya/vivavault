from __future__ import annotations

import re
from dataclasses import dataclass

HEADING_RE = re.compile(r"^(#{1,3})\s+(.+?)\s*$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")


@dataclass(frozen=True)
class ParsedChunk:
    heading: str
    heading_path: str
    level: int
    content: str
    order_index: int


def extract_title(markdown_text: str, fallback: str) -> str:
    in_fence = False
    for line in markdown_text.splitlines():
        if FENCE_RE.match(line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        match = HEADING_RE.match(line)
        if match and len(match.group(1)) == 1:
            return match.group(2).strip()
    return fallback.replace("_", " ").replace("-", " ").strip().title() or "Untitled Note"


def parse_markdown_chunks(markdown_text: str, fallback_title: str = "Overview") -> list[ParsedChunk]:
    """Split a Markdown document into heading-aware chunks (#, ##, ###)."""
    lines = markdown_text.splitlines()
    chunks: list[ParsedChunk] = []

    stack: list[tuple[int, str]] = []
    current_heading = fallback_title
    current_level = 1
    current_lines: list[str] = []
    in_fence = False

    def flush() -> None:
        body = "\n".join(current_lines).strip()
        if not body:
            return
        # Skip sections that are too tiny (e.g. single divider line) to ask a real viva question.
        if len(body) < 25:
            return
        heading_path = " > ".join(title for _, title in stack) if stack else current_heading
        chunks.append(
            ParsedChunk(
                heading=current_heading,
                heading_path=heading_path,
                level=current_level,
                content=body,
                order_index=len(chunks),
            )
        )

    for line in lines:
        if FENCE_RE.match(line):
            in_fence = not in_fence
            current_lines.append(line)
            continue

        if not in_fence:
            match = HEADING_RE.match(line)
            if match:
                flush()
                current_lines = []
                level = len(match.group(1))
                title = match.group(2).strip()

                while stack and stack[-1][0] >= level:
                    stack.pop()
                stack.append((level, title))

                current_heading = title
                current_level = level
                continue

        current_lines.append(line)

    flush()

    if not chunks:
        cleaned = markdown_text.strip()
        if cleaned:
            chunks.append(
                ParsedChunk(
                    heading=fallback_title,
                    heading_path=fallback_title,
                    level=1,
                    content=cleaned,
                    order_index=0,
                )
            )

    return chunks
