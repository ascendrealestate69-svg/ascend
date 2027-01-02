# "choose one" comparison videos: hook -> numbered options -> summary board
import json,re,asyncio,subprocess,pathlib,sys
from PIL import Image
B=pathlib.Path('/home/claude/ig');A='/home/claude/ascend/'
P={str(p['id']):p for p in json.load(open(A+'properties.json'))}
s=open(B/'reel_b.py').read();g={};exec(compile(s[:s.index('async def cards')],'r','exec'),g)
CSS=g['CSS']+""".w{position:absolute;top:1215px;left:64px;width:850px;direction:rtl}.k{font-weight:900;font-size:112px;line-height:150px;color:#41FE6C;white-space:nowrap}
.n0{display:inline-block;background:#41FE6C;color:#000;font-weight:900;font-size:74px;line-height:104px;width:104px;text-align:center;margin-left:24px}
.r{display:flex;align-items:center}.r b{font-weight:900;font-size:66px;line-height:104px;white-space:nowrap}
.hk{position:absolute;top:1215px;left:64px;width:850px}.hk .k{font-size:118px;line-height:160px}.hk .s{font-weight:900;font-size:60px;line-height:92px}
.bd{position:absolute;inset:0;background:#000;padding:330px 130px 0 64px}.bd .t{font-weight:900;font-size:76px;line-height:112px;color:#41FE6C;margin-bottom:34px}
.row{display:flex;align-items:center;border-top:3px solid #333;padding:24px 0}.row .n0{font-size:54px;width:80px;line-height:80px;flex:none}.row p{font-weight:700;font-size:44px;line-height:64px;flex:1}.row i{font-style:normal;font-weight:900;font-size:54px;color:#41FE6C;direction:ltr}
.ft{margin-top:44px;font-weight:900;font-size:50px;line-height:78px}.ft span{direction:ltr;display:inline-block}"""
# key: hook, sub, [(id,img,crop,label,place,note)], board title, cta
V={
'39-budget-5m':('معاك 5 مليون؟','شوف تشتري إيه في 4 أماكن',[
 ('1797100000060',0,(0,0,1,.8),'شقة غرفة 71 م²','التجمع السادس','فيو جولف'),
 ('1797100000055',0,(.12,.08,1,.96),'شقة غرفتين 81 م²','6 أكتوبر','وصلة دهشور'),
 ('1797200000070',1,(0,.18,1,.95),'شاليه غرفتين 90 م²','العلمين الجديدة','على اللاجون'),
 ('1797100000053',0,(.12,.175,.95,.585),'دوبلكس 165 م²','العاصمة الإدارية','R8')],'هتختار أنهي؟'),
'40-alamein-4m':('العلمين بأقل<br>من 4 مليون','3 اختيارات.. تاخد أنهي؟',[
 ('1797300000034',0,(.02,.04,.98,.97),'استوديو 34 م²','بورتو جراندي','مقدم 5%'),
 ('1797300000035',1,(0,.28,1,1),'شاليه غرفتين 55 م²','بورتو جراندي','بدون مقدم'),
 ('1797300000038',2,(0,.05,.93,.93),'شاليه غرفتين 60 م²','بورتو جولف مارينا','مقدم 10%')],'هتختار أنهي؟'),
'41-rooms-capital':('غرفة ولا 2 ولا 3؟','نفس الكمبوند في العاصمة.. شوف فرق السعر',[
 ('1797100000050',1,(.42,.06,.97,.94),'غرفة – 65 م²','جاردنز، R8 العاصمة','مقدم 5%'),
 ('1797100000051',1,(.42,.06,.97,.94),'غرفتين – 105 م²','جاردنز، R8 العاصمة','مقدم 5%'),
 ('1797100000052',1,(.42,.02,.97,.98),'3 غرف – 145 م²','جاردنز، R8 العاصمة','مقدم 5%')],'إنت محتاج كام غرفة؟')}
HOOKIMG={'41-rooms-capital':('1797100000050',0,(.12,.175,.95,.585)),'40-alamein-4m':('1797300000038',1,(0,.03,1,.97))}
def img(i,x,c):
  im=Image.open(A+'images/'+P[i]['images'][x].split('/images/')[1]).convert('RGB');w,h=im.size;return im.crop((int(w*c[0]),int(h*c[1]),int(w*c[2]),int(h*c[3])))
