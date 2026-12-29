#include "bench.h"
static int32_t last=0;
void handle(int m,const int32_t*a,int32_t now){(void)m;(void)now;
int32_t v=(a[2]-a[0])*60/1000;if(a[1]>700)v/=2;
if(v!=last){last=v;act(ACT_STEER,v);}}
