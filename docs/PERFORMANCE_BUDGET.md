# Performance budget 2.0

Targets của owner, **chưa đo/không phải PASS**. VM mục tiêu 2 vCPU/1 GB RAM/2 GiB swap; không LLM local.

| Chỉ tiêu | Target | Điều kiện phải ghi |
|---|---|---|
| API reads/writes | P95 <300/<500 ms | route, dataset, DB, concurrency, warmup, lỗi/429 |
| LCP | ≤2,5 s | production artifact local, device/network/CPU, viewport/cache |
| Backend RSS | hướng tới <200 MiB | process idle/load, sample interval; không trộn Vite/tests |
| VM RAM available | hướng tới >150 MiB | chỉ đo VM khi authorized; không suy từ Windows |
| Reliability | không OOM/crash/429 ngoài quota bình thường | workload/duration; không suy uptime 99% |

Lazy routes/libs; browser workers size/time/output caps và cleanup; không polling Toolbox. Session tập trung, GET in-flight dedup không cache xuyên identity, Retry-After/bounded backoff (tối đa hai retry reads), mutation không auto replay; giữ UI/session khi 429. Hidden tabs giảm/dừng polling, notification tập trung, chat cursor.

OAuth attempt quota tách session/CSRF; read/write/chat/upload/AI có budget hợp lý. Không tăng quota để che request storm. SQL pagination/aggregation/EXPLAIN khi cần, bounded pool/worker/cache/queue, tránh N+1 và storage vô hạn.

Quota source B00 hiện tại: production reads 2400/15 phút theo session user (anonymous 200), writes 180/15 phút, uploads thêm 20/15 phút, OAuth 30/15 phút theo IP. Development reads 4000/writes 1000/uploads 100/OAuth 300 trong 15 phút. Chat send guard riêng 20/phút và Gemini quota hiện có 15/10 phút/user vẫn giữ. Đây là cấu hình code local, không đã deploy/đo tải production. Toolbox không gọi tickets/categories/filter-options; notification polling tăng delay sau lỗi và tôn trọng Retry-After.

Load test chỉ local 5→10→20→50 users tổng hợp sau baseline sạch. Dừng tăng khi lỗi >1%, P95 >2× target, backend RSS >300 MiB hoặc host available <150 MiB. Ghi workload/duration/results tại checkpoint, không fake dashboard. Không load test production.
