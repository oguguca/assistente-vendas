using System.Windows;
using System.Windows.Controls;

namespace Vendas;

/// <summary>Janela simples para trocar o endereço do sistema (ex.: o endereço publicado na internet).</summary>
public sealed class UrlDialog : Window
{
    private readonly TextBox _box;

    public string Url => _box.Text.Trim();

    public UrlDialog(string current)
    {
        Title = "Endereço do sistema";
        Width = 480;
        SizeToContent = SizeToContent.Height;
        ResizeMode = ResizeMode.NoResize;
        WindowStartupLocation = WindowStartupLocation.CenterOwner;

        var panel = new StackPanel { Margin = new Thickness(16) };
        panel.Children.Add(new TextBlock
        {
            Text = "Use http://localhost:3000 para o sistema neste computador, ou o endereço publicado (ex.: https://seu-sistema.vercel.app).",
            TextWrapping = TextWrapping.Wrap,
            Margin = new Thickness(0, 0, 0, 8),
        });
        _box = new TextBox { Text = current, Padding = new Thickness(6), Margin = new Thickness(0, 0, 0, 12) };
        panel.Children.Add(_box);

        var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right };
        var ok = new Button { Content = "Salvar", Padding = new Thickness(14, 4, 14, 4), IsDefault = true, Margin = new Thickness(0, 0, 8, 0) };
        ok.Click += (_, _) =>
        {
            if (Uri.TryCreate(Url, UriKind.Absolute, out var u) && (u.Scheme == "http" || u.Scheme == "https"))
            {
                DialogResult = true;
            }
            else
            {
                MessageBox.Show(this, "Endereço inválido. Comece com http:// ou https://", "Vendas");
            }
        };
        var cancel = new Button { Content = "Cancelar", Padding = new Thickness(14, 4, 14, 4), IsCancel = true };
        buttons.Children.Add(ok);
        buttons.Children.Add(cancel);
        panel.Children.Add(buttons);
        Content = panel;
    }
}
