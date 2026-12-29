#include "bench.h"
static int32_t t=0,s=0,p=0;
void handle(int m,const int32_t*a,int32_t now){(void)now;
if(m==MSG_TARGET){t=a[0];return;}
int64_t e=(int64_t)t-a[0];
int64_t sum=s+e; if(sum>8000)sum=8000; if(sum<-8000)sum=-8000; s=(int32_t)sum;
int64_t d=e-p; p=(int32_t)e;
int64_t u=3*e+s/8+2*d; if(u>1000)u=1000; if(u<-1000)u=-1000;
act(ACT_MOTOR,(int32_t)u);}
