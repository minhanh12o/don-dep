import cairocffi as c, math
from PIL import Image
im=Image.open('/tmp/r/icon.png').convert('RGBA'); im.save('build/icon.png'); im.save('build/icon.icns'); im.resize((256,256),Image.LANCZOS).save('src/ui/art/icon.png')
for k,n in((1,''),(2,'@2x')):
    s=c.ImageSurface(c.FORMAT_ARGB32,18*k,18*k); x=c.Context(s); x.scale(k,k); x.translate(9,9); x.rotate(math.radians(35)); x.set_source_rgb(0,0,0); x.set_line_cap(c.LINE_CAP_ROUND)
    x.set_line_width(1.7); x.move_to(0,-8.6); x.line_to(0,-.6); x.stroke()
    x.move_to(-1.7,-.9); x.line_to(1.7,-.9); x.line_to(2.6,1); x.line_to(-2.6,1); x.close_path(); x.fill()
    x.move_to(-2.8,2); x.line_to(2.8,2); x.line_to(4.6,7.6); x.line_to(-4.6,7.6); x.close_path(); x.fill()
    x.set_operator(c.OPERATOR_CLEAR); x.set_line_width(.8)
    for d in(-1,1): x.move_to(d*.9,3.8); x.line_to(d*1.6,8); x.stroke()
    s.write_to_png(f'src/ui/trayTemplate{n}.png')
