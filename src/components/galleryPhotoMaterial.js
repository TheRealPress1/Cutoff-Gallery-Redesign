// Each photograph owns its uniforms, so one artwork's corrections never alter
// the room lighting, its frame, or a neighbouring print.
export function configurePhotoAdjustments(material, adjustments = {}) {
  const value = input => Number.isFinite(input) ? Math.max(.5, Math.min(1.5, input)) : 1;
  const brightness = value(adjustments.brightness);
  const contrast = value(adjustments.contrast);
  // Leave the neutral shader untouched, preserving the established gallery look.
  if (brightness === 1 && contrast === 1) return material;
  material.onBeforeCompile = shader => {
    shader.uniforms.galleryPhotoBrightness = { value: brightness };
    shader.uniforms.galleryPhotoContrast = { value: contrast };
    shader.fragmentShader = `uniform float galleryPhotoBrightness;\nuniform float galleryPhotoContrast;\n${shader.fragmentShader}`.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      #ifdef USE_MAP
        // Match CSS brightness/contrast in sRGB before the room's physical light.
        vec3 galleryPhoto = sRGBTransferOETF(vec4(diffuseColor.rgb, 1.0)).rgb;
        galleryPhoto = clamp((galleryPhoto * galleryPhotoBrightness - 0.5) * galleryPhotoContrast + 0.5, 0.0, 1.0);
        diffuseColor.rgb = sRGBTransferEOTF(vec4(galleryPhoto, 1.0)).rgb;
      #endif`,
    );
  };
  material.customProgramCacheKey = () => 'gallery-photo-adjustments-v1';
  return material;
}
