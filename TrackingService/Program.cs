using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using TrackingService.Contracts;
using TrackingService.Data;
using TrackingService.Messaging;
using TrackingService.Models;

var builder = WebApplication.CreateBuilder(args);

var connString = builder.Configuration.GetConnectionString("Postgres")
    ?? "Host=localhost;Port=5432;Database=tracking_db;Username=user;Password=password";

builder.Services.AddDbContext<TrackingDbContext>(opt => opt.UseNpgsql(connString));

var mqHost = builder.Configuration["RabbitMq:Host"] ?? "localhost";
var mqUser = builder.Configuration["RabbitMq:User"] ?? "guest";
var mqPass = builder.Configuration["RabbitMq:Password"] ?? "guest";

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

// JWT Authentication & RBAC Authorization
var jwtSecret = builder.Configuration["Jwt:Key"] ?? "DemoJwtKey_ChangeMe_InProduction_1234567890";
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "ParcelTrackingSystem";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "ParcelTrackingClient";
var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret));

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtIssuer,
            ValidateAudience = true,
            ValidAudience = jwtAudience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = signingKey,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
            RoleClaimType = ClaimTypes.Role
        };
    });

builder.Services.AddAuthorization();

builder.Services.AddSingleton<IEventPublisher>(sp =>
{
    var logger = sp.GetRequiredService<ILogger<RabbitMqEventPublisher>>();
    return RabbitMqEventPublisher
        .CreateAsync(mqHost, mqUser, mqPass, logger)
        .GetAwaiter()
        .GetResult();
});

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<TrackingDbContext>();
    db.Database.Migrate();
}

// POST /auth/login (Tài khoản mẫu: operator/123456 -> Operator, customer/123456 -> Customer)
app.MapPost("/auth/login", (LoginRequest req) =>
{
    var user = req.Username?.Trim().ToLowerInvariant();
    var pass = req.Password ?? string.Empty;

    string? role = (user, pass) switch
    {
        ("operator", "123456") => "Operator",
        ("customer", "123456") => "Customer",
        _ => null
    };

    if (role is null || string.IsNullOrWhiteSpace(user))
    {
        return Results.Unauthorized();
    }

    var claims = new[]
    {
        new Claim(JwtRegisteredClaimNames.Sub, user),
        new Claim(ClaimTypes.Name, user),
        new Claim(ClaimTypes.Role, role)
    };

    var creds = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256);
    var tokenDescriptor = new JwtSecurityToken(
        issuer: jwtIssuer,
        audience: jwtAudience,
        claims: claims,
        expires: DateTime.UtcNow.AddHours(12),
        signingCredentials: creds
    );

    var token = new JwtSecurityTokenHandler().WriteToken(tokenDescriptor);
    return Results.Ok(new LoginResponse(token, role, user));
});

// POST /shipments — Chỉ Operator mới được tạo bưu gửi
app.MapPost("/shipments", async (
    CreateShipmentRequest req,
    TrackingDbContext db,
    IEventPublisher publisher,
    CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(req.Sender) ||
        string.IsNullOrWhiteSpace(req.Receiver) ||
        string.IsNullOrWhiteSpace(req.Location))
    {
        return Results.BadRequest(new { message = "Sender, Receiver và Location là bắt buộc." });
    }

    var now = DateTime.UtcNow;
    var trackingCode = $"TRK-{now:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..6].ToUpper()}";

    var shipment = new Shipment
    {
        TrackingCode = trackingCode,
        Sender = req.Sender.Trim(),
        Receiver = req.Receiver.Trim(),
        Location = req.Location.Trim(),
        Status = ShipmentStatus.Created,
        Timestamp = now
    };

    var initialEvent = new ShipmentEvent
    {
        TrackingCode = trackingCode,
        Status = ShipmentStatus.Created,
        Location = req.Location.Trim(),
        Note = "Khởi tạo bưu gửi",
        Timestamp = now
    };

    db.Shipments.Add(shipment);
    db.ShipmentEvents.Add(initialEvent);
    await db.SaveChangesAsync(ct);

    await publisher.PublishAsync(new ShipmentStatusChangedEvent(
        shipment.TrackingCode,
        shipment.Sender,
        shipment.Receiver,
        ShipmentStatus.Created,
        shipment.Status,
        shipment.Location,
        initialEvent.Note,
        now
    ), ct);

    return Results.Created($"/shipments/{trackingCode}", new ShipmentDto(
        shipment.TrackingCode,
        shipment.Sender,
        shipment.Receiver,
        shipment.Location,
        shipment.Status,
        shipment.Timestamp
    ));
}).RequireAuthorization(policy => policy.RequireRole("Operator"));

