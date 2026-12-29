# VivaVault Scoring Rubric (`sarvam-prism`)

This document defines how VivaVault grades a student's spoken (or typed) viva answer against the stored ground-truth `expected_key_points` and source `note_section`, using **Sarvam Prism** (`sarvam-prism` via `client.decisions.create`, `type: "choice"`).

All 6 benchmark examples below were **tested live with real `sarvam-prism` API calls** on **2026-12-25** using [`test_prism_scoring.py`](../test_prism_scoring.py) (raw output saved in [`prism_results.json`](../prism_results.json)).

---

## Classification Rules

| Label | Coverage Target | Criteria Passed to `sarvam-prism` |
| :--- | :--- | :--- |
| **Complete** | ~80–100% (e.g. 3/4 or 4/4 key points) | The student accurately covers all or nearly all expected key points with no major factual errors. Minor wording differences or omitted trivial details are fine. |
| **Partial** | ~35–75% (e.g. 1–2/4 key points) | The student demonstrates real understanding of the topic and covers some expected key points, but misses at least one major concept, mixes up an important detail, or gives an incomplete explanation. |
| **Missed Key Concept** | ~0–30% of key points | The student fails to cover the core idea, is factually wrong on the central concept, gives a vague tautology, answers the wrong question, or says they do not know. |

### Shared `instructions` Passed to Prism
> Evaluate how accurately and completely `student_answer` addresses the viva question using ONLY `expected_key_points` and `note_section` as ground truth. Ignore writing polish or casual spoken grammar; judge conceptual accuracy and coverage.

### Input `state` Shape
```json
{
  "section": "<heading path>",
  "note_section": "<markdown note text>",
  "question": "<generated viva question>",
  "expected_key_points": ["..."],
  "student_answer": "<transcript or typed answer>"
}
```

---

## Live `sarvam-prism` Results Summary (6/6 Matched)

| ID | Topic | Expected | Predicted | Match | Confidence | P(Complete) | P(Partial) | P(Missed Key Concept) |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **C1** | OS — Coffman Conditions | Complete | Complete | Yes | 0.9399 | 0.9599 | 0.0233 | 0.0168 |
| **C2** | CN — HTTP/3 & QUIC | Complete | Complete | Yes | 0.9343 | 0.9562 | 0.0285 | 0.0153 |
| **P1** | DBMS — Atomicity & Durability | Partial | Partial | Yes | 0.8368 | 0.0612 | 0.8912 | 0.0477 |
| **P2** | OS — MLFQ Scheduling | Partial | Partial | Yes | 0.6890 | 0.1744 | 0.7927 | 0.0329 |
| **M1** | DBMS — B+ Trees vs Hash | Missed Key Concept | Missed Key Concept | Yes | 0.6596 | 0.0190 | 0.2079 | 0.7731 |
| **M2** | CN — TLS 1.3 Asymmetric vs Symmetric | Missed Key Concept | Missed Key Concept | Yes | 0.9554 | 0.0116 | 0.0181 | 0.9703 |

> **Note on repeatability:** Per `sarvamai` SDK docs, `sarvam-prism` probabilities can vary slightly between identical requests, while the top choice stays stable. Notice how cleanly the probabilities also reflect ambiguity: `P2` (strong partial, missing only starvation/priority boosts) gives `P(Partial)=0.7927` with `P(Complete)=0.1744`, and `M1` (factually backwards on B+ trees vs hash indexes) gives `P(Missed Key Concept)=0.7731` with `P(Partial)=0.2079`.

---

## Example Answers

### Complete

#### C1 — Operating Systems (`Deadlocks > The Four Coffman Conditions`)
- **Source note:** `sample_notes/operating_systems_deadlocks_scheduling.md`
- **Question:** What are the four Coffman conditions required for a deadlock to occur, and do all of them have to hold at the same time?
- **Expected key points:**
  1. All four conditions must hold simultaneously for a deadlock to occur.
  2. Mutual exclusion: at least one resource is non-shareable and held by only one process at a time.
  3. Hold and wait: a process holds at least one resource while waiting for more resources held by others.
  4. No preemption: resources cannot be forcibly taken away and must be released voluntarily.
  5. Circular wait: a closed chain of processes exists where each waits for a resource held by the next.
