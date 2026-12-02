using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Net.Sockets;

namespace Vendas;

/// <summary>Liga e desliga o servidor do sistema neste computador, sem abrir janela de terminal.</summary>
public sealed class LocalServer : IDisposable
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(4) };
    private Process? _process;

    public static string LogPath => Path.Combine(AppConfig.DataDir, "servidor.log");

    /// <summary>O sistema responde nesse endereço?</summary>
    public static async Task<bool> IsUpAsync(string url)
    {
        try
        {
            using var res = await Http.GetAsync(url.TrimEnd('/') + "/login");
            return (int)res.StatusCode < 500;
        }
        catch
        {
            return false;
        }
    }

    /// <summary>Alguém já está usando a porta neste computador (servidor ligado, talvez ainda carregando)?</summary>
    public static bool IsPortOpen(int port)
    {
        try
        {
            using var tcp = new TcpClient();
            return tcp.ConnectAsync("127.0.0.1", port).Wait(800) && tcp.Connected;
        }
        catch
        {
            return false;
        }
    }

    /// <summary>
    /// Inicia o servidor: versão de produção se já existir build (npm run build), senão modo desenvolvimento.
    /// </summary>
    public void Start(string projectPath, int port)
    {
        var hasBuild = File.Exists(Path.Combine(projectPath, ".next", "BUILD_ID"));
        var script = hasBuild ? "start" : "dev";
        Directory.CreateDirectory(AppConfig.DataDir);
        var log = new StreamWriter(LogPath, append: false) { AutoFlush = true };
        log.WriteLine($"[{DateTime.Now:G}] npm run {script} -- -p {port} em {projectPath}");

        var psi = new ProcessStartInfo("cmd.exe", $"/c npm run {script} -- -p {port}")
        {
            WorkingDirectory = projectPath,
            CreateNoWindow = true,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        _process = new Process { StartInfo = psi, EnableRaisingEvents = true };
        _process.OutputDataReceived += (_, e) => { if (e.Data != null) lock (log) log.WriteLine(e.Data); };
        _process.ErrorDataReceived += (_, e) => { if (e.Data != null) lock (log) log.WriteLine(e.Data); };
        _process.Exited += (_, _) => { lock (log) { log.WriteLine("[servidor encerrado]"); log.Dispose(); } };
        _process.Start();
        _process.BeginOutputReadLine();
        _process.BeginErrorReadLine();
    }

    public bool Started => _process is { HasExited: false };

    public void Dispose()
    {
        try
        {
            if (_process is { HasExited: false }) _process.Kill(entireProcessTree: true);
        }
        catch
        {
            // já encerrado
        }
        _process?.Dispose();
        _process = null;
    }
}
