in vec3 vPos;
in vec3 vN;
in vec2 vUV;
in vec4 vTint;
in vec2 vContact;
flat in int matID;
flat in float entitySalt;
layout(location=0) out vec4 beauty;
uniform highp samplerCube envFront;
uniform highp samplerCube envLast;
uniform float probeMix;
uniform float environment;
uniform vec3 probeAt;
uniform vec3 probeOld;
uniform sampler2D materialTable;
uniform sampler2DArray signage;
uniform sampler2DArray posters;
uniform sampler2DArray akibamap;
uniform sampler2DArray survey;
uniform sampler2DArray peopleTex;
uniform sampler2DArray concrete;
uniform sampler3D volume;
uniform sampler2D mirrorTex;
uniform mat4 mirrorVP;
uniform int mirrorPass;
uniform float mirrorHeight;
uniform float reflection;
uniform sampler2D shadowTex;
uniform mat4 lightVP;
uniform vec2 shadowSize;
uniform int castShadow;
uniform vec4 headlights[8];
uniform vec4 headlights2[8];
uniform int countCars;
uniform int detailLevel;
vec4 row(int channel){return texelFetch(materialTable,ivec2(matID,channel),0);}
vec3 printed(int sheet,float slice,vec2 dx,vec2 dy){
 vec3 p=vec3(vUV,slice);
 if(sheet==1)return srgb(textureGrad(signage,p,dx,dy).rgb);
 if(sheet==2)return srgb(textureGrad(posters,p,dx,dy).rgb);
 if(sheet==3)return srgb(textureGrad(akibamap,p,dx,dy).rgb);
 if(sheet==4)return srgb(textureGrad(survey,p,dx,dy).rgb);
 if(sheet==5)return srgb(textureGrad(peopleTex,p,dx,dy).rgb);
 return vec3(1.);
}
float visibility(vec3 p,vec3 n,float cosine,float base){
 if(castShadow==0)return smoothstep(.13,.71,base);
 vec4 coord=lightVP*vec4(p+n*.047+sunDir*.031,1.);
 vec3 uvz=coord.xyz*.5+.5;
 float edge=smoothstep(.42,.497,max(abs(uvz.x-.5),abs(uvz.y-.5)));
 if(edge>=1.||uvz.z>=1.||uvz.z<=.0)return smoothstep(.13,.71,base);
 vec2 delta=shadowSize;
 float center=uvz.z-(.000119+.000211*(1.-cosine));
 float acc=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  float sampleZ=texture(shadowTex,uvz.xy+vec2(x,y)*delta*1.197).r;
  acc+=smoothstep(center-.00018,center+.000144,sampleZ);
 }
 return mix(acc*.111111,smoothstep(.13,.71,base),edge);
}
vec3 fresnelR(vec3 f,float dotNV,float rough){
 float g=1.-dotNV;
 return f+(max(vec3(1.-rough),f)-f)*g*g*g*g*g;
}
float stripes(vec2 coord,vec2 footprint,vec4 bond,out float mortar,out vec2 side){
 vec2 pw=max(vec2(.025),bond.xy);
 vec2 t=coord/pw;
 float stripe=floor(t.y);
 t.x+=mod(stripe,2.)*bond.w;
 vec2 q=fract(t)-.5;
 vec2 d=(.5-abs(q))*pw;
 vec2 fw=max(footprint,vec2(.000327));
 vec2 a=1.-smoothstep(vec2(bond.z)-fw*.43,vec2(bond.z)+fw*.68,d);
 float scale=1.-smoothstep(.19,.71,max(fw.x/pw.x,fw.y/pw.y));
 mortar=max(a.x,a.y)*scale;
 side=sign(q)*a*(1.-a)*(.4*scale);
 return (hash12(floor(t))-.5)*scale;
}
vec2 ripples(vec2 p){
 p*=2.4;
 vec2 i=floor(p);float a=hash12(i);
 vec2 f=fract(p)-vec2(.26+.48*fract(19.19*a),.26+.48*fract(a*22.1));
 float r=length(f);
 float t=fract(clockSec*(.66+.46*fract(a*12.73))+a*5.);
 float q=r-.324*t;
 float w=sin(q*145.)*exp(-1200.*q*q)*(1.-t)*(1.-smoothstep(.18,.285,r));
 return f*w/max(.0045,r);
}
vec3 fromRoad(vec3 p,vec3 albedo,vec3 normal,vec3 V,float d){
 vec3 light=vec3(.0);
 for(int i=0;i<8;++i){
  if(i>=countCars)break;
  vec4 info=headlights[i],extra=headlights2[i];
  vec2 local=p.xy-info.xy;
  vec2 facing=extra.xy;
  float along=dot(local,facing)-extra.z;
  if(along<-.9||along>12.)continue;
  float side=dot(local,vec2(-facing.y,facing.x));
  float zrel=info.z+.69-p.z;
  float q=along*along+side*side+zrel*zrel;
  float r=abs(abs(side)-.612);
  float beam=(1.-smoothstep(.347,.71+max(0.,along*.34),r))*(1.-smoothstep(1.,2.54,abs(zrel)));
  float strength=beam*smoothstep(-.86,.225,along)/(1.+q*.135);
  light+=info.w*strength*vec3(.965,.89,.794)*.946;
 }
 return light;
}
// Curtain wall interiors. The ray remains in world space while the observer moves.
// Separate floor pitches match the two tower meshes. Glazing below the first
// office storey is excluded: the retail and exhibition floors have real rooms.
uniform float occupancy;
float rectangleLight(vec2 point,vec2 period,vec2 size,float blur){
 vec2 d=abs(mod(point,period)-period*.5);
 vec2 halfSize=size*.5;
 vec2 edge=max(vec2(blur),vec2(.012));
 vec2 k=(1.-smoothstep(halfSize-edge,halfSize+edge,d))*min(vec2(1.),size/(edge*1.22));
 return k.x*k.y;
}
vec3 office(vec3 p,vec3 n,vec3 view,float d,float nv,bool east){
 float pitch=east?4.255:4.27035;
 float base=east?18.155:6.843;
 float floorID=floor((p.z-base)/pitch);
 float y=p.z-base-floorID*pitch;
 if(y<.58||y>3.78||floorID<0.||abs(n.z)>.145||d>416.)return vec3(0.);
 float front=smoothstep(.61,.94,y)*(1.-smoothstep(3.59,3.73,y));
 vec2 axis=normalize(vec2(-n.y,n.x));
 float x=abs(n.x)>abs(n.y)?p.y*sign(n.x):-p.x*sign(n.y);
 float width=east?8.67:8.48;
 float section=floor((x+.32)/width);
 vec2 cell=vec2(section,floorID)+(east?vec2(73.8,13.2):vec2(23.2,38.6));
 float number=hash12(cell);
 float cohort=hash12(vec2(floorID,east?-.32:54.7));
 float activeOffice=smoothstep(.83-occupancy,1.06-occupancy,cohort*.597+number*.446);
 if(activeOffice<.001)return vec3(0.);
 float cover=hash12(cell+vec2(3.59,-8.31));
 vec3 tint=mix(vec3(1.,.749,.47),vec3(.759,.882,1.),smoothstep(.087,.711,cover));
 float pane=mod(x+.32,width);
 float slope=dot(-view.xy,axis);
 float height=2.88;
 vec3 pos=vec3(pane,y-.82,0.);
 vec3 ray=vec3(slope,-view.z,max(.004,nv));
 vec2 plane=mix(vec2(0.),vec2(width,height),step(vec2(.0),ray.xy));
 vec2 t=(plane-pos.xy)/mix(ray.xy,vec2(.0001),lessThan(abs(ray.xy),vec2(.00001)));
 float back=6.91/ray.z;
 float depth=min(min(t.x,t.y),back);
 vec3 hit=pos+ray*max(0.,depth);
 float blur=min(.694,max(.017,(d+2.)*.00127/max(.28,nv)));
 float ceiling=step(height-.031,hit.y);
 float side=1.-smoothstep(.015,.086,min(hit.x,width-hit.x));
 float top=clamp(hit.y/height,0.,1.);
 float panel=.112+.184*top-.037*side;
 panel+=.066*ceiling;
 // Suspended acoustic tile ceiling with separate rows of light troughs.
 float lamp=rectangleLight(hit.xz,vec2(2.107,1.729),vec2(1.306,.228),blur)*ceiling;
 float rib=rectangleLight(hit.xz,vec2(.704,.866),vec2(.685,.839),blur);
 panel+=.046*ceiling*rib;
 float sill=smoothstep(.047,.206,hit.y);
 panel*=mix(.27,1.,sill);
 // Desks, lowered shades and occasional monitor silhouettes occupy different depths.
 float deskDist=2.14/ray.z;
 vec2 desk=pos.xy+ray.xy*deskDist;
 float object=rectangleLight(vec2(desk.x,desk.y-.353),vec2(1.714,1.674),vec2(.671,.399),blur)
             *(1.-smoothstep(1.5,1.61,desk.y))*smoothstep(0.,.13,depth-deskDist);
 panel*=1.-object*.859;
 float lower=hash12(cell+vec2(.21,17.7));
 float blind=smoothstep(3.75-2.47*lower,3.789-2.47*lower,y)*smoothstep(.324,.392,lower);
 float ripple=.967+.033*sin(93.*y)*(1.-smoothstep(18.,49.,d));
 float room=mix(panel+3.61*lamp,.352*ripple,blind*.93);
 float fade=front*smoothstep(.03,.57,nv)*(1.-smoothstep(300.,415.,d));
 float strength=activeOffice*fade*(.288+.24*cover)*(1.-.829*day);
 return tint*strength*room;
}
void main(){
 // At grazing angles a subpixel coverage error can exceed the physical
 // gap between an applied graphic and its backing. Prioritize only prints,
 // by at most 1/16 of a pixel in depth and never more than 4 cm along the ray.
 float eyeZ=1./gl_FragCoord.w;
 float printOffset=min(.04,.0625*max(abs(dFdx(eyeZ)),abs(dFdy(eyeZ))));
 int m=matID;
 vec3 p=vPos;
 // Gradients must be evaluated before the reflection clip and material branches.
 vec2 uvX=dFdx(vUV),uvY=dFdy(vUV);
 vec3 dpX=dFdx(p),dpY=dFdy(p);
 vec3 N=length(vN)>.001?normalize(vN):vec3(0.,0.,1.);
 // Tiny foreshortened bevels can extrapolate a varying well beyond its vertex range.
 vec2 visibilityMask=clamp(vContact,.0,1.);
 if(mirrorPass==1&&(p.z<mirrorHeight+.025||(p.z<mirrorHeight+.194&&abs(N.z)>.93)))discard;
 vec3 view=cameraPosition-p;
 float d=max(length(view),.001);
 vec3 V=view/d;
 if(dot(V,N)<0.)N=-N;
 vec4 a=row(0),props=row(1),code=row(2);
 int sheet=int(code.x+.5),mode=int(code.w+.5);
 gl_FragDepth=cityDepthFromDistance(eyeZ-(sheet>0&&sheet<5?printOffset:0.));
 float rough=clamp(props.x,.052,.97),metal=sat(props.y),coat=sat(props.z);
 float power=props.w;
 vec3 color=a.rgb;
 vec3 pre=N;
 float up=smoothstep(.627,.954,N.z);
 bool floorMat=mode==1||mode==2||mode==3||mode==4||mode==6;
 bool ground=up>.51&&(floorMat||abs(p.z)<.221)&&p.z<20.;
 vec3 T=abs(N.z)>.628?vec3(1,0,0):(abs(N.x)>abs(N.y)?vec3(0,1,0):vec3(1,0,0));
 vec3 B=abs(N.z)>.628?vec3(0,1,0):vec3(0,0,1);
 vec2 loc=vec2(dot(p,T),dot(p,B));
 vec2 locX=vec2(dot(dpX,T),dot(dpX,B)),locY=vec2(dot(dpY,T),dot(dpY,B));
 vec2 footprint=abs(locX)+abs(locY);
 float pixelSize=max(footprint.x,footprint.y);
 vec4 field=texture(volume,(p+N*.548+vec3(.0,.0,.112)+vec3(432.,252.,7.84))/vec3(864.,720.,36.));
 float skyView=mix(power2(field.a),.716,smoothstep(22.,48.,p.z));
 if(p.z<-1.)skyView*=.28;
 vec3 lightLocal=pow(field.rgb*(255./127.),vec3(2.));
 lightLocal*=mix(1.,.36,smoothstep(23.,45.,p.z));
 float detail=(1.-smoothstep(32.,98.,d))*(mirrorPass!=0?.36:1.);
 float cover=ground?coverInfo(p).y:0.;
 float humidity=wet*(1.-cover*(mode==3?.64:.596))*smoothstep(-2.6,.26,p.z+.26);
 float running=rain*(1.-cover);
 float film=0.,water=0.,crack=0.;
 vec4 grid=row(3),mortar=row(4);
 if(sheet>0){
  color=printed(sheet,code.y,uvX,uvY);
  if(sheet==4)color*=.78;
  if(sheet==5&&vTint.w>-.5){
   color*=mix(vec3(1.),clamp(vTint.rgb,.0,3.99),.989);
   float dye=hash12(vec2(entitySalt+10.,float(m)*.47));
   if(vTint.w>.15)color*=mix(vec3(1.),mix(vec3(.83,.91,1.11),vec3(1.18,.985,.81),dye),.58*sat(vTint.w));
  }
  if(mode==11){
   // Animated scan lines are confined to luminous display materials.
   float scan=1.-smoothstep(.004,.012,abs(dpX.z)+abs(dpY.z));
   float stripe=sin(p.z*337.+clockSec*18.)*scan;
   float led=1.+.021*stripe*detail+.033*sin(clockSec*.67+float(m));
   color*=led;
   float sweep=fract(clockSec*.047+float(m)*.117+p.z*.026+p.x*.0017);
   color+=vec3(.028,.037,.045)*exp(-1700.*power2(sweep-.56));
  }
 }
 vec2 side=vec2(0.);
 if(code.z>=-.01&&d<139.&&mirrorPass!=2){
  float repeatSize=max(.22,mortar.w);
  vec2 surf=loc/repeatSize,surfX=locX/repeatSize,surfY=locY/repeatSize;
  vec3 albedo=srgb(textureGrad(concrete,vec3(surf,code.z*2.),surfX,surfY).rgb);
  vec3 bump=textureGrad(concrete,vec3(surf,code.z*2.+1.),surfX,surfY).rgb;
  float layer=sat((luma(albedo)-.008)*2.43);
  if(mode==1)color=mix(vec3(.0093,.0108,.0133),color,clamp(.245+layer*.926,.0,1.));
  else if(mode==2||mode==3)color*=.368+.624*layer;
  else if(code.z==5.)color=mix(color,albedo,.63);
  else color*=.738+.414*layer;
  rough=mix(rough,.234+bump.z*.59,.61);
  side+=(bump.xy*2.-1.)*(ground?.31:.239)*detail;
 }
 if(grid.x>0.&&d<94.&&mirrorPass!=2){
  float scale=stripes(loc,footprint,grid,crack,side);
  color*=1.+scale*.24;
  color=mix(color,mortar.rgb*.613,crack*.79);
  rough+=crack*.116;
 }
 if(sheet==0&&detail>.001&&mirrorPass==0&&detailLevel>0){
  vec4 sampleInfo=row(5);
  // Rain staining, paint variation and fine grit use stable world coordinates.
  vec2 wall=loc*vec2(2.88,.25);
  float streak=grainNoise(wall)+mix(grainNoise(wall*vec2(7.1,2.13)),.5,smoothstep(.018,.068,footprint.x))*.49;
  float noise=grainNoise(loc*5.13)-.5;
  float f=(grainNoise(loc*34.+7.37)-.5)*(1.-smoothstep(.012,.038,pixelSize));
  float veil=(noise+.5*f)*sampleInfo.x*.92+(streak-.739)*mix(.14,.025,up);
  color*=max(.634,1.+veil*detail);
  rough+=veil*.119;
  if(mode==9&&N.z<.74){
   float rot=smoothstep(.68,1.19,streak+noise*.41+f*.24);
   color=mix(color,vec3(.204,.071,.018),rot*.37*detail);
   metal*=1.-rot*.53;
  }
 }
 if(ground){
  vec2 road=p.xy*vec2(.817,1.194);
  float basin=grainNoise(road*.618);
  basin=mix(basin,grainNoise(road*1.74+5.),.266);
  basin=mix(basin,grainNoise(road*5.123),.116);
  // Preserve the shape of puddles when individual surface ripples are subpixel.
  float rippleDetail=1.-.72*smoothstep(.026,.094,pixelSize);
  float rippleNoise=mix(.5,grainNoise(road*13.7),rippleDetail);
  basin+=.077*(rippleNoise-.5)-crack*.094;
  float flood=(mode==1?.53:mode==3?.282:.436);
  water=humidity*(1.-smoothstep(flood-.117,flood+.043,basin));
  if(mode==6){water=1.;humidity=1.;rough=.063;color=vec3(.011,.027,.029);}
  float dry=clamp(rough+.112,.3,.866);
  rough=mix(dry,mix(.246,.047,water),humidity);
  if(mode==3)rough=mix(rough,.178,.71);
  film=clamp(humidity*.335+water*.59+coat*.11+(mode==3?.237:0.),0.,.98);
  coat=max(film,coat);
  color*=1.-humidity*.253-water*.249;
  side*=1.-sat(.389*humidity+.568*water);
  side+=(vec2(rippleNoise,mix(.5,grainNoise(road*12.12+18.15),rippleDetail))-.5)*(.012+.018*wet);
  if(detailLevel>0&&mirrorPass==0&&running>.025&&d<24.)
   side+=ripples(p.xy)*(.055*running*(.23+water*.77)*(1.-smoothstep(.006,.021,pixelSize)));
  if(mode==6)side+=.037*vec2(sin(loc.x*3.18+loc.y*2.1-clockSec*1.2),cos(loc.y*5.+clockSec));
 }
 N=normalize(N+side.x*T+side.y*B);
 rough=clamp(rough,.048,.969);
 float NV=clamp(dot(N,V),.027,1.);
 float NL=sat(dot(N,sunDir));
 float Hemi=.52+.48*N.z;
 vec3 H=normalize(sunDir+V);
 float NH=sat(dot(N,H)),VH=sat(dot(V,H));
 vec3 R=reflect(-V,N);
 float occlusion=.121+.868*pow(sat(skyView),.744);
 float localOcclusion=.463+.537*visibilityMask.x;
 float broadOcclusion=.699+.301*visibilityMask.y;
 float ambientOcc=localOcclusion*broadOcclusion;
 vec3 scatter=daylight*(.298+.497*Hemi)*occlusion*ambientOcc;
 scatter+=day*vec3(.066,.053,.041)*(1.-sat(skyView))*localOcclusion;
 if(p.z<-1.)scatter*=.57;
 float shadow=.0;
 if(sun>.002&&NL>.0)shadow=mirrorPass==2?smoothstep(.13,.71,skyView):visibility(p,N,NL,skyView);
 vec3 direct=sunTint*(NL*shadow*sun);
 vec3 artificial=lightLocal*(.561+.497*Hemi)*lamps*localOcclusion*vec3(1.014,.986,.919);
 if(d<30.&&mirrorPass==0&&countCars>0&&p.z<3.8)
  artificial+=fromRoad(p,color,N,V,d)*(.379+lamps*.68);
 vec3 diffuse=scatter+artificial+direct;
 vec3 base=mix(vec3(.039+coat*.012),color,metal);
 float I=power2(rough);
 float dd=power2(I)/max(.00001,PI*power2(NH*NH*(power2(I)-1.)+1.));
 float k=power2(rough+1.)*.125;
 float G=1./max(.023,4.*mix(NV,1.,k)*mix(NL,1.,k));
 vec3 Fr=fresnelR(base,VH,.0);
 vec3 sunSpec=direct*Fr*min(dd*G,9.);
 vec3 skySpec=mix(horizon,zenith,sat(R.z));
 float wall=smoothstep(-.07,.37,R.z);
 skySpec*=mix(.078,1.,wall)*(.092+.743*sat(skyView));
 skySpec+=lightLocal*lamps*.234;
 if((rough<.42||metal>.42)&&d<118.&&mirrorPass==0){
  float win=mode==7?.87:.38;
  skySpec=mix(skySpec,sky(R)*mix(.113,.857,wall)*(.113+.746*skyView),win);
 }
 if(mirrorPass==0&&environment>.5&&d<92.&&(metal>.149||rough<.383||mode==7||coat>.412)){
  float gloss=1.-smoothstep(.186,.763,rough);
  float capture=gloss*(1.-smoothstep(27.,92.,d));
  float lod=clamp(rough*6.34-.316,.0,5.81);
  float boxR=mix(9.3,24.,smoothstep(.0,19.,d));
  vec3 look=R*boxR;
  vec3 dir=look+(p-probeAt)*min(.74,10./max(1.,d));
  vec3 context=textureLod(envFront,dir,lod).rgb;
  if(probeMix<.99){
   vec3 old=look+(p-probeOld)*min(.74,10./max(1.,d));
   context=mix(textureLod(envLast,old,lod).rgb,context,probeMix);
  }
  float mixS=mode==7?.937:ground?.741:.425+.49*metal;
  skySpec=mix(skySpec,context*mix(.842,1.05,rough),mixS*capture);
 }
 if(ground&&mirrorPass==0&&reflection>.01&&film>.019&&abs(p.z-mirrorHeight)<.435){
  vec4 uv=mirrorVP*vec4(p.xy,mirrorHeight,1.);
  vec2 f=uv.xy/max(.0001,uv.w)*.5+.5;
  vec2 distort=side*vec2(.157,.224)*min(1.,d*.29);
  f+=distort;
  vec2 mask=smoothstep(vec2(0.),vec2(.064),min(f,1.-f));
  float lod=clamp(rough*8.29+length(distort)*41.-.129,.0,5.87);
  vec3 sampleRefl=textureLod(mirrorTex,clamp(f,.001,.999),lod).rgb;
  skySpec=mix(skySpec,sampleRefl,mask.x*mask.y*reflection*.976);
 }
 vec3 F=fresnelR(base,NV,rough);
 if(ground)F=mix(F,vec3(.043+.842*pow(1.-sat(NV),3.91)),water);
 float vR=(1.-rough*.51);
 vec3 specular=skySpec*F*vR*mix(.39,1.,visibilityMask.x);
 if(ground)specular*=mix(.41,1.67,film);
 vec3 body=color*diffuse*(1.-metal*.81)*(vec3(1.)-F*.78);
 if(mode==5)body+=color*(.116+.351*day)*sat(.48+.52*dot(-N,sunDir));
 float radiance=power*mix(.638,.981,1.-day);
 if(sheet==4)radiance*=.43;
 if(mode==8)radiance*=1.+(1.-day)*.39;
 vec3 c=body+sunSpec+specular+color*radiance;
 if(mode==14||mode==15){
  if((mode==14||p.z>=18.16)&&abs(pre.z)<.15)c+=office(p,pre,V,d,NV,mode==15);
 }
 float transparency=1.;
 #ifdef WINDOW
  float edge=pow(1.-NV,3.38);
  transparency=clamp(a.a+edge*.463,.078,.921);
  vec3 tint=mix(vec3(.052,.085,.106),color,.491);
  c=tint*(.343*daylight+.21*lightLocal)+skySpec*(.333+.389*edge)+sunSpec+color*radiance;
 #endif
 float fog=1.-exp(-max(0.,d-3.)*density*(1.-.56*smoothstep(36.,170.,max(cameraPosition.z,p.z))));
 fog*=mix(.54,1.,smoothstep(-2.,2.,p.z));
 fog=mix(fog,1.,smoothstep(435.,1040.,d));
 c=mix(c,haze,fog);
 if(any(isnan(c)))c=haze;
 beauty=vec4(clamp(c,vec3(.0001),vec3(24.)),transparency);
}
