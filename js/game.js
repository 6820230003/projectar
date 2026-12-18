// ตรรกะเกมผสมสี (ไม่ยุ่งกับ 3D/DOM เพื่อให้ทดสอบง่าย)

/** สีทั้งหมดในเกม: แม่สี 3 สี + สีที่ผสมได้ 3 สี */
export const COLORS = {
  red:    { id: 'red',    name: 'แดง',    hex: 0xe53935, css: '#e53935' },
  yellow: { id: 'yellow', name: 'เหลือง', hex: 0xfdd835, css: '#fdd835' },
  blue:   { id: 'blue',   name: 'น้ำเงิน', hex: 0x1e88e5, css: '#1e88e5' },
  green:  { id: 'green',  name: 'เขียว',  hex: 0x43a047, css: '#43a047' },
  orange: { id: 'orange', name: 'ส้ม',    hex: 0xfb8c00, css: '#fb8c00' },
  purple: { id: 'purple', name: 'ม่วง',   hex: 0x8e24aa, css: '#8e24aa' },
};

export const PRIMARIES = ['red', 'yellow', 'blue'];

/** สูตรผสม: key = ชื่อแม่สี 2 สีเรียงตามตัวอักษร */
const RECIPES = {
  'blue+yellow': 'green',
  'red+yellow': 'orange',
  'blue+red': 'purple',
};

/** โจทย์ 3 ข้อ */
export const CHALLENGES = [
  { id: 1, target: 'green',  need: ['yellow', 'blue'] },
  { id: 2, target: 'orange', need: ['red', 'yellow'] },
  { id: 3, target: 'purple', need: ['red', 'blue'] },
];

/** ผสมสีที่เลือก → id ของสีผลลัพธ์ (หรือ null ถ้าเลือกไม่ครบ/ไม่ถูกต้อง) */
export function mixColors(picked) {
  const list = [...new Set(picked)];
  if (list.length === 1) return list[0];
  if (list.length === 2) return RECIPES[[...list].sort().join('+')] ?? null;
  return null;
}

export const label = (ids) => ids.map((i) => COLORS[i].name).join(' + ');

/**
 * เครื่องสถานะของเกม
 * phase: 'choose' (เลือกสี) → 'blending' (กำลังปั่น) → 'success' | 'fail' → ... → 'complete'
 */
export class Game {
  constructor() {
    this.startOver();
  }

  get challenge() { return CHALLENGES[this.index]; }
  get total() { return CHALLENGES.length; }
  get isLast() { return this.index === CHALLENGES.length - 1; }

  startOver() {
    this.index = 0;
    this.mistakes = 0;
    this.failsThisChallenge = 0;
    this.clearJar();
  }

  clearJar() {
    this.picked = [];
    this.result = null;
    this.phase = 'choose';
  }

  /** กดเลือก/ยกเลิกแม่สี */
  toggle(colorId) {
    if (this.phase !== 'choose') return { ok: false, reason: 'busy' };
    if (!PRIMARIES.includes(colorId)) return { ok: false, reason: 'invalid' };
    const i = this.picked.indexOf(colorId);
    if (i >= 0) { this.picked.splice(i, 1); return { ok: true, action: 'removed' }; }
    if (this.picked.length >= 2) return { ok: false, reason: 'full' };
    this.picked.push(colorId);
    return { ok: true, action: 'added' };
  }

  canBlend() { return this.phase === 'choose' && this.picked.length === 2; }

  /** เริ่มปั่น → คืนผลล่วงหน้า (ให้ฝั่งภาพเล่นแอนิเมชันแล้วเรียก finishBlend) */
  blend() {
    if (!this.canBlend()) return null;
    const resultId = mixColors(this.picked);
    this.result = { id: resultId, success: resultId === this.challenge.target, parts: [...this.picked] };
    this.phase = 'blending';
    return this.result;
  }

  finishBlend() {
    if (this.phase !== 'blending') return this.phase;
    if (this.result.success) {
      this.phase = 'success';
    } else {
      this.phase = 'fail';
      this.mistakes += 1;
      this.failsThisChallenge += 1;
    }
    return this.phase;
  }

  /** ลองใหม่หลังพลาด */
  retry() { if (this.phase === 'fail') this.clearJar(); }

  /** โจทย์ถัดไปหลังสำเร็จ (ข้อสุดท้าย → complete) */
  next() {
    if (this.phase !== 'success') return;
    if (this.isLast) { this.phase = 'complete'; return; }
    this.index += 1;
    this.failsThisChallenge = 0;
    this.clearJar();
  }

  /** ปุ่มรีเซ็ต: ล้างโถของโจทย์ปัจจุบัน (ไม่นับว่าพลาด) */
  resetChallenge() {
    if (this.phase === 'blending' || this.phase === 'complete') return;
    this.clearJar();
  }

  /** คำใบ้ — โผล่เมื่อพลาด 2 ครั้งขึ้นไปในข้อเดียวกัน */
  hint() {
    return this.failsThisChallenge >= 2 ? label(this.challenge.need) : null;
  }

  /** ดาว 1–3 ตามจำนวนครั้งที่พลาด */
  stars() { return this.mistakes === 0 ? 3 : this.mistakes <= 3 ? 2 : 1; }
}
