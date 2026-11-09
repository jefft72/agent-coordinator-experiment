import { describe, expect, it } from 'vitest';
import { Box3, Euler, Matrix4, Quaternion, Ray, Vector3 } from 'three';
import { buildMembers } from './structure';
import { evaluateIntro } from './intro-path';

describe('the architectural passage', () => {
  it('keeps beams out of the camera-to-laptop sightline throughout desktop and phone travel', () => {
    const boxes = buildMembers().map(member => ({
      inverse: new Matrix4().compose(new Vector3(...member.position), new Quaternion().setFromEuler(new Euler(...member.rotation)), new Vector3(...member.size)).invert(),
      box: new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5)),
    }));
    const point = new Vector3();
    for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      for (let step = 0; step <= 100; step++) {
        const frame = evaluateIntro(step / 100, size);
        for (const offset of [[0, 0, 0], [-2.1, 0, 0], [2.1, 0, 0], [0, 1.8, 0]]) {
          const target = frame.laptop.position.clone().add(new Vector3(...offset));
          for (const { inverse, box } of boxes) {
            const origin = frame.camera.position.clone().applyMatrix4(inverse);
            const end = target.clone().applyMatrix4(inverse);
            const length = origin.distanceTo(end);
            const ray = new Ray(origin, end.sub(origin).normalize());
            const hit = ray.intersectBox(box, point);
            expect(hit === null || hit.distanceTo(origin) > length, `blocked at ${step}% in ${size.width}px viewport`).toBe(true);
          }
        }
      }
    }
  });
});
