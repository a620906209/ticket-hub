using ProjectC.Application.Common;

namespace ProjectC.Application.Venues;

/// <summary>整張修改與設定排共用的錯誤。409 的訊息會直接顯示給使用者，因此使用中文。</summary>
internal static class SeatMapEditErrors
{
    public static Error NotFound(Guid seatMapId) => Error.NotFound($"Seat map '{seatMapId}' was not found.");

    public static Error VersionMismatch() => Error.Conflict("座位圖已被修改，請重新載入。");
}
