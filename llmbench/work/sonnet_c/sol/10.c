#include "bench.h"
#include <stdlib.h>
static int32_t sc[50],best=0,wh=25,init=0;
void handle(int m,const int32_t*a,int32_t now){(void)m;(void)now;
if(!init){for(int k=0;k<50;k++)sc[k]=100;init=1;}
int32_t i=a[0],l=a[1],c=0;
for(int k=0;k<20;k++)c+=abs(l-sc[(i+3*k+40)%50])*(20-k);
sc[i]=l;
if(c>best){best=c;wh=i;}
if(i==49){act(ACT_LOOK,wh);best=0;}}
