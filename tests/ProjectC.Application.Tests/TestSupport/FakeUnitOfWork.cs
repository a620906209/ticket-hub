using ProjectC.Application.Common.Interfaces;

namespace ProjectC.Application.Tests.TestSupport;

public sealed class FakeUnitOfWork : IUnitOfWork
{
    public int BeginTransactionCallCount { get; private set; }
    public FakeUnitOfWorkTransaction? LastTransaction { get; private set; }

    // 預設不啟用：僅供 timings 分段測試讓 BeginTransactionMs 可區分於 0。
    public TimeSpan? BeginTransactionDelay { get; set; }

    // 供取消時點測試使用：分別在提交前與提交完成當下觸發。
    public Action? OnCommitStarting { get; set; }
    public Action? OnCommitted { get; set; }

    public async Task<IUnitOfWorkTransaction> BeginTransactionAsync(CancellationToken cancellationToken)
    {
        BeginTransactionCallCount++;
        if (BeginTransactionDelay is { } delay)
        {
            await Task.Delay(delay, cancellationToken);
        }

        LastTransaction = new FakeUnitOfWorkTransaction(OnCommitStarting, OnCommitted);
        return LastTransaction;
    }

    public int OpenConnectionCallCount { get; private set; }
    public FakeUnitOfWorkConnection? LastConnection { get; private set; }

    public Task<IUnitOfWorkConnection> OpenConnectionAsync(CancellationToken cancellationToken)
    {
        OpenConnectionCallCount++;
        LastConnection = new FakeUnitOfWorkConnection();
        return Task.FromResult<IUnitOfWorkConnection>(LastConnection);
    }
}

public sealed class FakeUnitOfWorkConnection : IUnitOfWorkConnection
{
    public bool IsDisposed { get; private set; }

    public ValueTask DisposeAsync()
    {
        IsDisposed = true;
        return ValueTask.CompletedTask;
    }
}

public sealed class FakeUnitOfWorkTransaction(Action? onCommitStarting = null, Action? onCommitted = null) : IUnitOfWorkTransaction
{
    public bool Committed { get; private set; }
    public bool RolledBack { get; private set; }

    public Task CommitAsync(CancellationToken cancellationToken)
    {
        onCommitStarting?.Invoke();
        cancellationToken.ThrowIfCancellationRequested();
        Committed = true;
        onCommitted?.Invoke();
        return Task.CompletedTask;
    }

    public Task RollbackAsync(CancellationToken cancellationToken)
    {
        RolledBack = true;
        return Task.CompletedTask;
    }

    public ValueTask DisposeAsync() => ValueTask.CompletedTask;
}
