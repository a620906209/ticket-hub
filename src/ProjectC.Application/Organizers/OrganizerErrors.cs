using ProjectC.Application.Common;

namespace ProjectC.Application.Organizers;

internal static class OrganizerErrors
{
    // 審核與停權共用同一段說明（ADR 0051）。
    public static Error ConcurrentUpdate() => Error.Conflict("這筆主辦方資料剛被其他操作更新，請重新整理後確認最新狀態。");
}
