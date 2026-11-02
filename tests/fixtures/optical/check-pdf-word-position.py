"""Compile the real CTextWord methods from the pinned native core checkout.

This is a unit test of the PDF writer, not a replacement renderer. The full
editor -> native converter -> PDF comparison remains the integration oracle.
"""
from pathlib import Path
import subprocess, sys, tempfile

source=Path(sys.argv[1]).read_text()
start=source.index('CTextWord::CTextWord()')
end=source.index('// CTextLine',start)
methods=source[start:end].rsplit('//----------------------------------------------------------------------------------------',1)[0]
program=r'''
#include <cstdlib>
#include <cmath>
#include <cstdio>
#define STR_BUF 64
class CTextWord {
public:
 CTextWord(); ~CTextWord();
 bool Add(unsigned char*,unsigned int,double,double,double);
 void CheckBuffer();
 unsigned char* m_pText; int m_nSize,m_nIndex;
 double m_dStartX,m_dStartY,m_dCurX;
};
'''+methods+r'''
int main(){
 unsigned char glyph[2]={0,1}; CTextWord word;
 double emitted=0,maximum=0;
 for(int i=0;i<100;i++){
  double x=i*3.333,previous=word.m_nIndex?word.m_dCurX:0;
  if(!word.Add(glyph,2,x,20,3.33)){
   emitted-=previous-x;
   word.m_nIndex=0;
   if(!word.Add(glyph,2,x,20,3.33))return 2;
  }
  maximum=std::fmax(maximum,std::fabs(emitted-x));
  emitted+=3.33;
 }
 std::printf("Maximum emitted glyph error: %.9f pt\n",maximum);
 return maximum<=0.010001?0:1;
}
'''
with tempfile.TemporaryDirectory(prefix='onlyoffice-pdf-word-unit-') as folder:
 p=Path(folder);(p/'test.cpp').write_text(program)
 subprocess.run(['c++','-std=c++11','-O2',str(p/'test.cpp'),'-o',str(p/'test')],check=True)
 sys.exit(subprocess.run([str(p/'test')]).returncode)
