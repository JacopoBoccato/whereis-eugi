"""A structural wireframe, not a browser screenshot. The real DOM snapshot is layout-preview.html."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
FONT='/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'
BOLD='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
SERIF='/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf'
def render(width,path):
 scale=width/480
 def s(v):return round(v*scale)
 im=Image.new('RGB',(width,s(2440)),'#f6efe3');d=ImageDraw.Draw(im)
 def font(n,b=False,serif=False):return ImageFont.truetype(SERIF if serif else BOLD if b else FONT,s(n))
 def text(x,y,value,size=14,b=False,color='#48382e',serif=False):d.text((s(x),s(y)),value,font=font(size,b,serif),fill=color)
 def box(x,y,w,h,fill='#fffcf5',outline='#e1d7c6',r=12):d.rounded_rectangle((s(x),s(y),s(x+w),s(y+h)),radius=s(r),fill=fill,outline=outline,width=s(1))
 def wrapped(value,x,y,w,size=14,b=False,color='#48382e',serif=False):
  line='';yy=y
  for word in value.split():
   test=(line+' '+word).strip()
   if d.textlength(test,font=font(size,b,serif))>s(w) and line:text(x,yy,line,size,b,color,serif);yy+=size+5;line=word
   else:line=test
  if line:text(x,yy,line,size,b,color,serif);yy+=size+5
  return yy
 text(22,20,'dove sei, Eugi?',23,True)
 text(22,56,'LA TUA SETTIMANA',10,True);text(165,56,'EDIZIONE SPECIALE',10)
 d.line((s(22),s(80),s(458),s(80)),fill='#ded1bd',width=s(1))
 text(22,110,'Ciao Eugi, come va?',30,serif=True)
 text(22,153,'4 – 10 gennaio 2027',12,color='#77685b')
 box(22,188,436,106,fill='#683e2f',outline='#683e2f')
 text(40,205,'Un anno, con presenza.',17,True,color='#fff9ed')
 text(352,203,'0 / 52',18,color='#e7c77f')
 for i in range(52):
  x=40+(i%26)*15;y=242+(i//26)*16
  box(x,y,10,10,fill='#98745f' if i else '#e7c77f',outline='#98745f',r=2)
 box(22,314,436,970)
 text(42,336,'La tua settimana / 01',22,True)
 text(42,371,'Modificabile fino a domenica alle 20:00',12,color='#77685b')
 y=411
 fields=[('01','Come stai questa settimana?','rating'),('02','Dove ti trovi?','short'),('03','Cosa hai fatto questa settimana?','long'),('04','Highlight della settimana','short'),('05','Cosa farai la prossima settimana?','long'),('06','Fighe chiavate questa settimana','number'),('07','Di qualcosa alla PDB.','long')]
 for n,label,kind in fields:
  y=wrapped(f'{n}   {label}',42,y,385,15,True)+10
  h=40 if kind in ('short','number','rating') else 76
  if kind=='rating':
   for i in range(10):box(42+i*39,y,33,38,fill='#fbf7ef',r=6);text(52+i*39,y+10,str(i+1),13)
  else:
   box(42,y,396,h,fill='#fbf7ef',r=7)
   text(55,y+12,'0' if kind=='number' else 'Scrivi qui…',13,color='#a29784')
  y+=h+30
 # Separate cards for the two weekly-specific parts, then photo.
 y=1310
 box(22,y,436,174,fill='#faf3e3');text(42,y+20,'SOLO QUESTA SETTIMANA',10,True,color='#946927')
 wrapped('08   Quale piccola cosa vuoi portarti in questo nuovo anno?',42,y+47,390,15,True)
 box(42,y+100,396,54,fill='#fffcf5',r=7);text(55,y+114,'Raccontaci un po’…',13,color='#a29784')
 y+=194
 box(22,y,436,252,fill='#f7ede8');text(42,y+20,'UN MESSAGGIO PER UNA PERSONA SOLA',10,True,color='#946927')
 box(42,y+47,42,42,fill='#dfc7a2',outline='#dfc7a2',r=21);text(57,y+55,'?',22)
 text(96,y+51,'Destinatario della settimana',17,True)
 text(96,y+78,'Posto 1 di 9 · nome da assegnare',11,color='#77685b')
 text(42,y+113,'09   Il messaggio speciale',15,True)
 box(42,y+144,396,62,fill='#fffcf5',r=7);text(55,y+159,'Scrivi il tuo messaggio personale…',13,color='#a29784')
 text(42,y+222,'Lo riceverà solo la persona di turno.',11,color='#77685b')
 y+=272
 box(22,y,436,195);text(42,y+20,'10   Foto della settimana',17,True)
 box(42,y+57,396,82,fill='#fbf7ef',r=8);text(121,y+85,'Scegli una foto o scattala',15)
 text(75,y+158,'[ Scegli dalla galleria ]     [ Scatta una foto ]',13,color='#78551f')
 y+=215
 box(22,y,436,52,fill='#683e2f',outline='#683e2f',r=8);text(163,y+16,'Salva la settimana',16,True,color='white')
 y+=70
 im.crop((0,0,width,min(im.height,s(y)))).save(path)
Path('docs').mkdir(exist_ok=True)
render(720,'docs/layout-mobile.png')
print('Wireframe della struttura: docs/layout-mobile.png')
