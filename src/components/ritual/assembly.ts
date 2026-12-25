import * as THREE from "three";
import type { objects } from "./objects";

export const openTime = 1.06;
export const closedTime = openTime + 0.54;
export const spineScale = 1.56;

// The album viewer lifts a case clockwise. Reverse that turn to expose
// the left edge, keeping the text upright and the front face on top.
export function turnToShelf(jewel: THREE.Group) {
  const from = jewel.rotation.clone();
  const scale = jewel.scale.x;
  const height = jewel.position.y;
  const { lerp } = THREE.MathUtils;
  return (turn: number, land: number) => {
    const swing = Math.sin(Math.PI * turn);
    const hover = turn * (1 - land);
    // Look just over the hinge, matching the shelf's foreshortened top face.
    const tilt = 0.077 * turn;
    jewel.position.y = lerp(height, 0, turn) + 71 * spineScale * Math.sin(tilt);
    jewel.scale.setScalar(
      lerp(scale, spineScale, turn) - 0.25 * swing + 0.18 * hover,
    );
    jewel.rotation.set(
      lerp(from.x, 0, turn),
      lerp(from.y, Math.PI / 2, turn) - 0.18 * swing - tilt - 0.025 * hover,
      lerp(from.z, Math.PI / 2, turn),
      "ZXY",
    );
  };
}

