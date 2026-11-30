import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial } from 'three';
import { configurePhotoAdjustments } from '../src/components/galleryPhotoMaterial.js';
import { galleryVerticalFov, isCompactInspection } from '../src/components/galleryViewport.js';

test('neutral photo corrections leave the established material shader unchanged', () => {
  const material = new MeshStandardMaterial();
  const compile = material.onBeforeCompile;
  assert.equal(configurePhotoAdjustments(material), material);
  assert.equal(material.onBeforeCompile, compile);
  material.dispose();
});

test('photo corrections own independent uniforms and clamp unexpected values', () => {
  const a = configurePhotoAdjustments(new MeshStandardMaterial(), { brightness: 1.2, contrast: .9 });
  const b = configurePhotoAdjustments(new MeshStandardMaterial(), { brightness: 8, contrast: -.2 });
  const shader = () => ({ uniforms: {}, fragmentShader: '#include <map_fragment>' });
  const first = shader(), second = shader();
  a.onBeforeCompile(first); b.onBeforeCompile(second);
  assert.equal(first.uniforms.galleryPhotoBrightness.value, 1.2);
  assert.equal(second.uniforms.galleryPhotoBrightness.value, 1.5);
  assert.equal(second.uniforms.galleryPhotoContrast.value, .5);
  assert.notEqual(first.uniforms.galleryPhotoBrightness, second.uniforms.galleryPhotoBrightness);
  assert.match(first.fragmentShader, /#ifdef USE_MAP/);
  assert.match(first.fragmentShader, /sRGBTransferEOTF/);
  a.dispose(); b.dispose();
});

test('landscape phones use a narrower lens while desktop and portrait stay unchanged', () => {
  assert.equal(galleryVerticalFov(844, 312, true), 35);
  assert.equal(galleryVerticalFov(1440, 796, false), 47);
  assert.equal(galleryVerticalFov(844, 312, false), 47);
  assert.ok(galleryVerticalFov(390, 766, true) >= 47);
  assert.equal(isCompactInspection(390, 766), true);
  assert.equal(isCompactInspection(740, 282), false);
  assert.equal(isCompactInspection(844, 312), false);
  assert.equal(isCompactInspection(700, 572, 650), true);
  assert.equal(isCompactInspection(600, 512, 590), false);
});
