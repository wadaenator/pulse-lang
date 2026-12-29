#include "bench.h"
static int32_t ph=0,w=0,c=0;
static void enter(int32_t p){ph=p;c=0;act(ACT_LIGHT,p);}
void handle(int m,const int32_t*a,int32_t now){(void)a;(void)now;
if(m==MSG_REQUEST){w=1;return;}
c++;
if(ph==0){if(w&&c>=50)enter(1);}
else if(ph==1){if(c>=20){w=0;enter(2);}}
else if(c>=40)enter(0);}
