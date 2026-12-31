using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Windows.Forms;
using System.Drawing;
using System.ComponentModel;

class SightlineSetup : Form {
    ProgressBar bar = new ProgressBar();
    Label status = new Label();
    Button install = new Button();
    CheckBox desktop = new CheckBox();
    CheckBox launch = new CheckBox();
    BackgroundWorker worker = new BackgroundWorker();
    string target = ChooseTarget();
    static string ChooseTarget() {
        string parent=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs");
        string path=Path.Combine(parent,"Sightline-8.0.5");
        for (int i=2; Directory.Exists(path); i++) path=Path.Combine(parent,"Sightline-8.0.5-"+i);
        return path;
    }
    string failure;
    bool done;
    bool testMode;

    [STAThread]
    static void Main(string[] args) {
#if TEST
        var test = new SightlineSetup();
        test.testMode=true;
        test.target=Path.GetFullPath(args[0]);
        try { test.InstallFiles(); Environment.ExitCode=0; }
        catch (Exception ex) { File.WriteAllText(args[1],ex.ToString()); Environment.ExitCode=1; }
        return;
#endif
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new SightlineSetup());
    }
    SightlineSetup() {
        Text = "Sightline Setup";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        ClientSize = new Size(510,265);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(245,248,252);
        var title = new Label { Text="Install Sightline Atlas", Font=new Font("Segoe UI",19,FontStyle.Bold),
            ForeColor=Color.FromArgb(23,44,70), Location=new Point(22,18), AutoSize=true };
        Controls.Add(title);
        status.Location=new Point(24,67); status.Size=new Size(465,42);
        status.Text="Install a new copy for this Windows account. Existing running copies stay untouched.";
        Controls.Add(status);
        desktop.Text="Create desktop shortcut"; desktop.Checked=true;
        desktop.Location=new Point(24,111); desktop.AutoSize=true; Controls.Add(desktop);
        launch.Text="Open Sightline after installation"; launch.Checked=true;
        launch.Location=new Point(24,137); launch.AutoSize=true; Controls.Add(launch);
        bar.Location=new Point(24,171); bar.Size=new Size(460,16); Controls.Add(bar);
        install.Text="Install"; install.Location=new Point(369,207); install.Size=new Size(115,36);
        install.Click += delegate {
            if (done) { Close(); return; }
            if (Directory.Exists(target) && File.Exists(Path.Combine(target,"Sightline.exe"))) {
                if (MessageBox.Show("Sightline is already installed. Close it before updating. Continue?",
                    "Sightline Setup", MessageBoxButtons.YesNo)!=DialogResult.Yes) return;
            }
            install.Enabled=false; desktop.Enabled=false; launch.Enabled=false;
            status.Text="Installing Sightline. Please wait...";
            worker.RunWorkerAsync();
        };
        Controls.Add(install);
        worker.WorkerReportsProgress=true;
        worker.DoWork += delegate(object sender, DoWorkEventArgs e) {
            try { InstallFiles(); }
            catch (Exception ex) { failure=ex.Message; }
        };
        worker.ProgressChanged += delegate(object sender, ProgressChangedEventArgs e) {
            bar.Value=Math.Min(100,e.ProgressPercentage);
        };
        worker.RunWorkerCompleted += delegate {
            if (failure!=null) {
                status.Text="Installation failed. " + failure;
                install.Enabled=true; desktop.Enabled=true; launch.Enabled=true;
                MessageBox.Show(status.Text,"Sightline Setup");
                return;
            }
            done=true; bar.Value=100; status.Text="Sightline is installed. The desktop shortcut now opens the new copy.";
            install.Text="Finish"; install.Enabled=true;
            if (launch.Checked) {
                try { Process.Start(Path.Combine(target,"Sightline.exe")); }
                catch (Exception ex) { MessageBox.Show(ex.Message,"Sightline"); }
            }
        };
        FormClosing += delegate(object sender, FormClosingEventArgs e) {
            if (worker.IsBusy) e.Cancel=true;
        };
    }
    void ResourceFile(string name, string destination) {
        using (Stream input=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (FileStream output=File.Create(destination)) {
            if (input==null) throw new IOException("Missing installer resource.");
            input.CopyTo(output);
        }
    }
    void InstallFiles() {
        Directory.CreateDirectory(target);
        using (Stream stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Payload"))
        using (var zip=new ZipArchive(stream,ZipArchiveMode.Read)) {
            int total=zip.Entries.Count, index=0;
            foreach (var entry in zip.Entries) {
                string name=entry.FullName;
                if (!name.StartsWith("Sightline/",StringComparison.Ordinal)) continue;
                name=name.Substring(10).Replace('/',Path.DirectorySeparatorChar);
                if (String.IsNullOrEmpty(name)) continue;
                string path=Path.GetFullPath(Path.Combine(target,name));
                if (!path.StartsWith(target+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                    throw new IOException("Invalid package path.");
                if (name.EndsWith(Path.DirectorySeparatorChar.ToString())) { Directory.CreateDirectory(path); continue; }
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                using (var input=entry.Open())
                using (var output=File.Create(path)) input.CopyTo(output);
                index++;
                if (!testMode && index%30==0) worker.ReportProgress((index*95)/total);
            }
        }
        ResourceFile("Launcher",Path.Combine(target,"Sightline.exe"));
        ResourceFile("AppIcon",Path.Combine(target,"Sightline.ico"));
        if (testMode) return;
        string local=Path.Combine(target,"local_credentials.json");
        string source=Path.Combine(Path.GetDirectoryName(Application.ExecutablePath),
            @"Sightline-Configured\local_credentials.json");
        if (!File.Exists(source)) {
            string parent=Path.GetDirectoryName(target);
            string legacy=Path.Combine(parent,@"Sightline\local_credentials.json");
            if (File.Exists(legacy)) source=legacy;
            else if (Directory.Exists(parent)) {
                foreach (string folder in Directory.GetDirectories(parent,"Sightline-8.0.*")) {
                    string candidate=Path.Combine(folder,"local_credentials.json");
                    if (File.Exists(candidate)) { source=candidate; break; }
                }
            }
        }
        if (!File.Exists(local) && File.Exists(source)) File.Copy(source,local);
        string exe=Path.Combine(target,"Sightline.exe");
        if (desktop.Checked) Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"Sightline.lnk"),exe);
        Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),"Sightline.lnk"),exe);
        worker.ReportProgress(100);
    }
    void Shortcut(string path,string exe) {
        Type shellType=Type.GetTypeFromProgID("WScript.Shell");
        dynamic shell=Activator.CreateInstance(shellType);
        dynamic link=shell.CreateShortcut(path);
        link.TargetPath=exe;
        link.WorkingDirectory=target;
        link.IconLocation=exe+",0";
        link.Description="Sightline Atlas";
        link.Save();
    }
}
