using System;
using System.Runtime.InteropServices;
using System.Speech.Recognition;
using System.Text;
using System.Threading;
using System.Diagnostics;

class WindowsInput {
    [DllImport("user32.dll")]
    static extern short GetAsyncKeyState(int key);

    [STAThread]
    static int Main(string[] args) {
        Console.OutputEncoding = new UTF8Encoding(false);
        if (args.Length != 1) return 2;
        try {
            if (args[0] == "capture") return Microphone.Capture();
            if (args[0] == "buttons" || args[0] == "press") return WindowControls.Run(args[0]=="press");
            if (args[0] == "apps" || args[0] == "launch") return WindowsApps.Run(args[0]=="launch");
            if (args[0] == "cat" || args[0] == "face") return PaintCat.Run(args[0]=="face");
            if (args[0] == "dictate") {
                var installed = SpeechRecognitionEngine.InstalledRecognizers();
                if (installed.Count == 0) return 3;
                var language = installed[0];
                foreach (var item in installed)
                    if (item.Culture.Equals(System.Globalization.CultureInfo.CurrentUICulture)) language = item;
                using (var engine = new SpeechRecognitionEngine(language))
                using (var done = new ManualResetEvent(false)) {
                    engine.LoadGrammar(new DictationGrammar());
                    engine.AudioLevelUpdated += (sender, level) => Console.Error.WriteLine(level.AudioLevel);
                    try { engine.SetInputToDefaultAudioDevice(); }
                    catch { return 4; }
                    engine.InitialSilenceTimeout = TimeSpan.FromSeconds(12);
                    int status = 0;
                    engine.RecognizeCompleted += (sender, result) => {
                        if (result.Error != null) status = 5;
                        else if (!result.Cancelled && result.Result != null) Console.Write(result.Result.Text);
                        done.Set();
                    };
                    engine.RecognizeAsync(RecognizeMode.Single);
                    new Thread(() => {
                        try { if (Console.ReadLine() == "finish") engine.RecognizeAsyncStop(); }
                        catch (InvalidOperationException) {}
                    }) { IsBackground = true }.Start();
                    if (!done.WaitOne(27000)) return 5;
                    return status;
                }
            }
            // Observe only the configured trigger. No keyboard history or key suppression.
            int key = args[0] == "alt" ? 164 : args[0] == "mouse4" ? 5 : args[0] == "mouse5" ? 6 : 0;
            if (key == 0) return 2;
            var clock = Stopwatch.StartNew();
            long start = 0, previous = -1000;
            bool held = false;
            new Thread(() => { Console.ReadLine(); Environment.Exit(0); }) { IsBackground = true }.Start();
            Console.WriteLine("ready");
            while (true) {
                bool down = GetAsyncKeyState(key) < 0;
                long time = clock.ElapsedMilliseconds;
                if (down && !held) start = time;
                if (!down && held && time-start < 300) {
                    if (key != 164 || time-previous < 420) {
                        Console.WriteLine("activate");
                        previous = -1000;
                    } else previous = time;
                }
                held = down;
                Thread.Sleep(16);
            }
        } catch { return 1; }
    }
}
