using System.Text;
using System.Text.Json;
using RabbitMQ.Client;
using TrackingService.Contracts;

namespace TrackingService.Messaging;

public interface IEventPublisher
{
    Task PublishAsync(ShipmentStatusChangedEvent evt, CancellationToken ct = default);
}

public class RabbitMqEventPublisher : IEventPublisher, IAsyncDisposable
{
    private const string ExchangeName = "shipment.events";
    private readonly ConnectionFactory _factory;
    private readonly ILogger<RabbitMqEventPublisher> _logger;
    private readonly SemaphoreSlim _gate = new(1, 1);

    private IConnection? _connection;
    private IChannel? _channel;

    private RabbitMqEventPublisher(ConnectionFactory factory, ILogger<RabbitMqEventPublisher> logger)
    {
        _factory = factory;
        _logger = logger;
    }

    public static async Task<RabbitMqEventPublisher> CreateAsync(
        string hostName,
        string userName,
        string password,
        ILogger<RabbitMqEventPublisher> logger,
        int maxStartupRetries = 5)
    {
        var factory = new ConnectionFactory
        {
            HostName = hostName,
            UserName = userName,
            Password = password
        };

        var publisher = new RabbitMqEventPublisher(factory, logger);
        await publisher.EnsureConnectedAsync(maxStartupRetries, CancellationToken.None);
        return publisher;
    }

    public async Task PublishAsync(ShipmentStatusChangedEvent evt, CancellationToken ct = default)
    {
        var payload = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(evt));
        var props = new BasicProperties
        {
            Persistent = true,
            ContentType = "application/json"
        };

        const int maxPublishAttempts = 3;
        Exception? lastException = null;

        for (var attempt = 1; attempt <= maxPublishAttempts; attempt++)
        {
            try
            {
                await EnsureConnectedAsync(maxRetries: 2, ct);

                await _channel!.BasicPublishAsync(
                    exchange: ExchangeName,
                    routingKey: string.Empty,
                    mandatory: false,
                    basicProperties: props,
                    body: payload,
                    cancellationToken: ct);

                return;
            }
            catch (Exception ex) when (attempt < maxPublishAttempts && !ct.IsCancellationRequested)
            {
                lastException = ex;
                _logger.LogWarning(
                    ex,
                    "Publish event {TrackingCode} thất bại (lần {Attempt}/{Max}). Thử kết nối lại...",
                    evt.TrackingCode,
                    attempt,
                    maxPublishAttempts);

                await ResetConnectionAsync();
                await Task.Delay(TimeSpan.FromMilliseconds(300 * attempt), ct);
            }
            catch (Exception ex)
            {
                lastException = ex;
                await ResetConnectionAsync();
                break;
            }
        }

        throw new InvalidOperationException(
            $"Không thể publish sự kiện cho mã {evt.TrackingCode} sau {maxPublishAttempts} lần thử.",
            lastException);
    }

    private async Task EnsureConnectedAsync(int maxRetries, CancellationToken ct)
    {
        if (_connection is { IsOpen: true } && _channel is { IsOpen: true })
            return;

        await _gate.WaitAsync(ct);
        try
        {
            if (_connection is { IsOpen: true } && _channel is { IsOpen: true })
                return;

            Exception? lastError = null;
            for (var i = 1; i <= maxRetries; i++)
            {
                try
                {
                    await CleanupUnsafeAsync();

                    _connection = await _factory.CreateConnectionAsync(ct);
                    _channel = await _connection.CreateChannelAsync(cancellationToken: ct);

                    await _channel.ExchangeDeclareAsync(
                        exchange: ExchangeName,
                        type: ExchangeType.Fanout,
                        durable: true,
                        autoDelete: false,
                        cancellationToken: ct);

                    return;
                }
                catch (Exception ex) when (i < maxRetries && !ct.IsCancellationRequested)
                {
                    lastError = ex;
                    _logger.LogWarning(ex, "Kết nối RabbitMQ thất bại (lần {Attempt}/{Max}).", i, maxRetries);
                    await Task.Delay(TimeSpan.FromMilliseconds(500 * i), ct);
                }
                catch (Exception ex)
                {
                    lastError = ex;
                    break;
                }
            }

            throw new InvalidOperationException("Không thể kết nối tới RabbitMQ.", lastError);
        }
        finally
        {
            _gate.Release();
        }
    }

    private async Task ResetConnectionAsync()
    {
        await _gate.WaitAsync();
        try
        {
            await CleanupUnsafeAsync();
        }
        finally
        {
            _gate.Release();
        }
    }

    private async Task CleanupUnsafeAsync()
    {
        try
        {
            if (_channel is not null)
            {
                await _channel.CloseAsync();
                await _channel.DisposeAsync();
            }
        }
        catch { /* bỏ qua khi đóng channel lỗi */ }
        finally
        {
            _channel = null;
        }

        try
        {
            if (_connection is not null)
            {
                await _connection.CloseAsync();
                await _connection.DisposeAsync();
            }
        }
        catch { /* bỏ qua khi đóng connection lỗi */ }
        finally
        {
            _connection = null;
        }
    }

    public async ValueTask DisposeAsync()
    {
        await ResetConnectionAsync();
        _gate.Dispose();
    }
}