// GET /shipments/{trackingCode} — Operator & Customer đã đăng nhập đều tra cứu được
app.MapGet("/shipments/{trackingCode}", async (
    string trackingCode,
    TrackingDbContext db,
    CancellationToken ct) =>
{
    var code = trackingCode.Trim();
    var shipment = await db.Shipments
        .AsNoTracking()
        .FirstOrDefaultAsync(s => s.TrackingCode == code, ct);

    if (shipment is null)
        return Results.NotFound(new { message = "Không tìm thấy bưu gửi", trackingCode = code });

    return Results.Ok(new ShipmentDto(
        shipment.TrackingCode,
        shipment.Sender,
        shipment.Receiver,
        shipment.Location,
        shipment.Status,
        shipment.Timestamp
    ));
}).RequireAuthorization();

// POST /shipments/{trackingCode}/events — Chỉ Operator mới được cập nhật trạng thái
app.MapPost("/shipments/{trackingCode}/events", async (
    string trackingCode,
    CreateShipmentEventRequest req,
    TrackingDbContext db,
    IEventPublisher publisher,
    CancellationToken ct) =>
{
    var code = trackingCode.Trim();

    if (string.IsNullOrWhiteSpace(req.Location))
        return Results.BadRequest(new { message = "Location là bắt buộc." });

    var shipment = await db.Shipments.FirstOrDefaultAsync(s => s.TrackingCode == code, ct);
    if (shipment is null)
        return Results.NotFound(new { message = "Không tìm thấy bưu gửi", trackingCode = code });

    if (!ShipmentStateMachine.CanTransition(shipment.Status, req.Status))
    {
        return Results.BadRequest(new
        {
            message = $"Không thể chuyển trạng thái từ '{shipment.Status}' sang '{req.Status}'.",
            currentStatus = shipment.Status,
            allowedNextStatuses = ShipmentStateMachine.GetAllowedTransitionsText(shipment.Status)
        });
    }

    var previousStatus = shipment.Status;
    var now = DateTime.UtcNow;

    var evt = new ShipmentEvent
    {
        TrackingCode = code,
        Status = req.Status,
        Location = req.Location.Trim(),
        Note = req.Note?.Trim(),
        Timestamp = now
    };

    shipment.Status = req.Status;
    shipment.Location = req.Location.Trim();
    shipment.Timestamp = now;

    db.ShipmentEvents.Add(evt);
    await db.SaveChangesAsync(ct);

    if (previousStatus != req.Status)
    {
        await publisher.PublishAsync(new ShipmentStatusChangedEvent(
            shipment.TrackingCode,
            shipment.Sender,
            shipment.Receiver,
            previousStatus,
            shipment.Status,
            shipment.Location,
            evt.Note,
            now
        ), ct);
    }

    return Results.Ok(new ShipmentDto(
        shipment.TrackingCode,
        shipment.Sender,
        shipment.Receiver,
        shipment.Location,
        shipment.Status,
        shipment.Timestamp
    ));
}).RequireAuthorization(policy => policy.RequireRole("Operator"));

// GET /shipments/{trackingCode}/history — Operator & Customer đã đăng nhập đều xem được lịch sử
app.MapGet("/shipments/{trackingCode}/history", async (
    string trackingCode,
    TrackingDbContext db,
    CancellationToken ct) =>
{
    var code = trackingCode.Trim();
    var shipment = await db.Shipments
        .AsNoTracking()
        .FirstOrDefaultAsync(s => s.TrackingCode == code, ct);

    if (shipment is null)
        return Results.NotFound(new { message = "Không tìm thấy bưu gửi", trackingCode = code });

    var events = await db.ShipmentEvents
        .AsNoTracking()
        .Where(e => e.TrackingCode == code)
        .OrderBy(e => e.Timestamp)
        .Select(e => new ShipmentEventDto(e.Id, e.TrackingCode, e.Status, e.Location, e.Note, e.Timestamp))
        .ToListAsync(ct);

    return Results.Ok(new ShipmentHistoryDto(
        shipment.TrackingCode,
        shipment.Sender,
        shipment.Receiver,
        shipment.Location,
        shipment.Status,
        shipment.Timestamp,
        events
    ));
}).RequireAuthorization();

app.Run();

public sealed record LoginRequest(string? Username, string? Password);
public sealed record LoginResponse(string Token, string Role, string Username);