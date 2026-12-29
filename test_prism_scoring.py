from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from sarvamai import SarvamAI

ENV_CANDIDATES = (
    Path(__file__).resolve().parent / ".env",
    Path(r"c:\Users\dhrum\Desktop\vivavault\backend\.env"),
)

CRITERIA: dict[str, str] = {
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

INSTRUCTIONS = (
    "Evaluate how accurately and completely student_answer addresses the viva "
    "question using ONLY expected_key_points and note_section as ground truth. "
    "Ignore writing polish or casual spoken grammar; judge conceptual accuracy "
    "and coverage."
)

EXAMPLES: list[dict[str, Any]] = [
    {
        "id": "C1",
        "expected_label": "Complete",
        "note_file": "operating_systems_deadlocks_scheduling.md",
        "section": "Deadlocks > The Four Coffman Conditions",
        "question": (
            "What are the four Coffman conditions required for a deadlock to "
            "occur, and do all of them have to hold at the same time?"
        ),
        "expected_key_points": [
            "All four conditions must hold simultaneously for a deadlock to occur.",
            "Mutual exclusion: at least one resource is non-shareable and held by only one process at a time.",
            "Hold and wait: a process holds at least one resource while waiting for more resources held by others.",
            "No preemption: resources cannot be forcibly taken away and must be released voluntarily.",
            "Circular wait: a closed chain of processes exists where each waits for a resource held by the next.",
        ],
        "student_answer": (
            "A deadlock can only happen if all four Coffman conditions hold at "
            "the exact same time. First is mutual exclusion, meaning at least one "
            "resource can only be used by one process at a time. Second is hold "
            "and wait, where a process keeps the resource it already has while "
            "waiting for another. Third is no preemption, so the OS cannot force "
            "a process to give up its resource—it has to release it voluntarily. "
            "Fourth is circular wait, where there is a cycle of processes each "
            "waiting for a resource held by the next process in the chain."
        ),
    },
    {
        "id": "C2",
        "expected_label": "Complete",
        "note_file": "computer_networks_http_dns_tls.md",
        "section": "HTTP Evolution",
        "question": (
            "Why did HTTP/3 replace TCP with QUIC over UDP, and how did that "
            "improve on HTTP/2?"
        ),
        "expected_key_points": [
            "HTTP/2 multiplexes streams over a single TCP connection, so a single lost TCP packet stalls all streams (transport-layer head-of-line blocking).",
            "HTTP/3 runs QUIC over UDP so each stream has independent loss recovery and packet loss only blocks the affected stream.",
            "QUIC integrates TLS 1.3 directly into the handshake, reducing setup latency to 1-RTT (or 0-RTT on resumed connections).",
            "QUIC supports connection migration across IP changes such as switching from Wi-Fi to cellular.",
        ],
        "student_answer": (
            "Even though HTTP/2 fixed app-level blocking by multiplexing multiple "
            "streams over one TCP connection, TCP itself enforces strict byte "
            "ordering, so dropping one packet freezes every stream—that's "
            "transport-layer head-of-line blocking. HTTP/3 switches to QUIC on "
            "top of UDP so each stream handles packet loss independently without "
            "stalling the others. Plus QUIC builds TLS 1.3 right into the "
            "handshake, giving 1-RTT setup or 0-RTT on resume, and lets "
            "connections migrate smoothly when your IP changes between Wi-Fi and "
            "mobile data."
        ),
    },
    {
        "id": "P1",
        "expected_label": "Partial",
        "note_file": "dbms_transactions_acid_indexing.md",
        "section": "Transactions and ACID Properties",
        "question": (
            "Explain Atomicity and Durability in ACID transactions, and how "
            "databases enforce each one."
        ),
        "expected_key_points": [
            "Atomicity means all-or-nothing: either every operation commits or all changes are rolled back with no partial effects.",
            "Atomicity is enforced using undo logs or write-ahead logging to reverse uncommitted changes on failure.",
            "Durability means once a transaction is acknowledged as committed, its changes survive crashes and power loss.",
            "Durability is enforced by flushing redo logs (Write-Ahead Logging / WAL) to persistent storage before acknowledging commit.",
        ],
        "student_answer": (
            "Atomicity means all or nothing, so if one query inside a transaction "
            "fails then the whole transaction rolls back and leaves no partial "
            "writes. Durability means your committed data is safely saved even "
            "after a crash, though I think the database just keeps it in RAM "
            "and writes it out lazily later when the server is idle."
        ),
    },
    {
        "id": "P2",
        "expected_label": "Partial",
        "note_file": "operating_systems_deadlocks_scheduling.md",
        "section": "CPU Scheduling > Multi-Level Feedback Queue (MLFQ)",
        "question": (
            "How does a Multi-Level Feedback Queue (MLFQ) scheduler prioritize "
            "interactive jobs and prevent starvation?"
        ),
        "expected_key_points": [
            "MLFQ uses multiple queues with decreasing priority and increasing time quanta to approximate SJF without knowing burst times ahead of time.",
            "New jobs start in the highest-priority queue so short interactive tasks finish quickly.",
            "Jobs that consume their full time quantum are demoted to lower-priority queues (treated as CPU-bound).",
            "Periodic priority boosts move waiting jobs back up to prevent starvation and adapt if a job turns interactive.",
        ],
        "student_answer": (
            "MLFQ has several queues with different priority levels. New "
            "processes start in the top queue so interactive tasks run fast, and "
            "if a process uses up its whole time slice it gets moved down to a "
            "lower-priority queue. That keeps CPU-heavy jobs from hogging the "
            "CPU."
        ),
    },
    {
        "id": "M1",
        "expected_label": "Missed Key Concept",
        "note_file": "dbms_transactions_acid_indexing.md",
        "section": "B+ Tree Indexing",
        "question": (
            "Why do databases use B+ trees instead of hash indexes or binary "
            "search trees for disk-based indexing?"
        ),
        "expected_key_points": [
            "Disk I/O reads fixed-size pages (4 KB-16 KB), so wide high-fan-out B+ trees stay very shallow (3-4 levels).",
            "All data records or row pointers live only in leaf nodes; internal nodes hold only routing keys and child pointers, maximizing fan-out.",
            "Leaf nodes are linked in a doubly linked list, making range scans (BETWEEN, ORDER BY, <, >) fast without re-traversing.",
            "Hash indexes only accelerate exact equality lookups (=) and cannot efficiently handle range or prefix queries.",
        ],
        "student_answer": (
            "Databases use B+ trees mostly because hash indexes are slower for "
            "exact equality checks and B+ trees store all the actual rows inside "
            "every internal node so you can jump straight to the root."
        ),
    },
    {
        "id": "M2",
        "expected_label": "Missed Key Concept",
        "note_file": "computer_networks_http_dns_tls.md",
        "section": "TLS 1.3 Handshake and Security > Why Both Asymmetric and Symmetric Crypto Are Used",
        "question": (
            "Why does TLS 1.3 use both asymmetric cryptography and symmetric "
            "cryptography instead of using just one?"
        ),
        "expected_key_points": [
            "Asymmetric cryptography (and ECDHE) is used during the handshake to authenticate the server and derive a shared secret over an untrusted network.",
            "Ephemeral Diffie-Hellman (ECDHE) provides forward secrecy so a compromised long-term private key cannot decrypt past sessions.",
            "Symmetric authenticated encryption (AES-GCM or ChaCha20-Poly1305) encrypts bulk application data because it is much faster than asymmetric math.",
        ],
        "student_answer": (
            "They use two types mainly as a backup in case one algorithm gets "
            "blocked by a firewall, so the browser sends all web page data with "
            "RSA encryption directly."
        ),
    },
]


def load_api_key() -> str:
    env_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if env_key and env_key != "<PASTE THE KEY HERE>":
        return env_key

    for candidate in ENV_CANDIDATES:
        if not candidate.is_file():
            continue
        for raw_line in candidate.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            if key.strip() == "SARVAM_API_KEY":
                cleaned = value.strip().strip('"').strip("'")
                if cleaned and cleaned != "<PASTE THE KEY HERE>":
                    return cleaned

    raise SystemExit("SARVAM_API_KEY not found in environment or backend/.env.")


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    notes_dir = base_dir / "sample_notes"
    api_key = load_api_key()
    client = SarvamAI(api_subscription_key=api_key, timeout=30.0)

    results: list[dict[str, Any]] = []
    for example in EXAMPLES:
        note_text = (notes_dir / example["note_file"]).read_text(encoding="utf-8")
        state = {
            "section": example["section"],
            "note_section": note_text,
            "question": example["question"],
            "expected_key_points": example["expected_key_points"],
            "student_answer": example["student_answer"],
        }
        response = client.decisions.create(
            model="sarvam-prism",
            state=state,
            questions={
                "mastery": {
                    "type": "choice",
                    "instructions": INSTRUCTIONS,
                    "criteria": CRITERIA,
                }
            },
        )
        answer = response.answers["mastery"]
        predicted = answer.choice
        confidence = answer.confidence
        probs = {k: round(float(v), 4) for k, v in answer.probabilities.items()}
        match = predicted == example["expected_label"]

        row = {
            "id": example["id"],
            "expected_label": example["expected_label"],
            "predicted_label": predicted,
            "confidence": round(float(confidence), 4),
            "probabilities": probs,
            "match": match,
            "model": response.model,
        }
        results.append(row)
        print(
            f"{row['id']} | expected={row['expected_label']!r} | "
            f"predicted={row['predicted_label']!r} | match={match} | "
            f"conf={row['confidence']:.4f} | probs={probs}"
        )

    out_path = base_dir / "prism_results.json"
    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    passed = sum(1 for r in results if r["match"])
    print(f"\nSUMMARY: {passed}/{len(results)} matched expected label.")
    print(f"Saved raw results to {out_path}")


if __name__ == "__main__":
    main()
