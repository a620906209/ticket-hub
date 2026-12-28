using System.Data.Common;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging.Abstractions;
using ProjectC.Application.Common;
using ProjectC.Application.PurchaseQueue.JoinPurchaseQueue;
using ProjectC.Application.Venues.UpdateSeatMapRows;
using ProjectC.Domain.Events;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Persistence.Repositories;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Venues;

/// <summary>修改既有的排與下單、加入排隊的互斥：其中一方以攔截點停在提交前，不依賴計時。</summary>
[Collection(PostgresCollection.Name)]
public class SeatMapRowUpdateConcurrencyTests
{
    private const string BusyMessage = "目前有其他操作進行中，請稍後再試。";
    private static readonly TimeSpan WaitTimeout = TimeSpan.FromSeconds(10);

    private readonly PostgresFixture _fixture;

    public SeatMapRowUpdateConcurrencyTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public async Task TryLockBySeatMapId_WithoutActiveTransaction_Throws()
    {
        await using var dbContext = _fixture.CreateDbContext();

        var act = () => new EventRepository(dbContext).TryLockBySeatMapIdAsync(Guid.NewGuid(), CancellationToken.None);

        await act.Should().ThrowAsync<InvalidOperationException>();
    }

    [Fact]
    public async Task TryLockBySeatMapId_WhenAnEventIsShareLocked_ReturnsFalseUntilItIsReleased()
    {
        var world = await SeedAsync(eventCount: 2);
        await using var holderDbContext = _fixture.CreateDbContext();
        var holder = await holderDbContext.Database.BeginTransactionAsync();
        await new EventRepository(holderDbContext).GetForShareAsync(world.EventIds[1], CancellationToken.None);

        (await TryLockAsync(world.SeatMapId).WaitAsync(WaitTimeout)).Should().BeFalse();

        await holder.DisposeAsync();
        (await TryLockAsync(world.SeatMapId).WaitAsync(WaitTimeout)).Should().BeTrue();
    }

    // SME-CONCURRENCY-006
    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    public async Task Update_WhileOrderIsInProgress_ReturnsBusyThenRowHasOrder(int orderedEventIndex)
    {
        var world = await SeedAsync(eventCount: 2);
        var request = await world.SeatOrderRequestAsync(orderedEventIndex, "A", "1");
        var gate = new CommitGate();
        await using var orderDbContext = _fixture.CreateDbContext(gate);
        var orderTask = OrderServiceTestFactory.Create(orderDbContext).PlaceOrderAsync(world.OperatorId, request, CancellationToken.None);

        try
        {
            await gate.Reached.WaitAsync(WaitTimeout);

            var whileOrdering = await UpdateAsync(world, world.Row("A", "2", "3")).WaitAsync(WaitTimeout);

            orderTask.IsCompleted.Should().BeFalse("修改必須在下單提交之前就有結果");
            whileOrdering.IsSuccess.Should().BeFalse();
            whileOrdering.Error!.Type.Should().Be(ErrorType.Conflict);
            whileOrdering.Error.Message.Should().Be(BusyMessage);
        }
        finally
        {
            gate.Release();
        }

        (await orderTask.WaitAsync(WaitTimeout)).IsSuccess.Should().BeTrue();
        var afterOrder = await UpdateAsync(world, world.Row("A", "2", "3"));
        afterOrder.Error!.Message.Should().Be("A 區第 1 排已有訂單，不能修改。");
        await AssertUnchangedAsync(world);
    }

