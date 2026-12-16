precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
precision highp sampler3D;
const float PI=3.141592653589793;
uniform float clockSec;
uniform vec3 cameraPosition;
uniform vec3 sunDir;
uniform vec3 sunTint;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 haze;
uniform vec3 daylight;
uniform float day;
uniform float cloud;
uniform float violet;
uniform float rain;
uniform float wet;
uniform float density;
uniform float lamps;
uniform float sun;
uniform sampler2DArray skies;
uniform sampler2D roof;
float sat(float x){return clamp(x,0.,1.);}
float power2(float x){return x*x;}
float luma(vec3 a){return dot(a,vec3(.2126,.7152,.0722));}
float hash12(vec2 v){
 vec3 m=fract(vec3(v.xyx)*vec3(.1031,.11369,.13787));
 m+=dot(m,m.yzx+19.19);
 return fract((m.x+m.y)*m.z);
}
float grainNoise(vec2 p){
 vec2 ip=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec2 a=vec2(hash12(ip),hash12(ip+vec2(1.,.0)));
 vec2 b=vec2(hash12(ip+vec2(.0,1.)),hash12(ip+1.));
 return mix(mix(a.x,a.y,f.x),mix(b.x,b.y,f.x),f.y);
}
vec3 sky(vec3 ray){
 float z=clamp(ray.z,0.,1.);
 vec2 u=vec2(.5+atan(ray.y,ray.x)*.159154943+clockSec*.000135,.5+asin(z)*.318309886);
 vec3 cloudTex=textureLod(skies,vec3(u,0.),.4).rgb;
 vec3 blueTex=textureLod(skies,vec3(u,1.),.35).rgb;
 vec3 c=(exp2(mix(blueTex,cloudTex,cloud)*5.)-1.)*.2;
 float l=max(luma(c),.001);
 c=mix(c,vec3(l),.429+.412*cloud);
 vec3 skyC=mix(horizon,zenith,pow(z,.48));
 vec3 a=skyC*(.478+.537*min(vec3(2.05),c));
 float facing=sat(dot(sunDir,ray));
 a+=sunTint*pow(facing,12.)*(.12+.57*violet)*day*(1.-cloud*.69);
 a+=sunTint*sun*(.62*pow(facing,200.)+6.*smoothstep(.99984,.999975,facing));
 a+=horizon*violet*exp(-z*6.)*.23;
 return mix(haze,a,smoothstep(-.14,.04,ray.z));
}
vec2 roofUV(vec3 p){return (p.xy+vec2(432.,252.))/vec2(864.,720.);}
vec2 coverInfo(vec3 p){
 vec3 t=texture(roof,roofUV(p)).rgb;
 float height=t.r*127.5-7.84;
 return vec2(height,smoothstep(.29,.91,t.b)*smoothstep(.68,1.8,height-p.z));
}
vec3 srgb(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}
