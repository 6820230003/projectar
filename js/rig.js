// ควบคุมโมเดลเครื่องปั่น (.glb): ระดับ/สีของเหลว ใบมีดหมุน เครื่องสั่น คอนเฟตติ
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COLORS } from './game.js';

// ขนาดต้องตรงกับ tools/source/blender_model.py
const JAR = { y0: 0.28, y1: 0.86, rBot: 0.17, rTop: 0.27, wall: 0.012 };
const LQ_Y0 = JAR.y0 + JAR.wall + 0.004;
const LQ_Y1 = 0.60;
const LQ_H = LQ_Y1 - LQ_Y0;
const innerR = (y) => (JAR.rBot - JAR.wall) + ((y - JAR.y0) / (JAR.y1 - JAR.y0)) * (JAR.rTop - JAR.rBot);
const liqR = (y) => innerR(y) - 0.006;

const LEVELS = [0, 0.45, 0.92]; // ระดับของเหลวเมื่อมี 0/1/2 สี
const BLEND_SECONDS = 2.4;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function loadRig(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  return new Rig(gltf.scene);
}

class Rig {
  constructor(model) {
    this.root = new THREE.Group();
    this.model = model;
    this.root.add(model);

    this.parts = {};
    model.traverse((o) => { if (o.name) this.parts[o.name] = o; });
    this.liquid = this.parts.Liquid;
    this.blade = this.parts.Blade;
    this.jar = this.parts.Jar;
    if (!this.liquid || !this.liquid.isMesh) throw new Error('ไม่พบ mesh ชื่อ "Liquid" ในไฟล์โมเดล');

    // เตรียมของเหลว: เก็บพิกัดเดิม + เพิ่ม vertex color
    const geo = this.liquid.geometry;
    this.liq0 = geo.attributes.position.array.slice();
    this.count = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3));
    // ใช้วัสดุแบบไม่รับแสง เพื่อให้สีสดและคงที่ ไม่ว่าแสงในห้องจะเป็นอย่างไร
    this.liquid.material = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.94, depthWrite: false, side: THREE.DoubleSide,
    });
    this.liquid.frustumCulled = false;
    this.liquid.renderOrder = 2;   // วาดกระจกโถก่อน แล้วค่อยวาดของเหลวทับ (สีจะไม่ซีด)
    if (this.jar) { this.jar.renderOrder = 1; this.jar.material.opacity = 0.24; }

    this.level = 0;
    this.targetLevel = 0;
    this.c1 = null; this.c2 = null; this.res = null;
    this.mixT = 0;
    this.time = 0;
    this.bladeSpeed = 0;
    this.bladeAngle = 0;
    this.blend = null;
    this.confetti = null;
    this._tmp = new THREE.Color();
    this._reshape();
    this._recolor();
  }

  /** ตั้งของเหลวตามแม่สีที่เลือก (เรียงตามลำดับที่เทลงไป) */
  setLayers(ids) {
    this.c1 = ids[0] ? new THREE.Color(COLORS[ids[0]].hex) : null;
    this.c2 = ids[1] ? new THREE.Color(COLORS[ids[1]].hex) : null;
    this.res = null;
    this.mixT = 0;
    this.targetLevel = LEVELS[ids.length];
  }

  /** เริ่มปั่น: onDone() จะถูกเรียกเมื่อแอนิเมชันจบ */
  startBlend(resultId, onDone) {
    this.res = new THREE.Color(COLORS[resultId].hex);
    this.blend = { t: 0, onDone };
  }

  burst() {
    this._clearConfetti();
    const N = 80;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const vel = [];
    const palette = [0xe53935, 0xfdd835, 0x1e88e5, 0x43a047, 0xfb8c00, 0x8e24aa].map((h) => new THREE.Color(h));
    for (let i = 0; i < N; i++) {
      pos.set([0, JAR.y1 + 0.1, 0], i * 3);
      const a = Math.random() * Math.PI * 2;
      const s = 0.25 + Math.random() * 0.45;
      vel.push(new THREE.Vector3(Math.cos(a) * s, 0.9 + Math.random() * 0.9, Math.sin(a) * s));
      const c = palette[i % palette.length];
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({ size: 0.035, vertexColors: true, transparent: true, depthWrite: false });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    this.root.add(pts);
    this.confetti = { pts, vel, t: 0 };
  }

  update(realDt) {
    const dt = Math.min(realDt, 0.05);       // ใช้กับการเคลื่อนไหวเนียนๆ
    this.time += dt;

    // ระดับของเหลวค่อยๆ เลื่อน
    const k = 1 - Math.exp(-7 * dt);
    if (Math.abs(this.targetLevel - this.level) > 1e-4) {
      this.level += (this.targetLevel - this.level) * k;
      this._reshape();
    }

    // แอนิเมชันปั่น
    let shake = 0;
    let targetSpin = 0;
    if (this.blend) {
      const b = this.blend;
      b.t += Math.min(realDt, 0.25);         // เวลาปั่นใช้เวลาจริง เครื่องช้าก็ไม่ค้าง
      const u = Math.min(1, b.t / BLEND_SECONDS);
      this.mixT = smooth(0.25, 0.92, u);
      targetSpin = u < 0.9 ? 30 : 0;
      shake = u < 0.92 ? 0.006 : 0;
      if (u >= 1) {
        this.mixT = 1;
        const done = b.onDone;
        this.blend = null;
        done && done();
      }
    }
    this.bladeSpeed += (targetSpin - this.bladeSpeed) * (1 - Math.exp(-5 * dt));
    this.bladeAngle += this.bladeSpeed * dt;
    if (this.blade) this.blade.rotation.y = this.bladeAngle;
    this.model.position.x = shake * Math.sin(this.time * 58);
    this.model.position.z = shake * Math.cos(this.time * 49);

    this._recolor();
    this._updateConfetti(dt);
  }

  // บีบ/ยืดของเหลวให้พอดีผนังโถตามระดับ
  _reshape() {
    const p = this.liquid.geometry.attributes.position;
    const a = this.liq0;
    const L = Math.max(this.level, 0.001);
    for (let i = 0; i < this.count; i++) {
      const x0 = a[i * 3], y0 = a[i * 3 + 1], z0 = a[i * 3 + 2];
      const t = (y0 - LQ_Y0) / LQ_H;
      const y = LQ_Y0 + t * LQ_H * L;
      const r = liqR(y) / liqR(y0);
      p.setXYZ(i, x0 * r, y, z0 * r);
    }
    p.needsUpdate = true;
    this.liquid.visible = this.level > 0.02;
  }

  // สีของเหลว: ชั้นสีที่เทลงไป → หมุนวนปนกัน → สีผลลัพธ์
  _recolor() {
    const col = this.liquid.geometry.attributes.color;
    const a = this.liq0;
    const swirl = this.blend ? 0.16 * (1 - this.mixT) : 0;
    const tmp = this._tmp;
    for (let i = 0; i < this.count; i++) {
      const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2];
      if (!this.c1) tmp.set(0xffffff);
      else if (!this.c2) tmp.copy(this.c1);
      else {
        let f = (y - LQ_Y0) / LQ_H;
        if (swirl) f += swirl * Math.sin(Math.atan2(z, x) * 2 + this.time * 11 + f * 6);
        tmp.copy(this.c1).lerp(this.c2, smooth(0.4, 0.6, f));
      }
      if (this.mixT > 0 && this.res) tmp.lerp(this.res, this.mixT);
      col.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    col.needsUpdate = true;
  }

  _updateConfetti(dt) {
    const c = this.confetti;
    if (!c) return;
    c.t += dt;
    const pos = c.pts.geometry.attributes.position;
    for (let i = 0; i < c.vel.length; i++) {
      const v = c.vel[i];
      v.y -= 1.6 * dt;
      pos.setXYZ(i, pos.getX(i) + v.x * dt, pos.getY(i) + v.y * dt, pos.getZ(i) + v.z * dt);
    }
    pos.needsUpdate = true;
    c.pts.material.opacity = Math.max(0, 1 - c.t / 1.8);
    if (c.t > 1.8) this._clearConfetti();
  }

  _clearConfetti() {
    if (!this.confetti) return;
    this.root.remove(this.confetti.pts);
    this.confetti.pts.geometry.dispose();
    this.confetti.pts.material.dispose();
    this.confetti = null;
  }
}
