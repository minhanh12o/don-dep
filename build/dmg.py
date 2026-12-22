# Tạo DMG kiểu Apple: kéo ứng dụng vào thư mục Ứng dụng
import os, shutil, subprocess as sp, math, datetime, cairocffi as c
from PIL import Image
from ds_store import DSStore
from mac_alias import Alias, VolumeInfo, TargetInfo
T='/home/claude/dmgtool/src/b/'; V='Don Dep'; ST='/tmp/dmgroot'; IMG='/tmp/dondep.hfs'; OUT='dist/Don-Dep-2.0.dmg'
W,H=660,420
def bg(k):
    s=c.ImageSurface(c.FORMAT_RGB24,W*k,H*k); x=c.Context(s); x.scale(k,k)
    g=c.LinearGradient(0,0,W,H)
    for p,r in((0,(.89,.95,1)),(.55,(.955,.98,1)),(1,(1,.97,.88))): g.add_color_stop_rgb(p,*r)
    x.set_source(g); x.paint()
    def t(s_,y,z,b,col):
        x.select_font_face('Inter',0,c.FONT_WEIGHT_BOLD if b else c.FONT_WEIGHT_NORMAL); x.set_font_size(z); e=x.text_extents(s_); x.move_to((W-e[2])/2-e[0],y); x.set_source_rgb(*col); x.show_text(s_)
    t('Cài đặt Dọn Dẹp',62,24,1,(.08,.13,.23)); t('Kéo cây chổi vào thư mục Ứng dụng',90,14,0,(.35,.41,.5))
    x.set_line_width(5); x.set_line_cap(c.LINE_CAP_ROUND); x.set_line_join(c.LINE_JOIN_ROUND); x.set_source_rgb(.09,.44,.91); x.move_to(290,205); x.line_to(368,205); x.stroke(); x.move_to(350,187); x.line_to(369,205); x.line_to(350,223); x.stroke()
    t('Lần đầu mở, nếu macOS chặn: Cài đặt → Quyền riêng tư & Bảo mật → Vẫn mở',384,12,0,(.35,.41,.5))
    p=f'/tmp/bg{k}.png'; s.write_to_png(p); return Image.open(p).convert('RGB')
shutil.rmtree(ST,ignore_errors=True); os.makedirs(ST+'/.background'); sp.check_call(['cp','-a','dist/Don Dep-darwin-arm64/Don Dep.app',ST])
os.symlink('/Applications',ST+'/Applications'); shutil.copy('build/icon.icns',ST+'/.VolumeIcon.icns')
a,b=bg(1),bg(2); a.save(ST+'/.background/nen.tiff',save_all=True,append_images=[],dpi=(72,72),compression='tiff_lzw')
b.save('/tmp/b2.tiff',dpi=(144,144),compression='tiff_lzw')
sp.check_call(['tiffcp','-c','lzw',ST+'/.background/nen.tiff','/tmp/b2.tiff','/tmp/nen.tiff']) if shutil.which('tiffcp') else None
if os.path.exists('/tmp/nen.tiff'): shutil.copy('/tmp/nen.tiff',ST+'/.background/nen.tiff')
now=datetime.datetime.now(datetime.timezone.utc)
al=Alias(volume=VolumeInfo(V,now,b'H+',0,0,b'\0\0'),target=TargetInfo(0,'nen.tiff',0,0,now,b'\0\0\0\0',b'\0\0\0\0',folder_name='.background',carbon_path=f'{V}:.background:nen.tiff',posix_path='/.background/nen.tiff'))
al.volume.posix_path='/Volumes/'+V
with DSStore.open(ST+'/.DS_Store','w+') as d:
    d['.']['vSrn']=('long',1)
    d['.']['bwsp']=dict(ShowStatusBar=False,ShowToolbar=False,ShowTabView=False,ShowPathbar=False,ShowSidebar=False,ContainerShowSidebar=False,PreviewPaneVisibility=False,SidebarWidth=180,WindowBounds='{{240, 180}, {%d, %d}}'%(W,H+28))
    d['.']['icvp']=dict(viewOptionsVersion=1,backgroundType=2,backgroundImageAlias=al.to_bytes(),backgroundColorRed=1.0,backgroundColorGreen=1.0,backgroundColorBlue=1.0,gridOffsetX=0.0,gridOffsetY=0.0,gridSpacing=100.0,arrangeBy='none',showIconPreview=True,showItemInfo=False,labelOnBottom=True,textSize=13.0,iconSize=128.0,scrollPositionX=0.0,scrollPositionY=0.0)
    d['Don Dep.app']['Iloc']=(180,210); d['Applications']['Iloc']=(480,210); d['.background']['Iloc']=(900,900); d['.VolumeIcon.icns']['Iloc']=(1020,900); d['.DS_Store']['Iloc']=(1140,900)
kb=int(sp.check_output(['du','-sk',ST]).split()[0]); 
with open(IMG,'wb') as f: f.truncate((kb+kb//8+20000)*1024)
sp.check_call(['mkfs.hfsplus','-v',V,IMG],stdout=sp.DEVNULL); q=dict(stdout=sp.DEVNULL,stderr=sp.DEVNULL)
sp.check_call([T+'hfs/hfsplus','-s','clone_link','-m','no',IMG,'addall',ST],**q); sp.check_call([T+'hfs/hfsplus',IMG,'attr','/','C'],**q)
os.makedirs('dist',exist_ok=True); sp.check_call([T+'dmg/dmg','-c','zlib','build',IMG,OUT],**q); print(OUT,os.path.getsize(OUT)//10**6,'MB')
