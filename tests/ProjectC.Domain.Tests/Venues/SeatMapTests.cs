using FluentAssertions;
using ProjectC.Domain.Venues;

namespace ProjectC.Domain.Tests.Venues;

public class SeatMapTests
{
    [Fact]
    public void AddSeat_WhenZoneAndSeatNumberAreDistinct_AddsAllSeats()
    {
        var seatMap = new SeatMap(Guid.NewGuid(), Guid.NewGuid());

        seatMap.AddSeat("A", "1");
        seatMap.AddSeat("A", "2");
        seatMap.AddSeat("B", "1");

        seatMap.Seats.Should().HaveCount(3);
    }

    [Fact]
    public void AddSeat_WhenZoneAndSeatNumberAlreadyExist_ThrowsInvalidOperationException()
    {
        var seatMap = new SeatMap(Guid.NewGuid(), Guid.NewGuid());
        seatMap.AddSeat("A", "1");

        var act = () => seatMap.AddSeat("A", "1");

        act.Should().Throw<InvalidOperationException>();
        seatMap.Seats.Should().HaveCount(1);
    }

    // 排只描述座位位置，同分區同座號即使在不同排仍是同一席。
    [Fact]
    public void AddSeat_WithSameNumberInDifferentRow_Throws()
    {
        var seatMap = new SeatMap(Guid.NewGuid(), Guid.NewGuid());
        seatMap.AddSeat("A", "1", "1");

        var act = () => seatMap.AddSeat("A", "1", "2");

        act.Should().Throw<InvalidOperationException>();
        seatMap.Seats.Should().ContainSingle().Which.RowLabel.Should().Be("1");
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void AddSeat_WithBlankRowLabel_Throws(string rowLabel)
    {
        var seatMap = new SeatMap(Guid.NewGuid(), Guid.NewGuid());

        var act = () => seatMap.AddSeat("A", "1", rowLabel);

        act.Should().Throw<ArgumentException>();
        seatMap.Seats.Should().BeEmpty();
    }

    // 訂單明細的 SeatZoneCode／SeatNumber「同時為 null 或同時有值」依賴此不變式：座位範本不會只缺分區或號碼，
    // 因此 Handler 不另寫部分缺失的判斷分支（order-display-enrichment design.md 決策 3）。
    [Theory]
    [InlineData(null, "1")]
    [InlineData("", "1")]
    [InlineData("   ", "1")]
    [InlineData("A", null)]
    [InlineData("A", "")]
    [InlineData("A", "   ")]
    public void AddSeat_WhenZoneCodeOrSeatNumberIsBlank_ThrowsArgumentException(string? zoneCode, string? seatNumber)
    {
        var seatMap = new SeatMap(Guid.NewGuid(), Guid.NewGuid());

        var act = () => seatMap.AddSeat(zoneCode!, seatNumber!);

        act.Should().Throw<ArgumentException>();
        seatMap.Seats.Should().BeEmpty();
    }

    [Fact]
    public void ReplaceSeats_WhenSeatsChange_KeepsMatchingIdsRemovesAndAddsAndBumpsVersion()
    {
        var seatMap = CreateSeatMap(("A", "1", null), ("A", "2", null), ("A", "3", null));
        var keptId = FindSeat(seatMap, "A", "1").Id;

        seatMap.ReplaceSeats([new("A", "1", "1"), new("B", "2", "2"), new("A", "4", null)]);

        seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel)).Should()
            .BeEquivalentTo([("A", "1", (string?)"1"), ("B", "2", "2"), ("A", "4", null)]);
        FindSeat(seatMap, "A", "1").Id.Should().Be(keptId);
        seatMap.Seats.Should().OnlyContain(s => s.SeatMapId == seatMap.Id);
        seatMap.Seats.Select(s => s.Id).Should().OnlyHaveUniqueItems();
        seatMap.Version.Should().Be(1);
    }

    [Fact]
    public void ReplaceSeats_WhenRowOmitted_ClearsRow()
    {
        var seatMap = CreateSeatMap(("A", "1", "1"));

        seatMap.ReplaceSeats([new("A", "1", null)]);

        seatMap.Seats.Should().ContainSingle().Which.RowLabel.Should().BeNull();
        seatMap.Version.Should().Be(1);
    }

    [Fact]
    public void ReplaceSeats_WhenCombinationIsDuplicated_ThrowsAndKeepsContent()
    {
        var seatMap = CreateSeatMap(("A", "1", null));

        var act = () => seatMap.ReplaceSeats([new("B", "1", null), new("B", "1", "2")]);

        act.Should().Throw<InvalidOperationException>();
        AssertUnchanged(seatMap, ("A", "1", null));
    }

    [Theory]
    [InlineData("", "1", null)]
    [InlineData("A", " ", null)]
    [InlineData("A", "1", "")]
    [InlineData("A", "1", "   ")]
    [InlineData("A", "1", "12345678901")]
    public void ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(string zoneCode, string seatNumber, string? rowLabel)
    {
        var seatMap = CreateSeatMap(("C", "9", null));

        // 不合法的項目放在合法項目之後，確認不會先套用一部分。
        var act = () => seatMap.ReplaceSeats([new("B", "1", null), new(zoneCode, seatNumber, rowLabel)]);

        act.Should().Throw<ArgumentException>();
        AssertUnchanged(seatMap, ("C", "9", null));
    }

    private static readonly Guid RowOperatorId = Guid.NewGuid();
    private static readonly DateTime RowChangedAtUtc = new(2026, 12, 28, 3, 0, 0, DateTimeKind.Utc);

    // SME-ROW-001、005
    [Fact]
    public void UpdateRows_WhenSeatsHaveNoRow_SetsOnlyThoseRowsAndBumpsVersion()
    {
        var seatMap = CreateSeatMap(("A", "1", null), ("A", "2", null), ("A", "3", null));
        var ids = seatMap.Seats.Select(s => s.Id).ToList();

        UpdateRows(seatMap, (("A", "1"), "1"), (("A", "2"), "1234567890"));

        seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel)).Should()
            .BeEquivalentTo([("A", "1", (string?)"1"), ("A", "2", "1234567890"), ("A", "3", null)]);
        seatMap.Seats.Select(s => s.Id).Should().Equal(ids);
        seatMap.Version.Should().Be(1);
    }

    // 「該排是否已有訂單」跨 Entity，由 Application 判斷；Domain 本身不限制已有排的座位。
    [Fact]
    public void UpdateRows_WhenSeatAlreadyHasRow_ChangesIt()
    {
        var seatMap = CreateSeatMap(("A", "1", null), ("A", "2", "2"));

        UpdateRows(seatMap, (("A", "1"), "1"), (("A", "2"), "3"));

        seatMap.Seats.Select(s => (s.SeatNumber, s.RowLabel)).Should().BeEquivalentTo([("1", (string?)"1"), ("2", "3")]);
        seatMap.Version.Should().Be(1);
    }

    // SME-ROW-009（Domain 部分）
    [Fact]
    public void UpdateRows_WhenRowIsUnchanged_StillBumpsVersionAndRecordsChange()
    {
        var seatMap = CreateSeatMap(("A", "2", "2"));

        var changes = UpdateRows(seatMap, (("A", "2"), "2"));

        seatMap.Version.Should().Be(1);
        changes.Select(c => (c.PreviousRowLabel, c.NewRowLabel)).Should().Equal(("2", "2"));
    }

    // SME-AUDIT-001
    [Fact]
    public void UpdateRows_ReturnsChangesMergedByZoneAndPreviousAndNewRow()
    {
        var seatMap = CreateSeatMap(("A", "1", null), ("A", "2", null), ("A", "3", "2"), ("B", "1", null), ("B", "2", null));

        var changes = UpdateRows(
            seatMap, (("A", "2"), "1"), (("A", "1"), "1"), (("A", "3"), "1"), (("B", "1"), "1"), (("B", "2"), "5"));

        changes.Should().HaveCount(4).And.OnlyContain(c =>
            c.SeatMapId == seatMap.Id && c.SeatMapVersion == 1 && c.ChangedByMemberId == RowOperatorId && c.ChangedAtUtc == RowChangedAtUtc);
        changes.Select(c => c.Id).Should().OnlyHaveUniqueItems().And.NotContain(Guid.Empty);
        changes.Select(c => (c.ZoneCode, c.PreviousRowLabel, c.NewRowLabel, string.Join(",", c.SeatNumbers))).Should().BeEquivalentTo(
        [
            ("A", (string?)null, "1", "1,2"),
            ("A", "2", "1", "3"),
            ("B", null, "1", "1"),
            ("B", null, "5", "2"),
        ]);
    }

    [Fact]
    public void UpdateRows_WhenRowsOrZonesDifferOnlyInCase_RecordsThemSeparately()
    {
        var seatMap = CreateSeatMap(("A", "1", "a"), ("A", "2", "A"), ("a", "3", "a"));

        var changes = UpdateRows(seatMap, (("A", "1"), "x"), (("A", "2"), "x"), (("a", "3"), "x"));

        changes.Select(c => (c.ZoneCode, c.PreviousRowLabel, string.Join(",", c.SeatNumbers))).Should()
            .BeEquivalentTo([("A", (string?)"a", "1"), ("A", "A", "2"), ("a", "a", "3")]);
    }

    [Fact]
    public void UpdateRows_WhenSeatIsNotInThisSeatMap_ThrowsAndKeepsContent()
    {
        var seatMap = CreateSeatMap(("A", "1", "1"));

        var act = () => seatMap.UpdateRows(
            [new(FindSeat(seatMap, "A", "1").Id, "2"), new(Guid.NewGuid(), "1")], RowOperatorId, RowChangedAtUtc);

        act.Should().Throw<InvalidOperationException>();
        AssertUnchanged(seatMap, ("A", "1", "1"));
    }

    [Fact]
    public void UpdateRows_WhenSameSeatAppearsTwice_ThrowsAndKeepsContent()
    {
        var seatMap = CreateSeatMap(("A", "1", "1"));
        var seatId = FindSeat(seatMap, "A", "1").Id;

        var act = () => seatMap.UpdateRows([new(seatId, "2"), new(seatId, "3")], RowOperatorId, RowChangedAtUtc);

        act.Should().Throw<InvalidOperationException>();
        AssertUnchanged(seatMap, ("A", "1", "1"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("12345678901")]
    public void UpdateRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(string? rowLabel)
    {
        var seatMap = CreateSeatMap(("A", "1", "1"), ("A", "2", null));

        var act = () => seatMap.UpdateRows(
            [new(FindSeat(seatMap, "A", "1").Id, "2"), new(FindSeat(seatMap, "A", "2").Id, rowLabel!)], RowOperatorId, RowChangedAtUtc);

        act.Should().Throw<ArgumentException>();
        AssertUnchanged(seatMap, ("A", "1", "1"), ("A", "2", null));
    }

    private static IReadOnlyList<SeatMapRowChange> UpdateRows(
        SeatMap seatMap, params ((string Zone, string Number) Seat, string Row)[] assignments)
        => seatMap.UpdateRows(
            assignments.Select(a => new SeatRowAssignment(FindSeat(seatMap, a.Seat.Zone, a.Seat.Number).Id, a.Row)).ToList(),
            RowOperatorId,
            RowChangedAtUtc);

    private static SeatMap CreateSeatMap(params (string Zone, string Number, string? Row)[] seats)
    {
        var seatMap = new SeatMap(Guid.NewGuid(), Guid.NewGuid());
        foreach (var (zone, number, row) in seats)
        {
            seatMap.AddSeat(zone, number, row);
        }

        return seatMap;
    }

    private static Seat FindSeat(SeatMap seatMap, string zoneCode, string seatNumber) =>
        seatMap.Seats.Single(s => s.ZoneCode == zoneCode && s.SeatNumber == seatNumber);

    private static void AssertUnchanged(SeatMap seatMap, params (string Zone, string Number, string? Row)[] expected)
    {
        seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel)).Should().BeEquivalentTo(expected);
        seatMap.Version.Should().Be(0);
    }
}
