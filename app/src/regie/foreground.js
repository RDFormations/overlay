// Fenêtre au premier plan (Windows) : nom du processus, écran principal ou non, inactivité.
// Un seul PowerShell en tâche de fond, sans module natif. Ailleurs que sur Windows : rien.
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';

const PS = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System; using System.Runtime.InteropServices;
public class FgWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
  [StructLayout(LayoutKind.Sequential)] public struct MI { public int cbSize; public int l,t,r,b; public int wl,wt,wr,wb; public uint dwFlags; }
  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref MI mi);
  [StructLayout(LayoutKind.Sequential)] public struct LII { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LII p);
  public static int Primary(IntPtr h){ var m = MonitorFromWindow(h, 2); var mi = new MI(); mi.cbSize = Marshal.SizeOf(mi); if(!GetMonitorInfo(m, ref mi)) return -1; return (int)(mi.dwFlags & 1); }
  public static uint Idle(){ var p = new LII(); p.cbSize = (uint)Marshal.SizeOf(p); GetLastInputInfo(ref p); return ((uint)Environment.TickCount - p.dwTime) / 1000; }
}
"@
while ($true) {
  $h = [FgWin]::GetForegroundWindow(); $p = 0
  [void][FgWin]::GetWindowThreadProcessId($h, [ref]$p)
  $n = ''; try { $n = (Get-Process -Id $p).ProcessName } catch {}
  [Console]::Out.WriteLine((@{ app = $n.ToLower(); primary = [FgWin]::Primary($h); idle = [FgWin]::Idle() } | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 500
}
`;

export class Foreground extends EventEmitter {
  constructor() {
    super();
    this.app = null;
    this.primary = true;
    this.idle = 0;
    this.available = process.platform === 'win32';
    if (this.available) this.spawn();
  }
  spawn() {
    const encoded = Buffer.from(PS, 'utf16le').toString('base64');
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { windowsHide: true });
    this.ps = ps;
    let buf = '';
    ps.stdout.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        try {
          const j = JSON.parse(line);
          const changed = j.app !== this.app || (j.primary === 1) !== this.primary;
          this.app = j.app || null;
          this.primary = j.primary !== 0; // -1 = inconnu → on considère principal
          this.idle = j.idle || 0;
          if (changed) this.emit('change', { app: this.app, primary: this.primary });
          this.emit('tick');
        } catch {}
      }
    });
    ps.on('exit', () => setTimeout(() => this.spawn(), 3000).unref());
  }
  // Pour tester sans Windows (Réglages → Régie automatique → « Simuler une fenêtre »).
  simulate(app, primary = true) {
    this.app = app;
    this.primary = primary;
    this.idle = 0;
    this.emit('change', { app, primary });
  }
  close() {
    try { this.ps?.kill(); } catch {}
  }
}
