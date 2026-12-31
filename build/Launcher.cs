using System;
using System.Diagnostics;
using System.IO;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using System.Drawing;

class SightlineLauncher {
    static Mutex mutex;
    static EventWaitHandle signal;
    static string address;
    static Process server;
    static NotifyIcon tray;
    static Control dispatch;
    static ApplicationContext context;
    static bool stopping;

    static void OpenPage() {
        if (!String.IsNullOrEmpty(address)) {
            try { Process.Start(address); }
            catch { MessageBox.Show("Open this address in your browser:\n" + address, "Sightline"); }
        }
    }
    static void Stop() {
        stopping = true;
        if (server != null) {
            try { if (!server.HasExited) server.Kill(); } catch {}
            server.Dispose();
        }
        tray.Visible = false;
        tray.Dispose();
        context.ExitThread();
    }
    [STAThread]
    static void Main(string[] args) {
        if (args.Length>0 && args[0]=="--smoke-test") {
            string smokeRoot=AppDomain.CurrentDomain.BaseDirectory;
            var info=new ProcessStartInfo(Path.Combine(smokeRoot,@"runtime\python.exe"),
                "-B -X utf8 -u app.py --no-browser");
            info.WorkingDirectory=smokeRoot; info.UseShellExecute=false;
            info.CreateNoWindow=true; info.RedirectStandardOutput=true;
            info.RedirectStandardError=true;
            var ready=new ManualResetEvent(false);
            using (var proc=new Process()) {
                proc.StartInfo=info;
                proc.OutputDataReceived+=delegate(object sender,DataReceivedEventArgs e) {
                    if (e.Data!=null && e.Data.Contains("Sightline is ready")) ready.Set();
                };
                proc.ErrorDataReceived+=delegate {};
                try {
                    proc.Start(); proc.BeginOutputReadLine(); proc.BeginErrorReadLine();
                    Environment.ExitCode=ready.WaitOne(30000)?0:1;
                } catch { Environment.ExitCode=1; }
                finally { try { if (!proc.HasExited) proc.Kill(); } catch {} }
            }
            return;
        }
        string suffix = new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory).Name;
        string mutexName = @"Local\SightlineAtlasLauncher-" + suffix;
        string eventName = @"Local\SightlineAtlasOpen-" + suffix;
        bool first;
        mutex = new Mutex(true, mutexName, out first);
        if (!first) {
            for (int i=0; i<30; i++) {
                try { using (var e=EventWaitHandle.OpenExisting(eventName)) { e.Set(); return; } }
                catch (WaitHandleCannotBeOpenedException) { Thread.Sleep(100); }
            }
            return;
        }
        signal = new EventWaitHandle(false, EventResetMode.AutoReset, eventName);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        dispatch = new Control();
        dispatch.CreateControl();
        var handle = dispatch.Handle;
        context = new ApplicationContext();
        tray = new NotifyIcon();
        tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        tray.Text = "Sightline Atlas";
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open Sightline", null, delegate { OpenPage(); });
        menu.Items.Add("Exit Sightline", null, delegate { Stop(); });
        tray.ContextMenuStrip = menu;
        tray.DoubleClick += delegate { OpenPage(); };
        tray.Visible = true;
        string root = AppDomain.CurrentDomain.BaseDirectory;
        string python = Path.Combine(root, @".venv-yolo\Scripts\python.exe");
        if (!File.Exists(python)) python = Path.Combine(root, @"runtime\python.exe");
        try {
            var info = new ProcessStartInfo(python, "-B -X utf8 -u app.py --no-browser");
            info.WorkingDirectory = root;
            info.UseShellExecute = false;
            info.CreateNoWindow = true;
            info.RedirectStandardOutput = true;
            info.RedirectStandardError = true;
            server = new Process();
            server.StartInfo = info;
            server.EnableRaisingEvents = true;
            server.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e) {
                if (e.Data == null) return;
                var m = Regex.Match(e.Data, @"http://127\.0\.0\.1:\d+/[^\s]*");
                if (m.Success && address == null) {
                    address = m.Value;
                    dispatch.BeginInvoke((Action)delegate { OpenPage(); });
                }
            };
            server.ErrorDataReceived += delegate { };
            server.Exited += delegate {
                if (!stopping) {
                    try { dispatch.BeginInvoke((Action)delegate {
                        MessageBox.Show("Sightline stopped. Check that the complete app folder is present.", "Sightline");
                        Stop();
                    }); } catch {}
                }
            };
            server.Start();
            server.BeginOutputReadLine();
            server.BeginErrorReadLine();
        } catch (Exception e) {
            MessageBox.Show("Could not start Sightline: " + e.Message, "Sightline");
            tray.Dispose();
            return;
        }
        var listener = new Thread(delegate() {
            while (true) {
                signal.WaitOne();
                try { dispatch.BeginInvoke((Action)delegate { OpenPage(); }); } catch { return; }
            }
        });
        listener.IsBackground = true;
        listener.Start();
        Application.Run(context);
        signal.Dispose();
        mutex.ReleaseMutex();
        mutex.Dispose();
    }
}

