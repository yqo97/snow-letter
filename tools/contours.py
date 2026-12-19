import subprocess, numpy as np, os
FF = r"C:\Users\YQ\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin\ffmpeg.exe"
MUSIC = r"G:\MUSIC2"
names = ["JVKE - golden hour.mp3","Cécile Corbel、DAISHI DANCE - Take Me Hand.mp3","YOASOBI - 群青.mp3","Aimer - カタオモイ (单相思).mp3","The Chainsmokers、Halsey - Closer.mp3","supercell - My Dearest.mp3","澤野弘之、小林未郁 - βίος (生命).mp3"]
SR=22050
for name in names:
    p=os.path.join(MUSIC,name)
    raw=subprocess.check_output([FF,'-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','s16le','-'])
    y=np.frombuffer(raw,dtype=np.int16).astype(np.float32)/32768.0
    hop=SR*2; n=len(y)//hop
    rms=np.sqrt((y[:n*hop].reshape(n,hop)**2).mean(axis=1)+1e-12)
    db=20*np.log10(rms+1e-9)
    print("\n==",name,"==")
    # print compact 2s bars in rows of 10 (20s)
    for i in range(0,min(len(db), 170//2), 10):
        seg=db[i:i+10]
        print("%3ds: "%(i*2)+" ".join("%5.1f"%v for v in seg))
