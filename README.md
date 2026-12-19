# Parcel Tracking System

## Hệ thống theo dõi bưu gửi và sự kiện hành trình theo thời gian thực (**Real-time Parcel Tracking**), thiết kế theo kiến trúc hướng sự kiện (Event-Driven Microservices). Hệ thống hỗ trợ xác thực JWT, lưu trữ lịch sử trạng thái với PostgreSQL, truyền thông điệp bất đồng bộ qua RabbitMQ và đẩy cập nhật trực tiếp xuống trình duyệt qua SignalR.

## 1. Kiến trúc hệ thống

```text
[ React Frontend (5173) ]
       │         ▲
  REST │         │ SignalR (WebSocket / _connection.json)
 (JWT) ▼         │
[ TrackingService (5066) ] ──(publish)──► [ RabbitMQ (5672) ] ──(consume)──► [ NotificationService (5229) ]
       │
       ▼
[ PostgreSQL: tracking_db (5432) ]
Service Vai trò chính Công nghệ Port mặc định Frontend Giao diện tra cứu, tạo bưu gửi, cập nhật trạng thái (Operator) & theo dõi timeline realtimeReact + Vite5173TrackingServiceXác thực JWT, quản lý bưu gửi & lịch sử sự kiện, publish domain eventsASP.NET Core / EF Core5066NotificationServiceConsume sự kiện từ RabbitMQ & broadcast tới SignalR Hub theo trackingCodeASP.NET Core / SignalR5229PostgreSQLLưu trữ bảng Shipments và ShipmentEvents (tracking_db)PostgreSQL5432RabbitMQMessage broker trung gian giữa TrackingService và NotificationServiceRabbitMQ56722. Cấu trúc thư mụcParcelTrackingSystem/
├── frontend/                   # React SPA (Live API mode)
│   └── src/
│       └── App.jsx             # Tra cứu, JWT auth, chuẩn hóa history & SignalR client
├── TrackingService/            # Core API service
│   ├── Contracts/              # Request/Response & event contracts
│   ├── Data/                   # DbContext & EF Core Migrations
│   ├── Messaging/              # RabbitMQ event publisher
│   └── Models/                 # Domain entities (Shipment, ShipmentEvent)
├── NotificationService/        # Realtime notification service
│   ├── RealTime/               # SignalR Hub
│   ├── Services/               # Broadcast helpers
│   └── Workers/                # RabbitMQ background consumers
└── README.md
3. Cài đặt & Khởi chạy (Local / Live API)Yêu cầu môi trường.NET SDK (phiên bản khớp với file .csproj của TrackingService và NotificationService)Node.js 18+ và npmPostgreSQL (đã tạo database tracking_db)RabbitMQ đang chạy ở cổng 5672Bước 1: Khởi chạy hạ tầng dữ liệuĐảm bảo container hoặc service PostgreSQL (tracking_db, port 5432) và RabbitMQ (port 5672) đã sẵn sàng.Bước 2: Chạy Backend ServicesMở 2 terminal riêng tại thư mục gốc của dự án:Bash# Terminal 1: TrackingService
dotnet run --project TrackingService

# Terminal 2: NotificationService
dotnet run --project NotificationService
Lưu ý: Kiểm tra appsettings.json hoặc biến môi trường để đảm bảo chuỗi kết nối PostgreSQL, RabbitMQ host và JWT secret đồng nhất giữa các service.Bước 3: Chạy FrontendMở terminal thứ 3:Bashcd frontend
npm install
npm run dev
Truy cập giao diện tại http://localhost:5173.4. API Endpoints & Contract chínhTất cả các endpoint nghiệp vụ (ngoài /auth/login) yêu cầu header Authorization: Bearer <JWT_TOKEN>.MethodEndpointMô tảPOST/auth/loginĐăng nhập tài khoản (ví dụ operator), trả JWT Bearer tokenGET/shipments/{trackingCode}Lấy thông tin & trạng thái hiện tại của bưu gửi (404 nếu không tồn tại)GET/shipments/{trackingCode}/historyLấy lịch sử sự kiện hành trình (object bọc mảng history)POST/shipments/{trackingCode}/eventsGhi nhận sự kiện / chuyển trạng thái mới (400 nếu vi phạm rule nghiệp vụ)Ví dụ response GET /shipments/{trackingCode}/history{
  "trackingCode": "TRK-20261219-EE5C86",
  "sender": "Kho Cao Bằng",
  "receiver": "Lê Thu Hà - Ba Đình, Hà Nội",
  "location": "Bưu cục trung tâm tỉnh Thái Nguyên",
  "status": "Delivered",
  "timestamp": "2026-12-19T01:10:25.398951Z",
  "history": [
    {
      "id": "e26cd061-86c0-458c-9707-a9a477409aa4",
      "trackingCode": "TRK-20261219-EE5C86",
      "status": "Created",
      "location": "Bưu cục trung tâm Cao Bằng",
      "note": "Khởi tạo bưu gửi",
      "timestamp": "2026-12-19T00:00:00Z"
    }
  ]
}
5. Quy tắc nghiệp vụ & Kiểm thử nhanhState Machine RulesVòng đời tiêu chuẩn: Created → InTransit ↔ AtHub → Delivered (hoặc Failed).Terminal states: Các đơn đã ở trạng thái Delivered hoặc Failed không được phép chuyển trạng thái tiếp (API trả 400 Bad Request).Checklist nghiệm thu (Smoke Test)Auth & Tra cứu: Đăng nhập operator, tra cứu mã hợp lệ → HTTP 200, hiển thị đầy đủ thông tin người gửi/nhận và timeline sự kiện.Realtime SignalR: Mở một mã đang hoạt động (Created / InTransit / AtHub), cập nhật trạng thái từ form Cập nhật trạng thái → khung Sự kiện Real-time và Lịch sử hành trình tự động cập nhật không cần reload trang.Edge cases:Tra cứu mã chưa tồn tại → trả 404 Not Found và hiển thị thông báo trên UI.Cố gắng cập nhật mã đã Delivered / Failed → backend chặn và trả 400 Bad Request.6. Xử lý sự cố thường gặp (Troubleshooting)HTTP 200 ở /history nhưng giao diện không hiện sự kiện: Đảm bảo frontend parse đúng mảng histData.history thay vì đọc trực tiếp histData hoặc histData.events.Không nhận được cập nhật Realtime: Kiểm tra NotificationService (5229) đã chạy, RabbitMQ (5672) đã kết nối, và client đã subscribe đúng group theo trackingCode.HTTP 401 Unauthorized: Token JWT hết hạn hoặc chưa đăng nhập lại qua POST /auth/login.
Nếu bạn có thêm `docker-compose.yml` trong repo, bảo mình để mình bổ sung thêm mục **Chạy bằng
```
