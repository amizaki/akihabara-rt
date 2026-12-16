precision highp float;
// The city camera spans 5.5 cm to 1632 m. Keep depth resolution below a
// millimetre over street distances, even on 24-bit depth attachments.
// The sun's orthographic shadow map deliberately uses normal hardware depth.
const float cityLogRange = 11.0;  // log2(1 + 2047 m), clear value 1 is sky
float cityDepthFromDistance(float z){
 return log2(1.0 + max(z,0.)) / cityLogRange;
}
float cityDepth(float invW){
 return cityDepthFromDistance(1.0 / invW);
}
float cityDistance(float encoded){
 return exp2(encoded * cityLogRange) - 1.0;
}
