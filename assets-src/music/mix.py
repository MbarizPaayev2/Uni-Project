import subprocess,numpy as np
F=r'C:\Users\idris\AppData\Local\Python\pythoncore-3.14-64\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v9.0.2.exe'
SR=44100; FILM=246.2
def rd(i): return np.frombuffer(subprocess.run([F,'-v','error','-i','dl/'+i+'.mp3','-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,dtype=np.float32).reshape(-1,2)
# id, film in, film out, song second at film in, fade in, fade out, [(film, dB)]
S=[('610597830',0.0,24.6,.9,2.0,3.2,[(0,0),(25,0)]),
   ('889202728',22.0,81.5,.4,1.2,5.0,[(0,-4.5),(60,-4.5),(76,-6)]),
   ('428578143',77.6,116.0,0.0,3.0,4.0,[(0,1),(100,1),(102,-3.5),(116,-3.5)]),
   ('457526781',111.5,149.0,128.2,4.0,2.4,[(0,-4),(131,-4),(146,-3)]),
   ('849481096',146.2,207.0,204.1,1.6,6.0,[(0,-.5),(199,0),(201,1)]),
   ('838919956',199.9,FILM,1.3,1.5,3.4,[(0,-3),(246,-1.5)])]
out=np.zeros((int(FILM*SR),2),np.float32)
for i,a,b,p,fi,fo,g in S:
    x=rd(i); n=int((b-a)*SR); s=int(p*SR); x=x[s:s+n]; n=len(x); t=a+np.arange(n)/SR
    e=np.sin(np.clip((t-a)/fi,0,1)*np.pi/2)*np.sin(np.clip((b-t)/fo,0,1)*np.pi/2)
    d=np.interp(t,[q[0] for q in g],[q[1] for q in g]); k=int(a*SR)
    m=min(n,len(out)-k); out[k:k+m]+=(x[:m]*(e*10**(d/20))[:m,None]).astype(np.float32)
pk=np.abs(out).max(); print('peak',pk); out*=.89/pk
h=SR*4; k=len(out)//h; print(' '.join('%d:%d'%(j*4,-v) for j,v in enumerate(20*np.log10(np.sqrt((out[:k*h].reshape(k,-1)**2).mean(1))+1e-6))))
raw=out.tobytes()
for f,c in (('film_score.mp3',['-c:a','libmp3lame','-b:a','128k']),('film_score.ogg',['-c:a','libvorbis','-q:a','4'])):
    r=subprocess.run([F,'-y','-v','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-',*c,f],input=raw,capture_output=True); print(f,r.returncode,r.stderr[-200:])
