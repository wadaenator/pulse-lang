#include "bench.h"
static int32_t st=0,c=0;
void handle(int m,const int32_t*a,int32_t now){(void)m;(void)now;
if(a[0]==st){c=0;return;}
if(++c>=20){st=a[0];c=0;if(st==1)act(ACT_PRESS,1);else act(ACT_RELEASE,0);}}
