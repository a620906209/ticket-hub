namespace ProjectC.Application.Posters.TakeDownPoster;

// Reason 為 nullable：缺漏欄位須進到驗證器，讓 errors 以 reason 指出，而不是被模型繫結的隱含必填攔下。
public sealed record TakeDownPosterRequest(string? Reason);
