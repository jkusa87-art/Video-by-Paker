using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using LibVLCSharp.Shared;
using LibVLCSharp.WinForms;

namespace PakerPlayer;

/// <summary>Nazwa programu w języku systemu (brak języka = angielski).</summary>
internal static class AppName
{
    private static readonly Dictionary<string, string> Names = new()
    {
        ["pl"] = "Całe Twoje Wideo i Muzyka by Paker",
        ["en"] = "All Your Video and Music by Paker",
        ["de"] = "Ihre ganzen Videos und Musik by Paker",
        ["fr"] = "Toutes vos vidéos et votre musique by Paker",
        ["es"] = "Todos tus vídeos y música by Paker",
        ["it"] = "Tutti i tuoi video e musica by Paker",
        ["pt"] = "Todos os seus vídeos e música by Paker",
        ["nl"] = "Al uw video’s en muziek by Paker",
        ["cs"] = "Všechna vaše videa a hudba by Paker",
        ["sk"] = "Všetky vaše videá a hudba by Paker",
        ["uk"] = "Усі ваші відео та музика by Paker",
        ["ru"] = "Все ваши видео и музыка by Paker",
        ["tr"] = "Tüm Videolarınız ve Müziğiniz by Paker",
        ["zh"] = "您的全部视频和音乐 by Paker",
    };
    public static string Title => Names.GetValueOrDefault(CultureInfo.CurrentUICulture.TwoLetterISOLanguageName, Names["en"]);
}

