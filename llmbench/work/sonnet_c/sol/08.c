#include "bench.h"
static int32_t run=0,prev=-1,ready=0;
void handle(int m,const int32_t*a,int32_t now){(void)m;
if(a[1]>60&&a[0]==prev)run++;else run=a[1]>60?1:0;
prev=a[0];
if(run>=3&&now>=ready){act(ACT_ESCAPE,a[0]);ready=now+300;run=0;}}
