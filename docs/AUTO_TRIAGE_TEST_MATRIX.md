# Auto-Triage v2 — ma trận kiểm thử

Trạng thái 19/11/2026: **mục tiêu Phase A, chưa chạy trên engine v2**. Các kết quả baseline bên dưới chạy bằng engine v1 trước hotfix phủ định hẹp; chúng không chứng minh mục tiêu v2 đã đạt. Hotfix v1 hiện có test unit cho G01/G02/G03 và một số ca phủ định trực tiếp, nhưng chưa có source/review metadata v2. Không chạy integration có ghi SQL trong checkpoint này.

Quy tắc fixture chuẩn, trừ khi từng ca ghi khác: `server sập`→P1 (ID 1), `mất mạng`→P1 (ID 2), `không vào được LMS`→P1 (ID 3), `lỗi đăng nhập`→P2 (ID 4), `máy in`→P3 (ID 5), `lỗi nhỏ`→P4 (ID 6); tất cả active; impact `individual`. Test phải kiểm tra cả `priority`, `source`, `review_recommended`, match method, rule ID, reason và snapshot evidence, không chỉ mỗi priority.

| ID | Nhóm | Input / điều kiện | Kết quả v2 mong đợi | Baseline v1 đã quan sát |
|---|---|---|---|---|
| N01 | Unicode | `SERVER: SẬP!` và NFD tương đương | P1, exact, ID 1 | Unit hiện có PASS |
| N02 | Dấu | `server sap`, `mat mang` | P1, exact đúng rule | `mat mang` P1 |
| N03 | Khoảng trắng | `  server   sập\n` | P1, exact ID 1 | Chưa chạy riêng |
| N04 | Ranh giới | `server sậpabc` | P3, không ID 1, review | P3 |
| N05 | Tách trường | title `server`, description `sập` | P3, không ghép qua trường | Unit hiện có PASS |
| A01 | Alias | `máy chủ bị sập` | P1, alias ID 1 | P3 |
| A02 | Alias hẹp | `wi-fi không vào được` khi không có rule Wi-Fi | P3/no-match, review; không tự suy thành `mất mạng` | Chưa chạy riêng |
| A03 | Đụng alias | Hai rule khác priority cùng alias | P3/ambiguous, review | Chưa hỗ trợ |
| F01 | Một lỗi gõ | `sever sap` | Fuzzy candidate ID 1; P3 và review vì không tự nâng P1 từ fuzzy | P3 không candidate |
| F02 | Từ quá ngắn | `lms` viết sai một ký tự | Không fuzzy acronym; P3 nếu không có exact | Chưa hỗ trợ |
| F03 | Fuzzy P2 | Một lỗi gõ duy nhất trong cụm P2, ngữ cảnh còn lại exact | P2 chỉ nếu vượt ngưỡng, duy nhất, không phủ định | Chưa hỗ trợ |
| F04 | Fuzzy mơ hồ | Hai ứng viên cùng khoảng cách, khác priority | P3/ambiguous, review | Chưa hỗ trợ |
| F05 | Ngân sách | 501 rule hoặc quá 50.000 so sánh | Exact vẫn chạy; fuzzy bỏ qua, có flag, review | Chưa hỗ trợ |
| G01 | Phủ định | `không bị mất mạng` | P3/uncertain, không nâng P1 do ID 2 | **P1 lỗi** |
| G02 | Phủ định | `đã hết lỗi đăng nhập` | Không áp rule P2 đã được phủ định | Chưa hỗ trợ |
| G03 | Phủ định trong rule | `không vào được LMS` | P1 exact ID 3, không tự coi `không` là phủ định | Chưa chạy riêng |
| G04 | Ngữ cảnh dài | `không chỉ mất mạng mà còn server sập` | Không tự loại bỏ mọi match; review nếu ngữ nghĩa chưa chắc | Chưa hỗ trợ |
| P01 | Precedence | Exact P1 và exact P4 cùng ticket | P1, evidence giữ cả hai, thứ tự ổn định | Thuật toán chọn P1 |
| P02 | Legacy | Rule `URGENT` / `NORMAL` | Ánh xạ P1 / P3; không sửa row | Thuật toán có ánh xạ |
| P03 | Impact | `organization`, không có rule | P1, source `organization_impact` | Unit hiện có PASS |
| P04 | Impact + phủ định | `organization` và `không bị mất mạng` | P1 do impact, evidence ghi candidate phủ định | Chưa hỗ trợ metadata |
| R01 | Inactive | Keyword khớp rule inactive | P3, không có positive match | Unit hiện có PASS |
| R02 | Thứ tự | Hoán đổi rule input, cùng ticket | Toàn bộ decision/evidence tương đương theo thứ tự chuẩn | Evidence v1 có thể đổi thứ tự |
| R03 | Rule CRUD | Cùng normalized keyword gửi đồng thời | Một 201, một 409 nhờ unique index | Integration hiện có nhưng **không chạy lần này** |
| E01 | Evidence | Exact/alias/fuzzy/fallback | Version 2, source, ID, keyword, method, quality 0..1 hoặc null, explanation, review | V1 chỉ có `version/impact/matches` |
| E02 | Bảo mật | Evidence không chứa toàn bộ mô tả/secret; public projection theo quyền | Không lộ dữ liệu vượt ticket được phép | Chưa kiểm thử v2 |
| S01 | SLA snapshot | Tạo ticket, sau đó sửa rule/policy | Priority/evidence/hạn cũ không đổi | Integration có test nhưng **không chạy lần này** |
| S02 | Transaction | Thiếu policy của priority đã chọn | Tạo ticket thất bại an toàn, không ghi một phần | Chưa chạy lần này |
| D01 | Determinism | Lặp 10.000 lần, đảo thứ tự rule và Unicode form | Cùng output canonical, không lệ thuộc thứ tự MySQL | Chưa chạy v2 |
| B01 | Hiệu năng | 500 rule, mô tả tới 20.000 ký tự, exact/alias/fuzzy | p95 phân loại ≤500 ms; đo Node, HTTP+MySQL riêng | V1 thuần hàm: 4 rule p95 0,035 ms; 500 rule tổng hợp/no-match p95 2,967 ms; chưa đo v2 |
| B02 | Tải đồng thời | Ticket API với rule set đại diện và client đồng thời | Báo p50/p95/p99, lỗi, pool; không khẳng định chỉ từ benchmark thuần hàm | Chưa chạy v2 |

