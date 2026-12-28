namespace ProjectC.Infrastructure.Tests.TestSupport;

/// <summary>讀取維運用的查詢檔本身，讓測試執行的內容與手冊／腳本使用的完全相同。</summary>
public static class RepositoryScripts
{
    public static string ReadSql(string fileName)
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var path = Path.Combine(directory.FullName, "scripts", "sql", fileName);
            if (File.Exists(path))
                return File.ReadAllText(path);
        }

        throw new FileNotFoundException($"Cannot find scripts/sql/{fileName} above the test output directory.", fileName);
    }
}
