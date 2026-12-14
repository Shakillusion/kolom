// Kolom native helper: reads the selected text from any app, pastes text back,
// and finds the caret. Runs as a child process; one request per line on stdin:
//   id \t command \t arg1 \t arg2 ...      (text arguments are base64 UTF-8)
// and answers one line on stdout:  id \t ok|err \t payload
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;

static class KolomHelper
{
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)]
    struct GUITHREADINFO
    {
        public int cbSize, flags; public IntPtr hwndActive, hwndFocus, hwndCapture, hwndMenuOwner, hwndMoveSize, hwndCaret;
        public RECT rcCaret;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Explicit, Size = 40)] // 64-bit INPUT is 40 bytes; any other size makes SendInput fail
    struct INPUT
    {
        [FieldOffset(0)] public uint type;
        [FieldOffset(8)] public KEYBDINPUT ki;
        [FieldOffset(8)] public long pad0;
        [FieldOffset(16)] public long pad1;
        [FieldOffset(24)] public long pad2;
    }

    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint tid, ref GUITHREADINFO gti);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref POINT p);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint flags);
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);

    // The app that owns a window: its exe name (e.g. "Figma") and its friendly name (e.g. "Figma Desktop").
    static string AppOf(IntPtr h)
    {
        uint pid;
        GetWindowThreadProcessId(h, out pid);
        if (pid == 0) return "\t";
        try
        {
            var p = System.Diagnostics.Process.GetProcessById((int)pid);
            string name = p.ProcessName, desc = "";
            try { desc = p.MainModule.FileVersionInfo.FileDescription ?? ""; } catch { }
            return name + "\t" + desc.Replace("\t", " ").Trim();
        }
        catch { return "\t"; }
    }

    // Apps with a visible window right now, one per line, for the "turn off in apps" picker.
    static string OpenApps()
    {
        var seen = new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var sb = new StringBuilder();
        EnumWindows((h, l) =>
        {
            if (!IsWindowVisible(h) || GetWindowTextLength(h) == 0 || GetWindow(h, 4) != IntPtr.Zero) return true; // 4 = owner
            string a = AppOf(h);
            string name = a.Split('\t')[0];
            if (name.Length > 0 && seen.Add(name)) sb.Append(a).Append('\n');
            return true;
        }, IntPtr.Zero);
        return B64(sb.ToString());
    }

    const int VK_SHIFT = 0x10, VK_CONTROL = 0x11, VK_MENU = 0x12, VK_LWIN = 0x5B, VK_RWIN = 0x5C;
    const int VK_LEFT = 0x25;
    const uint KEYUP = 0x2, EXTENDED = 0x1;

    static INPUT Key(int vk, bool up)
    {
        var i = new INPUT { type = 1 };
        i.ki.wVk = (ushort)vk;
        i.ki.dwFlags = (up ? KEYUP : 0) | (vk == VK_LEFT ? EXTENDED : 0);
        return i;
    }

    static void Send(params INPUT[] keys)
    {
        if (keys.Length == 0) return;
        uint sent = SendInput((uint)keys.Length, keys, Marshal.SizeOf(typeof(INPUT)));
        if (sent != keys.Length) throw new Exception("Windows blocked Kolom's key presses (error " + Marshal.GetLastWin32Error() + ")");
    }

    static bool Down(int vk) { return (GetAsyncKeyState(vk) & 0x8000) != 0; }

    // Wait until the user lets go of the hotkey (else Ctrl+C becomes Ctrl+Alt+C).
    static void ReleaseModifiers(int ms)
    {
        int[] mods = { VK_SHIFT, VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN };
        var end = DateTime.Now.AddMilliseconds(ms);
        while (DateTime.Now < end)
        {
            bool any = false;
            foreach (var m in mods) if (Down(m)) any = true;
            if (!any) return;
            Thread.Sleep(15);
        }
        foreach (var m in new[] { VK_SHIFT, VK_CONTROL, VK_MENU })
            if (Down(m)) Send(Key(m, true));
    }

    static void Combo(int mod, int vk)
    {
        Send(Key(mod, false), Key(vk, false), Key(vk, true), Key(mod, true));
    }

    // ----- clipboard -----
    static string GetClip()
    {
        for (int i = 0; i < 10; i++)
        {
            try { return Clipboard.ContainsText() ? Clipboard.GetText() : null; }
            catch { Thread.Sleep(30); }
        }
        return null;
    }

    static void SetClip(string text, bool isPrivate)
    {
        for (int i = 0; i < 10; i++)
        {
            try
            {
                if (string.IsNullOrEmpty(text)) { Clipboard.Clear(); return; }
                var d = new DataObject();
                d.SetData(DataFormats.UnicodeText, text);
                if (isPrivate)
                {
                    d.SetData("CanIncludeInClipboardHistory", new MemoryStream(BitConverter.GetBytes(0)));
                    d.SetData("CanUploadToCloudClipboard", new MemoryStream(BitConverter.GetBytes(0)));
                    d.SetData("ExcludeClipboardContentFromMonitorProcessing", new MemoryStream(new byte[1]));
                }
                Clipboard.SetDataObject(d, true, 5, 30);
                return;
            }
            catch { Thread.Sleep(30); }
        }
    }

    static string WaitClip(uint seq, int ms)
    {
        var end = DateTime.Now.AddMilliseconds(ms);
        while (DateTime.Now < end)
        {
            if (GetClipboardSequenceNumber() != seq) { Thread.Sleep(30); return GetClip(); }
            Thread.Sleep(15);
        }
        return null;
    }

    static bool Focus(IntPtr h)
    {
        if (h == IntPtr.Zero || !IsWindow(h)) return false;
        if (IsIconic(h)) ShowWindow(h, 9);
        var fg = GetForegroundWindow();
        if (fg == h) return true;
        uint pid;
        uint cur = GetCurrentThreadId();
        uint tfg = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out pid) : 0;
        bool attached = tfg != 0 && tfg != cur && AttachThreadInput(cur, tfg, true);
        BringWindowToTop(h);
        bool ok = SetForegroundWindow(h);
        if (attached) AttachThreadInput(cur, tfg, false);
        return ok;
    }

    static POINT Caret()
    {
        var fg = GetForegroundWindow();
        uint pid;
        var gti = new GUITHREADINFO();
        gti.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
        if (fg != IntPtr.Zero && GetGUIThreadInfo(GetWindowThreadProcessId(fg, out pid), ref gti)
            && gti.hwndCaret != IntPtr.Zero && (gti.rcCaret.B > 0 || gti.rcCaret.L > 0))
        {
            var p = new POINT { X = gti.rcCaret.L, Y = gti.rcCaret.B };
            ClientToScreen(gti.hwndCaret, ref p);
            return p;
        }
        POINT c;
        GetCursorPos(out c);
        c.Y = -c.Y - 1; // negative y marks "mouse, not caret"
        return c;
    }

    static string B64(string s) { return Convert.ToBase64String(Encoding.UTF8.GetBytes(s ?? "")); }
    static string Un64(string s) { return Encoding.UTF8.GetString(Convert.FromBase64String(s ?? "")); }

    // ----- commands -----
    static string Capture(bool selectAll)
    {
        var hwnd = GetAncestor(GetForegroundWindow(), 2);
        var caret = Caret();
        ReleaseModifiers(1000);
        string original = GetClip();
        uint seq = GetClipboardSequenceNumber();
        Combo(VK_CONTROL, 'C');
        string text = WaitClip(seq, 450);
        bool all = false;
        if ((text == null || text.Trim().Length == 0) && selectAll)
        {
            Combo(VK_CONTROL, 'A');
            Thread.Sleep(60);
            seq = GetClipboardSequenceNumber();
            Combo(VK_CONTROL, 'C');
            text = WaitClip(seq, 450);
            all = text != null && text.Trim().Length > 0;
        }
        if (text != null && original != null) SetClip(original, false);
        if (text == null || text.Trim().Length == 0) text = "";
        return hwnd.ToInt64() + "\t" + caret.X + "\t" + caret.Y + "\t" + (all ? 1 : 0) + "\t" + B64(text);
    }

    static void PasteNow(string text)
    {
        string previous = GetClip();
        SetClip(text, true);
        Thread.Sleep(40);
        Combo(VK_CONTROL, 'V');
        Thread.Sleep(450);
        if (previous != null) SetClip(previous, false);
    }

    static string Paste(IntPtr h, string text)
    {
        if (h != IntPtr.Zero) { Focus(h); Thread.Sleep(110); }
        ReleaseModifiers(600);
        PasteNow(text);
        return "";
    }

    // Select what Kolom pasted last time, then paste the new text over it.
    static string Replace(IntPtr h, string mode, string text)
    {
        if (h != IntPtr.Zero && GetAncestor(GetForegroundWindow(), 2) != h) { Focus(h); Thread.Sleep(110); }
        ReleaseModifiers(600);
        if (mode == "all") Combo(VK_CONTROL, 'A');
        else
        {
            int n = int.Parse(mode);
            const int chunk = 200;
            Send(Key(VK_SHIFT, false));
            for (int done = 0; done < n; done += chunk)
            {
                int k = Math.Min(chunk, n - done);
                var keys = new INPUT[k * 2];
                for (int i = 0; i < k; i++) { keys[i * 2] = Key(VK_LEFT, false); keys[i * 2 + 1] = Key(VK_LEFT, true); }
                Send(keys);
            }
            Send(Key(VK_SHIFT, true));
        }
        Thread.Sleep(40);
        PasteNow(text);
        return "";
    }

    static string Unprotect(string b64)
    {
        var plain = ProtectedData.Unprotect(Convert.FromBase64String(b64), null, DataProtectionScope.CurrentUser);
        return Convert.ToBase64String(plain);
    }

    static string Handle(string[] p)
    {
        switch (p[1])
        {
            case "ping": return "pong";
            case "selftest": Send(Key(VK_SHIFT, true)); return "keys ok, INPUT size " + Marshal.SizeOf(typeof(INPUT));
            case "fg": return GetAncestor(GetForegroundWindow(), 2).ToInt64().ToString();
            case "fgapp": return AppOf(GetAncestor(GetForegroundWindow(), 2));
            case "apps": return OpenApps();
            case "caret": { var c = Caret(); return c.X + "\t" + c.Y; }
            case "capture": return Capture(p[2] == "1");
            case "focus": return Focus(new IntPtr(long.Parse(p[2]))) ? "1" : "0";
            case "paste": return Paste(new IntPtr(long.Parse(p[2])), Un64(p[3]));
            case "replace": return Replace(new IntPtr(long.Parse(p[2])), p[3], Un64(p[4]));
            case "unprotect": return Unprotect(p[2]);
            default: throw new Exception("unknown command " + p[1]);
        }
    }

    [STAThread]
    static void Main()
    {
        SetProcessDPIAware();
        var stdin = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        var stdout = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
        string line;
        while ((line = stdin.ReadLine()) != null)
        {
            var p = line.Split('\t');
            if (p.Length < 2) continue;
            string reply;
            try { reply = p[0] + "\tok\t" + Handle(p); }
            catch (Exception e) { reply = p[0] + "\terr\t" + e.Message.Replace("\t", " ").Replace("\n", " "); }
            stdout.WriteLine(reply);
        }
    }
}
