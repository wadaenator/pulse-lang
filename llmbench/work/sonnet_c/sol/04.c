#include "bench.h"
static int32_t last=0,al=0;
void handle(int m,const int32_t*a,int32_t now){(void)a;
if(m==MSG_BEAT){last=now;if(al){al=0;act(ACT_ALARM,0);}}
else if(!al&&now-last>=50){al=1;act(ACT_ALARM,1);}}
