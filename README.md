## Tài liệu tiến độ phát triển dự án ParcelTrackingSystem (Tuần 1 – Tuần 4)

### Tuần 1: Khởi tạo kiến trúc hệ thống, cơ sở dữ liệu & CRUD bưu gửi cơ bản

- **Tổ chức dịch vụ & cấu trúc dự án:**
  - Khởi tạo kiến trúc phân tách dịch vụ gồm `TrackingService` (xử lý nghiệp vụ tạo đơn, chuyển trạng thái, truy vấn lịch sử) và `NotificationService` (tiếp nhận và phát thông báo cập nhật trạng thái).
  - Thiết lập kết nối cơ sở dữ liệu quan hệ **PostgreSQL** để lưu trữ thông tin bưu gửi và lịch sử thay đổi trạng thái.
- **Mô hình dữ liệu cốt lõi:**
  - Định nghĩa bưu gửi với mã vận đơn định dạng `TRK-YYYYMMDD-XXXXXX` (ví dụ `TRK-20261212-74253E`), thông tin người gửi (`sender`), người nhận (`receiver`), địa điểm (`location`), trạng thái hiện tại (`status`) và mốc thời gian (`timestamp`).
  - Lưu vết từng lần cập nhật hành trình để phục vụ truy xuất lịch sử xuyên suốt vòng đời đơn hàng.
- **API & kiểm thử ban đầu:**
  - Xây dựng endpoint tạo bưu gửi mới `POST /shipments` (trả `201 Created` kèm thông tin bưu gửi và trạng thái khởi tạo `Created`) cùng các endpoint truy vấn lịch sử `GET /shipments/{code}/history` và thông báo `GET /notifications`.
  - Tạo file `test-api.http` để chuẩn hóa các kịch bản gọi API trực tiếp từ IDE/editor.

---

### Tuần 2: Quy tắc chuyển trạng thái (State Machine) & tích hợp RabbitMQ

- **Kiểm soát luồng chuyển trạng thái (State Machine):**
  - Định nghĩa các trạng thái vòng đời bưu gửi (`Created` -> `InTransit` -> `AtHub` -> `Delivered`, cùng các nhánh kiểm soát trạng thái kết thúc/sai quy tắc).
  - Chặn các chuyển đổi không hợp lệ—như cập nhật trạng thái sau khi đã `Delivered`, nhảy bước hoặc quay ngược trạng thái trái quy tắc—và trả về `400 Bad Request` kèm lý do từ chối.
- **Giao tiếp bất đồng bộ qua RabbitMQ:**
  - Khi `TrackingService` cập nhật trạng thái thành công vào PostgreSQL, hệ thống publish sự kiện chuyển trạng thái lên **RabbitMQ** thay vì gắn chặt trực tiếp vào luồng HTTP phản hồi client.
  - Phía `NotificationService`, triển khai consumer lắng nghe hàng đợi từ RabbitMQ để xử lý sự kiện bất đồng bộ và lưu/cập nhật thông báo.

---

### Tuần 3: Siết chặt độ tin cậy luồng sự kiện, retry & kiểm thử nghiệp vụ

- **Độ tin cậy & xử lý lỗi:**
  - Củng cố logic kiểm tra chuyển trạng thái nghiêm ngặt ở tầng nghiệp vụ và bổ sung cơ chế retry khi xử lý sự kiện qua RabbitMQ để hạn chế mất hoặc kẹt event khi có lỗi tạm thời.
  - Rà soát tính nhất quán giữa dữ liệu bưu gửi/lịch sử trong PostgreSQL, thông điệp trên RabbitMQ và dữ liệu hiển thị ở `NotificationService`.
- **Kiểm thử chuỗi nghiệp vụ & đồng bộ biến test:**
  - Kiểm thử đầy đủ chuỗi gọi API trong `test-api.http` (tạo đơn -> chuyển trạng thái hợp lệ -> cố tình gửi các ca sai trạng thái để xác nhận `400 Bad Request` -> xem lịch sử và danh sách thông báo).
  - Làm rõ cơ chế `trackingCode` do hệ thống sinh tự động ở `POST /shipments` và cách cập nhật biến `@code` để các request phía sau trỏ đúng bưu gửi vừa tạo.

---

### Tuần 4: Thông báo thời gian thực qua WebSocket, kiểm thử E2E & chốt mốc `week-4`

- **Kiến trúc real-time & quản lý kết nối:**
  - `TrackingService` (`http://localhost:5066`): Nhận request tạo/cập nhật trạng thái, xác thực state machine, lưu PostgreSQL và publish event lên RabbitMQ.
  - `RabbitMQ`: Vận chuyển event chuyển trạng thái từ `TrackingService` tới consumer của `NotificationService`.
  - `NotificationService` (`http://localhost:5229`):
    - `ShipmentEventConsumer` tiêu thụ event từ RabbitMQ và chuyển tiếp sang tầng quản lý WebSocket.
    - `TrackingWebSocketManager` duy trì các kết nối client đang mở thông qua `ConcurrentDictionary`, hỗ trợ đăng ký theo từng `trackingCode` (`ws://localhost:5229/ws/track/{trackingCode}`) hoặc nghe toàn bộ kênh (`ws://localhost:5229/ws/track`).
- **Công cụ & quy trình kiểm thử End-to-End:**
  - Sử dụng `ws-test.html` (và `ws-multi-test.mjs` cho kịch bản nhiều client) kết hợp với `test-api.http`:
    1. Gửi `POST /shipments` (`201 Created`) để lấy `trackingCode` thật do server sinh ra (ví dụ `TRK-20261212-74253E`, trạng thái `Created`).
    2. Dán `trackingCode` vào ô nhập trên `ws-test.html`, bấm **Kết nối** (giữ nguyên kết nối mở) và cập nhật `@code` trong `test-api.http`.
    3. Gửi lần lượt các request chuyển trạng thái hợp lệ (`Created -> InTransit`, `InTransit -> AtHub`, `AtHub -> Delivered`), xác nhận mỗi request trả `200 OK` và trình duyệt nhận đầy đủ payload JSON (`trackingCode`, `previousStatus`, `status`, `location`, `note`, `timestamp`, `notifiedAt`).
    4. Chạy các ca lỗi (`400 Bad Request`) sau khi đã `Delivered` hoặc sai thứ tự state machine để xác nhận hệ thống chặn đúng và không phát event lỗi ra WebSocket; đối chiếu lại `GET /shipments/{code}/history` và `GET /notifications`.
- **Quản lý mã nguồn:**
  - Hoàn tất kiểm thử E2E, cập nhật tài liệu luồng làm việc và gắn tag `week-4` trên nhánh `main`.
