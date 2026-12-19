import subprocess, numpy as np, os, json, sys
FF = r"C:\Users\YQ\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin\ffmpeg.exe"
MUSIC = r"G:\MUSIC2"
names = [
"Sadako - End (Interlude).mp3",
"Cécile Corbel、DAISHI DANCE - Take Me Hand.mp3",
"The Chainsmokers、Halsey - Closer.mp3",
"YOASOBI - 群青.mp3",
"JVKE - golden hour.mp3",
"Aimer - カタオモイ (单相思).mp3",
"supercell - My Dearest.mp3",
"澤野弘之、小林未郁 - βίος (生命).mp3",
"Jonas Blue、RAYE - By Your Side.mp3",
"Taylor Swift - Love Story.mp3",
"周杰伦 - 告白气球.mp3",
"周杰伦 - 手写的从前.mp3",
"Zidd - Call of Silence (Freely).mp3",
"EGOIST - Departures 〜あなたにおくるアイの歌〜 (Departures ～送给你的爱之歌～).mp3",
"Marshmello、Thomas Rhett - Where We Go.mp3",
"Shin Giwon Piano - Hush.mp3",
"Dennis Kuo - Track in Time (Piano Version).mp3",
"SomeLove - sacred play secret place (遗憾小曲).mp3",
"txmy - Ethereal.mp3",
"Ni#Co - Bleeding Love.mp3",
]
SR=22050
for name in names:
    p=os.path.join(MUSIC,name)
    if not os.path.exists(p):
        print("MISSING",name); continue
    dur=float(subprocess.check_output([FF.replace('ffmpeg.exe','ffprobe.exe'),'-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',p]).decode().strip())
    # only analyze first 150 seconds
    maxdur=min(dur,150)
    cmd=[FF,'-v','error','-t',str(maxdur),'-i',p,'-ac','1','-ar',str(SR),'-f','s16le','-']
    raw=subprocess.check_output(cmd)
    y=np.frombuffer(raw,dtype=np.int16).astype(np.float32)/32768.0
    hop=SR//10
    n=len(y)//hop
    frames=y[:n*hop].reshape(n,hop)
    rms=np.sqrt((frames**2).mean(axis=1)+1e-12)
    db=20*np.log10(rms+1e-9)
    # combine 0.5 sec bins
    def bins(step):
        m=len(db)//step
        return 20*np.log10(np.sqrt((10**(db[:m*step]/10)).reshape(m,step).mean(axis=1)+1e-12))
    b=bins(5)
    # biggest 1-sec jumps in energy (0.5s bin vs previous 2s avg)
    jumps=[]
    for i in range(4,len(b)):
        prev=np.mean(b[i-4:i-1])
        jumps.append((b[i]-prev,i*0.5,b[i],prev))
    jumps=sorted(jumps,reverse=True)[:5]
    # highest sustained 2s energy
    peaks=[]
    for i in range(0,len(b)-4):
        v=np.mean(b[i:i+4])
        peaks.append((v,i*0.5))
    peaks=sorted(peaks,reverse=True)[:3]
    print("\n==",name,"dur=%.1f"%dur)
    print("  loudest 2s chunks:", ", ".join("%.0fs:%+.1fdB"%(t, e) for e,t in peaks))
    print("  biggest rises:", ", ".join("%.1fs(%+.1f)"%(t,d) for d,t,e,pr in jumps))