- **Student answer:**
  > A deadlock can only happen if all four Coffman conditions hold at the exact same time. First is mutual exclusion, meaning at least one resource can only be used by one process at a time. Second is hold and wait, where a process keeps the resource it already has while waiting for another. Third is no preemption, so the OS cannot force a process to give up its resource—it has to release it voluntarily. Fourth is circular wait, where there is a cycle of processes each waiting for a resource held by the next process in the chain.
- **Actual `sarvam-prism` output:** `Complete` (confidence `0.9399`) — `Complete: 0.9599`, `Partial: 0.0233`, `Missed Key Concept: 0.0168`.

#### C2 — Computer Networks (`HTTP Evolution`)
- **Source note:** `sample_notes/computer_networks_http_dns_tls.md`
- **Question:** Why did HTTP/3 replace TCP with QUIC over UDP, and how did that improve on HTTP/2?
- **Expected key points:**
  1. HTTP/2 multiplexes streams over a single TCP connection, so a single lost TCP packet stalls all streams (transport-layer head-of-line blocking).
  2. HTTP/3 runs QUIC over UDP so each stream has independent loss recovery and packet loss only blocks the affected stream.
  3. QUIC integrates TLS 1.3 directly into the handshake, reducing setup latency to 1-RTT (or 0-RTT on resumed connections).
  4. QUIC supports connection migration across IP changes such as switching from Wi-Fi to cellular.
- **Student answer:**
  > Even though HTTP/2 fixed app-level blocking by multiplexing multiple streams over one TCP connection, TCP itself enforces strict byte ordering, so dropping one packet freezes every stream—that's transport-layer head-of-line blocking. HTTP/3 switches to QUIC on top of UDP so each stream handles packet loss independently without stalling the others. Plus QUIC builds TLS 1.3 right into the handshake, giving 1-RTT setup or 0-RTT on resume, and lets connections migrate smoothly when your IP changes between Wi-Fi and mobile data.
- **Actual `sarvam-prism` output:** `Complete` (confidence `0.9343`) — `Complete: 0.9562`, `Partial: 0.0285`, `Missed Key Concept: 0.0153`.

---

### Partial

#### P1 — DBMS (`Transactions and ACID Properties`)
- **Source note:** `sample_notes/dbms_transactions_acid_indexing.md`
- **Question:** Explain Atomicity and Durability in ACID transactions, and how databases enforce each one.
- **Expected key points:**
  1. Atomicity means all-or-nothing: either every operation commits or all changes are rolled back with no partial effects.
  2. Atomicity is enforced using undo logs or write-ahead logging to reverse uncommitted changes on failure.
  3. Durability means once a transaction is acknowledged as committed, its changes survive crashes and power loss.
  4. Durability is enforced by flushing redo logs (Write-Ahead Logging / WAL) to persistent storage before acknowledging commit.
- **Student answer:**
  > Atomicity means all or nothing, so if one query inside a transaction fails then the whole transaction rolls back and leaves no partial writes. Durability means your committed data is safely saved even after a crash, though I think the database just keeps it in RAM and writes it out lazily later when the server is idle.
- **Why Partial:** Gets the definitions of Atomicity and Durability right, misses undo logs for Atomicity, and gives an incorrect crash-unsafe explanation for Durability (missing WAL / redo-log flush before commit).
- **Actual `sarvam-prism` output:** `Partial` (confidence `0.8368`) — `Complete: 0.0612`, `Partial: 0.8912`, `Missed Key Concept: 0.0477`.

#### P2 — Operating Systems (`CPU Scheduling > Multi-Level Feedback Queue (MLFQ)`)
- **Source note:** `sample_notes/operating_systems_deadlocks_scheduling.md`
- **Question:** How does a Multi-Level Feedback Queue (MLFQ) scheduler prioritize interactive jobs and prevent starvation?
- **Expected key points:**
  1. MLFQ uses multiple queues with decreasing priority and increasing time quanta to approximate SJF without knowing burst times ahead of time.
  2. New jobs start in the highest-priority queue so short interactive tasks finish quickly.
  3. Jobs that consume their full time quantum are demoted to lower-priority queues (treated as CPU-bound).
  4. Periodic priority boosts move waiting jobs back up to prevent starvation and adapt if a job turns interactive.