def save(im,f,plan=False):
  W,H=1080*2,1180*2;r=W/H
  if plan:
    c=Image.new('RGB',(W,H),'#f7f4ea');k=min(W*.9/im.width,(H-620)/im.height);q=im.resize((int(im.width*k),int(im.height*k)),3);c.paste(q,((W-q.width)//2,540+(H-620-q.height)//2));c.save(f,quality=94);return
  w,h=im.size;cw,ch=(int(h*r),h) if w/h>r else (w,int(w/r));x=(w-cw)//2;y=(h-ch)//2;im.crop((x,y,x+cw,y+ch)).resize((W,H),3).save(f,quality=94)
fx=g['fx']
async def go(keys):
  from playwright.async_api import async_playwright
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=await b.new_page(viewport={'width':1080,'height':1920})
    for n in keys:
      hk,sub,O,bt=V[n];top=lambda l:f'<div class=logo><img src=file://{A}logo.png></div>'+(f'<div class=loc>{l}</div>' if l else '')
      H=[top('')+f'<div class=hk><div class=k>{hk}</div><div class=s>{sub}</div></div>']
      for j,(i,x,c,lb,pl,nt) in enumerate(O): H.append(top(pl)+f'<div class=w><div class=r><span class=n0>{j+1}</span><b>{lb}</b></div><div class=k>{P[i]["price"]:,}</div><div class=sub>جنيه سعر البداية – {fx(nt)}</div></div>')
      H.append(f'<div class=bd><div class=t>{bt}</div>'+''.join(f'<div class=row><span class=n0>{j+1}</span><p>{lb}<br>{pl}</p><i>{P[i]["price"]/1e6:.2f}M</i></div>'.replace('0M</i>','M</i>').replace('M</i>',' مليون</i>' ) for j,(i,x,c,lb,pl,nt) in enumerate(O))+f'<div class=ft>اكتب الرقم في كومنت<br><span>01004104887</span></div></div>'+f'<div class=logo style="background:none;padding-left:0"><img src=file://{A}logo.png></div>')
      for k,h in enumerate(H):
        (B/'r.html').write_text(f'<html dir=rtl lang=ar><meta charset=utf8><style>{CSS}.k{{width:max-content}}.row i{{direction:rtl}}</style><body>{h}</body></html>')
        await pg.goto(f'file://{B}/r.html');await pg.evaluate('document.fonts.ready')
        await pg.evaluate("document.querySelectorAll('.k,.s,.r').forEach(e=>{e.style.whiteSpace='nowrap';e.style.width='max-content';let z=parseFloat(getComputedStyle(e).fontSize);while(e.getBoundingClientRect().width>850&&z>40){z-=2;e.style.fontSize=z+'px';if(e.className=='r')e.querySelector('b').style.fontSize=z+'px'}})")
        await pg.screenshot(path=B/f'reel/{n}-p{k}.png',omit_background=True)
      plan=n.startswith('41');i,x,c=HOOKIMG.get(n) or O[-1 if n.startswith('39') else 0][:3]
      save(img(i,x,c),B/f'reel/{n}-i0.jpg')
      for j,o in enumerate(O): save(img(*o[:3]),B/f'reel/{n}-i{j+1}.jpg',plan)
    await b.close()
def render(n):
  m=len(V[n][2]);D=[1.9]+[2.3]*m+[3.4];T=sum(D);cmd=['ffmpeg','-y','-v','error'];f='';t=0
  for k in range(m+1): cmd+=['-i',str(B/f'reel/{n}-i{k}.jpg'),'-i',str(B/f'reel/{n}-p{k}.png')]
  cmd+=['-i',str(B/f'reel/{n}-p{m+1}.png'),'-stream_loop','1','-i',str(B/'reel/m.wav')]
  for k in range(m+1):
    fr=round(D[k]*30);z=f"1.12-0.10*on/{fr}" if k%2 else f"1+0.10*on/{fr}"
    f+=f"[{2*k}]zoompan=z='{z}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d={fr}:s=1080x1180:fps=30,pad=1080:1920:0:0:black,setsar=1[b{k}];[{2*k+1}]format=rgba,loop=-1:1,fps=30,trim=duration={D[k]}[t{k}];[b{k}][t{k}]overlay=x='if(lt(t,0.2),{0 if k==0 else 60}*(1-t/0.2),0)':y=0:shortest=1,format=yuv420p[v{k}];"
  f+=f"color=black:s=1080x1920:r=30:d={D[-1]}[bb];[{2*m+2}]format=rgba,loop=-1:1,fps=30,trim=duration={D[-1]}[tt];[bb][tt]overlay=shortest=1,format=yuv420p[v{m+1}];"
  f+=''.join(f'[v{k}]' for k in range(m+2))+f'concat=n={m+2}:v=1[v]'
  tmp=B/f'reel/tmp-{n}.mp4';out=B/f'out/reels/{n}.mp4'
  subprocess.run(cmd+['-filter_complex',f,'-map','[v]','-map',f'{2*m+3}:a','-t',str(T),'-af',f'afade=t=out:st={T-1}:d=1','-c:v','libx264','-preset','veryfast','-crf','20','-c:a','aac','-b:a','160k','-movflags','+faststart',str(tmp)],check=True);tmp.rename(out);print(out.name,round(T,1),out.stat().st_size//1024,'KB')
if __name__=='__main__':
  keys=[a for a in sys.argv[1:] if a in V] or list(V);asyncio.run(go(keys))
  W=Image.new('RGB',(6*300,len(keys)*533))
  for r,n in enumerate(keys):
    m=len(V[n][2])
    for k in range(m+2):
      c=Image.new('RGB',(1080,1920))
      if k<=m: c.paste(Image.open(B/f'reel/{n}-i{k}.jpg').resize((1080,1180)))
      t=Image.open(B/f'reel/{n}-p{k}.png').convert('RGBA');c.paste(t,(0,0),t);W.paste(c.resize((300,533)),(k*300,r*533))
  W.save('/tmp/p.jpg',quality=92)
  if 'render' in sys.argv: [render(n) for n in keys]