internal static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        try {
            if (args.Length == 1 && args[0] == "--cleanup-shortcuts") return CleanupShortcuts();
            // The installed entry point opens the original online hub; file associations
            // and the explicit --local command open the native player directly.
            if (args.Length == 0 && TryOpenOnline()) return 0;
            Core.Initialize();
            if (args.Length > 1 && args[0] == "--smoke-test") return Smoke(args.Skip(1), false);
            if (args.Length > 1 && args[0] == "--smoke-dvd") return Smoke(args.Skip(1), true);
            bool loop = args.Length == 2 && args[0] == "--smoke-loop";
            bool lifecycle = loop || args.Length == 2 && args[0] == "--smoke-lifecycle";
            ApplicationConfiguration.Initialize();
            using var lib = lifecycle
                ? new LibVLC("--no-metadata-network-access", "--vout=dummy", "--aout=dummy", "--avcodec-hw=none")
                : new LibVLC("--no-metadata-network-access", "--no-video-title-show");
            using var window = new PlayerWindow(lib);
            int lifecycleExit = 7;
            if (loop) window.Shown += (_, _) => window.ProbeLoop(args[1], code => lifecycleExit = code);
            else if (lifecycle) window.Shown += (_, _) => window.ProbeLifecycle(args[1], code => lifecycleExit = code);
            else window.Shown += (_, _) => window.OpenFiles(args);
            Application.Run(window);
            return lifecycle ? lifecycleExit : 0;
        } catch (Exception ex) {
            if (args.FirstOrDefault() is "--smoke-test" or "--smoke-dvd" or "--smoke-lifecycle" or "--smoke-loop") return 2;
            MessageBox.Show(ex.Message, AppName.Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    static bool TryOpenOnline()
    {
        string exe = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "Video by Paker.exe"));
        try {
            if (!File.Exists(exe)) return false;
            using var child = Process.Start(new ProcessStartInfo(exe, "--online") { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(exe)! });
            return child != null;
        } catch { return false; }
    }

    // Remove only shortcuts demonstrably owned by this application. The installed
    // path is derived from this executable, never supplied by an external caller.
    static int CleanupShortcuts()
    {
        if (!OperatingSystem.IsWindows()) return 0;
        var root = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, ".."));
        var oldTarget = Path.Combine(root, "Video by Paker.exe");
        var newTarget = Path.Combine(root, "player", "PakerPlayer.exe");
        object? shell = null;
        int errors = 0;
        try {
            var type = Type.GetTypeFromProgID("WScript.Shell", throwOnError:true)!;
            shell = Activator.CreateInstance(type)!;
            foreach (var folder in new[]{Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                    Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory)}.Distinct(StringComparer.OrdinalIgnoreCase)) {
                if (string.IsNullOrEmpty(folder) || !Directory.Exists(folder)) continue;
                foreach (var file in Directory.EnumerateFiles(folder, "*.lnk", SearchOption.TopDirectoryOnly)) {
                    object? shortcut = null;
                    try {
                        if ((File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) continue;
                        shortcut = ((dynamic)shell).CreateShortcut(file);
                        dynamic link = shortcut;
                        string target = link.TargetPath, description = link.Description, arguments = link.Arguments;
                        if (!string.IsNullOrEmpty(arguments)) continue;
                        if (!string.Equals(target, oldTarget, StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(target, newTarget, StringComparison.OrdinalIgnoreCase)) continue;
                        bool manager = description == "Paker Manager shortcut: video";
                        bool installer = description is "Video by Paker" or "All Your Video by Paker" or "All Your Video and Music by Paker"; // dawna i obecna nazwa
                        if (manager || installer) File.Delete(file);
                    } catch { errors++; }
                    finally { if (shortcut != null && Marshal.IsComObject(shortcut)) Marshal.FinalReleaseComObject(shortcut); }
                }
            }
        } catch { errors++; }
        finally { if (shell != null && Marshal.IsComObject(shell)) Marshal.FinalReleaseComObject(shell); }
        return errors == 0 ? 0 : 1;
    }

    // Decode generated audio/video files using the exact runtime packaged with the installer.
    static int Smoke(IEnumerable<string> paths, bool dvd)
    {
        using var vlc = new LibVLC("--no-metadata-network-access", "--vout=dummy", "--aout=dummy", "--avcodec-hw=none");
        foreach (var path in paths) {
            if (dvd ? !Directory.Exists(path) : !File.Exists(path)) return 3;
            using var mp = new MediaPlayer(vlc);
            using var media = new Media(vlc, dvd ? PlayerWindow.DiscUri(path, false) : Path.GetFullPath(path), dvd ? FromType.FromLocation : FromType.FromPath);
            if (!mp.Play(media)) return 4;
            var until = Stopwatch.StartNew();
            while (until.Elapsed.TotalSeconds < 15 && mp.Time < 500 && mp.State != VLCState.Error) Thread.Sleep(50);
            var stats = media.Statistics;
            bool needVideo = dvd || Path.GetFileName(path).StartsWith("film",StringComparison.OrdinalIgnoreCase);
            bool ok = mp.Time >= 500 && mp.State != VLCState.Error && stats.DecodedAudio > 0 && (!needVideo || stats.DecodedVideo > 0);
            mp.Stop();
            if (!ok) return 5;
        }
        return 0;
    }
}