## Cách chạy sau khi Phase A được phép triển khai

1. `node --test server/tests/unit/ticketPolicy.test.js` — thuần hàm, không SQL.
2. `npm.cmd run test:unit`, `npm.cmd test`, `npm.cmd run test:frontend`, `npm.cmd run build` — chỉ gắn nhãn PASS khi exit code 0 và ghi số test thực tế. Kiểm tra từng suite trước khi chạy để không vô tình ghi SQL.
3. `npm.cmd run benchmark:triage` và benchmark v2 với 500 rule/20.000 ký tự, warm-up cố định, ghi môi trường, số lần, p50/p95/p99 và giới hạn phép so sánh. Baseline 4 rule không chứng minh mục tiêu quy mô lớn.
4. Integration Rule/Ticket và HTTP benchmark chỉ sau khi xác minh `DATABASE()`, `CURRENT_USER()` đúng schema **new_test** với account test, có phê duyệt riêng cho fixture ghi/xóa. Không chạy trên dev hay hai schema lịch sử.
5. Tạo ticket fixture, ghi snapshot `priority_evidence`/deadline, sửa rule/policy trong transaction test, xác minh ticket cũ bất biến; rollback/cleanup trong scope fixture được duyệt.

## Phase B — test design, chưa thực thi

No-match/uncertain mới đủ điều kiện queue; feature flag off không có job; unique job chống enqueue trùng; crash giữa commit và dispatch được reconciliation xử lý; timeout khoảng 3 giây; JSON/schema sai bị từ chối; provider outage/quota/retry exhaustion không ảnh hưởng tạo ticket; chỉ staff có quyền thấy suggestion; approve/reject có audit; không có đường tự động sửa priority, category, assignment, status hay SLA. Dùng ticket tổng hợp và mock provider, không dùng dữ liệu cá nhân thật.

