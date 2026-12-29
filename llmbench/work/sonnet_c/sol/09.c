#include "bench.h"
static int32_t en=100,busy=0;
void handle(int m,const int32_t*a,int32_t now){
if(m==MSG_ENERGY){en=a[0];return;}
if(en<80&&now>=busy){int32_t d=a[0],dir=d>=0?1:-1;
if(d>-90&&d<90){act(ACT_POUNCE,dir);busy=now+350;}else act(ACT_WALK,dir);}}
