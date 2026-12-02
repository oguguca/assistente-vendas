using System.Diagnostics;
using System.IO;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace Vendas;

public partial class MainWindow : Window
{
    private AppConfig _config = AppConfig.Load();
    private readonly LocalServer _server = new();
    private bool _webReady;

    public MainWindow()
    {
        InitializeComponent();
        Loaded += async (_, _) => await OpenAsync();
        Closed += (_, _) => _server.Dispose();
    }

    private void ShowStatus(string text, bool error = false)
    {
        Overlay.Visibility = Visibility.Visible;
        Web.Visibility = Visibility.Hidden;
        Status.Text = text;
        Progress.Visibility = error ? Visibility.Collapsed : Visibility.Visible;
        Actions.Visibility = error ? Visibility.Visible : Visibility.Collapsed;
    }

    private async Task OpenAsync()
    {
        ShowStatus("Abrindo...");
        var url = _config.Url.TrimEnd('/');

        if (!await LocalServer.IsUpAsync(url))
        {
            if (_config.IsLocal && _config.ProjectPath != null)
            {
                ShowStatus("Ligando o sistema neste computador...\nNa primeira vez pode levar até 1 minuto.");
                var port = new Uri(url).Port;
                // Se a porta já está em uso, o sistema está ligado e só está demorando para responder.
                if (!_server.Started && !LocalServer.IsPortOpen(port))
                {
                    _server.Start(_config.ProjectPath, port);
                }
                var up = false;
                for (var i = 0; i < 120 && !up; i++)
                {
                    await Task.Delay(1000);
                    up = await LocalServer.IsUpAsync(url);
                    if (!up && !_server.Started && !LocalServer.IsPortOpen(port)) break;
                }
                if (!up)
                {
                    ShowStatus("Não consegui ligar o sistema. Veja o registro para entender o motivo.", error: true);
                    return;
                }
            }
            else
            {
                ShowStatus($"Não consegui abrir {url}.\nConfira a internet ou o endereço do sistema.", error: true);
                return;
            }
        }

        try
        {
            await InitWebAsync();
        }
        catch (Exception ex)
        {
            ShowStatus("Falta o componente WebView2 do Windows. Instale em go.microsoft.com/fwlink/p/?LinkId=2124703\n\n" + ex.Message, error: true);
            return;
        }

        Web.CoreWebView2.Navigate(url);
    }

    private async Task InitWebAsync()
    {
        if (_webReady) return;
        var dataDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AssistenteVendas", "WebView2");
        var env = await CoreWebView2Environment.CreateAsync(userDataFolder: dataDir);
        await Web.EnsureCoreWebView2Async(env);

        var core = Web.CoreWebView2;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = true;
        core.Settings.IsPasswordAutosaveEnabled = true;

        // Links que abrem em nova aba (lojas, páginas oficiais) vão para o navegador padrão.
        core.NewWindowRequested += (_, e) =>
        {
            e.Handled = true;
            OpenExternal(e.Uri);
        };

        core.NavigationCompleted += (_, e) =>
        {
            if (e.IsSuccess)
            {
                Overlay.Visibility = Visibility.Collapsed;
                Web.Visibility = Visibility.Visible;
            }
            else if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
            {
                ShowStatus("A conexão com o sistema caiu.", error: true);
            }
        };

        core.DocumentTitleChanged += (_, _) =>
        {
            var t = core.DocumentTitle;
            Title = string.IsNullOrWhiteSpace(t) || t.StartsWith("http") ? "Vendas" : $"Vendas — {t}";
        };

        _webReady = true;
    }

    private static void OpenExternal(string uri)
    {
        if (Uri.TryCreate(uri, UriKind.Absolute, out var u) && (u.Scheme == "https" || u.Scheme == "http"))
        {
            Process.Start(new ProcessStartInfo(u.ToString()) { UseShellExecute = true });
        }
    }

    private async void Retry_Click(object sender, RoutedEventArgs e) => await OpenAsync();

    private async void ChangeUrl_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new UrlDialog(_config.Url) { Owner = this };
        if (dialog.ShowDialog() == true)
        {
            _config.Url = dialog.Url;
            _config.Save();
            _config = AppConfig.Load();
            await OpenAsync();
        }
    }

    private void OpenLog_Click(object sender, RoutedEventArgs e)
    {
        if (File.Exists(LocalServer.LogPath))
        {
            Process.Start(new ProcessStartInfo("notepad.exe", $"\"{LocalServer.LogPath}\""));
        }
        else
        {
            MessageBox.Show(this, "Ainda não há registro.", "Vendas");
        }
    }
}
