using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Diagnostics;

// 16 kHz mono PCM. Prequeue a bounded recording and inspect only finished buffers.
static class Microphone {
    [StructLayout(LayoutKind.Sequential, Pack=2)]
    struct Format {
        public ushort tag, channels;
        public uint rate, bytesPerSecond;
        public ushort align, bits, extra;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Header {
        public IntPtr data;
        public uint length, recorded;
        public IntPtr user;
        public uint flags, loops;
        public IntPtr next, reserved;
    }
    [DllImport("winmm.dll")] static extern int waveInOpen(out IntPtr device, uint id, ref Format format, IntPtr cb, IntPtr data, uint flags);
    [DllImport("winmm.dll")] static extern int waveInPrepareHeader(IntPtr device, IntPtr header, int size);
    [DllImport("winmm.dll")] static extern int waveInAddBuffer(IntPtr device, IntPtr header, int size);
    [DllImport("winmm.dll")] static extern int waveInStart(IntPtr device);
    [DllImport("winmm.dll")] static extern int waveInReset(IntPtr device);
    [DllImport("winmm.dll")] static extern int waveInUnprepareHeader(IntPtr device, IntPtr header, int size);
    [DllImport("winmm.dll")] static extern int waveInClose(IntPtr device);
    static volatile bool finish;
    const int Samples=1600, Frames=270;
    public static int Capture() {
        var format=new Format {tag=1, channels=1, rate=16000, bytesPerSecond=32000, align=2, bits=16};
        IntPtr device;
        if(waveInOpen(out device,uint.MaxValue,ref format,IntPtr.Zero,IntPtr.Zero,0)!=0)return 4;
        int size=Marshal.SizeOf(typeof(Header)), prepared=0;
        IntPtr headers=Marshal.AllocHGlobal(size*Frames);
        IntPtr pcm=Marshal.AllocHGlobal(Samples*2*Frames);
        try {
            for(int i=0;i<Frames;i++){
                var ptr=headers+i*size;
                Marshal.StructureToPtr(new Header {data=pcm+i*Samples*2,length=Samples*2},ptr,false);
                if(waveInPrepareHeader(device,ptr,size)!=0)return 4;
                prepared++;
                if(waveInAddBuffer(device,ptr,size)!=0)return 4;
            }
            if(waveInStart(device)!=0)return 4;
            new Thread(()=>{finish=Console.ReadLine()=="finish";}){IsBackground=true}.Start();
            var watch=Stopwatch.StartNew();
            var block=new short[Samples];
            int frame=0, voiced=0, silent=0;
            while(frame<Frames && watch.ElapsedMilliseconds<28000){
                var h=(Header)Marshal.PtrToStructure(headers+frame*size,typeof(Header));
                if((h.flags&1)==0){Thread.Sleep(8);continue;}
                if(h.recorded!=Samples*2)return 4;
                Marshal.Copy(h.data,block,0,Samples);
                double energy=0;
                foreach(short sample in block)energy+=(double)sample*sample;
                double rms=Math.Sqrt(energy/Samples);
                Console.Error.WriteLine(Math.Min(100,(int)(rms/45)));
                if(rms>180){voiced++;silent=0;}else silent++;
                frame++;
                if(finish || (voiced>=2 && silent>=14) || (voiced<2 && frame>=120))break;
            }
            if(voiced<2 && !finish)return 0;
            var audio=new byte[frame*Samples*2];
            Marshal.Copy(pcm,audio,0,audio.Length);
            using(var output=new BinaryWriter(Console.OpenStandardOutput())){
                output.Write(0x46464952);output.Write(36+audio.Length);output.Write(0x45564157);
                output.Write(0x20746d66);output.Write(16);output.Write((short)1);output.Write((short)1);
                output.Write(16000);output.Write(32000);output.Write((short)2);output.Write((short)16);
                output.Write(0x61746164);output.Write(audio.Length);output.Write(audio);
            }
            return 0;
        } finally {
            waveInReset(device);
            for(int i=0;i<prepared;i++)waveInUnprepareHeader(device,headers+i*size,size);
            waveInClose(device);
            Marshal.FreeHGlobal(headers);Marshal.FreeHGlobal(pcm);
        }
    }
}
