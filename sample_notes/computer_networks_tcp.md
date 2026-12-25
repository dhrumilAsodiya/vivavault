# Computer Networks: TCP Fundamentals

Transmission Control Protocol (TCP) is a connection-oriented, byte-stream transport-layer protocol that delivers reliable, ordered, error-checked data between applications over an unreliable IP network.

## Three-Way Handshake

Before sending application data, TCP establishes a full-duplex connection and synchronizes initial sequence numbers (ISNs) using a three-way handshake:

1. **SYN:** The client picks a random ISN `x` and sends a segment with `SYN=1, seq=x`.
2. **SYN-ACK:** The server allocates connection buffers, picks its own ISN `y`, and replies with `SYN=1, ACK=1, seq=y, ack=x+1`.
3. **ACK:** The client confirms with `ACK=1, seq=x+1, ack=y+1`. At this point, the connection is `ESTABLISHED` and data can flow both ways.

Random ISNs prevent delayed duplicate segments from an older connection on the same port tuple from corrupting a new session.

## Reliability and Ordering

IP packets can be dropped, duplicated, or delivered out of order. TCP hides this from the application using:

- **Sequence numbers:** Every byte sent is numbered so the receiver can reorder out-of-order segments and discard duplicates.
- **Cumulative ACKs:** An acknowledgment number `N` tells the sender that every byte strictly before `N` has been received cleanly.
- **Checksums:** Detect bit corruption in the TCP header and payload.
- **Retransmission:** If the sender does not receive an ACK before the **Retransmission Timeout (RTO)** expires, or if it receives **three duplicate ACKs** (Fast Retransmit), it resends the missing segment.

## Flow Control vs Congestion Control

Beginners often confuse flow control and congestion control, even though both limit how fast the sender transmits.

- **Flow Control** protects the **receiver** from buffer overflow. The receiver advertises its remaining buffer space in the `rwnd` (receive window) header field on every ACK, and the sender guarantees unacknowledged data never exceeds `rwnd`.
- **Congestion Control** protects the **network** (intermediate routers) from collapsing under overload. The sender maintains a separate variable called `cwnd` (congestion window) and caps in-flight data at `min(rwnd, cwnd)`.

### AIMD and Slow Start

TCP dynamically estimates network capacity without explicit router coordination:

- **Slow Start:** Starts `cwnd` at a small value (e.g., 10 MSS) and **doubles** it every RTT (exponential growth) until it hits the slow-start threshold `ssthresh` or sees packet loss.
- **Congestion Avoidance:** Once `cwnd >= ssthresh`, TCP increases `cwnd` linearly by roughly 1 MSS per RTT (**Additive Increase**).
- **Packet Loss Response:** On a **3-duplicate-ACK** event (mild congestion), Fast Recovery halves `cwnd` (**Multiplicative Decrease**). On a **timeout** (severe congestion), TCP sets `ssthresh = cwnd / 2` and resets `cwnd` back to 1 MSS.

## TCP vs UDP

- **TCP** provides connection setup, reliability, ordered delivery, flow control, and congestion control—ideal for HTTP/HTTPS, SSH, email, and file transfers.
- **UDP** is connectionless and lightweight with an 8-byte header and no guaranteed delivery or ordering—ideal for DNS lookups, live voice/video calls, and real-time gaming where low latency beats retransmitting stale packets.
