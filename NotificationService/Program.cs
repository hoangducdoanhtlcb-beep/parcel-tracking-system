using System.Net.WebSockets;
using NotificationService.RealTime;
using NotificationService.Services;
using NotificationService.Workers;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<NotificationStore>();
builder.Services.AddSingleton<TrackingWebSocketManager>();
builder.Services.AddHostedService<ShipmentEventConsumer>();

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

app.UseCors();
app.UseWebSockets();

app.MapGet("/notifications", (NotificationStore store) => Results.Ok(store.GetAll()));

app.MapGet("/notifications/{trackingCode}", (string trackingCode, NotificationStore store) =>
    Results.Ok(store.GetByTrackingCode(trackingCode)));

app.Map("/ws/track/{trackingCode?}", async (string? trackingCode, HttpContext context, TrackingWebSocketManager wsManager) =>
{
    if (!context.WebSockets.IsWebSocketRequest)
    {
        context.Response.StatusCode = StatusCodes.Status400BadRequest;
        await context.Response.WriteAsync("Expected a WebSocket connection.");
        return;
    }

    using var socket = await context.WebSockets.AcceptWebSocketAsync();
    var connId = wsManager.AddSocket(trackingCode, socket);

    var buffer = new byte[1024];
    try
    {
        while (socket.State == WebSocketState.Open)
        {
            var result = await socket.ReceiveAsync(new ArraySegment<byte>(buffer), context.RequestAborted);
            if (result.MessageType == WebSocketMessageType.Close)
            {
                break;
            }
        }
    }
    catch (OperationCanceledException)
    {
        // Client đóng kết nối hoặc server tắt
    }
    finally
    {
        await wsManager.RemoveSocketAsync(trackingCode, connId);
    }
});

app.Run();