(function(page,dpi){
 const api=Asc.editor,d=api.WordControl.m_oLogicDocument,section=d.Pages[page].GetFirstSectPr();
 const width=section.GetPageWidth(),height=section.GetPageHeight(),canvas=document.createElement('canvas');
 canvas.width=Math.round(width*dpi/25.4);canvas.height=Math.round(height*dpi/25.4);
 const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);
 const graphics=new AscCommon.CGraphics();graphics.init(context,canvas.width,canvas.height,width,height);graphics.m_oFontManager=AscCommon.g_fontManager;graphics.transform(1,0,0,1,0,0);
 const proto=AscWord.ParagraphContentDrawState.prototype,oldText=proto.handleText,oldRegular=proto.handleRegularElement,oldMarks=api.ShowParaMarks;
 const words=[],glyphs=[],states=new Map(),originalGrapheme=AscFonts.DrawGrapheme;
 AscFonts.DrawGrapheme=function(id,ctx,x,y){if(ctx===graphics)glyphs.push({page,text:String.fromCodePoint.apply(String,AscFonts.GetGraphemeCodePoints(id)),x,y});return originalGrapheme.apply(this,arguments);};
 function state(draw){const key=draw.Paragraph.GetId()+':'+draw.Line;let s=states.get(key);if(!s){s={word:null};states.set(key,s);}return s;}
 proto.handleText=function(text,direction){const s=state(this),cp=text.GetCodePoint();if(!s.word){s.word={text:'',x:this.X,y:this.calcY-this.yOffset,page,line:this.Line,paragraph:this.Paragraph.GetId()};words.push(s.word);}s.word.text+=String.fromCodePoint(cp);if(text.IsTemporaryHyphenAfter())s.word.text+='-';return oldText.apply(this,arguments);};
 proto.handleRegularElement=function(element){if(element.IsSpace()||element.IsParaEnd())state(this).word=null;return oldRegular.apply(this,arguments);};
 api.ShowParaMarks=false;
 try{d.DrawPage(page,graphics);return {page,width:canvas.width,height:canvas.height,dpi,words,glyphs,png:canvas.toDataURL('image/png')};}
 finally{AscFonts.DrawGrapheme=originalGrapheme;proto.handleText=oldText;proto.handleRegularElement=oldRegular;api.ShowParaMarks=oldMarks;}
})
