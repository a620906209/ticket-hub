namespace ProjectC.Application.PurchaseQueue.GetMyQueueStatus;

// Status："NotJoined" / "Waiting" / "Admitted" / "Expired"；WaitingCount 僅 Waiting 時有值，其餘為 null；
// AdmissionExpiresAtUtc 僅 Admitted 時有值：其他狀態帶出過去的時間會讓前端誤以為仍有資格；
// QueueModeEnabled 反映查詢當下該活動的 Event.IsQueueModeEnabled（design.md 決策 6）。
public sealed record QueueStatusDto(string Status, int? WaitingCount, bool QueueModeEnabled, DateTime? AdmissionExpiresAtUtc);
