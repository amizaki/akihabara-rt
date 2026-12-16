precision highp float;
precision highp int;
precision highp isampler2D;
uniform mat4 projectionMatrix;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
in vec4 position;
in vec4 info;
#ifdef ENTITY
 in vec4 tr0;
 in vec4 tr1;
 in vec4 tr2;
 in vec4 motion;
#endif
#ifdef CLOTH
 in vec2 ward;
 uniform isampler2D gait;
#endif
out vec3 vPos;
out vec3 vN;
out vec2 vUV;
out vec4 vTint;
out vec2 vContact;
flat out int matID;
flat out float entitySalt;

vec3 octNormal(float z){
 vec2 xy=vec2(mod(z,256.),floor(z/256.))/127.-1.;
 vec3 n=vec3(xy,1.-abs(xy.x)-abs(xy.y));
 float t=max(-n.z,0.);
 n.xy+=mix(vec2(t),vec2(-t),step(vec2(.0),n.xy));
 return normalize(n);
}
#ifdef CLOTH
 ivec4 samplePose(int slot,int key){
  int row=int(motion.y)+(key%12)*int(motion.z)+(slot>>11);
  return texelFetch(gait,ivec2(slot&2047,row),0);
 }
#endif
void main(){
 vec3 p=(modelMatrix*vec4(position.xyz,1.)).xyz;
 vec3 n=octNormal(info.z);
 matID=int(position.w+.1);entitySalt=0.;
 vContact=vec2(1.);
 #ifndef ENTITY
  if(info.w>.5&&info.w<1024.5){
   float tag=info.w-1.;
   vContact=vec2(mod(tag,32.),floor(tag*.03125))*(1./31.);
  }
 #endif
 vUV=info.xy*(1./65535.);
 vTint=vec4(1.,1.,1.,-1.);
 #ifdef CLOTH
  vec4 c=vec4(mod(ward.x,256.),floor(ward.x/256.),mod(ward.y,256.),floor(ward.y/256.));
  vTint=vec4(pow(c.rgb*(1./127.),vec3(2.)),c.a*(1./255.));
  if(motion.x>=0.&&motion.z>.5){
   int slot=int(info.w+.1);
   float t=motion.x*12.;
   int i=int(floor(t));
   float u=fract(t);
   ivec4 s0=samplePose(slot,i+11),s1=samplePose(slot,i),s2=samplePose(slot,i+1),s3=samplePose(slot,i+2);
   vec3 a=vec3(s0.xyz),b=vec3(s1.xyz),c2=vec3(s2.xyz),d=vec3(s3.xyz);
   vec3 delta=b+.5*u*(c2-a+u*(2.*a-5.*b+4.*c2-d+u*(3.*(b-c2)+d-a)));
   p+=delta*(1./8192.);
   if(slot>0)n=normalize(mix(octNormal(float(s1.w&65535)),octNormal(float(s2.w&65535)),u));
  }
 #endif
 #ifdef ENTITY
  #ifndef CLOTH
   // Each vehicle turns the four original alloy rims around its own axles.
   if(motion.y>.2&&motion.z>2.&&abs(p.x)>motion.w){
    float axle=(p.y<0.?-.5:.5)*motion.z+(abs(motion.z-2.564)<.005?.132:-.026);
    vec2 c=vec2(axle,motion.y+.002);
    if(length(p.yz-c)<motion.y*.748){
     float a=cos(motion.x),b=sin(motion.x);
     mat2 turn=mat2(a,b,-b,a);
     n.yz=turn*n.yz;p.yz=c+turn*(p.yz-c);
    }
   }
  #endif
  mat3 rot=transpose(mat3(tr0.xyz,tr1.xyz,tr2.xyz));
  p=rot*p+vec3(tr0.w,tr1.w,tr2.w);
  n=normalize(rot*n);
  entitySalt=motion.w;
 #endif
 vN=n;vPos=p;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
