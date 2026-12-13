// 虚拟摇杆: 触屏任意位置按下即在该点生成摇杆, 拖动方向 = 移动方向。
// 用 pointerId 跟踪多指, 避免与暂停/静音按钮冲突。

export class Joystick {
  constructor(surface) {
    this.surface = surface;
    this.x = 0;
    this.y = 0;
    this.active = false;
    this.pointerId = null;
    this.originX = 0;
    this.originY = 0;
    this.knobX = 0;
    this.knobY = 0;
    this.maxRadius = 56;
    this.base = null;
    this.knob = null;
    this._build();
    this._bind();
  }

  _build() {
    const base = document.createElement('div');
    base.className = 'joy-base';
    const knob = document.createElement('div');
    knob.className = 'joy-knob';
    base.appendChild(knob);
    this.base = base;
    this.knob = knob;
  }

  _bind() {
    const surface = this.surface;
    surface.style.touchAction = 'none';
    surface.addEventListener('pointerdown', (e) => {
      if (this.pointerId !== null) return;
      this.pointerId = e.pointerId;
      this.active = true;
      const rect = surface.getBoundingClientRect();
      this.originX = e.clientX - rect.left;
      this.originY = e.clientY - rect.top;
      this.base.style.left = `${this.originX}px`;
      this.base.style.top = `${this.originY}px`;
      this.base.style.opacity = '1';
      this.knob.style.transform = 'translate(-50%, -50%) translate(0px, 0px)';
      surface.appendChild(this.base);
      surface.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    surface.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointerId || !this.active) return;
      const rect = surface.getBoundingClientRect();
      let dx = e.clientX - rect.left - this.originX;
      let dy = e.clientY - rect.top - this.originY;
      const dist = Math.hypot(dx, dy);
      const max = this.maxRadius;
      if (dist > max) {
        dx = (dx / dist) * max;
        dy = (dy / dist) * max;
      }
      this.knob.style.transform = `translate(-50%, -50%) translate(${dx}px, ${dy}px)`;
      this.knobX = dx;
      this.knobY = dy;
      this.x = dx / max;
      this.y = dy / max;
      e.preventDefault();
    });
    const release = (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.active = false;
      this.pointerId = null;
      this.x = 0;
      this.y = 0;
      this.base.style.opacity = '0';
      if (this.base.parentNode) this.base.parentNode.removeChild(this.base);
    };
    surface.addEventListener('pointerup', release);
    surface.addEventListener('pointercancel', release);
  }

  get vector() {
    return this.active ? { x: this.x, y: this.y } : { x: 0, y: 0 };
  }
}