using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;

namespace NotificationService.RealTime;

public sealed class TrackingWebSocketManager
{
    private const string AllChannelKey = "*";
    private readonly ConcurrentDictionary<string, ConcurrentDictionary<string, WebSocket>> _channels = new(StringComparer.OrdinalIgnoreCase);
    private readonly ILogger<TrackingWebSocketManager> _logger;
    private readonly JsonSerializerOptions _jsonOptions = new(JsonSerializerDefaults.Web);

    public TrackingWebSocketManager(ILogger<TrackingWebSocketManager> logger)
    {
        _logger = logger;
    }

    public string AddSocket(string? trackingCode, WebSocket socket)
    {
        var key = string.IsNullOrWhiteSpace(trackingCode) ? AllChannelKey : trackingCode.Trim();
        var connectionId = Guid.NewGuid().ToString("N");
        var clients = _channels.GetOrAdd(key, _ => new ConcurrentDictionary<string, WebSocket>());
        clients[connectionId] = socket;
        _logger.LogInformation("WebSocket connected: id={ConnectionId}, channel={Channel}", connectionId, key);
        return connectionId;
    }

    public async Task RemoveSocketAsync(string? trackingCode, string connectionId, WebSocketCloseStatus closeStatus = WebSocketCloseStatus.NormalClosure, string? reason = null)
    {
        var key = string.IsNullOrWhiteSpace(trackingCode) ? AllChannelKey : trackingCode.Trim();
        if (_channels.TryGetValue(key, out var clients) && clients.TryRemove(connectionId, out var socket))
        {
            if (socket.State is WebSocketState.Open or WebSocketState.CloseReceived)
            {
                try
                {
                    await socket.CloseAsync(closeStatus, reason ?? "Closing", CancellationToken.None);
                }
                catch
                {
                    // Bỏ qua nếu socket đã ngắt đột ngột
                }
            }
            socket.Dispose();
            if (clients.IsEmpty)
            {
                _channels.TryRemove(key, out _);
            }
            _logger.LogInformation("WebSocket disconnected: id={ConnectionId}, channel={Channel}", connectionId, key);
        }
    }

    public async Task BroadcastAsync<T>(string trackingCode, T payload, CancellationToken ct = default)
    {
        var targets = new List<(string Channel, string Id, WebSocket Socket)>();

        if (_channels.TryGetValue(trackingCode.Trim(), out var specificClients))
        {
            foreach (var kv in specificClients)
                targets.Add((trackingCode.Trim(), kv.Key, kv.Value));
        }

        if (_channels.TryGetValue(AllChannelKey, out var allClients))
        {
            foreach (var kv in allClients)
                targets.Add((AllChannelKey, kv.Key, kv.Value));
        }

        if (targets.Count == 0) return;

        var json = JsonSerializer.Serialize(payload, _jsonOptions);
        var bytes = Encoding.UTF8.GetBytes(json);
        var segment = new ArraySegment<byte>(bytes);

        foreach (var item in targets)
        {
            if (item.Socket.State != WebSocketState.Open)
            {
                await RemoveSocketAsync(item.Channel, item.Id, WebSocketCloseStatus.NormalClosure, "Socket not open");
                continue;
            }

            try
            {
                await item.Socket.SendAsync(segment, WebSocketMessageType.Text, endOfMessage: true, ct);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to push real-time message to {ConnectionId}", item.Id);
                await RemoveSocketAsync(item.Channel, item.Id, WebSocketCloseStatus.InternalServerError, "Send failed");
            }
        }
    }
}