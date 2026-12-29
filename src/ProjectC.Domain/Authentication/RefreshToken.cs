namespace ProjectC.Domain.Authentication;

public class RefreshToken
{
    public Guid Id { get; private set; }
    public Guid MemberId { get; private set; }
    public string TokenHash { get; private set; } = null!;
    public RefreshTokenStatus Status { get; private set; }
    public DateTime ExpiresAtUtc { get; private set; }
    public Guid? PreviousTokenId { get; private set; }
    public Guid? OrganizerId { get; private set; }
    public DateTime? UsedAtUtc { get; private set; }

    private RefreshToken()
    {
    }

    public static RefreshToken Issue(Guid memberId, string tokenHash, DateTime expiresAtUtc, Guid? previousTokenId = null, Guid? organizerId = null)
    {
        return new RefreshToken
        {
            Id = Guid.NewGuid(),
            MemberId = memberId,
            TokenHash = tokenHash,
            Status = RefreshTokenStatus.Active,
            ExpiresAtUtc = expiresAtUtc,
            PreviousTokenId = previousTokenId,
            OrganizerId = organizerId,
        };
    }

    /// <summary>切換操作情境的原地更新：只改 <see cref="OrganizerId"/>，不觸發 Token 輪替（見 organizer-management design.md 決策 1）。</summary>
    public void UpdateOrganizerContext(Guid organizerId)
    {
        OrganizerId = organizerId;
    }

    public bool IsActive(DateTime nowUtc) => Status == RefreshTokenStatus.Active && ExpiresAtUtc > nowUtc;

    // 寬限期一律從第一次輪替起算。差值為負代表伺服器時鐘被往回校正（或多個副本時間不一致），仍屬剛輪替。
    public bool IsReusableWithinGrace(DateTime nowUtc, int graceSeconds) =>
        Status == RefreshTokenStatus.Used
        && graceSeconds > 0
        && UsedAtUtc is { } usedAtUtc
        && nowUtc - usedAtUtc < TimeSpan.FromSeconds(graceSeconds);

    public void MarkAsUsed(DateTime nowUtc)
    {
        if (Status != RefreshTokenStatus.Active)
        {
            throw new InvalidOperationException($"Refresh token {Id} 目前狀態為 {Status}，無法標記為已使用。");
        }

        Status = RefreshTokenStatus.Used;
        UsedAtUtc = nowUtc;
    }

    public void Revoke()
    {
        if (Status == RefreshTokenStatus.Revoked)
        {
            return;
        }

        Status = RefreshTokenStatus.Revoked;
    }
}