// Sample a single reversible timeline. The two inserts follow their actual
// mounts as the case moves, including during the final closing motion.
export function assembly(parts: ReturnType<typeof objects>) {
  const { jewel, well, seat, insert, pose, book, disc, silver, red, olive } =
    parts;
  const target = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const face = new THREE.Quaternion();
  const reverse = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    Math.PI,
  );
  const { smoothstep, lerp } = THREE.MathUtils;
  const sin = Math.sin;
  function float(time: number, x: number, y: number, still: boolean) {
    const intro = still ? 0 : Math.exp(-time * 4.6);
    jewel.scale.setScalar(1.29);
    jewel.position.set(
      -55 + x * 2,
      -3 + sin(time * 0.92) * 3 + y * 3 - 9 * intro,
      0,
    );
    jewel.rotation.set(
      -0.32 - y * 0.11 + 0.035 * sin(time * 0.65),
      0.41 + x * 0.115 + 0.045 * sin(time * 0.59),
      -0.084 + 0.02 * sin(time * 0.72) - 0.045 * intro,
      "ZXY",
    );
    red.scale.setScalar(1.25);
    red.position.set(
      -24 - x * 6,
      65 + sin(time * 0.8 + 0.6) * 4 - y * 4 - 36 * intro,
      -160,
    );
    red.rotation.set(
      0.13 - y * 0.08,
      -0.29 + x * 0.13,
      0.225 + 0.05 * sin(time * 0.62) - 0.2 * intro,
      "ZXY",
    );
    olive.scale.setScalar(1.25);
    olive.position.set(
      100 - x * 7 - 36 * intro,
      3 + sin(time * 0.84 + 1.8) * 3 - y * 3,
      -148,
    );
    olive.rotation.set(
      -0.18 - y * 0.18,
      0.35 + x * 0.12,
      -0.23 + 0.04 * sin(time * 0.65 + 1),
      "ZXY",
    );
    disc.scale.setScalar(1.12);
    disc.position.set(
      87 + x * 3 - 12 * intro,
      62 + 3 * sin(time * 0.97 + 1) + y * 3 - 9 * intro,
      18 + 15 * intro,
    );
    disc.rotation.set(
      1.04 + 0.11 * sin(time * 0.8) - y * 0.13,
      -0.07 + x * 0.13,
      0.595 + 0.05 * sin(time * 0.7) - 0.46 * intro,
      "ZXY",
    );
    silver.rotation.z = time * 0.35;
    book.root.position.set(
      72 + x * 3 - 28 * intro,
      -65 + sin(time * 1.04 + 2) * 3 + y * 4 + 14 * intro,
      78,
    );
    book.root.scale.setScalar(1.09);
    book.root.rotation.set(
      -0.61 - y * 0.1,
      -0.31 + x * 0.11,
      -0.15 + 0.04 * sin(time * 0.84) + 0.32 * intro,
      "ZXY",
    );
  }

  return (
    seconds: number,
    time: number,
    x: number,
    y: number,
    still = false,
  ) => {
    float(time, x, y, still);
    const progress = seconds / openTime;
    const shut = smoothstep(seconds, openTime, closedTime);
    const settle = smoothstep(progress, 0, 0.65);
    const hinge = smoothstep(progress, 0.035, 0.69) * (1 - shut);
    const retreat = smoothstep(progress, 0, 0.48);
    for (const sleeve of [red, olive]) {
      sleeve.position.z -= retreat * 210;
      sleeve.position.x *= 1 - retreat;
      sleeve.position.y *= 1 - retreat;
      sleeve.scale.multiplyScalar(1 - retreat * 0.85);
      sleeve.visible = retreat < 1;
    }
    pose(hinge * 0.95, 0, 0);
    // Pull the tray back as the lid swings toward the lens.
    const swing = Math.sin(Math.PI * hinge);
    const clearance = 115 * swing;
    jewel.position.set(
      lerp(-55 + x * 2, 66, settle) * (1 - shut),
      lerp(jewel.position.y, -11 + 5 * shut, settle),
      -clearance,
    );
    const size = lerp(1.29, 1.045 + shut * 0.38, settle) - 0.04 * swing;
    jewel.scale.setScalar(size);
    jewel.rotation.set(
      lerp(jewel.rotation.x, -0.44 - y * 0.11 + 0.24 * shut, settle) +
        0.19 * swing,
      lerp(jewel.rotation.y, 0.04 + x * 0.14 + 0.23 * shut, settle),
      lerp(jewel.rotation.z, -0.065 + 0.02 * x, settle),
      "ZXY",
    );

    const align = smoothstep(progress, 0.24, 0.77);
    const land = smoothstep(progress, 0.55, 0.91);
    well.material.uniforms.contact.value = land;
    seat.getWorldPosition(target);
    disc.position.lerp(target, align);
    // Pass in front of the hinge but behind the folding pages. Once the
    // disc is seated it follows the tray through the whole closing turn.
    const rise = smoothstep(progress, 0, 0.24);
    const descend = smoothstep(progress, 0.3, 0.45);
    if (progress < 1)
      disc.position.z +=
        clearance * align + 108 * (rise - land) - 54 * descend * (1 - land);
    const lift = smoothstep(progress, 0.02, 0.31) * (1 - align);
    disc.position.y -=
      Math.sin(Math.PI * align) * 9 +
      lift * 16 -
      14 * smoothstep(progress, 0.24, 0.4) * (1 - align);
    disc.position.x -= lift * 11;
    disc.quaternion.slerp(jewel.quaternion, align);
    disc.scale.setScalar(lerp(1.12, size, align));
    const flip = smoothstep(progress, 0.1, 0.73);
    silver.rotation.x = Math.PI * (1 + flip);
    parts.ink.rotation.z = -silver.rotation.z + 0.45 * (1 - flip);

    const fold = smoothstep(progress, 0.13, 0.71);
    const bind = smoothstep(progress, 0.41, 0.94);
    const travel = smoothstep(progress, 0.14, 0.83);
    book.flutter(time, fold);
    const leaf = book.root;
    leaf.visible = bind < 1;
    parts.lining.visible = !leaf.visible;
    parts.jacket.visible = leaf.visible;
    if (leaf.visible) {
      // Travel below the swinging edge, then settle flush against the lid.
      insert.getWorldQuaternion(face).multiply(reverse);
      insert.getWorldPosition(target);
      target.add(offset.set(0, 0, 1.3 * size).applyQuaternion(face));
      // Aim at the resting slot while the hinge is turning so the booklet
      // never follows the outside edge of the rotating cover.
      const slot = lerp(-76, target.x, smoothstep(progress, 0.48, 0.72));
      leaf.position.x = lerp(leaf.position.x - 9 * lift, slot, travel);
      leaf.position.y = lerp(
        leaf.position.y + 15 * smoothstep(progress, 0.1, 0.35),
        target.y,
        bind,
      );
      leaf.position.z =
        lerp(leaf.position.z, target.z, bind) +
        smoothstep(progress, 0.04, 0.27) *
          (1 - bind) *
          (82 + 40 * smoothstep(progress, 0.21, 0.34));
      leaf.quaternion.slerp(face, smoothstep(progress, 0.54, 0.88));
      leaf.scale.set(
        lerp(1.09, (size * 123) / 58, bind),
        lerp(1.09, (size * 121) / 61, bind),
        1,
      );
      leaf.translateX(29 * fold * leaf.scale.x);
    }
    return settle;
  };
}
