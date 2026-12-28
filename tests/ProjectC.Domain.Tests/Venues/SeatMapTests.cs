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

    [Fact]
    public void FillRows_WhenSeatsHaveNoRow_SetsOnlyThoseRowsAndBumpsVersion()
    {
        var seatMap = CreateSeatMap(("A", "1", null), ("A", "2", null), ("A", "3", null));
        var ids = seatMap.Seats.Select(s => s.Id).ToList();

        seatMap.FillRows([new(FindSeat(seatMap, "A", "1").Id, "1"), new(FindSeat(seatMap, "A", "2").Id, "1234567890")]);

        seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel)).Should()
            .BeEquivalentTo([("A", "1", (string?)"1"), ("A", "2", "1234567890"), ("A", "3", null)]);
        seatMap.Seats.Select(s => s.Id).Should().Equal(ids);
        seatMap.Version.Should().Be(1);
    }

    [Fact]
    public void FillRows_WhenAnySeatAlreadyHasRow_ThrowsAndKeepsContent()
    {
        var seatMap = CreateSeatMap(("A", "1", null), ("A", "2", "2"));

        var act = () => seatMap.FillRows([new(FindSeat(seatMap, "A", "1").Id, "1"), new(FindSeat(seatMap, "A", "2").Id, "1")]);

        act.Should().Throw<InvalidOperationException>();
        AssertUnchanged(seatMap, ("A", "1", null), ("A", "2", "2"));
    }

    [Fact]
    public void FillRows_WhenSeatIsNotInThisSeatMap_ThrowsAndKeepsContent()
    {
        var seatMap = CreateSeatMap(("A", "1", null));

        var act = () => seatMap.FillRows([new(FindSeat(seatMap, "A", "1").Id, "1"), new(Guid.NewGuid(), "1")]);

        act.Should().Throw<InvalidOperationException>();
        AssertUnchanged(seatMap, ("A", "1", null));
    }

    [Fact]
    public void FillRows_WhenSameSeatAppearsTwice_ThrowsAndKeepsContent()
    {
        var seatMap = CreateSeatMap(("A", "1", null));
        var seatId = FindSeat(seatMap, "A", "1").Id;

        var act = () => seatMap.FillRows([new(seatId, "1"), new(seatId, "2")]);

        act.Should().Throw<InvalidOperationException>();
        AssertUnchanged(seatMap, ("A", "1", null));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("12345678901")]
    public void FillRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(string? rowLabel)
    {
        var seatMap = CreateSeatMap(("A", "1", null), ("A", "2", null));

        var act = () => seatMap.FillRows([new(FindSeat(seatMap, "A", "1").Id, "1"), new(FindSeat(seatMap, "A", "2").Id, rowLabel!)]);

        act.Should().Throw<ArgumentException>();
        AssertUnchanged(seatMap, ("A", "1", null), ("A", "2", null));
    }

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
