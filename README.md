ParcelTrackingSystem

Hệ thống theo dõi hành trình bưu gửi được xây dựng theo kiến trúc microservices bằng .NET. Dự án minh họa quy trình tạo bưu gửi, kiểm soát vòng đời trạng thái, lưu trữ lịch sử, truyền sự kiện bất đồng bộ và thông báo thời gian thực qua WebSocket.

## Mục lục

- [Kiến trúc hệ thống](#kiến-trúc-hệ-thống)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Cấu trúc dự án](#cấu-trúc-dự-án)
- [Luồng xử lý bưu gửi](#luồng-xử-lý-bưu-gửi)
- [Danh sách API](#danh-sách-api)
- [WebSocket](#websocket)
- [Chạy dự án](#chạy-dự-án)
- [Kiểm thử](#kiểm-thử)
- [Tiến độ phát triển](#tiến-độ-phát-triển)

## Kiến trúc hệ thống

```text
Client / test-api.http
        |
        | HTTP
        v
TrackingService ----------------> PostgreSQL
        |
        | ShipmentStatusChangedEvent
        v
      RabbitMQ
        |
        v
NotificationService
        |
        +--> NotificationStore
        |
        +--> WebSocket Clients
```

| Thành phần            | Vai trò                                                                                             |
| :-------------------- | :-------------------------------------------------------------------------------------------------- |
| `TrackingService`     | Cung cấp API tạo bưu gửi, cập nhật trạng thái, truy vấn bưu gửi và lịch sử.                         |
| `NotificationService` | Tiêu thụ sự kiện RabbitMQ, lưu thông báo trong bộ nhớ và phát dữ liệu thời gian thực qua WebSocket. |
| `PostgreSQL`          | Lưu thông tin bưu gửi và toàn bộ sự kiện hành trình.                                                |
| `RabbitMQ`            | Đóng vai trò message broker truyền sự kiện thay đổi trạng thái giữa hai service.                    |
| `test-api.http`       | Bộ kịch bản kiểm thử HTTP trực tiếp từ IDE hoặc editor.                                             |
| `ws-test.html`        | Trang kiểm thử kết nối WebSocket trên trình duyệt.                                                  |

## Công nghệ sử dụng

| Nhóm                     | Công nghệ                             | Phiên bản             |
| :----------------------- | :------------------------------------ | :-------------------- |
| Runtime                  | .NET / ASP.NET Core Minimal API       | `net10.0`             |
| Cơ sở dữ liệu            | PostgreSQL                            | `15-alpine`           |
| ORM                      | Entity Framework Core                 | `10.0.4`              |
| PostgreSQL provider      | Npgsql.EntityFrameworkCore.PostgreSQL | `10.0.2`              |
| Message broker           | RabbitMQ                              | `3-management-alpine` |
| RabbitMQ client          | RabbitMQ.Client                       | `7.2.2`               |
| Thông báo thời gian thực | WebSocket                             | ASP.NET Core          |

## Cấu trúc dự án

```text
ParcelTrackingSystem/
├── TrackingService/
│   ├── Contracts/
│   ├── Data/
│   ├── Messaging/
│   ├── Migrations/
│   ├── Models/
│   └── Program.cs
├── NotificationService/
│   ├── RealTime/
│   ├── Services/
│   ├── Workers/
│   └── Program.cs
├── docker-compose.yml
├── test-api.http
└── ws-test.html
```

## Luồng xử lý bưu gửi

### Quy tắc trạng thái

| Trạng thái hiện tại | Trạng thái kế tiếp hợp lệ          |
| :------------------ | :--------------------------------- |
| `Created`           | `InTransit`, `AtHub`, `Failed`     |
| `InTransit`         | `AtHub`, `Delivered`, `Failed`     |
| `AtHub`             | `InTransit`, `Delivered`, `Failed` |
| `Failed`            | `InTransit`, `AtHub`               |
| `Delivered`         | Không có — trạng thái kết thúc     |

Luồng chuẩn được hệ thống khuyến nghị:

```text
Created -> InTransit -> AtHub -> Delivered
```

Các chuyển đổi không hợp lệ, cập nhật lại trạng thái bằng chính trạng thái hiện tại hoặc mọi thay đổi sau `Delivered` đều bị từ chối bằng `400 Bad Request`.

### Định dạng mã vận đơn

Mã vận đơn được sinh tự động theo cấu trúc sau:

```text
TRK-YYYYMMDD-XXXXXX
```

Ví dụ:

```text
TRK-20261212-74253E
```

## Danh sách API

### TrackingService

Mặc định chạy tại `http://localhost:5066`.

| Phương thức | Endpoint                            | Mô tả                          | Phản hồi                                         |
| :---------- | :---------------------------------- | :----------------------------- | :----------------------------------------------- |
| `POST`      | `/shipments`                        | Tạo bưu gửi mới                | `201 Created`                                    |
| `GET`       | `/shipments/{trackingCode}`         | Xem thông tin bưu gửi          | `200 OK` hoặc `404 Not Found`                    |
| `POST`      | `/shipments/{trackingCode}/events`  | Cập nhật trạng thái và lịch sử | `200 OK`, `400 Bad Request` hoặc `404 Not Found` |
| `GET`       | `/shipments/{trackingCode}/history` | Xem toàn bộ lịch sử hành trình | `200 OK` hoặc `404 Not Found`                    |

### NotificationService

Mặc định chạy tại `http://localhost:5229`.

| Phương thức | Endpoint                        | Mô tả                         | Phản hồi |
| :---------- | :------------------------------ | :---------------------------- | :------- |
| `GET`       | `/notifications`                | Lấy toàn bộ thông báo         | `200 OK` |
| `GET`       | `/notifications/{trackingCode}` | Lấy thông báo theo mã vận đơn | `200 OK` |

### Ví dụ tạo bưu gửi

```http
POST http://localhost:5066/shipments
Content-Type: application/json

{
  "sender": "Hoàng Đức Doanh",
  "receiver": "Nguyễn Minh Anh",
  "location": "Thái Nguyên"
}
```

### Ví dụ cập nhật trạng thái

```http
POST http://localhost:5066/shipments/TRK-20261212-74253E/events
Content-Type: application/json

{
  "status": "InTransit",
  "location": "Bưu cục trung tâm Thái Nguyên",
  "note": "Bắt đầu vận chuyển"
}
```

## WebSocket

| Loại kết nối    | Endpoint                                      |
| :-------------- | :-------------------------------------------- |
| Theo mã vận đơn | `ws://localhost:5229/ws/track/{trackingCode}` |
| Tất cả bưu gửi  | `ws://localhost:5229/ws/track`                |

`TrackingWebSocketManager` quản lý các kết nối đang mở, hỗ trợ phân biệt người nhận theo từng mã vận đơn hoặc phát thông báo cho kênh chung.

## Chạy dự án

### Bước 1: Khởi chạy hạ tầng dữ liệu

Đảm bảo container hoặc service **PostgreSQL** (`tracking_db`, port `5432`) và **RabbitMQ** (port `5672`) đã sẵn sàng.

Khởi động hạ tầng bằng Docker Compose:

```bash
docker compose up -d
```

| Dịch vụ             | Địa chỉ                  | Thông tin đăng nhập                          |
| :------------------ | :----------------------- | :------------------------------------------- |
| PostgreSQL          | `localhost:5432`         | `user` / `password` / database `tracking_db` |
| RabbitMQ AMQP       | `localhost:5672`         | `guest` / `guest`                            |
| RabbitMQ Management | `http://localhost:15672` | `guest` / `guest`                            |

### Bước 2: Chạy Backend Services

Mở 2 terminal riêng tại thư mục gốc của dự án:

```bash
# Terminal 1: TrackingService
dotnet run --project TrackingService

# Terminal 2: NotificationService
dotnet run --project NotificationService
```

### Bước 3: Chạy Frontend

Mở terminal thứ 3:

```bash
cd frontend
npm install
npm run dev
```

Truy cập giao diện tại `http://localhost:5173`.

## Kiểm thử

### Kiểm thử HTTP

Mở `test-api.http` và chạy tuần tự các request sau:

| Bước | Thao tác                                 | Kết quả mong đợi                   |
| :--: | :--------------------------------------- | :--------------------------------- |
|  1   | Tạo bưu gửi mới                          | `201 Created`                      |
|  2   | Sao chép `trackingCode` vào biến `@code` | Request tiếp theo trỏ đúng bưu gửi |
|  3   | Chuyển `Created -> InTransit`            | `200 OK`                           |
|  4   | Chuyển `InTransit -> AtHub`              | `200 OK`                           |
|  5   | Chuyển `AtHub -> Delivered`              | `200 OK`                           |
|  6   | Xem lịch sử bưu gửi                      | Danh sách sự kiện đầy đủ           |
|  7   | Cập nhật sau `Delivered`                 | `400 Bad Request`                  |
|  8   | Gửi chuyển trạng thái sai quy tắc        | `400 Bad Request`                  |

### Kiểm thử WebSocket

1. Mở `ws-test.html` trong trình duyệt.
2. Nhập mã vận đơn hoặc để trống để nghe kênh tổng.
3. Chọn **Kết nối** và giữ kết nối đang mở.
4. Cập nhật `@code` trong `test-api.http`.
5. Gửi các request chuyển trạng thái hợp lệ.
6. Xác nhận trình duyệt nhận payload với các trường:

| Trường           | Nội dung                             |
| :--------------- | :----------------------------------- |
| `trackingCode`   | Mã vận đơn                           |
| `previousStatus` | Trạng thái trước khi chuyển          |
| `status`         | Trạng thái mới                       |
| `location`       | Địa điểm cập nhật                    |
| `note`           | Ghi chú hành trình                   |
| `timestamp`      | Thời điểm sự kiện                    |
| `notifiedAt`     | Thời điểm notification được ghi nhận |

## Tiến độ phát triển

| Giai đoạn | Nội dung chính                                                                                                                                                             | Trạng thái      |
| :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------- |
| Tuần 1    | Phân tích yêu cầu bài toán, thiết kế kiến trúc Event-Driven Microservices, sơ đồ CSDL (`Shipments`, `ShipmentEvents`) và API contract                                      | Hoàn thành      |
| Tuần 2    | Dựng hạ tầng dữ liệu (PostgreSQL `tracking_db`, RabbitMQ), khởi tạo solution `TrackingService` và cấu hình EF Core Migrations                                              | Hoàn thành      |
| Tuần 3    | Xây dựng API cốt lõi trên `TrackingService`: tạo bưu gửi, tra cứu hành trình, xác thực JWT Bearer (`operator`) và state machine chặn cập nhật sau `Delivered`/`Failed`     | Hoàn thành      |
| Tuần 4    | Xây dựng `NotificationService` (RabbitMQ consumer, SignalR Hub) và tích hợp publish/consume sự kiện bất đồng bộ giữa hai service                                           | Hoàn thành      |
| Tuần 5    | Kết nối `Frontend` chế độ Live API (`5173`), xử lý parse lịch sử sự kiện từ `/history`, kiểm thử end-to-end luồng Auth + REST + SignalR realtime và hoàn thiện `README.md` | Hoàn thành      |
| Tuần 6    | Đóng gói toàn bộ hệ thống bằng `docker-compose.yml`, chuẩn hóa cấu hình biến môi trường (`.env`) và logging                                                                | Đang triển khai |
| Tuần 7    | Hardening & Testing: viết unit/integration test cho state machine, kiểm tra validation đầu vào và xử lý lỗi tập trung                                                      | Kế hoạch        |
| Tuần 8    | Hoàn thiện UX trên Frontend: phân trang/lọc danh sách đơn, cải thiện trạng thái kết nối lại SignalR và mở rộng phân quyền (`user`/`operator`)                              | Kế hoạch        |
| Tuần 9    | Kiểm thử tổng thể, quay video/chụp ảnh demo end-to-end, hoàn thiện báo cáo và slide bảo vệ dự án                                                                           | Kế hoạch        |
