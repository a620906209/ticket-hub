using FluentValidation;
using ProjectC.Application.Common.Validation;
using ProjectC.Application.Orders.PlaceOrder;
using ProjectC.Domain.Events;

namespace ProjectC.Application.Events.CreateEvent;

public sealed class CreateEventRequestValidator : AbstractValidator<CreateEventRequest>
{
    public CreateEventRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200).MustNotContainNullCharacter();
        RuleFor(x => x.StartAtUtc).NotEqual(default(DateTime));
        RuleFor(x => x.VenueId).NotEqual(Guid.Empty);
        RuleFor(x => x.SeatMapId).NotEqual(Guid.Empty);
        RuleFor(x => x.Description).MaximumLength(2000).MustNotContainNullCharacter();
        // 規則套用在去除前後空白後的值（實際儲存的值），空白視為沒有海報。
        RuleFor(x => x.PosterUrl == null ? null : x.PosterUrl.Trim())
            .MaximumLength(500)
            .MustNotContainNullCharacter()
            .Must(value => string.IsNullOrEmpty(value) || PosterUrlRule.IsAllowed(value))
            .WithMessage("PosterUrl must be a site path starting with '/' or an https URL on port 443.")
            .OverridePropertyName(nameof(CreateEventRequest.PosterUrl));
        // 不得大於下單系統上限，否則買家頁顯示的限購值大於實際可下單張數（place-order-request-limits design.md 決策 3）。
        RuleFor(x => x.MaxTicketsPerOrder)
            .GreaterThan(0)
            .LessThanOrEqualTo(PlaceOrderLimits.MaxTicketsPerOrder)
            .WithMessage($"MaxTicketsPerOrder must not exceed {PlaceOrderLimits.MaxTicketsPerOrder}.")
            .When(x => x.MaxTicketsPerOrder.HasValue);

        // 與 Event 建構子相同的規則：在這裡先擋成 400，避免走到 Domain 的 ArgumentException 變成 500；
        // Kind 檢查也避免非 UTC 值寫入 timestamptz 時才失敗（event-sales-window design.md 決策 2）。
        RuleFor(x => x.SalesStartAtUtc)
            .Must(value => value!.Value.Kind == DateTimeKind.Utc)
            .When(x => x.SalesStartAtUtc.HasValue)
            .WithMessage("SalesStartAtUtc must be a UTC time (with 'Z' designator).");
        RuleFor(x => x.SalesEndAtUtc)
            .Must(value => value!.Value.Kind == DateTimeKind.Utc)
            .When(x => x.SalesEndAtUtc.HasValue)
            .WithMessage("SalesEndAtUtc must be a UTC time (with 'Z' designator).");
        RuleFor(x => x.SalesEndAtUtc)
            .Must((request, salesEndAtUtc) => salesEndAtUtc <= request.StartAtUtc)
            .When(x => x.SalesEndAtUtc.HasValue)
            .WithMessage("SalesEndAtUtc must not be after StartAtUtc.");
        RuleFor(x => x.SalesStartAtUtc)
            .Must((request, salesStartAtUtc) => salesStartAtUtc < (request.SalesEndAtUtc ?? request.StartAtUtc))
            .When(x => x.SalesStartAtUtc.HasValue)
            .WithMessage("SalesStartAtUtc must be before the effective sales end time.");

        // timestamptz 只存到微秒、寫入時截斷：同一微秒內的「開賣 < 停售」寫入後會相等，EF 以建構子具現化時丟例外、
        // 連帶讓活動列表 500。選擇拒絕而非截斷，不靜默改動輸入；未設開賣時不限制 StartAtUtc，維持相容
        // （event-sales-window design.md 決策 2「精度」）。
        RuleFor(x => x.SalesStartAtUtc)
            .Must(value => IsWholeMicrosecond(value!.Value))
            .When(x => x.SalesStartAtUtc.HasValue)
            .WithMessage("SalesStartAtUtc must not have sub-microsecond precision.");
        RuleFor(x => x.SalesEndAtUtc)
            .Must(value => IsWholeMicrosecond(value!.Value))
            .When(x => x.SalesEndAtUtc.HasValue)
            .WithMessage("SalesEndAtUtc must not have sub-microsecond precision.");
        RuleFor(x => x.StartAtUtc)
            .Must(IsWholeMicrosecond)
            .When(x => x.SalesStartAtUtc.HasValue)
            .WithMessage("StartAtUtc must not have sub-microsecond precision when SalesStartAtUtc is set.");

        // Npgsql 預設的 infinity 轉換把 DateTime.MinValue 存成 -infinity，讀回為 Kind=Unspecified，
        // EF 具現化 Event 時 Kind 檢查丟例外（event-sales-window design.md 決策 2「最小日期」）。
        RuleFor(x => x.SalesStartAtUtc)
            .NotEqual(DateTime.MinValue)
            .When(x => x.SalesStartAtUtc.HasValue)
            .WithMessage("SalesStartAtUtc must not be the minimum date.");
        RuleFor(x => x.SalesEndAtUtc)
            .NotEqual(DateTime.MinValue)
            .When(x => x.SalesEndAtUtc.HasValue)
            .WithMessage("SalesEndAtUtc must not be the minimum date.");

        // 比照販售欄位：非 UTC 寫入 timestamptz 會丟例外變 500；未提供時已有必填錯誤，不再疊一條 UTC 錯誤。
        // MaxValue 會被存成 infinity、讀回不是 UTC；這是儲存限制而非 Domain 不變式，所以只在這裡擋
        // （event-start-time-validation design.md 決策 1、2）。MinValue 等於 default，已由必填規則擋下。
        RuleFor(x => x.StartAtUtc)
            .Must(value => value.Kind == DateTimeKind.Utc)
            .When(x => x.StartAtUtc != default)
            .WithMessage("StartAtUtc must be a UTC time (with 'Z' designator).");
        RuleFor(x => x.StartAtUtc)
            .NotEqual(DateTime.MaxValue)
            .WithMessage("StartAtUtc must not be the maximum date.");
    }

    private static bool IsWholeMicrosecond(DateTime value) => value.Ticks % TimeSpan.TicksPerMicrosecond == 0;
}
