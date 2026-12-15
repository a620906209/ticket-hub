using System.Reflection;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Infrastructure.Persistence;

namespace ProjectC.Architecture.Tests;

// 以錨點型別取 assembly，改名或搬移型別時編譯期就會發現，不用字串載入。
internal static class LayerAssemblies
{
    public static Assembly Domain { get; } = typeof(ProjectC.Domain.Members.Member).Assembly;
    public static Assembly Application { get; } = typeof(IApplicationDbContext).Assembly;
    public static Assembly Infrastructure { get; } = typeof(ApplicationDbContext).Assembly;
    public static Assembly WebApi { get; } = typeof(Program).Assembly;

    public static IReadOnlyList<Assembly> All { get; } = [Domain, Application, Infrastructure, WebApi];

    public static string RepositoryRoot { get; } = FindRepositoryRoot();

    private static string FindRepositoryRoot()
    {
        // 從輸出目錄往上找 slnx：容器內與本機的 bin 深度不同，不能寫死 ../ 層數。
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null)
        {
            if (File.Exists(Path.Combine(directory.FullName, "ProjectC.slnx")))
            {
                return directory.FullName;
            }

            directory = directory.Parent;
        }

        throw new InvalidOperationException(
            $"從 {AppContext.BaseDirectory} 往上找不到 ProjectC.slnx，無法定位 repo 根目錄。");
    }
}