internal sealed class PlayerWindow : Form
{
    static readonly HashSet<string> Extensions = new(StringComparer.OrdinalIgnoreCase) {
        ".mp4",".mkv",".avi",".mov",".wmv",".mpg",".mpeg",".mpe",".vob",".mts",".m2ts",".ts",".webm",".3gp",".flv",".m4v",
        ".mp3",".wav",".flac",".aac",".m4a",".wma",".ogg",".opus",".aiff",".ac3",".iso",".dat"
    };
    static string T(string en) => Words.Get(en);
    readonly LibVLC lib;
    readonly MediaPlayer player;
    Media? media;
    readonly VideoView view = new() { Dock = DockStyle.Fill, BackColor = Color.Black };
    readonly ListBox queue = new() { Dock = DockStyle.Fill };
    readonly Label status = new() { AutoSize = true, Padding = new Padding(6) };
    readonly TrackBar seek = new() { Minimum = 0, Maximum = 1000, TickStyle = TickStyle.None, Dock = DockStyle.Fill };
    readonly TrackBar volume = new() { Minimum = 0, Maximum = 100, Value = 80, TickStyle = TickStyle.None, Width = 125 };
    readonly MenuStrip menu = new();
    readonly FlowLayoutPanel controls = new() { Dock = DockStyle.Fill, AutoSize = true, WrapContents = true, Padding = new Padding(6) };
    readonly TableLayoutPanel layout = new() { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 4 };
    readonly System.Windows.Forms.Timer timer = new() { Interval = 250 };
    readonly List<(string Source, bool Disc, string Label)> items = new();
    readonly System.Windows.Forms.Timer loopTimer = new() { Interval = 40 };
    readonly Stopwatch jumped = new();
    Button loop = null!;
    long from = -1, to = -1; // powtarzany fragment w milisekundach
    bool updating, full, closing, dark = true;
    int index = -1;
    public PlayerWindow(LibVLC lib)
    {
        this.lib = lib;
        player = new MediaPlayer(lib);
        Text = AppName.Title; Width = 1140; Height = 750; MinimumSize = new Size(700, 450);
        Font = new Font("Segoe UI", 10); KeyPreview = true;
        try { Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
        view.MediaPlayer = player;
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 76)); layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 24));
        layout.RowStyles.Add(new RowStyle(SizeType.AutoSize)); layout.RowStyles.Add(new RowStyle(SizeType.Percent,100));
        layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 40)); layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.Controls.Add(menu,0,0); layout.SetColumnSpan(menu,2);
        layout.Controls.Add(view,0,1); layout.Controls.Add(queue,1,1);
        layout.Controls.Add(seek,0,2); layout.Controls.Add(status,1,2);
        layout.Controls.Add(controls,0,3); layout.SetColumnSpan(controls,2);
        Controls.Add(layout); MainMenuStrip = menu;
        var file = new ToolStripMenuItem(T("File"));
        file.DropDownItems.Add(T("Open files…"), null, (_,_) => ChooseFiles());
        file.DropDownItems.Add(T("Open folder…"), null, (_,_) => ChooseFolder());
        file.DropDownItems.Add("DVD / VIDEO_TS…", null, (_,_) => ChooseDiscFolder());
        file.DropDownItems.Add("DVD", null, (_,_) => ChooseDrive(false));
        file.DropDownItems.Add("Audio CD", null, (_,_) => ChooseDrive(true));
        file.DropDownItems.Add(T("Clear queue"), null, (_,_) => { Stop(); items.Clear(); queue.Items.Clear(); index=-1; });
        var audio = new ToolStripMenuItem(T("Audio"));
        audio.DropDownOpening += (_,_) => FillTracks(audio, player.AudioTrackDescription?.Select(tr=>(tr.Id,tr.Name)), id => player.SetAudioTrack(id));
        var subs = new ToolStripMenuItem(T("Subtitles"));
        subs.DropDownOpening += (_,_) => {
            FillTracks(subs, player.SpuDescription?.Select(tr=>(tr.Id,tr.Name)), id => player.SetSpu(id));
            subs.DropDownItems.Add(T("Add subtitle file…"),null,(_,_) => {
                if(media == null) return;
                using var d = new OpenFileDialog{Filter=T("Subtitles")+"|*.srt;*.ass;*.ssa;*.vtt;*.sub;*.txt|"+T("All files")+"|*.*"};
                if(d.ShowDialog(this)==DialogResult.OK && !player.AddSlave(MediaSlaveType.Subtitle,new Uri(d.FileName).AbsoluteUri,true)) Error();
            });
        };
        var dvd = new ToolStripMenuItem("DVD");
        foreach(var cmd in new (string,uint)[]{(T("DVD menu"),0),(T("Activate"),1),("↑",2),("↓",3),("←",4),("→",5)}) {
            var n=cmd.Item2; dvd.DropDownItems.Add(cmd.Item1,null,(_,_)=>player.Navigate(n));
        }
        dvd.DropDownItems.Add(T("Previous chapter"), null, (_,_)=>player.PreviousChapter());
        dvd.DropDownItems.Add(T("Next chapter"), null, (_,_)=>player.NextChapter());
        var settings = new ToolStripMenuItem(T("View"));
        settings.DropDownItems.Add(T("Full screen (F11)"),null,(_,_)=>Fullscreen());
        settings.DropDownItems.Add(T("Deinterlace"),null,(_,_)=>player.SetDeinterlace("yadif"));
        settings.DropDownItems.Add(T("Disable deinterlace"),null,(_,_)=>player.SetDeinterlace(null));
        settings.DropDownItems.Add(T("Dark theme"),null,(_,_)=>Theme(true));
        settings.DropDownItems.Add(T("Light theme"),null,(_,_)=>Theme(false));
        menu.Items.AddRange(new ToolStripItem[]{file,audio,subs,dvd,settings});
        Button(T("Open"),ChooseFiles); Button("⏮",()=>Step(-1)); Button(T("Play / Pause"),Toggle);
        Button(T("Stop"),Stop); Button("⏭",()=>Step(1)); Button(T("Full screen"),Fullscreen); loop=Button("A-B",Repeat);
        new ToolTip().SetToolTip(loop,T("Repeat a part from A to B (R)"));
        controls.Controls.Add(new Label{Text=T("Volume"),AutoSize=true,Margin=new Padding(8,10,0,0)});
        controls.Controls.Add(volume); Button("YouTube / Online",Online);
        volume.ValueChanged += (_,_)=>player.Volume=volume.Value;
        seek.ValueChanged += (_,_)=>{if(!updating && player.IsSeekable) player.Position=seek.Value/1000f;};
        queue.DoubleClick += (_,_)=>{if(queue.SelectedIndex>=0) Play(queue.SelectedIndex);};
        AllowDrop=true; queue.AllowDrop=true; view.AllowDrop=true;
        foreach(Control c in new Control[]{this,queue,view}) {
            c.DragEnter+=(_,e)=>{if(e.Data?.GetDataPresent(DataFormats.FileDrop)==true)e.Effect=DragDropEffects.Copy;};
            c.DragDrop+=(_,e)=>{if(e.Data?.GetData(DataFormats.FileDrop) is string[] paths) OpenFiles(paths);};
        }
        KeyDown+=(_,e)=>{if(e.KeyCode==Keys.F11 || (full && e.KeyCode==Keys.Escape)){Fullscreen();e.Handled=true;} else if(e.KeyCode==Keys.R && e.Modifiers==Keys.None){Repeat();e.Handled=e.SuppressKeyPress=true;}};
        timer.Tick+=(_,_)=>RefreshProgress(); timer.Start();
        loopTimer.Tick+=(_,_)=>LoopBack();
        player.EndReached += (_,_)=>Post(()=>{if(player.State==VLCState.Ended) Step(1);});
        player.EncounteredError += (_,_)=>Post(()=>{if(player.State==VLCState.Error) Error();});
        player.Playing += (_,_)=>Post(()=>player.Volume=volume.Value);
        Theme(true);
        status.Text=T("Open a video or music file");
    }
    void Post(Action action) { if(!closing && IsHandleCreated) try { BeginInvoke((Action)(()=>{if(!closing)action();})); } catch(InvalidOperationException){} }
    Button Button(string text, Action action) {
        var b=new Button{Text=text,AutoSize=true,Padding=new Padding(5),FlatStyle=FlatStyle.Flat};
        b.Click+=(_,_)=>action(); controls.Controls.Add(b); return b;
    }
    void Theme(bool dark) {
        this.dark=dark;
        var bg=dark?Color.FromArgb(22,27,36):Color.FromArgb(240,242,245);
        var fg=dark?Color.White:Color.FromArgb(20,25,32);
        foreach(Control c in new Control[]{this,layout,menu,queue,controls,status,seek,volume}){c.BackColor=bg;c.ForeColor=fg;}
        foreach(Control c in controls.Controls){c.BackColor=bg;c.ForeColor=fg;}
        PaintLoop();
        foreach(ToolStripMenuItem item in menu.Items) { item.ForeColor=fg;item.BackColor=bg; }
    }
    static void FillTracks(ToolStripMenuItem item, IEnumerable<(int Id,string? Name)>? tracks, Action<int> select) {
        item.DropDownItems.Clear();
        foreach(var tr in tracks ?? Array.Empty<(int Id,string? Name)>()) { int id=tr.Id; item.DropDownItems.Add(tr.Name??id.ToString(),null,(_,_)=>select(id)); }
    }
    void ChooseFiles() {
        using var d=new OpenFileDialog{Multiselect=true,Filter=T("Media")+"|"+string.Join(";",Extensions.Where(x=>x!=".dat").Select(x=>"*"+x))+"|"+T("All files")+"|*.*"};
        if(d.ShowDialog(this)==DialogResult.OK)OpenFiles(d.FileNames);
    }
    void ChooseFolder() {
        using var d=new FolderBrowserDialog();
        if(d.ShowDialog(this)==DialogResult.OK) OpenFiles(new[]{d.SelectedPath});
    }
    public void OpenFiles(IEnumerable<string> paths) {
        int start=items.Count;
        foreach(string value in paths) {
            try {
                if(string.IsNullOrWhiteSpace(value)||!Path.IsPathFullyQualified(value))continue;
                string path=Path.GetFullPath(value);
                if(File.Exists(path)&&Extensions.Contains(Path.GetExtension(path))) Add(path,false,Path.GetFileName(path));
                else if(Directory.Exists(path)){
                    if(File.Exists(Path.Combine(path,"VIDEO_TS.IFO"))||File.Exists(Path.Combine(path,"VIDEO_TS","VIDEO_TS.IFO"))) Add(DiscUri(path,false),true,path);
                    else foreach(var f in Directory.EnumerateFiles(path).Where(p=>Extensions.Contains(Path.GetExtension(p))).OrderBy(p=>p,StringComparer.CurrentCultureIgnoreCase).Take(10000))Add(f,false,Path.GetFileName(f));
                }
            }catch(Exception){status.Text=T("Cannot open file or folder");}
        }
        if(items.Count>start)Play(start);
    }
    internal static string DiscUri(string path,bool audio) => (audio?"cdda":"dvd")+new Uri(Path.GetFullPath(path)).AbsoluteUri.Substring(4);
    void ChooseDiscFolder(){
        using var d=new FolderBrowserDialog();
        if(d.ShowDialog(this)==DialogResult.OK) {
            if(!File.Exists(Path.Combine(d.SelectedPath,"VIDEO_TS.IFO"))&&!File.Exists(Path.Combine(d.SelectedPath,"VIDEO_TS","VIDEO_TS.IFO"))){Error();return;}
            Add(DiscUri(d.SelectedPath,false),true,d.SelectedPath); Play(items.Count-1);
        }
    }
    void ChooseDrive(bool audio) {
        using var d=new Form{Text=audio?"Audio CD":"DVD",Width=390,Height=150,StartPosition=FormStartPosition.CenterParent,FormBorderStyle=FormBorderStyle.FixedDialog,MaximizeBox=false,MinimizeBox=false};
        var picker=new ComboBox{Dock=DockStyle.Top,DropDownStyle=ComboBoxStyle.DropDownList};
        foreach(var drive in DriveInfo.GetDrives().Where(x=>x.DriveType==DriveType.CDRom))picker.Items.Add(drive.Name);
        if(picker.Items.Count==0){MessageBox.Show(this,T("No optical drive found."));return;}
        picker.SelectedIndex=0;
        var ok=new Button{Text=T("Open"),Dock=DockStyle.Bottom,DialogResult=DialogResult.OK};
        d.Controls.Add(picker);d.Controls.Add(ok);d.AcceptButton=ok;
        if(d.ShowDialog(this)==DialogResult.OK && picker.SelectedItem is string root){Add(DiscUri(root,audio),true,(audio?"Audio CD ":"DVD ")+root);Play(items.Count-1);}
    }
    void Add(string source,bool disc,string name){items.Add((source,disc,name));queue.Items.Add(name);}
    void Play(int i){
        if(i<0||i>=items.Count)return;
        try{
            Single();player.Stop();media?.Dispose();media=null;index=i;queue.SelectedIndex=i;
            var item=items[i];media=new Media(lib,item.Source,item.Disc?FromType.FromLocation:FromType.FromPath);
            if(!player.Play(media))Error();else status.Text=item.Label;
        }catch(Exception){Error();}
    }
    void Step(int delta){if(index+delta>=0&&index+delta<items.Count)Play(index+delta);else if(delta>0)Stop();}
    void Toggle(){if(media==null){if(items.Count>0)Play(Math.Max(index,0));else ChooseFiles();}else if(player.State==VLCState.Ended||player.State==VLCState.Stopped)Play(index);else player.Pause();}
    void Stop(){Single();player.Stop();media?.Dispose();media=null;}
    // Powtarzanie fragmentu: kolejne naciśnięcia ustawiają początek i koniec, trzecie wyłącza.
    const long Shortest = 700;
    internal void Repeat(){
        if(media==null||!player.IsSeekable)return;
        if(to>=0){Single();Show(T("Repeat is off"));return;}
        long now=Math.Max(0,player.Time);
        if(from<0){from=now;PaintLoop();Show(string.Format(T("Part starts at {0}. Press again at the end."),Clock(from)));return;}
        long a=Math.Min(from,now), b=Math.Max(Math.Max(from,now),a+Shortest);
        // VLC podaje czas co ok. 0,3 s, więc koniec musi wypaść przed końcem pliku
        if(player.Length>0)b=Math.Min(b,player.Length-Shortest);
        if(b-a<Shortest){Single();Show(T("Repeat is off"));return;}
        from=a;to=b;jumped.Reset();loopTimer.Start();PaintLoop();
        Show(string.Format(T("Repeating {0} – {1}"),Clock(from),Clock(to)));
    }
    void LoopBack(){
        if(to<0||media==null||player.State!=VLCState.Playing||player.Time<to)return;
        if(jumped.IsRunning&&jumped.ElapsedMilliseconds<400)return; // odtwarzacz jeszcze nie podał nowego czasu
        player.Time=from;jumped.Restart();Loops++;
    }
    internal int Loops;
    void Single(){from=to=-1;loopTimer.Stop();PaintLoop();}
    void PaintLoop(){
        if(loop==null)return;
        loop.Text=from>=0&&to<0?"A-…":"A-B";
        loop.BackColor=from>=0?Color.FromArgb(255,122,26):BackColor;
        loop.ForeColor=from>=0||!dark?Color.FromArgb(20,25,32):Color.White;
    }
    static string Clock(long ms){var t=TimeSpan.FromMilliseconds(Math.Max(0,ms));return t.TotalHours>=1?t.ToString(@"h\:mm\:ss"):t.ToString(@"m\:ss");}
    // Na pełnym ekranie nie widać paska, więc komunikat pojawia się na filmie.
    void Show(string text){
        if(!full)return;
        player.SetMarqueeInt(VideoMarqueeOption.Enable,1);player.SetMarqueeInt(VideoMarqueeOption.Size,28);
        player.SetMarqueeInt(VideoMarqueeOption.X,24);player.SetMarqueeInt(VideoMarqueeOption.Y,24);
        player.SetMarqueeInt(VideoMarqueeOption.Timeout,2500);player.SetMarqueeString(VideoMarqueeOption.Text,text);
    }
    void Error(){status.Text=T("Cannot play — check format, disc and protection.");}
    void RefreshProgress(){
        if(media==null)return;
        updating=true;
        try{seek.Enabled=player.IsSeekable;seek.Value=Math.Clamp((int)(player.Position*1000),0,1000);if(player.State is VLCState.Playing or VLCState.Paused)status.Text=TimeSpan.FromMilliseconds(Math.Max(0,player.Time)).ToString(@"hh\:mm\:ss")+" / "+TimeSpan.FromMilliseconds(Math.Max(0,player.Length)).ToString(@"hh\:mm\:ss")+(to>=0?"  A-B "+Clock(from)+"–"+Clock(to):from>=0?"  A "+Clock(from):"");}
        finally{updating=false;}
    }
    void Fullscreen(){
        full=!full;
        if(full){FormBorderStyle=FormBorderStyle.None;WindowState=FormWindowState.Maximized;menu.Visible=false;queue.Visible=false;controls.Visible=false;seek.Visible=false;status.Visible=false;layout.ColumnStyles[0].Width=100;layout.ColumnStyles[1].Width=0;layout.RowStyles[2].Height=0;}
        else{FormBorderStyle=FormBorderStyle.Sizable;WindowState=FormWindowState.Normal;menu.Visible=true;queue.Visible=true;controls.Visible=true;seek.Visible=true;status.Visible=true;layout.ColumnStyles[0].Width=76;layout.ColumnStyles[1].Width=24;layout.RowStyles[2].Height=40;}
    }
    void Online(){
        string exe=Path.GetFullPath(Path.Combine(AppContext.BaseDirectory,"..","Video by Paker.exe"));
        try { Process.Start(new ProcessStartInfo(exe,"--online"){UseShellExecute=false}); }catch(Exception ex){MessageBox.Show(this,ex.Message);}
    }
    // Automated Windows UI probe: real media decoding with a dummy output,
    // ensure playback time continues across minimize and Close ends the form.
    internal async void ProbeLifecycle(string path, Action<int> finish)
    {
        int result = 7;
        try {
            OpenFiles(new[]{Path.GetFullPath(path)});
            var watch = Stopwatch.StartNew();
            while(player.Time < 250 && watch.Elapsed.TotalSeconds < 12 && player.State != VLCState.Error) await Task.Delay(50);
            long before = player.Time;
            if (before >= 250 && player.State == VLCState.Playing) {
                WindowState = FormWindowState.Minimized;
                watch.Restart();
                while(player.Time < before+500 && watch.Elapsed.TotalSeconds < 5 && player.State != VLCState.Error) await Task.Delay(50);
                if (WindowState == FormWindowState.Minimized && player.Time >= before+500 && player.State == VLCState.Playing) result=0;
            }
        } catch { result=7; }
        finally { finish(result); Close(); }
    }
    // Sprawdza powtarzanie: odtwarzacz ma co najmniej dwa razy wrócić do początku fragmentu i nie dojść do końca pliku.
    internal async void ProbeLoop(string path, Action<int> finish)
    {
        int result = 8;
        try {
            OpenFiles(new[]{Path.GetFullPath(path)});
            var watch = Stopwatch.StartNew();
            while((player.Time < 500 || !player.IsSeekable) && watch.Elapsed.TotalSeconds < 12) await Task.Delay(20);
            Repeat(); long a = from;
            while(player.Time < a+900 && watch.Elapsed.TotalSeconds < 15) await Task.Delay(20);
            Repeat(); long b = to, top = 0;
            bool set = a >= 500 && b >= a+Shortest;
            watch.Restart();
            while(Loops < 3 && watch.Elapsed.TotalSeconds < 12) { top = Math.Max(top, player.Time); await Task.Delay(20); }
            bool looped = Loops >= 3 && top < b+700 && player.State == VLCState.Playing;
            Repeat();
            if (set && looped && from < 0 && to < 0 && !loopTimer.Enabled) result = 0;
        } catch { result = 9; }
        finally { finish(result); Close(); }
    }
    protected override void OnFormClosing(FormClosingEventArgs e){ closing=true;timer.Stop();loopTimer.Stop();player.Stop();view.MediaPlayer=null;media?.Dispose();media=null;player.Dispose();timer.Dispose();loopTimer.Dispose();base.OnFormClosing(e); }
}
