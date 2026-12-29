#include "bench.h"
static int32_t y=0,hold=0;
void handle(int m,const int32_t*a,int32_t now){(void)m;
int32_t p=y;y=y+(a[0]-y)/4;
if(p<500&&y>=500&&now>=hold){act(ACT_TRIGGER,y);hold=now+100;}}
