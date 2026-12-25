using System;
using System.Text;

// Resolve the display name again at launch. Never accept a path or command line.
static class WindowsApps {
    public static int Run(bool launch) {
        Console.InputEncoding = new UTF8Encoding(false);
        string wanted = launch ? Console.ReadLine() : null;
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
        dynamic folder = shell.NameSpace("shell:AppsFolder");
        if (folder == null) return 2;
        dynamic match = null;
        foreach (dynamic item in folder.Items()) {
            string name = item.Name;
            if (String.IsNullOrWhiteSpace(name) || name.IndexOfAny(new char[]{'\r','\n'}) >= 0) continue;
            if (!launch) Console.WriteLine(name);
            else if (String.Equals(name,wanted,StringComparison.OrdinalIgnoreCase)) {
                if (match != null) return 3;
                match = item;
            }
        }
        if (!launch) return 0;
        if (match == null) return 4;
        match.InvokeVerb();
        return 0;
    }
}
