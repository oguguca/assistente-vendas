using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Vendas;

/// <summary>
/// Configuração do app, salva em %AppData%\AssistenteVendas\config.json.
/// Url: endereço do sistema (local ou publicado na internet).
/// ProjectPath: pasta do sistema no computador, usada para ligar o servidor local sozinho.
/// </summary>
public sealed class AppConfig
{
    public string Url { get; set; } = "http://localhost:3000";
    public string? ProjectPath { get; set; }

    public static string DataDir =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "AssistenteVendas");

    private static string FilePath => Path.Combine(DataDir, "config.json");

    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true };

    public static AppConfig Load()
    {
        AppConfig config;
        try
        {
            config = File.Exists(FilePath)
                ? JsonSerializer.Deserialize<AppConfig>(File.ReadAllText(FilePath)) ?? new AppConfig()
                : new AppConfig();
        }
        catch
        {
            config = new AppConfig();
        }

        if (string.IsNullOrWhiteSpace(config.ProjectPath) || !IsProjectFolder(config.ProjectPath))
        {
            config.ProjectPath = FindProjectFolder();
        }
        config.Save();
        return config;
    }

    public void Save()
    {
        Directory.CreateDirectory(DataDir);
        File.WriteAllText(FilePath, JsonSerializer.Serialize(this, Json));
    }

    [JsonIgnore]
    public bool IsLocal =>
        Uri.TryCreate(Url, UriKind.Absolute, out var uri) && (uri.IsLoopback || uri.Host == "localhost");

    private static bool IsProjectFolder(string path)
    {
        var pkg = Path.Combine(path, "package.json");
        return File.Exists(pkg) && File.ReadAllText(pkg).Contains("\"assistente-vendas\"");
    }

    /// <summary>Procura a pasta do sistema subindo a partir de onde o .exe está.</summary>
    private static string? FindProjectFolder()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir != null)
        {
            if (IsProjectFolder(dir.FullName)) return dir.FullName;
            dir = dir.Parent;
        }
        return null;
    }
}
