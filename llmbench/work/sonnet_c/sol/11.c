#include "bench.h"
static int32_t b[32],n=0,have=0,pos=0;
void handle(int m,const int32_t*a,int32_t now){(void)m;(void)now;
b[pos]=a[0];pos=(pos+1)%32;if(have<32)have++;
if(++n==16){n=0;int32_t mx=b[0];for(int i=1;i<have;i++)if(b[i]>mx)mx=b[i];act(ACT_MAX,mx);}}
