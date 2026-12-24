using System;
using System.Runtime.InteropServices;
using System.Speech.Recognition;
using System.Text;
using System.Threading;
using System.Diagnostics;

class WindowsInput {
    [DllImport("user32.dll")]
    static extern short GetAsyncKeyState(int key);

    static int Main(string[] args) {
        Console.OutputEncoding = new UTF8Encoding(false);
        if (args.Length != 1) return 2;
        try {
            if (args[0] == "cat") return PaintCat.Run();
            if (args[0] == "dictate") {
                using (var engine = new SpeechRecognitionEngine()) {
                    engine.LoadGrammar(new DictationGrammar());
                    engine.AudioLevelUpdated += (sender, level) => Console.Error.WriteLine(level.AudioLevel);
                    engine.SetInputToDefaultAudioDevice();
                    engine.InitialSilenceTimeout = TimeSpan.FromSeconds(8);
                    var result = engine.Recognize();
                    if (result != null) Console.Write(result.Text);
                }
                return 0;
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
