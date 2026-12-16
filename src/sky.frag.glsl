in vec2 uv;
out vec4 color;
uniform mat4 skyRay;
uniform mat3 skySpace;
void main(){
 vec4 ray=skyRay*vec4(uv*2.-1.,1.,1.);
 vec3 direction=normalize(skySpace*ray.xyz);
 color=vec4(sky(direction),1.);
}