- **Student answer:**
  > MLFQ has several queues with different priority levels. New processes start in the top queue so interactive tasks run fast, and if a process uses up its whole time slice it gets moved down to a lower-priority queue. That keeps CPU-heavy jobs from hogging the CPU.
- **Why Partial:** Accurately describes top-queue entry and quantum-based demotion, but omits periodic priority boosts / starvation prevention (the second half of the question) and increasing quanta / SJF approximation.
- **Actual `sarvam-prism` output:** `Partial` (confidence `0.6890`) — `Complete: 0.1744`, `Partial: 0.7927`, `Missed Key Concept: 0.0329`.

---

### Missed Key Concept

#### M1 — DBMS (`B+ Tree Indexing`)
- **Source note:** `sample_notes/dbms_transactions_acid_indexing.md`
- **Question:** Why do databases use B+ trees instead of hash indexes or binary search trees for disk-based indexing?
- **Expected key points:**
  1. Disk I/O reads fixed-size pages (4 KB–16 KB), so wide high-fan-out B+ trees stay very shallow (3–4 levels).
  2. All data records or row pointers live only in leaf nodes; internal nodes hold only routing keys and child pointers, maximizing fan-out.
  3. Leaf nodes are linked in a doubly linked list, making range scans (`BETWEEN`, `ORDER BY`, `<`, `>`) fast without re-traversing.
  4. Hash indexes only accelerate exact equality lookups (`=`) and cannot efficiently handle range or prefix queries.
- **Student answer:**
  > Databases use B+ trees mostly because hash indexes are slower for exact equality checks and B+ trees store all the actual rows inside every internal node so you can jump straight to the root.
- **Why Missed Key Concept:** Factually wrong on both core points (claims hash indexes are slower for exact equality and claims internal nodes store actual rows), and misses page-aligned fan-out and linked-leaf range scans.
- **Actual `sarvam-prism` output:** `Missed Key Concept` (confidence `0.6596`) — `Complete: 0.0190`, `Partial: 0.2079`, `Missed Key Concept: 0.7731`.

#### M2 — Computer Networks (`TLS 1.3 Handshake and Security > Why Both Asymmetric and Symmetric Crypto Are Used`)
- **Source note:** `sample_notes/computer_networks_http_dns_tls.md`
- **Question:** Why does TLS 1.3 use both asymmetric cryptography and symmetric cryptography instead of using just one?
- **Expected key points:**
  1. Asymmetric cryptography (and ECDHE) is used during the handshake to authenticate the server and derive a shared secret over an untrusted network.
  2. Ephemeral Diffie-Hellman (ECDHE) provides forward secrecy so a compromised long-term private key cannot decrypt past sessions.
  3. Symmetric authenticated encryption (AES-GCM or ChaCha20-Poly1305) encrypts bulk application data because it is much faster than asymmetric math.
- **Student answer:**
  > They use two types mainly as a backup in case one algorithm gets blocked by a firewall, so the browser sends all web page data with RSA encryption directly.
- **Why Missed Key Concept:** Completely misses handshake authentication/key exchange, forward secrecy, and bulk-data performance; falsely claims RSA encrypts all web page data directly and that dual crypto is a firewall fallback.
- **Actual `sarvam-prism` output:** `Missed Key Concept` (confidence `0.9554`) — `Complete: 0.0116`, `Partial: 0.0181`, `Missed Key Concept: 0.9703`.

---

## Integration Notes for Phase 3 (`sarvam_client.py`)
- Send only the relevant chunk text (`note_section`), not the whole Markdown file, to keep latency and tokens low (here the full ~1-page note was passed and all 6 calls still finished in ~9 s total).
- Keep `criteria` descriptions concrete and mention approximate key-point ratios — this produced well-separated probabilities across all 3 classes.
- Always treat `sarvam-prism` as non-blocking: if it errors or times out, still return the `sarvam-105b-conversations` feedback and follow-up question (`AGENTS.md` §7).
