using System;
using System.Diagnostics;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Threading;
using System.Collections.Generic;

static class PaintCat {
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr handle,out int pid);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x,int y);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point point);
    [DllImport("user32.dll")] static extern void mouse_event(uint action,uint x,uint y,uint data,UIntPtr extra);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr handle,uint flag);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr handle,out Rect rect);
    struct Rect { public int left,top,right,bottom; }
    static readonly List<Point[]> lines = new List<Point[]>();
    static void Stroke(params int[] pts) {
        var line=new List<Point>();
        for(int i=0;i<pts.Length;i+=2) line.Add(new Point(pts[i],pts[i+1]));
        lines.Add(line.ToArray());
    }
    static void Sketch(){
        Stroke(82,139,76,56,135,91,161,87,195,87,226,91,284,56,278,139,291,167,286,205,264,231,225,250,180,255,135,250,96,231,74,205,69,167,82,139);
        Stroke(95,115,92,83,119,100);
        Stroke(265,115,268,83,241,100);
        for(int x=130;x<=230;x+=100) Stroke(x-17,159,x-10,149,x,145,x+10,149,x+17,159);
        Stroke(170,175,190,175,180,184,170,175);
        Stroke(180,184,180,192,167,202,158,201,151,195);
        Stroke(180,192,193,202,202,201,209,195);
        for(int i=-1;i<=1;i++){Stroke(116,186+i*8,35,186+i*23);Stroke(244,186+i*8,325,186+i*23);}
    }
    static void Arc(int x,int y,int radius,int from,int to){
        var points=new List<Point>();
        for(int i=from;i<=to;i+=6){
            double angle=i*Math.PI/180;
            points.Add(new Point(x+(int)Math.Round(radius*Math.Cos(angle)),y+(int)Math.Round(radius*Math.Sin(angle))));
        }
        lines.Add(points.ToArray());
    }
    static void Face(){
        Arc(180,150,120,0,360);
        Arc(137,132,16,192,348);
        Arc(223,132,16,192,348);
        Arc(180,151,64,24,156);
        Stroke(110,158,124,158);
        Stroke(236,158,250,158);
    }
    static bool Mark(Color c) {return c.R==117 && c.G==38 && c.B==209;}
    // Locate two exact registration marks in our own new document. Never click guessed coordinates.
    static Point Origin(IntPtr hwnd){
        Rect r;
        if(!GetWindowRect(hwnd,out r))return Point.Empty;
        var bounds=Rectangle.Intersect(new Rectangle(r.left,r.top,r.right-r.left,r.bottom-r.top),System.Windows.Forms.SystemInformation.VirtualScreen);
        if(bounds.Width<370||bounds.Height<310)return Point.Empty;
        using(var shot=new Bitmap(bounds.Width,bounds.Height)){
            using(var g=Graphics.FromImage(shot))g.CopyFromScreen(bounds.Location,Point.Empty,bounds.Size);
            for(int y=0;y<bounds.Height-306;y+=3)for(int x=0;x<bounds.Width-366;x+=3){
                if(!Mark(shot.GetPixel(x,y))||!Mark(shot.GetPixel(x+360,y+300)))continue;
                return new Point(x+bounds.Left,y+bounds.Top);
            }
        }
        return Point.Empty;
    }
    static bool Safe(IntPtr window,Point point){
        return GetForegroundWindow()==window && GetAncestor(WindowFromPoint(point),2)==window && GetAsyncKeyState(27)>=0;
    }
    static void Button(uint flag){mouse_event(flag,0,0,0,UIntPtr.Zero);}
    public static int Run(bool face){
        SetProcessDPIAware();
        if(face)Face();else Sketch();
        string id="Pixel-"+Guid.NewGuid().ToString("N").Substring(0,10);
        string path=Path.Combine(Path.GetTempPath(),id+".png");
        using(var canvas=new Bitmap(370,310)){
            using(var g=Graphics.FromImage(canvas)){
                g.Clear(Color.White);
                using(var ink=new SolidBrush(Color.FromArgb(117,38,209))){
                    g.FillRectangle(ink,2,2,6,6);g.FillRectangle(ink,362,302,6,6);
                }
            }
            canvas.Save(path,ImageFormat.Png);
        }
        Process.Start(Path.Combine(Environment.SystemDirectory,"mspaint.exe"),"\""+path+"\"");
        for(int retry=0;retry<28;retry++){
            Thread.Sleep(260);
            if(GetAsyncKeyState(27)<0)break;
            IntPtr h=GetForegroundWindow();int pid;GetWindowThreadProcessId(h,out pid);
            using(var p=Process.GetProcessById(pid)){
                if(!p.ProcessName.Equals("mspaint",StringComparison.OrdinalIgnoreCase)||!p.MainWindowTitle.Contains(id))continue;
            }
            Point origin=Origin(h);
            if(origin.IsEmpty)continue;
            Rect before;GetWindowRect(h,out before);
            foreach(var line in lines){
                if(GetAsyncKeyState(1)<0)return 0;
                bool down=false;
                try{
                    foreach(Point pt in line){
                        Point next=new Point(origin.X+pt.X,origin.Y+pt.Y);
                        Rect now;Point cursor;
                        if(!GetWindowRect(h,out now)||!before.Equals(now)||!Safe(h,next)||!SetCursorPos(next.X,next.Y))return 0;
                        Thread.Sleep(22);
                        if(!GetCursorPos(out cursor)||cursor!=next||!Safe(h,next))return 0;
                        if(!down){Button(2);down=true;}
                    }
                }finally{if(down)Button(4);}
            }
            Console.Write((face?"Face":"Cat")+" strokes sent to Paint. Review and save the drawing.");return 0;
        }
        Console.Write("Could not verify the new Paint canvas at 100% zoom. No drawing attempted.");return 0;
    }
}
