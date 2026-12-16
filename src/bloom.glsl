precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform sampler2D src;
uniform float threshold;
uniform vec2 texel;
void main(){
 vec3 a=texture(src,uv).rgb*4.;
 a+=texture(src,uv+texel).rgb;
 a+=texture(src,uv-texel).rgb;
 a+=texture(src,uv+texel*vec2(1.,-1.)).rgb;
 a+=texture(src,uv+texel*vec2(-1.,1.)).rgb;
 a=clamp(a*.125,0.,12.4);
 float peak=max(a.r,max(a.g,a.b));
 float x=max(0.,peak-threshold);
 color=vec4(a*(x/max(.001,peak)),1.);
}
