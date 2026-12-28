using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using ProjectC.Application.Common;
using ProjectC.Application.Venues.UpdateSeatMapRows;
using ProjectC.Domain.Orders;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Persistence.Repositories;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Venues;

/// <summary>設定座位的排：鎖定判斷與修改紀錄在真實資料庫上的行為（seat-map-row-correction tasks.md 1.3）。</summary>
[Collection(PostgresCollection.Name)]
public class SeatMapRowUpdatePersistenceTests
{
    private readonly PostgresFixture _fixture;
    // 固定到秒：資料庫時間精度為微秒，帶 tick 尾數的時間讀回後不相等。
    private readonly FakeDateTimeProvider _dateTimeProvider = new() { UtcNow = new DateTime(2026, 1, 2, 3, 4, 5, DateTimeKind.Utc) };

    public SeatMapRowUpdatePersistenceTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    // SME-ROW-007
    [Theory]
    [InlineData(OrderStatus.Pending)]
    [InlineData(OrderStatus.Paid)]
    [InlineData(OrderStatus.Cancelled)]
    public async Task Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(OrderStatus status)
    {
        var world = await SeatMapOrderTestData.SeedAsync(_fixture, eventCount: 2, ("A", "1", "1"), ("A", "2", "1"));
        await world.PlaceOrderAsync(eventIndex: 1, "A", "1", status);

        var result = await UpdateAsync(world, 0, world.Row("A", "2", "3"));

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Conflict);
        result.Error.Message.Should().Be("A 區第 1 排已有訂單，不能修改。");
        (await world.ReadRowsAsync()).Should().Equal(("A", "1", "1"), ("A", "2", "1"));
        (await world.ReadVersionAsync()).Should().Be(0);
        (await world.ReadChangesAsync()).Should().BeEmpty();
    }

    [Fact]
    public async Task GetSeatIdsWithOrders_ReturnsDistinctSeatsOfThatSeatMapAcrossEvents()
    {
        var world = await SeatMapOrderTestData.SeedAsync(_fixture, eventCount: 2, ("A", "1", "1"), ("A", "2", "1"), ("A", "3", null));
        var other = await SeatMapOrderTestData.SeedAsync(_fixture, eventCount: 1, ("A", "1", "1"));
        await world.PlaceOrderAsync(0, "A", "1", OrderStatus.Cancelled);
        await world.PlaceOrderAsync(1, "A", "1", OrderStatus.Pending);
        await world.PlaceOrderAsync(1, "A", "3", OrderStatus.Paid);
        await other.PlaceOrderAsync(0, "A", "1", OrderStatus.Paid);

        await using var dbContext = _fixture.CreateDbContext();
        var seatIds = await new OrderRepository(dbContext).GetSeatIdsWithOrdersAsync(world.SeatMapId, CancellationToken.None);

        seatIds.Should().BeEquivalentTo([world.SeatId("A", "1"), world.SeatId("A", "3")]);
    }

    // SME-ROW-006
    [Fact]
    public async Task Update_WhenSameRowLabelIsLockedOnlyInAnotherZone_ChangesUnlockedRows()
    {
        var world = await SeatMapOrderTestData.SeedAsync(
            _fixture, eventCount: 1, ("A", "1", "1"), ("A", "2", "2"), ("A", "3", "2"), ("B", "1", "1"));
        await world.PlaceOrderAsync(0, "A", "1", OrderStatus.Paid);

        var result = await UpdateAsync(world, 0, world.Row("A", "2", "3"), world.Row("B", "1", "5"));

        result.IsSuccess.Should().BeTrue(result.Error?.Message);
        (await world.ReadRowsAsync()).Should().Equal(("A", "1", "1"), ("A", "2", "3"), ("A", "3", "2"), ("B", "1", "5"));
    }

    // SME-ROW-008
    [Fact]
    public async Task Update_WhenMovingIntoLockedRow_SucceedsAndRowIsLockedAfterwards()
    {
        var world = await SeatMapOrderTestData.SeedAsync(_fixture, eventCount: 1, ("A", "1", "1"), ("A", "2", "2"));
        await world.PlaceOrderAsync(0, "A", "1", OrderStatus.Paid);

        var moved = await UpdateAsync(world, 0, world.Row("A", "2", "1"));
        var changedAgain = await UpdateAsync(world, 1, world.Row("A", "2", "2"));

        moved.IsSuccess.Should().BeTrue(moved.Error?.Message);
        changedAgain.Error!.Type.Should().Be(ErrorType.Conflict);
        (await world.ReadRowsAsync()).Should().Equal(("A", "1", "1"), ("A", "2", "1"));
    }

    // SME-ROW-009
    [Fact]
    public async Task Update_WhenSendingCurrentRow_IsTreatedAsChange()
    {
        var world = await SeatMapOrderTestData.SeedAsync(_fixture, eventCount: 1, ("A", "1", "1"), ("A", "2", "2"));
        await world.PlaceOrderAsync(0, "A", "1", OrderStatus.Pending);

        var locked = await UpdateAsync(world, 0, world.Row("A", "1", "1"));
        var unlocked = await UpdateAsync(world, 0, world.Row("A", "2", "2"));

        locked.Error!.Type.Should().Be(ErrorType.Conflict);
        unlocked.IsSuccess.Should().BeTrue(unlocked.Error?.Message);
        (await world.ReadVersionAsync()).Should().Be(1);
        (await world.ReadChangesAsync()).Should().ContainSingle()
            .Which.Should().BeEquivalentTo(new { PreviousRowLabel = "2", NewRowLabel = "2", SeatMapVersion = 1 });
    }

    // SME-ROW-010
    [Fact]
    public async Task Update_WhenOnlyRowDifferingInCaseHasOrder_ChangesRow()
    {
        var world = await SeatMapOrderTestData.SeedAsync(_fixture, eventCount: 1, ("A", "1", "a"), ("A", "2", "A"));
        await world.PlaceOrderAsync(0, "A", "1", OrderStatus.Paid);

        var result = await UpdateAsync(world, 0, world.Row("A", "2", "3"));

        result.IsSuccess.Should().BeTrue(result.Error?.Message);
        (await world.ReadRowsAsync()).Should().Equal(("A", "1", "a"), ("A", "2", "3"));
    }

    // SME-AUDIT-001
    [Fact]
    public async Task Update_WhenSucceeds_SavesMergedChangeRecords()
    {
        var world = await SeatMapOrderTestData.SeedAsync(
            _fixture, eventCount: 0, ("A", "1", null), ("A", "2", null), ("A", "3", "2"), ("B", "1", null));
        await world.SetVersionAsync(4);

        var result = await UpdateAsync(
            world, 4, world.Row("A", "1", "1"), world.Row("A", "2", "1"), world.Row("A", "3", "1"), world.Row("B", "1", "1"));

        result.IsSuccess.Should().BeTrue(result.Error?.Message);
        var changes = await world.ReadChangesAsync();
        changes.Select(c => (c.ZoneCode, c.PreviousRowLabel, c.NewRowLabel, string.Join(",", c.SeatNumbers))).Should().BeEquivalentTo(
            [("A", (string?)null, "1", "1,2"), ("A", "2", "1", "3"), ("B", null, "1", "1")]);
        changes.Should().OnlyContain(c => c.SeatMapId == world.SeatMapId && c.SeatMapVersion == 5
            && c.ChangedByMemberId == world.OperatorId && c.ChangedAtUtc == _dateTimeProvider.UtcNow);
    }

    // SME-AUDIT-003：操作者不存在使紀錄違反外鍵，座位的修改須一併回復。
    [Fact]
    public async Task Update_WhenRecordCannotBeSaved_LeavesRowsAndVersionUnchanged()
    {
        var world = await SeatMapOrderTestData.SeedAsync(_fixture, eventCount: 0, ("A", "1", null), ("A", "2", "2"));

        var act = () => UpdateAsync(world, 0, Guid.NewGuid(), world.Row("A", "1", "1"), world.Row("A", "2", "3"));

        await act.Should().ThrowAsync<DbUpdateException>();
        (await world.ReadRowsAsync()).Should().Equal(("A", "1", null), ("A", "2", "2"));
        (await world.ReadVersionAsync()).Should().Be(0);
        (await world.ReadChangesAsync()).Should().BeEmpty();
    }

    // SME-AUDIT-004
    [Fact]
    public async Task ChangeRecords_WhenSeatIsRemovedByReplace_RemainReadable()
    {
        var world = await SeatMapOrderTestData.SeedAsync(_fixture, eventCount: 0, ("A", "1", null), ("A", "2", null));
        (await UpdateAsync(world, 0, world.Row("A", "1", "1"))).IsSuccess.Should().BeTrue();

        await using (var dbContext = _fixture.CreateDbContext())
        {
            var seatMap = await new SeatMapRepository(dbContext).GetByIdAsync(world.SeatMapId, CancellationToken.None);
            seatMap!.ReplaceSeats([new("A", "2", null)]);
            await dbContext.SaveChangesAsync();
        }

        var change = (await world.ReadChangesAsync()).Should().ContainSingle().Subject;
        change.ZoneCode.Should().Be("A");
        change.SeatNumbers.Should().Equal("1");
    }

    private Task<Result> UpdateAsync(SeatMapOrderTestData world, int version, params SeatRowRequest[] seats)
        => UpdateAsync(world, version, world.OperatorId, seats);

    private async Task<Result> UpdateAsync(SeatMapOrderTestData world, int version, Guid operatorId, params SeatRowRequest[] seats)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var handler = new UpdateSeatMapRowsHandler(
            new SeatMapRepository(dbContext),
            new OrderRepository(dbContext),
            new EventRepository(dbContext),
            new UnitOfWork(dbContext),
            _dateTimeProvider,
            new UpdateSeatMapRowsRequestValidator(),
            NullLogger<UpdateSeatMapRowsHandler>.Instance);
        return await handler.HandleAsync(world.SeatMapId, operatorId, new UpdateSeatMapRowsRequest(version, seats), CancellationToken.None);
    }
}
