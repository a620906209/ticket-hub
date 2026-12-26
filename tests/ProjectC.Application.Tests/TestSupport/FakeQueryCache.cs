using ProjectC.Application.Common.Interfaces;

namespace ProjectC.Application.Tests.TestSupport;

// 真的會儲存/刪除資料的 Dictionary 實作，不是只記錄呼叫次數而不改變狀態的 mock（query-caching
// tasks.md 4.3 等整合測試的既定手法）；同時記錄每個方法的呼叫參數，供單元測試做 Verify 風格斷言。
public sealed class FakeQueryCache : IQueryCache
{
    private readonly Dictionary<string, object?> _store = new();

    public List<string> GetCalls { get; } = new();

    public List<(string Key, object? Value, TimeSpan Ttl)> SetCalls { get; } = new();

    public List<string> RemoveCalls { get; } = new();

    public CancellationToken? LastGetToken { get; private set; }

    public CancellationToken? LastSetToken { get; private set; }

    /// <summary>在 RemoveAsync 實際執行的當下觸發，供測試在回呼內用獨立連線查資料庫，驗證「commit 確實
    /// 先於 invalidation」（見 tasks.md 第 4、5 節開頭的回呼手法）。</summary>
    public Func<string, Task>? OnRemoveAsync { get; set; }

    public void Seed<T>(string key, T value) => _store[key] = value;

    public bool ContainsKey(string key) => _store.ContainsKey(key);

    public Task<QueryCacheResult<T>> GetAsync<T>(string key, CancellationToken cancellationToken)
    {
        GetCalls.Add(key);
        LastGetToken = cancellationToken;
        if (_store.TryGetValue(key, out var value) && value is T typed)
        {
            return Task.FromResult(QueryCacheResult<T>.Hit(typed));
        }

        return Task.FromResult(QueryCacheResult<T>.Miss());
    }

    public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken)
    {
        SetCalls.Add((key, value, ttl));
        LastSetToken = cancellationToken;
        _store[key] = value;
        return Task.CompletedTask;
    }

    public async Task RemoveAsync(string key, CancellationToken cancellationToken)
    {
        // 與 RedisQueryCache 相同：已取消的 Token 在送出刪除指令前就丟例外，因此也不留下清除紀錄。
        cancellationToken.ThrowIfCancellationRequested();
        RemoveCalls.Add(key);
        _store.Remove(key);
        if (OnRemoveAsync is { } callback)
        {
            await callback(key);
        }
    }
}
