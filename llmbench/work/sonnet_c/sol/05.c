#include "bench.h"
static int64_t s=0;static int32_t n=0;
void handle(int m,const int32_t*a,int32_t now){(void)m;(void)now;
s+=a[0];if(++n==8){act(ACT_AVG,(int32_t)(s/8));s=0;n=0;}}
