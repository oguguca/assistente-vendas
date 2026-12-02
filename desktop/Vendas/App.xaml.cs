using System.IO;
using System.Windows;
using System.Windows.Threading;

namespace Vendas;

public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        DispatcherUnhandledException += OnError;
        base.OnStartup(e);
    }

    private static void OnError(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        try
        {
            Directory.CreateDirectory(AppConfig.DataDir);
            File.AppendAllText(Path.Combine(AppConfig.DataDir, "erros.log"), $"[{DateTime.Now:G}] {e.Exception}\n\n");
        }
        catch
        {
            // sem log
        }
        MessageBox.Show($"Algo deu errado:\n\n{e.Exception.Message}", "Vendas", MessageBoxButton.OK, MessageBoxImage.Error);
        e.Handled = true;
    }
}
