import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, mixColors, CHALLENGES } from '../js/game.js';

test('สูตรผสมสีถูกต้อง', () => {
  assert.equal(mixColors(['yellow', 'blue']), 'green');
  assert.equal(mixColors(['blue', 'yellow']), 'green');
  assert.equal(mixColors(['red', 'yellow']), 'orange');
  assert.equal(mixColors(['red', 'blue']), 'purple');
  assert.equal(mixColors(['red']), 'red');
  assert.equal(mixColors([]), null);
});

test('โจทย์ทั้ง 3 ข้อมีสูตรที่ถูกต้อง', () => {
  for (const c of CHALLENGES) assert.equal(mixColors(c.need), c.target);
});

test('เลือกสีได้สูงสุด 2 สี และกดซ้ำเพื่อเอาออก', () => {
  const g = new Game();
  assert.equal(g.toggle('red').ok, true);
  assert.equal(g.toggle('blue').ok, true);
  assert.deepEqual(g.toggle('yellow'), { ok: false, reason: 'full' });
  assert.equal(g.toggle('red').action, 'removed');
  assert.deepEqual(g.picked, ['blue']);
  assert.equal(g.toggle('green').ok, false);
});

test('ปั่นได้เมื่อเลือกครบ 2 สีเท่านั้น', () => {
  const g = new Game();
  assert.equal(g.blend(), null);
  g.toggle('yellow');
  assert.equal(g.canBlend(), false);
  g.toggle('blue');
  assert.equal(g.canBlend(), true);
});

test('เล่นครบ 3 โจทย์: พลาด → คำใบ้ → ลองใหม่ → สำเร็จ → จบเกม', () => {
  const g = new Game();
  // โจทย์ 1 (เขียว): พลาด 2 ครั้งก่อน
  for (let i = 0; i < 2; i++) {
    g.toggle('red'); g.toggle('blue');
    const r = g.blend();
    assert.equal(r.id, 'purple'); assert.equal(r.success, false);
    assert.equal(g.finishBlend(), 'fail');
    g.retry();
    assert.equal(g.picked.length, 0);
  }
  assert.equal(g.mistakes, 2);
  assert.ok(g.hint());                      // พลาด 2 ครั้ง → มีคำใบ้
  g.toggle('yellow'); g.toggle('blue');
  assert.equal(g.blend().success, true);
  assert.equal(g.finishBlend(), 'success');
  g.next();
  assert.equal(g.index, 1);
  assert.equal(g.hint(), null);             // ข้อใหม่ → คำใบ้รีเซ็ต
  // โจทย์ 2 (ส้ม)
  g.toggle('red'); g.toggle('yellow'); g.blend(); g.finishBlend(); g.next();
  // โจทย์ 3 (ม่วง)
  assert.equal(g.index, 2);
  g.toggle('red'); g.toggle('blue');
  assert.equal(g.blend().id, 'purple'); g.finishBlend();
  g.next();
  assert.equal(g.phase, 'complete');
  assert.equal(g.stars(), 2);               // พลาด 2 ครั้ง → 2 ดาว
});

test('รีเซ็ตล้างโถโดยไม่นับว่าพลาด และใช้ไม่ได้ตอนกำลังปั่น', () => {
  const g = new Game();
  g.toggle('red'); g.toggle('yellow');
  g.resetChallenge();
  assert.deepEqual(g.picked, []);
  assert.equal(g.mistakes, 0);
  g.toggle('red'); g.toggle('yellow'); g.blend();
  g.resetChallenge();
  assert.equal(g.phase, 'blending');
});

test('ผลสีผิดไม่ทำให้ข้ามโจทย์', () => {
  const g = new Game();
  g.toggle('red'); g.toggle('yellow'); g.blend(); g.finishBlend();
  g.next();                                 // phase = fail → ไม่ควรขยับ
  assert.equal(g.index, 0);
});
