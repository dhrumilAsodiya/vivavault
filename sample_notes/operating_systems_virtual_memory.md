# Operating Systems: Virtual Memory

Virtual memory is a memory management abstraction that gives every process the illusion of having its own large, contiguous address space, even when physical RAM is smaller or fragmented. It decouples logical addresses used by a program from physical frames in RAM and allows the OS to keep only actively needed pages in memory.

## Paging and Address Translation

In paging, the OS divides a process's logical address space into fixed-size **pages** and divides physical RAM into matching fixed-size **frames**.

- Each process has a **page table** that maps virtual page numbers (VPN) to physical frame numbers (PFN).
- A virtual address splits into `(VPN, offset)`. The MMU replaces the VPN with the PFN while keeping the offset unchanged.
- Page table entries also store protection and status bits: valid/invalid bit, dirty (modified) bit, and reference (accessed) bit.
- Fixed-size pages eliminate **external fragmentation**, though the final page of a segment may have **internal fragmentation**.

## Translation Lookaside Buffer (TLB)

Because the page table lives in main memory, every memory access would otherwise take two RAM trips—one to translate the address and one to read the actual data.

- The **TLB** is a small, fast hardware associative cache inside the MMU that stores recent VPN-to-PFN translations.
- On a **TLB hit**, translation happens in a single CPU cycle with no extra RAM read.
- On a **TLB miss**, the hardware or OS walks the page table, loads the entry into the TLB, and retries the access.
- **Effective Access Time (EAT)** depends heavily on the TLB hit ratio `h`: `EAT = h * (t + m) + (1 - h) * (t + 2m)`.
- On a context switch, TLB entries are either flushed or tagged with an **Address Space Identifier (ASID)** so processes do not read each other's mappings.

## Demand Paging and Page Faults

With **demand paging**, pages are loaded from disk (swap space or executable file) into RAM only when a process actually references them.

1. The CPU references a virtual address whose page table entry has its valid bit set to `0`.
2. The MMU triggers a **page fault trap** to the OS kernel.
3. The OS checks whether the access is legal (aborting on segmentation fault if invalid).
4. If legal, the OS finds a free frame (or evicts a victim page if RAM is full), schedules disk I/O to load the missing page, updates the page table entry to valid, and restarts the faulting instruction.

## Page Replacement and Thrashing

When physical RAM is full and a page fault occurs, the OS must pick a victim frame to evict.

- **Optimal (Belady's algorithm)** evicts the page that will not be used for the longest time in the future; it is impossible to implement online but serves as a benchmark.
- **FIFO** evicts the oldest loaded page, which is simple but suffers from **Belady's Anomaly** (giving a process more frames can paradoxically increase page faults).
- **LRU (Least Recently Used)** approximates Optimal using past access history and avoids Belady's Anomaly because it is a stack algorithm.
- If a process does not hold its **working set** of active pages in RAM, it spends more time swapping pages than executing instructions. This collapse in CPU utilization is called **thrashing**, typically solved by reducing the degree of multiprogramming or allocating frames proportionally to working-set size.