    // SME-CONCURRENCY-006：下單恰好在取活動鎖之前提交時，訂單查詢必須看得到。
    [Fact]
    public async Task Update_WhenOrderCommitsRightBeforeTheEventLock_SeesTheOrder()
    {
        var world = await SeedAsync(eventCount: 1);
        var request = await world.SeatOrderRequestAsync(0, "A", "1");

        var result = await UpdateAsync(
            world,
            dbContext => new InterceptingEventRepository(new EventRepository(dbContext))
            {
                BeforeTryLockAsync = async () =>
                {
                    await using var orderDbContext = _fixture.CreateDbContext();
                    var order = await OrderServiceTestFactory.Create(orderDbContext)
                        .PlaceOrderAsync(world.OperatorId, request, CancellationToken.None);
                    order.IsSuccess.Should().BeTrue();
                },
            },
            gate: null,
            world.Row("A", "2", "3"));

        result.IsSuccess.Should().BeFalse();
        result.Error!.Message.Should().Be("A 區第 1 排已有訂單，不能修改。");
        await AssertUnchangedAsync(world);
    }

    // SME-CONCURRENCY-009
    [Fact]
    public async Task Update_WhileJoinQueueHoldsTheEventLock_ReturnsBusyThenSucceeds()
    {
        var world = await SeedAsync(eventCount: 2);
        await world.EnableQueueModeAsync(1);
        var gate = new CommitGate();
        await using var joinDbContext = _fixture.CreateDbContext(gate);
        var join = new JoinPurchaseQueueHandler(
            new EventRepository(joinDbContext),
            new PurchaseQueueRepository(joinDbContext),
            new UnitOfWork(joinDbContext),
            new FakeDateTimeProvider { UtcNow = DateTime.UtcNow },
            new JoinPurchaseQueueRequestValidator(),
            new FakeCaptchaService(),
            new FakePurchaseQueueAdmissionMirror(),
            new MemberRealNameRepository(joinDbContext));
        var joinTask = join.HandleAsync(
            world.EventIds[1], world.OperatorId,
            new JoinPurchaseQueueRequest(FakeCaptchaService.ValidToken, FakeCaptchaService.ValidAnswer), CancellationToken.None);

        try
        {
            await gate.Reached.WaitAsync(WaitTimeout);

            var whileJoining = await UpdateAsync(world, world.Row("A", "2", "3")).WaitAsync(WaitTimeout);

            joinTask.IsCompleted.Should().BeFalse("修改必須在加入排隊提交之前就有結果");
            whileJoining.IsSuccess.Should().BeFalse();
            whileJoining.Error!.Type.Should().Be(ErrorType.Conflict);
            whileJoining.Error.Message.Should().Be(BusyMessage);
            await AssertUnchangedAsync(world);
        }
        finally
        {
            gate.Release();
        }

        (await joinTask.WaitAsync(WaitTimeout)).IsSuccess.Should().BeTrue();
        var afterJoin = await UpdateAsync(world, world.Row("A", "2", "3"));
        afterJoin.IsSuccess.Should().BeTrue(afterJoin.Error?.Message);
    }

    // SME-CONCURRENCY-007
    [Fact]
    public async Task PlaceOrder_WhileRowUpdateIsInProgress_WaitsAndGetsTheNewRow()
    {
        var world = await SeedAsync(eventCount: 1);
        var request = await world.SeatOrderRequestAsync(0, "A", "1");
        var gate = new CommitGate();
        var updateTask = UpdateAsync(world, eventRepository: null, gate, world.Row("A", "1", "3"), world.Row("A", "2", "3"));
        await using var orderDbContext = _fixture.CreateDbContext();
        Task<Result<Guid>> orderTask;

        try
        {
            await gate.Reached.WaitAsync(WaitTimeout);

            orderTask = OrderServiceTestFactory.Create(orderDbContext).PlaceOrderAsync(world.OperatorId, request, CancellationToken.None);
            var lockWait = PostgresLockProbe.WaitUntilAnotherBackendWaitsForLockAsync(_fixture, WaitTimeout);

            var first = await Task.WhenAny(orderTask, lockWait);
            first.Should().BeSameAs(lockWait, "下單必須等待修改提交");
            await lockWait;
        }
        finally
        {
            gate.Release();
        }

        var update = await updateTask.WaitAsync(WaitTimeout);
        update.IsSuccess.Should().BeTrue(update.Error?.Message);
        (await orderTask.WaitAsync(WaitTimeout)).IsSuccess.Should().BeTrue();
        (await world.ReadRowsAsync()).Should().Equal(("A", "1", "3"), ("A", "2", "3"), ("A", "3", null));
    }

    // SME-CONCURRENCY-008
    [Fact]
    public async Task Update_WhenOnlyFillingEmptyRowsWhileOrderIsInProgress_SucceedsWithoutWaiting()
    {
        var world = await SeedAsync(eventCount: 1);
        var request = await world.SeatOrderRequestAsync(0, "A", "1");
        var gate = new CommitGate();
        await using var orderDbContext = _fixture.CreateDbContext(gate);
        var orderTask = OrderServiceTestFactory.Create(orderDbContext).PlaceOrderAsync(world.OperatorId, request, CancellationToken.None);

        try
        {
            await gate.Reached.WaitAsync(WaitTimeout);

            var result = await UpdateAsync(world, world.Row("A", "3", "2")).WaitAsync(WaitTimeout);

            orderTask.IsCompleted.Should().BeFalse("修改必須在下單提交之前就有結果");
            result.IsSuccess.Should().BeTrue(result.Error?.Message);
        }
        finally
        {
            gate.Release();
        }

        (await orderTask.WaitAsync(WaitTimeout)).IsSuccess.Should().BeTrue();
    }

    private Task<SeatMapOrderTestData> SeedAsync(int eventCount)
        => SeatMapOrderTestData.SeedAsync(_fixture, eventCount, ("A", "1", "1"), ("A", "2", "1"), ("A", "3", null));

    private static async Task AssertUnchangedAsync(SeatMapOrderTestData world)
    {
        (await world.ReadRowsAsync()).Should().Equal(("A", "1", "1"), ("A", "2", "1"), ("A", "3", null));
        (await world.ReadVersionAsync()).Should().Be(0);
        (await world.ReadChangesAsync()).Should().BeEmpty();
    }

    private async Task<bool> TryLockAsync(Guid seatMapId)
    {
        await using var dbContext = _fixture.CreateDbContext();
        await using var transaction = await dbContext.Database.BeginTransactionAsync();
        return await new EventRepository(dbContext).TryLockBySeatMapIdAsync(seatMapId, CancellationToken.None);
    }

    private Task<Result> UpdateAsync(SeatMapOrderTestData world, params SeatRowRequest[] seats)
        => UpdateAsync(world, eventRepository: null, gate: null, seats);

    private async Task<Result> UpdateAsync(
        SeatMapOrderTestData world, Func<ApplicationDbContext, IEventRepository>? eventRepository, CommitGate? gate, params SeatRowRequest[] seats)
    {
        await using var dbContext = gate is null ? _fixture.CreateDbContext() : _fixture.CreateDbContext(gate);
        var handler = new UpdateSeatMapRowsHandler(
            new SeatMapRepository(dbContext),
            new OrderRepository(dbContext),
            eventRepository?.Invoke(dbContext) ?? new EventRepository(dbContext),
            new UnitOfWork(dbContext),
            new FakeDateTimeProvider { UtcNow = DateTime.UtcNow },
            new UpdateSeatMapRowsRequestValidator(),
            NullLogger<UpdateSeatMapRowsHandler>.Instance);
        return await handler.HandleAsync(world.SeatMapId, world.OperatorId, new UpdateSeatMapRowsRequest(0, seats), CancellationToken.None);
    }

    /// <summary>讓交易停在 SaveChanges 之後、提交之前，直到測試放行。</summary>
    private sealed class CommitGate : DbTransactionInterceptor
    {
        private readonly TaskCompletionSource _reached = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private readonly TaskCompletionSource _released = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public Task Reached => _reached.Task;

        public void Release() => _released.TrySetResult();

        public override async ValueTask<InterceptionResult> TransactionCommittingAsync(
            DbTransaction transaction, TransactionEventData eventData, InterceptionResult result, CancellationToken cancellationToken = default)
        {
            _reached.TrySetResult();
            await _released.Task;
            return result;
        }
    }
}
